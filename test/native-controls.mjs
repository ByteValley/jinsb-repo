import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import{uiKit}from'./uikit-mock.mjs';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-controls.js',import.meta.url),'utf8');
assert.ok(!code.includes('loadHTMLString'));assert.ok(!code.includes('BVLNativeLyricsControls'));
const s=uiKit(),card=s.view(),show=s.view('UIControl','顯示歌詞');s.window.addSubview_(card);card.addSubview_(show);s.aliases.set('Lyrics_CardElementImpl.CardView',[card]);
let refreshes=0;Object.assign(s.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics:()=>refreshes++});
vm.createContext(s.sandbox);vm.runInContext(code+'\ninstallNativeLyricsToolbar()',s.sandbox);
const live=label=>s.all.find(v=>v.window()&&v.label===label);
let translate=live('翻译歌词'),expand=live('打开原生全屏歌词');assert.ok(translate&&expand);assert.equal(translate.parent,card);assert.equal(expand.parent,card);
assert.equal(s.press(expand),0);assert.equal(show.activated,1); // original sender route, no new controller
s.press(translate);assert.ok(live('简体中文')&&live('繁體中文'));assert.equal(s.all.filter(v=>v.window()&&v.label==='简体中文').length,1);
s.press(live('原文 / 关闭翻译'));assert.equal(s.sandbox.readerTargetOverride,'关闭');assert.equal(refreshes,1);assert.ok(!live('简体中文'));
s.press(translate);assert.ok(live('简体中文'));s.press(live('繁體中文'));assert.equal(s.sandbox.readerTargetOverride,'繁體中文');
const count=s.all.filter(v=>v.window()&&v.label==='翻译歌词').length;s.timers[0]();assert.equal(s.all.filter(v=>v.window()&&v.label==='翻译歌词').length,count);
s.sandbox.toggle(false);assert.ok(!live('翻译歌词'));assert.ok(show.window());
console.log('ok 纯 JS 原生目标动作、无翻译按钮卡片、原生全屏、菜单简繁唯一与关闭后重开、清理恢复');
