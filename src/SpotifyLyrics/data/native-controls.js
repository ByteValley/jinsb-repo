// Controls only. Fullscreen dispatches the EXISTING native "Show lyrics"
// control; this file never creates or renders a replacement lyrics page.
const BVL_EXPAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg>';
const BVL_TRANSLATE_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M3 5h11M8 2v3M5 8c1 4 4 7 8 9M12 5c-1 6-4 10-9 13M14 21l4-11 4 11M15.5 17h5"/></svg>';
function nativeToolbarHTML(translationOnly) {
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>*{box-sizing:border-box}html,body{margin:0;height:100%;width:100%;background:transparent;color:white;font-family:-apple-system}body{display:flex;align-items:center;gap:8px}button{height:100%;flex:1;min-width:0;padding:8px;border:0;border-radius:22px;background:#25303d;color:inherit;display:flex;align-items:center;justify-content:center;gap:6px}svg{width:20px;height:20px;flex-shrink:0}span{font-size:13px;white-space:nowrap}</style></head><body>' +
    (translationOnly ? '' : '<button aria-label="打开原生全屏歌词" onclick="send(\'expand\')">'+BVL_EXPAND_ICON+'</button>') +
    '<button aria-label="翻译歌词" onclick="send(\'menu\')">'+BVL_TRANSLATE_ICON+(translationOnly?'<span id="target"></span>':'')+'</button><script>document.title="BVL_READY";function send(action){document.title="bvl="+action+"&n="+Date.now()}window.setTarget=function(value){const el=document.getElementById("target");if(el)el.textContent=value}</script></body></html>';
}
const BVL_LANGUAGE_CHOICES = [["关闭","原文 / 关闭翻译"],["简体中文","简体中文"],["繁體中文","繁體中文"],["English","English"],["日本語","日本語"],["한국어","한국어"]];
const BVL_MENU_HTML = '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>*{box-sizing:border-box}html,body{margin:0;height:100%;background:transparent;color:#fff;font:17px -apple-system}#backdrop{position:fixed;inset:0;background:#0006}main{position:fixed;left:12px;right:12px;bottom:var(--bottom,28px);max-height:80%;overflow:auto;background:#202b39;border-radius:20px;padding:16px}h1{font-size:16px;text-align:center;margin:0 0 12px;color:#ccd3dc}button{display:block;width:100%;height:43px;border:0;border-bottom:1px solid #ffffff14;background:transparent;text-align:left;color:#fff;font:inherit}#cancel{text-align:center;border:0;margin-top:10px;color:#bcd8ff}</style></head><body><div id="backdrop" onclick="send(\'cancel\')"></div><main><h1>翻译歌词</h1><section id="choices"></section><button id="cancel" onclick="send(\'cancel\')">取消</button></main><script>document.title="BVL_READY";function send(action,value=""){document.title="bvl="+action+"&value="+encodeURIComponent(value)+"&n="+Date.now()}const choices='+JSON.stringify(BVL_LANGUAGE_CHOICES)+';const seen=new Set();for(const [value,label] of choices){if(seen.has(value))continue;seen.add(value);const b=document.createElement("button");b.textContent=label;b.onclick=()=>send("target",value);document.getElementById("choices").append(b)}window.setBottom=value=>document.documentElement.style.setProperty("--bottom",value+"px")</script></body></html>';
function installNativeLyricsToolbar() {
  const entries = new Map(); let menu = null, menuCommand = "", attemptedFramework = false, lastIssue = "", ticks = 0;
  const cardNames = ["_TtC22Lyrics_CardElementImpl8CardView", "Lyrics_CardElementImpl.CardView", "_TtC22Lyrics_CardElementImpl15CardContentView", "Lyrics_CardElementImpl.CardContentView"];
  const pageNames = ["_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView", "Lyrics_FullscreenElementPageImpl.FullscreenView"];
  const showPattern = /^(?:显示歌词|顯示歌詞|Show lyrics|View lyrics)$/i;
  const translatePattern = /翻译|翻譯|translate|简体中文|簡體中文|繁體中文|繁体中文/i;
  const issue = message => { if (message !== lastIssue) { log("原生歌词控件", message); lastIssue = message; } };
  function removeLegacyViews() {
    try {
      for(const web of views("WKWebView")||[]) {
        const identifier=str(web.accessibilityIdentifier()), label=str(web.accessibilityLabel()), caption=str(web.title());
        const owned=identifier==="com.bytevalley.lyrics.native-controls" || label==="Spotify 歌词增强阅读页" || (label==="全屏歌词"&&(caption==="BVL_READY"||caption.startsWith("bvl=")));
        if(owned){web.stopLoading();web.removeFromSuperview();}
      }
    }catch(e){issue("旧版控件清理："+str(e));}
  }
  function roots(names) { const out=[]; for (const name of names) for (const root of views(name)||[]) if(root.window()&&!out.some(r=>r.hash()===root.hash()))out.push(root);return out; }
  function title(view) {
    let text="";
    try { if(view.respondsToSelector_("currentTitle"))text+=str(view.currentTitle()); }catch(_){}
    try { if(!text.trim())text=str(view.accessibilityLabel()); }catch(_){}
    return text.trim();
  }
  function nativeControls(root,pattern) {
    const controls=[];
    for(const control of (views("UIControl")||[])) {
      if(control.isDescendantOfView_(root)&&pattern.test(title(control)))controls.push(control);
    }
    if(controls.length)return controls.filter(c=>!controls.some(other=>other.hash()!==c.hash()&&other.isDescendantOfView_(c)));
    const controlClass=cls("UIControl");
    for(const label of (views("UILabel")||[])) {
      if(!label.isDescendantOfView_(root)||!pattern.test(str(label.text()).trim()))continue;
      let ancestor=label.superview();
      for(let i=0;ancestor&&i<6;i++,ancestor=ancestor.superview()) {
        if(ancestor.isKindOfClass_(controlClass)&&ancestor.isDescendantOfView_(root)){if(!controls.some(c=>c.hash()===ancestor.hash()))controls.push(ancestor);break;}
      }
    }
    return controls;
  }
  function createWeb(html) {
    let webClass=cls("WKWebView");
    if(!webClass&&!attemptedFramework){attemptedFramework=true;const bundle=cls("NSBundle").bundleWithPath_("/System/Library/Frameworks/WebKit.framework");if(bundle)bundle.load();webClass=cls("WKWebView");}
    if(!webClass)return null;
    const config=cls("WKWebViewConfiguration").alloc().init(), web=webClass.alloc().initWithFrame_configuration_([0,0,96,44],config);
    web.setAccessibilityIdentifier_("com.bytevalley.lyrics.native-controls");
    web.setOpaque_(false);web.setBackgroundColor_(cls("UIColor").clearColor());
    const scroll=web.scrollView();scroll.setBackgroundColor_(cls("UIColor").clearColor());scroll.setScrollEnabled_(false);scroll.setContentInsetAdjustmentBehavior_(2);
    web.loadHTMLString_baseURL_(html,null);return web;
  }
  function attach(web,parent,kind,original) {
    parent.addSubview_(web);web.setTranslatesAutoresizingMaskIntoConstraints_(false);
    let constraints;
    if(kind==="card")constraints=[web.trailingAnchor().constraintEqualToAnchor_constant_(parent.trailingAnchor(),-14),web.topAnchor().constraintEqualToAnchor_constant_(parent.topAnchor(),4),web.widthAnchor().constraintEqualToConstant_(96),web.heightAnchor().constraintEqualToConstant_(44)];
    else { const anchor=original||parent;constraints=[web.leadingAnchor().constraintEqualToAnchor_(anchor.leadingAnchor()),web.trailingAnchor().constraintEqualToAnchor_(anchor.trailingAnchor()),web.topAnchor().constraintEqualToAnchor_(anchor.topAnchor()),web.bottomAnchor().constraintEqualToAnchor_(anchor.bottomAnchor())]; }
    cls("NSLayoutConstraint").activateConstraints_(constraints);parent.bringSubviewToFront_(web);parent.layoutIfNeeded();return constraints;
  }
  function detach(entry) {try{cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints);entry.web.stopLoading();entry.web.removeFromSuperview();}catch(_){} }
  function closeMenu(){if(menu){detach(menu);menu=null;menuCommand="";}}
  function clear(){closeMenu();for(const entry of entries.values())detach(entry);entries.clear();}
  function openMenu(window) {
    closeMenu();const web=createWeb(BVL_MENU_HTML);if(!web){issue("翻译控件不可用，保持原生入口");return;}
    menu={web,constraints:attach(web,window,"fill"),window};
  }
  function dispatchOriginal(source) {
    if(!source||!source.window()){issue("原生显示歌词按钮已离开页面，保留原入口");return;}
    let activated=false;
    try{activated=!!source.accessibilityActivate();}catch(_){}
    if(!activated&&source.respondsToSelector_("sendActionsForControlEvents:")){
      const events=Number(source.allControlEvents());source.sendActionsForControlEvents_(events&8192?8192:64);activated=true;
    }
    if(activated){lastIssue="";log("原生歌词控件","已触发原生显示歌词动作");}
    else issue("原生控件没有可调用的激活动作，未打开替代页面");
  }
  function message(web){const text=str(web.title());if(!text.startsWith("bvl="))return null;const fields=Object.fromEntries(text.split("&").map(item=>{const i=item.indexOf("=");return[item.slice(0,i),decodeURIComponent(item.slice(i+1))]}));return {text,...fields};}
  function discover() {
    const cards=roots(cardNames),pages=roots(pageNames);
    for(const card of cards) {
      if(card.bounds()[2]<200||entries.has(card.hash()))continue;
      // A nested content view is not a host when its outer native CardView exists.
      if(cards.some(other=>other.hash()!==card.hash()&&card.isDescendantOfView_(other)))continue;
      const original=nativeControls(card,showPattern)[0];if(!original){issue("原歌词卡片内未找到显示歌词控件，保持原界面");continue;}
      const web=createWeb(nativeToolbarHTML(false));if(!web)continue;
      entries.set(card.hash(),{web,parent:card,source:original,kind:"card",command:"",constraints:attach(web,card,"card")});
      log("原生歌词控件","已在原歌词卡片添加图标，使用原生全屏动作");
    }
    for(const page of pages){
      if([...entries.values()].some(e=>e.kind==="translation"&&e.root&&e.root.hash()===page.hash()&&e.anchor.window()))continue;
      for(const original of nativeControls(page,translatePattern)) {
      if(entries.has(original.hash()))continue;
      const web=createWeb(nativeToolbarHTML(true));if(!web)continue;
      const parent=original.superview();if(!parent)continue;
      entries.set(original.hash(),{web,parent,root:page,anchor:original,source:null,kind:"translation",command:"",constraints:attach(web,parent,"fill",original)});
      log("原生歌词控件","已接入原歌词页翻译控件");
    }}
  }
  function poll() {
    if(!active||!pref("fullscreenEntry")){clear();return;}
    if(typeof views!=="function")return;
    try{
      const application=cls("UIApplication").sharedApplication();if(Number(application.applicationState())!==0)return;
      for(const[key,entry]of entries)if(!entry.parent.window()||(entry.source&&!entry.source.window())||(entry.anchor&&!entry.anchor.window())){detach(entry);entries.delete(key);}
      if(ticks++%4===0)discover();
      for(const entry of entries.values()) {
        const current=entry.web.superview();
        if(!current||current.hash()!==entry.parent.hash()){cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints);entry.constraints=attach(entry.web,entry.parent,entry.kind==="card"?"card":"fill",entry.anchor);}
        if(entry.web.isLoading())continue;
        if(entry.kind==="translation")entry.web.evaluateJavaScript_completionHandler_("setTarget("+JSON.stringify(effectiveTranslate()==="关闭"?"翻译":effectiveTranslate())+")",null);
        const cmd=message(entry.web);if(!cmd||cmd.text===entry.command)continue;entry.command=cmd.text;
        if(cmd.bvl==="expand"){closeMenu();dispatchOriginal(entry.source);}
        if(cmd.bvl==="menu")openMenu(entry.parent.window());
      }
      if(menu&&!menu.web.isLoading()) {
        const inset=menu.window.safeAreaInsets();menu.web.evaluateJavaScript_completionHandler_("setBottom("+(Array.isArray(inset)?inset[2]:28)+")",null);
        const cmd=message(menu.web);
        if(cmd&&cmd.text!==menuCommand){menuCommand=cmd.text;if(cmd.bvl==="cancel")closeMenu();else if(cmd.bvl==="target"&&BVL_LANGUAGE_CHOICES.some(c=>c[0]===cmd.value)){
          readerTargetOverride=cmd.value;nativeLanguageOverride=cmd.value==="简体中文"?"简体":cmd.value==="繁體中文"?"繁体":"";nativeTranslationActive=true;
          refreshCurrentLyrics();closeMenu();log("原生歌词控件","翻译目标",cmd.value);
        }}
      }
    }catch(e){issue(str(e));}
  }
  if(typeof views==="function")removeLegacyViews();
  every(0.5,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
