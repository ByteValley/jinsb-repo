// Offline HTML reader: all text comes from this plugin's existing lyric rows.
// Buttons communicate through local URL fragments; no external page or script.
const BVL_READER_HTML = `<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;font:16px -apple-system,BlinkMacSystemFont,sans-serif;background:transparent;color:#fff}button,select{font:inherit;color:inherit;border:0;border-radius:18px;background:#ffffff24;padding:8px 12px}#compact{width:44px;height:44px;padding:0;display:flex;align-items:center;justify-content:center;background:#222e;border:1px solid #ffffff40;border-radius:22px}#page{display:none;background:#121820;position:fixed;inset:0;padding-top:var(--top,60px);padding-bottom:var(--bottom,24px)}header{padding:12px 20px}h1{margin:14px 0 4px;font-size:21px}#artist{color:#adb9c7;margin:0 0 12px}.tools{display:flex;gap:8px;align-items:center;justify-content:space-between}select{max-width:62%;font-size:14px}#rows{height:calc(100% - 185px);padding:16px 24px 45vh;overflow:auto;scroll-behavior:smooth}article{padding:14px 0;opacity:.4;transition:opacity .2s}article.current{opacity:1}article .a{font-size:25px;font-weight:650;line-height:1.45}article .r,article .b{font-size:17px;line-height:1.6;margin-top:6px;color:#d1d9e2}#empty{color:#aeb9c6;padding:40px 0;font-size:17px}.untimed article{opacity:1}.full #compact,.menu #compact{display:none}#languages{display:none;background:#18212b;border-radius:20px;height:100%;padding:16px}#languages h2{font-size:17px;margin:0 0 12px}#languageButtons{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-bottom:12px}#languageButtons button{font-size:15px}.menu #languages{display:block}.full #page{display:block}
</style></head><body><button id="compact" aria-label="打开全屏歌词"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 3H3v5M16 3h5v5M21 16v5h-5M8 21H3v-5"/></svg></button><section id="languages" aria-label="翻译歌词"><h2>翻译歌词</h2><div id="languageButtons"></div><button id="cancelLanguage">取消</button></section><main id="page"><header><div class="tools"><select id="target" aria-label="翻译或简繁转换目标"><option value="关闭">原文</option><option value="简体中文">简体中文</option><option value="繁體中文">繁體中文</option><option value="English">English</option><option value="日本語">日本語</option><option value="한국어">한국어</option></select><button id="close" aria-label="收起歌词"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div><select id="sound" aria-label="发音类型"><option value="自动识别">发音：自动</option><option value="总按粤语">发音：粤拼</option><option value="总按闽南语">发音：台罗</option><option value="关闭">发音：关闭</option></select><small id="source"></small><h1 id="title"></h1><p id="artist"></p></header><section id="rows"></section></main><script>
const $=id=>document.getElementById(id);let data={rows:[]},current=-1,lastTouch=0;
document.title='BVL_READY';const command=(action,value='')=>{document.title='bvl='+action+'&value='+encodeURIComponent(value)+'&n='+Date.now()};
$('compact').onclick=()=>command('open');$('close').onclick=()=>command('close');$('target').onchange=()=>command('target',$('target').value);
$('sound').onchange=()=>command('sound',$('sound').value);
const choices=[['关闭','原文 / 关闭翻译'],['简体中文','简体中文'],['繁體中文','繁體中文'],['English','English'],['日本語','日本語'],['한국어','한국어']];const used=new Set();for(const [value,label] of choices){if(used.has(value))continue;used.add(value);const b=document.createElement('button');b.textContent=label;b.dataset.value=value;b.onclick=()=>command('target',value);$('languageButtons').append(b)}$('cancelLanguage').onclick=()=>command('cancel');
$('rows').addEventListener('touchstart',()=>lastTouch=Date.now(),{passive:true});
window.reader={mode(mode,top,bottom){document.body.classList.toggle('full',mode==='full');document.body.classList.toggle('menu',mode==='menu');document.documentElement.style.setProperty('--top',top+'px');document.documentElement.style.setProperty('--bottom',bottom+'px')},update(next){data=next;current=-1;document.body.classList.toggle('untimed',data.timed===false);$('title').textContent=data.title||'歌词';$('artist').textContent=data.artist||'';$('target').value=data.target||'关闭';$('sound').value=data.sound||'自动识别';$('source').textContent=data.source||'';$('rows').replaceChildren();if(!data.rows.length){const empty=document.createElement('div');empty.id='empty';empty.textContent='暂时没有可用的同步歌词';$('rows').append(empty);return}for(const row of data.rows){const article=document.createElement('article');for(const key of ['a','r','b'])if(row[key]&&(key!=='b'||row[key]!==row.a)){const line=document.createElement('div');line.className=key;line.textContent=row[key];article.append(line)}$('rows').append(article)}},progress(position){if(data.timed===false)return;let index=-1;data.rows.forEach((row,i)=>{if(row.t<=position)index=i});if(index===current)return;current=index;Array.from($('rows').children).forEach((el,i)=>el.classList.toggle('current',i===index));if(index>=0&&Date.now()-lastTouch>5000&&document.body.classList.contains('full'))$('rows').children[index]?.scrollIntoView({block:'center',behavior:'smooth'})}};
</script></body></html>`;
function installLyricsReader() {
  let reader = null, mode = "compact", signature = "", command = "", modeKey = "", lastIssue = "", triedFramework = false;
  let compactHost = null, compactKind = "", fullscreenWindow = null, layoutKey = "", constraints = [];
  const issue = text => { if (text !== lastIssue) { log("歌词阅读页", text); lastIssue = text; } };
  const run = code => reader.evaluateJavaScript_completionHandler_(code, null);
  function unpin() {
    if (constraints.length) cls("NSLayoutConstraint").deactivateConstraints_(constraints);
    constraints = []; layoutKey = "";
  }
  function destroy() {
    try { unpin(); if (reader) { reader.stopLoading(); reader.removeFromSuperview(); } } catch (_) {}
    reader = null; mode = "compact"; signature = modeKey = command = ""; compactHost = fullscreenWindow = null;
    lyricReaderBridge.ready = false;
  }
  function topController(window) {
    let controller = window.rootViewController();
    for (let i = 0; controller && i < 12; i++) {
      const presented = controller.presentedViewController();
      if (presented && !presented.isBeingDismissed()) { controller = presented; continue; }
      if (controller.respondsToSelector_("visibleViewController")) { const child = controller.visibleViewController(); if (child) { controller = child; continue; } }
      if (controller.respondsToSelector_("selectedViewController")) { const child = controller.selectedViewController(); if (child) { controller = child; continue; } }
      break;
    }
    return controller;
  }
  function findHost(window) {
    for (const name of ["_TtC22Lyrics_CardElementImpl15CardContentView", "_TtC22Lyrics_CardElementImpl8CardView"]) {
      for (const view of views(name) || []) {
        if (!view.window() || view.isHidden() || Number(view.alpha()) < 0.1 || view.bounds()[2] < 200) continue;
        const rect = view.convertRect_toView_([8, 8, 24, 24], window), bounds = window.bounds();
        if (rect[0] < 0 || rect[1] < 0 || rect[0] >= bounds[2] || rect[1] >= bounds[3]) continue;
        const hit = window.hitTest_withEvent_([rect[0] + 8, rect[1] + 8], null);
        if (hit && (hit.hash() === view.hash() || hit.isDescendantOfView_(view))) return { view, kind: "card" };
      }
    }
    const controller = topController(window);
    if (controller && /NowPlaying|NPV|Lyrics/i.test(str(controller))) return { view: controller.view(), kind: "header" };
    return null;
  }
  function pin(parent, kind) {
    const key = parent.hash() + "|" + kind;
    const currentParent = reader.superview();
    if (key === layoutKey && currentParent && currentParent.hash() === parent.hash()) return;
    unpin();
    const previous = reader.superview();
    if (!previous || previous.hash() !== parent.hash()) parent.addSubview_(reader);
    reader.setTranslatesAutoresizingMaskIntoConstraints_(false);
    if (kind === "full") constraints = [reader.leadingAnchor().constraintEqualToAnchor_(parent.leadingAnchor()), reader.trailingAnchor().constraintEqualToAnchor_(parent.trailingAnchor()), reader.topAnchor().constraintEqualToAnchor_(parent.topAnchor()), reader.bottomAnchor().constraintEqualToAnchor_(parent.bottomAnchor())];
    else if (kind === "menu") {
      const safe = parent.safeAreaLayoutGuide();
      constraints = [reader.leadingAnchor().constraintEqualToAnchor_constant_(safe.leadingAnchor(), 16), reader.trailingAnchor().constraintEqualToAnchor_constant_(safe.trailingAnchor(), -16), reader.bottomAnchor().constraintEqualToAnchor_constant_(safe.bottomAnchor(), -12), reader.heightAnchor().constraintEqualToConstant_(340)];
    } else {
      const anchor = kind === "header" ? parent.safeAreaLayoutGuide() : parent;
      constraints = [reader.trailingAnchor().constraintEqualToAnchor_constant_(anchor.trailingAnchor(), -62), reader.topAnchor().constraintEqualToAnchor_constant_(anchor.topAnchor(), 4), reader.widthAnchor().constraintEqualToConstant_(44), reader.heightAnchor().constraintEqualToConstant_(44)];
    }
    cls("NSLayoutConstraint").activateConstraints_(constraints);
    parent.bringSubviewToFront_(reader); parent.layoutIfNeeded();
    layoutKey = key;
  }
  function poll() {
    if (!active || !pref("fullscreenEntry")) { destroy(); return; }
    if (typeof views !== "function" || !base) return;
    try {
      const app = cls("UIApplication"); if (!app) return;
      const application = app.sharedApplication(); if (Number(application.applicationState()) !== 0) return;
      const windows = application.windows() || [];
      const window = fullscreenWindow && mode !== "compact" ? fullscreenWindow : windows.find(w => !w.isHidden() && Number(w.windowLevel()) === 0 && w.isKeyWindow()) || windows.find(w => !w.isHidden() && Number(w.windowLevel()) === 0);
      if (!window) return;
      if (compactHost && !compactHost.window()) { compactHost = null; compactKind = ""; }
      if (!compactHost) { const host = findHost(window); if (host) { compactHost = host.view; compactKind = host.kind; } }
      if (!reader) {
        if (!compactHost) return;
        let web = cls("WKWebView");
        if (!web && !triedFramework) { triedFramework = true; const bundle = cls("NSBundle").bundleWithPath_("/System/Library/Frameworks/WebKit.framework"); if (bundle) bundle.load(); web = cls("WKWebView"); }
        if (!web) { issue("系统 WebKit 不可用，保持原生入口"); return; }
        const configuration = cls("WKWebViewConfiguration").alloc().init();
        reader = web.alloc().initWithFrame_configuration_([0, 0, 44, 44], configuration);
        reader.setOpaque_(false); reader.setBackgroundColor_(cls("UIColor").clearColor()); reader.scrollView().setBackgroundColor_(cls("UIColor").clearColor());
        reader.setAccessibilityLabel_("全屏歌词"); reader.loadHTMLString_baseURL_(BVL_READER_HTML, null);
        dbg("歌词阅读页", "已创建离线阅读界面 0.0.4");
      }
      if (lyricReaderBridge.request) { mode = lyricReaderBridge.request; lyricReaderBridge.request = ""; fullscreenWindow = window; }
      const message = str(reader.title());
      if (message && message !== command && message.startsWith("bvl=")) {
        command = message;
        const fields = Object.fromEntries(message.split("&").map(item => { const i = item.indexOf("="); return [item.slice(0, i), decodeURIComponent(item.slice(i + 1))]; }));
        dbg("歌词阅读页命令", fields.bvl);
        if (fields.bvl === "open") { mode = "full"; fullscreenWindow = window; }
        if (fields.bvl === "close" || fields.bvl === "cancel") mode = "compact";
        if (fields.bvl === "target" && ["关闭", "简体中文", "繁體中文", "English", "日本語", "한국어"].includes(fields.value)) {
          readerTargetOverride = fields.value; nativeLanguageOverride = fields.value === "简体中文" ? "简体" : fields.value === "繁體中文" ? "繁体" : "";
          refreshCurrentLyrics(); signature = "";
          if (mode === "menu") mode = "compact";
        }
        if (fields.bvl === "sound" && ["自动识别", "总按粤语", "总按闽南语", "关闭"].includes(fields.value)) { readerSoundOverride = fields.value; refreshCurrentLyrics(); signature = ""; }
      }
      const inset = window.safeAreaInsets(), top = Array.isArray(inset) ? inset[0] : 60, bottom = Array.isArray(inset) ? inset[2] : 30;
      if (mode === "compact") { if (!compactHost) { reader.setHidden_(true); return; } reader.setHidden_(false); pin(compactHost, compactKind); fullscreenWindow = null; }
      else { reader.setHidden_(false); pin(fullscreenWindow || window, mode === "full" ? "full" : "menu"); }
      if (reader.isLoading()) return;
      lyricReaderBridge.ready = true;
      const nextMode = [mode, top, bottom].join("|");
      if (nextMode !== modeKey) { reader.scrollView().setScrollEnabled_(mode === "full"); run("reader.mode(" + JSON.stringify(mode) + "," + top + "," + bottom + ")"); modeKey = nextMode; }
      const target = nativeChineseTarget(), sound = effectiveSound();
      const fallbackRows = nativeFallbackRows.map(row => ({ ...row, a: script(row.a, target || "原样"), r: sound === "总按粤语" ? cantonese(row.a) : sound === "总按闽南语" ? hokkien(row.a) : "" }));
      const rows = lines.length ? lines : fallbackRows;
      const data = { source: lines.length ? "同步歌词" : rows.length ? "原生可见歌词 · 未同步兜底" : "暂无可用歌词", timed: lines.length > 0, sound, title: str(base[K.title]), artist: str(base[K.artist]), target: effectiveTranslate(), rows };
      const next = JSON.stringify(data).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
      if (next !== signature) { run("reader.update(" + next + ")"); signature = next; }
      run("reader.progress(" + position() + ")");
    } catch (e) { issue(str(e)); }
  }
  every(0.5, poll); onPrefs(poll); onSwitch(on => { if (!on) destroy(); else poll(); }); poll();
}
