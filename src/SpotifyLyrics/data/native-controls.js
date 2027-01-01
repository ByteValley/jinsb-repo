// Controls only. Fullscreen dispatches the EXISTING native "Show lyrics"
// control; this file never creates or renders a replacement lyrics page.
const BVL_EXPAND_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg>';
function nativeToolbarHTML() {
  return '<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>html,body{margin:0;height:100%;background:transparent}button{width:44px;height:44px;padding:12px;border:0;background:transparent;color:white}svg{width:20px;height:20px}</style></head><body><button aria-label="打开原生全屏歌词" onclick="document.title=\'bvl=expand&n=\'+Date.now()">'+BVL_EXPAND_ICON+'</button><script>document.title="BVL_READY"</script></body></html>';
}
function installNativeLyricsToolbar() {
  const entries = new Map(); let attemptedFramework = false, lastIssue = "", ticks = 0;
  const cardNames = ["_TtC22Lyrics_CardElementImpl8CardView", "Lyrics_CardElementImpl.CardView", "_TtC22Lyrics_CardElementImpl15CardContentView", "Lyrics_CardElementImpl.CardContentView"];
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
    const config=cls("WKWebViewConfiguration").alloc().init(), web=webClass.alloc().initWithFrame_configuration_([0,0,44,44],config);
    web.setAccessibilityIdentifier_("com.bytevalley.lyrics.native-controls");
    web.setOpaque_(false);web.setBackgroundColor_(cls("UIColor").clearColor());
    const scroll=web.scrollView();scroll.setBackgroundColor_(cls("UIColor").clearColor());scroll.setScrollEnabled_(false);scroll.setContentInsetAdjustmentBehavior_(2);
    web.loadHTMLString_baseURL_(html,null);return web;
  }
  function attach(web,parent,original) {
    parent.addSubview_(web);web.setTranslatesAutoresizingMaskIntoConstraints_(false);
    // The original translation control is the anchor, never the card/header edge.
    const constraints=[web.trailingAnchor().constraintEqualToAnchor_constant_(original.leadingAnchor(),-8),web.centerYAnchor().constraintEqualToAnchor_(original.centerYAnchor()),web.widthAnchor().constraintEqualToConstant_(44),web.heightAnchor().constraintEqualToConstant_(44)];
    cls("NSLayoutConstraint").activateConstraints_(constraints);parent.bringSubviewToFront_(web);parent.layoutIfNeeded();return constraints;
  }
  function detach(entry) {try{cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints);entry.web.stopLoading();entry.web.removeFromSuperview();}catch(_){} }
  function clear(){for(const entry of entries.values())detach(entry);entries.clear();}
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
    const cards=roots(cardNames);
    for(const card of cards) {
      if(card.bounds()[2]<200||entries.has(card.hash()))continue;
      if(cards.some(other=>other.hash()!==card.hash()&&card.isDescendantOfView_(other)))continue;
      const source=nativeControls(card,showPattern)[0],anchor=nativeControls(card,translatePattern)[0];
      if(!source||!anchor){issue("原歌词卡片缺少显示歌词或翻译按钮，保留原界面");continue;}
      const web=createWeb(nativeToolbarHTML());if(!web)continue;
      entries.set(card.hash(),{web,parent:card,source,anchor,command:"",constraints:attach(web,card,anchor)});
      log("原生歌词控件","展开图标已锚定原翻译按钮，翻译按钮保持原样");
    }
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
        if(!current||current.hash()!==entry.parent.hash()){cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints);entry.constraints=attach(entry.web,entry.parent,entry.anchor);}
        if(entry.web.isLoading())continue;
        const cmd=message(entry.web);if(!cmd||cmd.text===entry.command)continue;entry.command=cmd.text;
        if(cmd.bvl==="expand")dispatchOriginal(entry.source);
      }
    }catch(e){issue(str(e));}
  }
  if(typeof views==="function")removeLegacyViews();
  every(0.5,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
