// Offline HTML reader: all text comes from this plugin's existing lyric rows.
// Buttons communicate through local URL fragments; no external page or script.
const BVL_READER_HTML = `<!doctype html><html lang="zh"><head><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1"><style>
*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;font:16px -apple-system,BlinkMacSystemFont,sans-serif;background:transparent;color:#fff}button,select{font:inherit;color:inherit;border:0;border-radius:18px;background:#ffffff24;padding:8px 12px}#compact{width:100%;height:100%;background:#222e;border:1px solid #ffffff40;font-size:14px}#page{display:none;background:#121820;position:fixed;inset:0;padding-top:var(--top,60px);padding-bottom:var(--bottom,24px)}header{padding:12px 20px}h1{margin:14px 0 4px;font-size:21px}#artist{color:#adb9c7;margin:0 0 12px}.tools{display:flex;gap:8px;align-items:center;justify-content:space-between}select{max-width:62%;font-size:14px}#rows{height:calc(100% - 185px);padding:16px 24px 45vh;overflow:auto;scroll-behavior:smooth}article{padding:14px 0;opacity:.4;transition:opacity .2s}article.current{opacity:1}article .a{font-size:25px;font-weight:650;line-height:1.45}article .r,article .b{font-size:17px;line-height:1.6;margin-top:6px;color:#d1d9e2}#empty{color:#aeb9c6;padding:40px 0;font-size:17px}.untimed article{opacity:1}.full #compact{display:none}.full #page{display:block}
</style></head><body><button id="compact" aria-label="打开全屏歌词">歌词 ↗</button><main id="page"><header><div class="tools"><select id="target" aria-label="翻译或简繁转换目标"><option value="关闭">原文</option><option value="简体中文">简体中文</option><option value="繁體中文">繁體中文</option><option value="English">English</option><option value="日本語">日本語</option><option value="한국어">한국어</option></select><button id="close">收起 ↙</button></div><select id="sound" aria-label="发音类型"><option value="自动识别">发音：自动</option><option value="总按粤语">发音：粤拼</option><option value="总按闽南语">发音：台罗</option><option value="关闭">发音：关闭</option></select><small id="source"></small><h1 id="title"></h1><p id="artist"></p></header><section id="rows"></section></main><script>
const $=id=>document.getElementById(id);let data={rows:[]},current=-1,lastTouch=0;
const command=(action,value='')=>{location.hash='bvl='+action+'&value='+encodeURIComponent(value)+'&n='+Date.now()};
$('compact').onclick=()=>command('open');$('close').onclick=()=>command('close');$('target').onchange=()=>command('target',$('target').value);
$('sound').onchange=()=>command('sound',$('sound').value);
$('rows').addEventListener('touchstart',()=>lastTouch=Date.now(),{passive:true});
window.reader={mode(full,label,top,bottom){document.body.classList.toggle('full',full);$('compact').textContent=label;document.documentElement.style.setProperty('--top',top+'px');document.documentElement.style.setProperty('--bottom',bottom+'px')},update(next){data=next;current=-1;document.body.classList.toggle('untimed',data.timed===false);$('title').textContent=data.title||'歌词';$('artist').textContent=data.artist||'';$('target').value=data.target||'关闭';$('sound').value=data.sound||'自动识别';$('source').textContent=data.source||'';$('rows').replaceChildren();if(!data.rows.length){const empty=document.createElement('div');empty.id='empty';empty.textContent='暂时没有可用的同步歌词';$('rows').append(empty);return}for(const row of data.rows){const article=document.createElement('article');for(const key of ['a','r','b'])if(row[key]&&(key!=='b'||row[key]!==row.a)){const line=document.createElement('div');line.className=key;line.textContent=row[key];article.append(line)}$('rows').append(article)}},progress(position){if(data.timed===false)return;let index=-1;data.rows.forEach((row,i)=>{if(row.t<=position)index=i});if(index===current)return;current=index;Array.from($('rows').children).forEach((el,i)=>el.classList.toggle('current',i===index));if(index>=0&&Date.now()-lastTouch>5000&&document.body.classList.contains('full'))$('rows').children[index]?.scrollIntoView({block:'center',behavior:'smooth'})}};
</script></body></html>`;
function installLyricsReader() {
  let reader = null, full = false, signature = "", command = "", modeKey = "", lastIssue = "", triedFramework = false;
  const issue = text => { if (text !== lastIssue) { log("歌词阅读页", text); lastIssue = text; } };
  function destroy() {
    try { if (reader) { reader.stopLoading(); reader.removeFromSuperview(); } } catch (_) {}
    reader = null; full = false; signature = modeKey = command = "";
  }
  const run = code => reader.evaluateJavaScript_completionHandler_(code, null);
  function poll() {
    if (!active || !pref("fullscreenEntry")) { destroy(); return; }
    if (typeof views !== "function" || !base) return;
    try {
      const app = cls("UIApplication"); if (!app) return;
      const application = app.sharedApplication();
      if (Number(application.applicationState()) !== 0) return;
      const windows = application.windows() || [];
      const window = windows.find(w => !w.isHidden() && Number(w.windowLevel()) === 0 && w.isKeyWindow()) || windows.find(w => !w.isHidden() && Number(w.windowLevel()) === 0);
      if (!window) return;
      if (!reader) {
        let web = cls("WKWebView");
        if (!web && !triedFramework) {
          triedFramework = true;
          const bundle = cls("NSBundle").bundleWithPath_("/System/Library/Frameworks/WebKit.framework");
          if (bundle) bundle.load(); web = cls("WKWebView");
        }
        if (!web) { issue("系统 WebKit 不可用，保留系统播放卡片显示"); return; }
        const configuration = cls("WKWebViewConfiguration").alloc().init();
        reader = web.alloc().initWithFrame_configuration_([0, 0, 86, 38], configuration);
        reader.setOpaque_(false); reader.setBackgroundColor_(cls("UIColor").clearColor());
        reader.scrollView().setBackgroundColor_(cls("UIColor").clearColor());
        reader.setAccessibilityLabel_("Spotify 歌词增强阅读页");
        reader.loadHTMLString_baseURL_(BVL_READER_HTML, null);
        dbg("歌词阅读页", "已创建离线阅读界面");
      }
      const url = reader.URL(), fragment = url ? str(url.fragment()) : "";
      if (fragment && fragment !== command && fragment.startsWith("bvl=")) {
        command = fragment;
        const fields = Object.fromEntries(fragment.split("&").map(item => { const i = item.indexOf("="); return [item.slice(0, i), decodeURIComponent(item.slice(i + 1))]; }));
        if (fields.bvl === "open") full = true;
        if (fields.bvl === "close") full = false;
        if (fields.bvl === "target" && ["关闭", "简体中文", "繁體中文", "English", "日本語", "한국어"].includes(fields.value)) {
          readerTargetOverride = fields.value;
          nativeLanguageOverride = fields.value === "简体中文" ? "简体" : fields.value === "繁體中文" ? "繁体" : "";
          refreshCurrentLyrics(); signature = "";
        }
      }
      if (fragment && fragment === command) {
        const selected = fragment.match(/^bvl=sound&value=([^&]*)/);
        if (selected) {
          const value = decodeURIComponent(selected[1]);
          if (["自动识别", "总按粤语", "总按闽南语", "关闭"].includes(value) && value !== effectiveSound()) { readerSoundOverride = value; refreshCurrentLyrics(); signature = ""; }
        }
      }
      const bounds = window.bounds(), inset = window.safeAreaInsets();
      const width = bounds[2], height = bounds[3], top = Array.isArray(inset) ? inset[0] : 60, bottom = Array.isArray(inset) ? inset[2] : 30;
      let anchor = null;
      if (!full) for (const name of ["_TtC22Lyrics_CardElementImpl15CardContentView", "_TtC22Lyrics_CardElementImpl8CardView"]) {
        anchor = (views(name) || []).find(v => v.window() && v.bounds()[2] >= 340); if (anchor) break;
      }
      const parent = full || !anchor ? window : anchor;
      const frame = full ? [0, 0, width, height] : anchor ? [anchor.bounds()[2] - 146, 10, 76, 36] : [width - 102, height - bottom - 140, 86, 38];
      const oldParent = reader.superview();
      if (!oldParent || oldParent.hash() !== parent.hash()) parent.addSubview_(reader);
      reader.setFrame_(frame); parent.bringSubviewToFront_(reader);
      if (reader.isLoading()) return;
      const nextMode = [full, !!anchor, top, bottom].join("|");
      if (nextMode !== modeKey) { run("reader.mode(" + JSON.stringify(full) + "," + JSON.stringify(anchor ? "全屏 ↗" : "歌词 ↗") + "," + top + "," + bottom + ")"); modeKey = nextMode; }
      const fallbackTarget = nativeChineseTarget(), sound = effectiveSound();
      const fallbackRows = nativeFallbackRows.map(row => ({ ...row, a: script(row.a, fallbackTarget || "原样"), r: sound === "总按粤语" ? cantonese(row.a) : sound === "总按闽南语" ? hokkien(row.a) : "" }));
      const data = { source: lines.length ? "同步歌词" : fallbackRows.length ? "原生可见歌词 · 未同步兜底" : "暂无可用歌词", timed: lines.length > 0, sound, title: str(base[K.title]), artist: str(base[K.artist]), target: effectiveTranslate(), rows: lines.length ? lines : fallbackRows };
      const next = JSON.stringify(data).replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
      if (next !== signature) { run("reader.update(" + next + ")"); signature = next; }
      run("reader.progress(" + position() + ")");
    } catch (e) { issue(str(e)); }
  }
  every(0.5, poll);
  onPrefs(poll);
  onSwitch(on => { if (!on) destroy(); else poll(); });
  poll();
}
