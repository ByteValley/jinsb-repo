// Pure JS -> UIKit target/action. No extra dylib, WKWebView or replacement page.
const BVL_CONTROL_PREFIX="com.bytevalley.lyrics.ui.";
const BVL_LANGUAGE_CHOICES=["关闭","简体中文","繁體中文"];
function installNativeLyricsToolbar(){
  if(!cls("UIButton"))return;
  const entries=new Map(),actions=new Map(),commandTargets=new Map();let lastIssue="",lastSlots="";
  const cards=["Lyrics_CardElementImpl.CardView","_TtC22Lyrics_CardElementImpl8CardView","Lyrics_CardElementImpl.CardContentView","_TtC22Lyrics_CardElementImpl15CardContentView"];
  const wrappers=["Lyrics_NPVElementsKitImpl.LyricsElementWrapperView"];
  const pages=["Lyrics_FullscreenElementPageImpl.FullscreenView","_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView"];
  const issue=message=>{if(message!==lastIssue){lastIssue=message;log("原生歌词控件",message)}};
  function roots(names){const out=[];for(const name of names)for(const view of bvlViews(name)||[])if(view.window()&&!out.some(v=>v.hash()===view.hash()))out.push(view);return out;}
  function text(view){let t="";try{if(view.respondsToSelector_("currentTitle"))t=str(view.currentTitle())}catch(_){}try{if(!t)t=str(view.accessibilityLabel())}catch(_){}return t.trim();}
  function controls(root,pattern){
    const out=(bvlViews("UIControl")||[]).filter(v=>!str(v.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&v.isDescendantOfView_(root)&&pattern.test(text(v)));
    for(const label of bvlViews("UILabel")||[]){if(str(label.accessibilityIdentifier()).startsWith("com.bytevalley.lyrics.")||!label.isDescendantOfView_(root)||!pattern.test(str(label.text()).trim()))continue;let parent=label.superview();for(let i=0;parent&&i<6;i++,parent=parent.superview())if(parent.isKindOfClass_(cls("UIControl"))&&parent.isDescendantOfView_(root)){if(!str(parent.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&!out.some(v=>v.hash()===parent.hash()))out.push(parent);break;}}
    return out.filter(v=>!out.some(other=>other.hash()!==v.hash()&&other.isDescendantOfView_(v)));
  }
  function commandValue(sender){
    try{if(sender&&sender.respondsToSelector_("propertyList")){const data=sender.propertyList();if(data&&data.owner===BVL_CONTROL_PREFIX&&BVL_LANGUAGE_CHOICES.includes(data.language))return data.language;}}catch(_){}return null;
  }
  function invoke(sender){if(!active)return false;const value=commandValue(sender);if(value!==null){language(value);return true;}const action=sender&&actions.get(sender.hash());if(action){action();return true}return false;}
  hook("UIApplication","sendAction:to:from:forEvent:",(self,orig,action,target,sender,event)=>invoke(sender)?true:orig(action,target,sender,event));
  // A menu command can invoke its responder directly, without UIApplication.sendAction.
  // Dedicated non-displayed UIButton targets provide a public no-argument action route.
  for(const value of BVL_LANGUAGE_CHOICES)commandTargets.set(value,cls("UIButton").buttonWithType_(1));
  hook("UIResponder","canPerformAction:withSender:",(self,orig,action,sender)=>active&&commandValue(sender)!==null?true:orig(action,sender));
  hook("UIResponder","targetForAction:withSender:",(self,orig,action,sender)=>{const value=active?commandValue(sender):null;return value!==null?commandTargets.get(value):orig(action,sender);});
  hook("UIButton","accessibilityActivate",(self,orig)=>{if(active)for(const[value,target]of commandTargets)if(target.hash()===self.hash()){language(value);return true;}return orig();});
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
    if(entry.menuButton){actions.delete(entry.menuButton.hash());if(entry.directMenu){entry.menuButton.setMenu_(entry.previousMenu);entry.menuButton.setShowsMenuAsPrimaryAction_(entry.previousPrimary);}}
    if(entry.original&&!entry.directMenu)entry.original.setUserInteractionEnabled_(entry.interaction);
  }
  function language(value){
    if(!BVL_LANGUAGE_CHOICES.includes(value))return;
    readerTargetOverride=value;nativeLanguageOverride=value==="简体中文"?"简体":value==="繁體中文"?"繁体":"";nativeTranslationActive=true;
    refreshCurrentLyrics();for(const entry of entries.values())updateMenu(entry);log("原生歌词控件","翻译目标",value);
  }
  function updateMenu(entry){
    const current=readerTargetOverride||pref("translate");
    const commands=BVL_LANGUAGE_CHOICES.map(value=>{
      const command=cls("UICommand").commandWithTitle_image_action_propertyList_(value==="关闭"?"关闭翻译":value,null,"accessibilityActivate",{owner:BVL_CONTROL_PREFIX,language:value});
      command.setState_(current===value?1:0);return command;
    });
    entry.menuButton.setMenu_(cls("UIMenu").menuWithTitle_children_("",commands));entry.menuButton.setShowsMenuAsPrimaryAction_(true);
  }
  function expand(source){
    if(!source||!source.window())return;
    const events=Number(source.allControlEvents());
    if(events&(64|8192))source.sendActionsForControlEvents_(events&64?64:8192);
    else source.accessibilityActivate();
    log("原生歌词控件","已发送原按钮事件",{events,rect:bvlWindowRect(source)});
  }
  function attach(root,source,original,kind,host,key){
    const previous=entries.get(key);if(previous){if(previous.root.hash()===root.hash()&&previous.host.hash()===host.hash()&&(previous.source?previous.source.hash():0)===(source?source.hash():0)&&(previous.original?previous.original.hash():0)===(original?original.hash():0))return;remove(previous);entries.delete(key);}
    if(!cls("UICommand")||!cls("UIMenu")){issue("当前桥接不可用原生菜单，保留原翻译按钮");return;}
    const directMenu=original&&original.respondsToSelector_("setMenu:")&&original.respondsToSelector_("setShowsMenuAsPrimaryAction:");
    const translate=directMenu?original:button("翻译歌词",original?null:"translate",()=>{});
    const entry={root,host,original,source,directMenu,menuButton:translate,views:directMenu?[]:[translate],constraints:[]};
    if(directMenu){entry.previousMenu=original.menu();entry.previousPrimary=original.showsMenuAsPrimaryAction();
      if(entry.previousMenu)try{const children=entry.previousMenu.children()||[];if(children.length&&children.every(c=>commandValue(c)!==null)){entry.previousMenu=null;entry.previousPrimary=false;}}catch(_){}
      actions.set(original.hash(),()=>{});}
    else if(original)translate.setTitle_forState_("",0);
    if(original&&!directMenu){
      const parent=original.superview();if(!parent){actions.delete(translate.hash());return;}
      entry.interaction=original.isUserInteractionEnabled();parent.addSubview_(translate);
      entry.constraints.push(translate.leadingAnchor().constraintEqualToAnchor_(original.leadingAnchor()),translate.trailingAnchor().constraintEqualToAnchor_(original.trailingAnchor()),translate.topAnchor().constraintEqualToAnchor_(original.topAnchor()),translate.bottomAnchor().constraintEqualToAnchor_(original.bottomAnchor()));
    }else if(!original){
      host.addSubview_(translate);entry.constraints.push(translate.trailingAnchor().constraintEqualToAnchor_constant_(host.trailingAnchor(),-4),(kind==="card"&&host.hash()===root.hash()?translate.topAnchor().constraintEqualToAnchor_constant_(host.topAnchor(),4):translate.centerYAnchor().constraintEqualToAnchor_(host.centerYAnchor())),translate.widthAnchor().constraintEqualToConstant_(36),translate.heightAnchor().constraintEqualToConstant_(36));
    }
    if(source){
      const b=button("打开原生全屏歌词","arrow.up.left.and.arrow.down.right",()=>expand(source));host.addSubview_(b);entry.views.push(b);
      entry.constraints.push(b.trailingAnchor().constraintEqualToAnchor_constant_(translate.leadingAnchor(),-8),b.centerYAnchor().constraintEqualToAnchor_(translate.centerYAnchor()),b.widthAnchor().constraintEqualToConstant_(36),b.heightAnchor().constraintEqualToConstant_(36));
    }
    try{updateMenu(entry);activate(entry.constraints);if(original&&!directMenu)original.setUserInteractionEnabled_(false);}catch(e){remove(entry);throw e;}entries.set(key,entry);log("原生歌词控件","原生翻译菜单",{kind,reusedOriginal:!!directMenu,preservedAppearance:!!original,choices:BVL_LANGUAGE_CHOICES.length});log("原生歌词控件",kind==="card"?"已在原卡片固定原生翻译和展开图标":"已修复原歌词页翻译入口");
  }
  function clear(){for(const e of entries.values())remove(e);entries.clear();}
  function poll(){
    if(!active||!pref("fullscreenEntry")){clear();return}if(typeof views!=="function")return;
    try{
      if(Number(cls("UIApplication").sharedApplication().applicationState())!==0)return;
      const wanted=[];
      const pageRoots=roots(pages).filter(bvlViewVisible).sort((a,b)=>bvlVisibleArea(b)-bvlVisibleArea(a));
      const pageHeaders=roots(["Lyrics_FullscreenElementPageImpl.HeaderView","_TtC32Lyrics_FullscreenElementPageImpl10HeaderView"]).filter(bvlViewVisible);
      const pageWindows=new Set();
      for(const page of pageRoots){const win=page.window().hash();if(pageWindows.has(win))continue;pageWindows.add(win);const original=controls(page,/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i)[0];const header=pageHeaders.find(v=>v.isDescendantOfView_(page));if(original||header)wanted.push({root:page,source:null,original:original||null,kind:"page",host:header||page,key:"page|"+win});}
      const headers=roots(["Lyrics_CardElementImpl.CardHeaderView","_TtC22Lyrics_CardElementImpl14CardHeaderView"]).filter(bvlViewVisible);
      const cardRoots=[...roots(cards).filter(bvlViewVisible).sort((a,b)=>bvlVisibleArea(b)-bvlVisibleArea(a)),...roots(wrappers).filter(bvlViewVisible)],cardWindows=new Set();
      for(const card of cardRoots){
        const win=card.window().hash();if(pageWindows.has(win)||cardWindows.has(win))continue;
        const show=controls(card,/^(显示歌词|顯示歌詞|Show lyrics|View lyrics)$/i).find(bvlViewVisible);
        const rect=bvlWindowRect(card);
        const header=headers.filter(v=>v.window().hash()===win&&(v.isDescendantOfView_(card)||Math.abs(bvlWindowRect(v)[1]-rect[1])<100)).sort((a,b)=>Math.abs(bvlWindowRect(a)[1]-rect[1])-Math.abs(bvlWindowRect(b)[1]-rect[1]))[0];
        const host=header||card,original=controls(host,/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i)[0]||null;
        // Translation is independent of whether Spotify exposes a fullscreen entry.
        if(!show&&!original&&!header&&!(typeof lines!=="undefined"&&lines.length&&Number(card.bounds()[2])>=100&&Number(card.bounds()[3])>=70))continue;
        cardWindows.add(win);wanted.push({root:card,source:show,original,kind:"card",host,key:"card|"+win});
      }
      const slots=JSON.stringify(wanted.map(e=>e.kind));if(slots!==lastSlots){lastSlots=slots;log("原生歌词控件","可见工具栏",slots);}
      const keys=new Set(wanted.map(e=>e.key));for(const[k,e]of entries)if(!keys.has(k)){remove(e);entries.delete(k);}
      for(const e of wanted)attach(e.root,e.source,e.original,e.kind,e.host,e.key);
      for(const e of entries.values())for(const v of e.views){const parent=v.superview();if(parent)parent.bringSubviewToFront_(v);}

    }catch(e){issue(str(e))}
  }
  if(typeof views==="function")for(const control of bvlViews("UIControl")||[])try{
    if(!str(control.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX))continue;
    const parent=control.superview();
    if(parent){
      // Older releases hid a sibling native translation control beneath our own button.
      if(str(control.accessibilityLabel())==="翻译歌词")for(const sibling of parent.subviews()||[])if(!str(sibling.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&sibling.isKindOfClass_(cls("UIControl"))&&/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i.test(text(sibling))&&Number(sibling.alpha())===0&&!sibling.isUserInteractionEnabled()){sibling.setAlpha_(1);sibling.setUserInteractionEnabled_(true);}
      const children=parent.subviews()||[];
      if(children.length>=6&&children.every(v=>str(v.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)))parent.removeFromSuperview();
    }
    control.removeFromSuperview();
  }catch(_){}
  if(typeof views==="function")for(const web of bvlViews("WKWebView")||[])try{if(str(web.accessibilityIdentifier())==="com.bytevalley.lyrics.native-controls"||str(web.accessibilityLabel())==="Spotify 歌词增强阅读页"){web.stopLoading();web.removeFromSuperview();}}catch(_){}
  every(1,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
