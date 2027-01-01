import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import{uiKit}from'./uikit-mock.mjs';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-controls.js',import.meta.url),'utf8');
assert.ok(!code.includes('loadHTMLString'));assert.ok(!code.includes('BVLNativeLyricsControls'));
const s=uiKit(),card=s.view(),show=s.view('UIControl','顯示歌詞');s.window.addSubview_(card);card.addSubview_(show);s.aliases.set('Lyrics_CardElementImpl.CardView',[card]);
let refreshes=0;Object.assign(s.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics:()=>refreshes++});
vm.createContext(s.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',s.sandbox);
const live=label=>s.all.find(v=>v.window()&&v.label===label);
let translate=live('翻译歌词'),expand=live('打开原生全屏歌词');assert.ok(translate&&expand);assert.equal(translate.parent,card);assert.equal(expand.parent,card);
assert.equal(s.press(expand),0);assert.equal(show.activated,1); // original sender route, no new controller
s.press(translate);assert.ok(live('简体中文')&&live('繁體中文'));assert.equal(s.all.filter(v=>v.window()&&v.label==='简体中文').length,1);
s.press(live('原文 / 关闭翻译'));assert.equal(s.sandbox.readerTargetOverride,'关闭');assert.equal(refreshes,1);assert.ok(!live('简体中文'));
s.press(translate);assert.ok(live('简体中文'));s.press(live('繁體中文'));assert.equal(s.sandbox.readerTargetOverride,'繁體中文');
const count=s.all.filter(v=>v.window()&&v.label==='翻译歌词').length;s.timers[0]();assert.equal(s.all.filter(v=>v.window()&&v.label==='翻译歌词').length,count);
// A dismissed page can retain its window. It must not retain another toolbar.
const page=s.view(),pageHeader=s.view();s.window.addSubview_(page);page.addSubview_(pageHeader);s.aliases.set('Lyrics_FullscreenElementPageImpl.FullscreenView',[page]);s.aliases.set('Lyrics_FullscreenElementPageImpl.HeaderView',[pageHeader]);s.timers[0]();
assert.ok(!expand.window());assert.equal(s.all.filter(v=>v.window()&&v.label==='翻译歌词').length,1);
page.hidden=true;s.timers[0]();assert.equal(s.all.filter(v=>v.window()&&v.label==='翻译歌词').length,1);assert.equal(s.all.filter(v=>v.window()&&v.label==='打开原生全屏歌词').length,1);
s.timers[0]();assert.equal(s.all.filter(v=>v.window()&&v.label==='翻译歌词').length,1);
s.sandbox.toggle(false);assert.ok(!live('翻译歌词'));assert.ok(show.window());
console.log('ok 纯 JS 原生目标动作、无翻译按钮卡片、原生全屏、菜单简繁唯一与关闭后重开、清理恢复');

// Header positioning belongs to the existing native card header, not the lyric text body.
const h=uiKit(),c=h.view(),hdr=h.view(),src=h.view('UIControl','显示歌词');h.window.addSubview_(c);c.addSubview_(hdr);c.addSubview_(src);hdr.rect=[0,0,380,36];h.aliases.set('Lyrics_CardElementImpl.CardView',[c]);h.aliases.set('Lyrics_CardElementImpl.CardHeaderView',[hdr]);Object.assign(h.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(h.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',h.sandbox);assert.ok(h.all.filter(v=>v.window()&&['翻译歌词','打开原生全屏歌词'].includes(v.label)).every(v=>v.parent===hdr));
console.log('ok 两个图标绑定原生卡片页头；缓存页面保留 window 时仍只保留当前一组');

// An accessible wrapper may have no action; find the actual native button via its label.
const n=uiKit(),wrap=n.view(),outer=n.view('UIControl','显示歌词'),inner=n.view('UIControl'),title=n.view('UILabel','显示歌词');n.window.addSubview_(wrap);wrap.addSubview_(outer);outer.addSubview_(inner);inner.addSubview_(title);n.aliases.set('Lyrics_CardElementImpl.CardView',[wrap]);Object.assign(n.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(n.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',n.sandbox);n.press(n.all.find(v=>v.window()&&v.label==='打开原生全屏歌词'));assert.equal(inner.activated,1);assert.ok(!outer.activated);
console.log('ok 展开使用标签对应的实际原生按钮，不误用可访问性外层控件');
