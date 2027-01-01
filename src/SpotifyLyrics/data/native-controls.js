// Pure JS -> UIKit target/action. No extra dylib, WKWebView or replacement page.
const BVL_CONTROL_PREFIX="com.bytevalley.lyrics.ui.";
const BVL_LANGUAGE_CHOICES=["关闭","简体中文","繁體中文","English","日本語","한국어"];
function installNativeLyricsToolbar(){
  const entries=new Map(),actions=new Map();let menu=null,lastIssue="";
  const cards=["Lyrics_CardElementImpl.CardView","_TtC22Lyrics_CardElementImpl8CardView","Lyrics_CardElementImpl.CardContentView","_TtC22Lyrics_CardElementImpl15CardContentView"];
  const pages=["Lyrics_FullscreenElementPageImpl.FullscreenView","_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView"];
  const issue=message=>{if(message!==lastIssue){lastIssue=message;log("原生歌词控件",message)}};
  function roots(names){const out=[];for(const name of names)for(const view of views(name)||[])if(view.window()&&!out.some(v=>v.hash()===view.hash()))out.push(view);return out;}
  function text(view){let t="";try{if(view.respondsToSelector_("currentTitle"))t=str(view.currentTitle())}catch(_){}try{if(!t)t=str(view.accessibilityLabel())}catch(_){}return t.trim();}
  function controls(root,pattern){
    const out=(views("UIControl")||[]).filter(v=>!str(v.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&v.isDescendantOfView_(root)&&pattern.test(text(v)));
    if(out.length)return out.filter(v=>!out.some(other=>other.hash()!==v.hash()&&other.isDescendantOfView_(v)));
    for(const label of views("UILabel")||[]){if(!label.isDescendantOfView_(root)||!pattern.test(str(label.text()).trim()))continue;let parent=label.superview();for(let i=0;parent&&i<6;i++,parent=parent.superview())if(parent.isKindOfClass_(cls("UIControl"))&&parent.isDescendantOfView_(root)){if(!str(parent.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&!out.some(v=>v.hash()===parent.hash()))out.push(parent);break;}}
    return out;
  }
  function invoke(sender){const action=sender&&actions.get(sender.hash());if(active&&action){action();return true}return false;}
  hook("UIApplication","sendAction:to:from:forEvent:",(self,orig,action,target,sender,event)=>invoke(sender)?true:orig(action,target,sender,event));
  function button(title,symbol,action){
    const b=cls("UIButton").buttonWithType_(1);b.setAccessibilityIdentifier_(BVL_CONTROL_PREFIX+title);b.setAccessibilityLabel_(title);
    if(symbol)b.setImage_forState_(cls("UIImage").systemImageNamed_(symbol),0);else b.setTitle_forState_(title,0);
    b.setTintColor_(cls("UIColor").whiteColor());b.setTitleColor_forState_(cls("UIColor").labelColor(),0);
    b.addTarget_action_forControlEvents_(b,"setNeedsLayout",64);b.setTranslatesAutoresizingMaskIntoConstraints_(false);actions.set(b.hash(),action);return b;
  }
  const activate=constraints=>cls("NSLayoutConstraint").activateConstraints_(constraints);
  function remove(entry){
    cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints||[]);
    for(const v of entry.views||[]){actions.delete(v.hash());v.removeFromSuperview();}
    if(entry.original){entry.original.setAlpha_(entry.alpha);entry.original.setUserInteractionEnabled_(entry.interaction);}
  }
  function close(){if(menu){remove(menu);menu=null;}}
  function language(value){
    if(!BVL_LANGUAGE_CHOICES.includes(value))return;
    readerTargetOverride=value;nativeLanguageOverride=value==="简体中文"?"简体":value==="繁體中文"?"繁体":"";nativeTranslationActive=true;
    refreshCurrentLyrics();close();log("原生歌词控件","翻译目标",value);
  }
  function open(window){
    close();const overlay=button("取消翻译选择",null,close);overlay.setTitle_forState_("",0);overlay.setBackgroundColor_(cls("UIColor").colorWithWhite_alpha_(0,0.35));window.addSubview_(overlay);
    const pane=cls("UIStackView").alloc().initWithFrame_([0,0,280,320]);pane.setAxis_(1);pane.setSpacing_(0);pane.setBackgroundColor_(cls("UIColor").secondarySystemBackgroundColor());pane.layer().setCornerRadius_(16);pane.setTranslatesAutoresizingMaskIntoConstraints_(false);window.addSubview_(pane);
    const buttons=BVL_LANGUAGE_CHOICES.map(value=>button(value==="关闭"?"原文 / 关闭翻译":value,null,()=>language(value)));
    buttons.push(button("取消",null,close));
    const constraints=[overlay.leadingAnchor().constraintEqualToAnchor_(window.leadingAnchor()),overlay.trailingAnchor().constraintEqualToAnchor_(window.trailingAnchor()),overlay.topAnchor().constraintEqualToAnchor_(window.topAnchor()),overlay.bottomAnchor().constraintEqualToAnchor_(window.bottomAnchor()),pane.leadingAnchor().constraintEqualToAnchor_constant_(window.leadingAnchor(),16),pane.trailingAnchor().constraintEqualToAnchor_constant_(window.trailingAnchor(),-16),pane.bottomAnchor().constraintEqualToAnchor_constant_(window.safeAreaLayoutGuide().bottomAnchor(),-12)];
    for(const b of buttons){pane.addArrangedSubview_(b);constraints.push(b.heightAnchor().constraintEqualToConstant_(44));}
    activate(constraints);menu={views:[...buttons,pane,overlay],constraints};
  }
  function expand(source){
    if(!source||!source.window())return;let done=false;try{done=!!source.accessibilityActivate()}catch(_){}
    if(!done){const events=Number(source.allControlEvents());source.sendActionsForControlEvents_(events&8192?8192:64);}
    log("原生歌词控件","已触发原生显示歌词动作");
  }
  function attach(root,source,original,kind){
    const key=root.hash()+"|"+kind;if(entries.has(key))return;
    const translate=button("翻译歌词","translate",()=>open(root.window()));
    const entry={root,original,source,views:[translate],constraints:[]};
    if(original){
      const parent=original.superview();if(!parent){actions.delete(translate.hash());return;}
      entry.alpha=original.alpha();entry.interaction=original.isUserInteractionEnabled();parent.addSubview_(translate);
      entry.constraints.push(translate.leadingAnchor().constraintEqualToAnchor_(original.leadingAnchor()),translate.trailingAnchor().constraintEqualToAnchor_(original.trailingAnchor()),translate.topAnchor().constraintEqualToAnchor_(original.topAnchor()),translate.bottomAnchor().constraintEqualToAnchor_(original.bottomAnchor()));
    }else{
      root.addSubview_(translate);entry.constraints.push(translate.trailingAnchor().constraintEqualToAnchor_constant_(root.trailingAnchor(),-12),translate.topAnchor().constraintEqualToAnchor_constant_(root.topAnchor(),4),translate.widthAnchor().constraintEqualToConstant_(44),translate.heightAnchor().constraintEqualToConstant_(44));
    }
    if(source){
      const b=button("打开原生全屏歌词","arrow.up.left.and.arrow.down.right",()=>{close();expand(source)});root.addSubview_(b);entry.views.push(b);
      entry.constraints.push(b.trailingAnchor().constraintEqualToAnchor_constant_(translate.leadingAnchor(),-8),b.centerYAnchor().constraintEqualToAnchor_(translate.centerYAnchor()),b.widthAnchor().constraintEqualToConstant_(44),b.heightAnchor().constraintEqualToConstant_(44));
    }
    activate(entry.constraints);if(original){original.setAlpha_(0);original.setUserInteractionEnabled_(false);}entries.set(key,entry);log("原生歌词控件",kind==="card"?"已在原卡片固定原生翻译和展开图标":"已修复原歌词页翻译入口");
  }
  function clear(){close();for(const e of entries.values())remove(e);entries.clear();}
  function poll(){
    if(!active||!pref("fullscreenEntry")){clear();return}if(typeof views!=="function")return;
    try{
      if(Number(cls("UIApplication").sharedApplication().applicationState())!==0)return;
      for(const[k,e]of entries)if(!e.root.window()||(e.source&&!e.source.window())||(e.original&&!e.original.window())){remove(e);entries.delete(k);}
      const cardRoots=roots(cards);
      for(const card of cardRoots){if(cardRoots.some(other=>other.hash()!==card.hash()&&card.isDescendantOfView_(other)))continue;const show=controls(card,/^(显示歌词|顯示歌詞|Show lyrics|View lyrics)$/i)[0];if(show)attach(card,show,controls(card,/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i)[0]||null,"card");}
      for(const page of roots(pages)){const original=controls(page,/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i)[0];if(original)attach(page,null,original,"page");}
    }catch(e){issue(str(e))}
  }
  if(typeof views==="function")for(const web of views("WKWebView")||[])try{if(str(web.accessibilityIdentifier())==="com.bytevalley.lyrics.native-controls"||str(web.accessibilityLabel())==="Spotify 歌词增强阅读页"){web.stopLoading();web.removeFromSuperview();}}catch(_){}
  every(1,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
