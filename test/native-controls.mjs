import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import{uiKit}from'./uikit-mock.mjs';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-controls.js',import.meta.url),'utf8');
assert.ok(!code.includes('loadHTMLString'));assert.ok(!code.includes('BVLNativeLyricsControls'));
const s=uiKit(),card=s.view(),show=s.view('UIControl','顯示歌詞');s.window.addSubview_(card);card.addSubview_(show);s.aliases.set('Lyrics_CardElementImpl.CardView',[card]);
let refreshes=0;Object.assign(s.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics:()=>refreshes++});
vm.createContext(s.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',s.sandbox);
const live=label=>s.all.find(v=>v.window()&&v.label===label);
let translate=live('翻译歌词'),expand=live('打开原生全屏歌词');assert.ok(translate&&expand);assert.equal(translate.parent,card);assert.equal(expand.parent,card);
assert.equal(s.press(expand),0);assert.equal(show.activated,1); // original sender route, no new controller
assert.equal(translate.showsMenuAsPrimaryAction(),true);
const choice=value=>translate.menu().children.find(c=>c.propertyList().language===value);
assert.deepEqual(Array.from(translate.menu().children,c=>c.title),['关闭翻译','简体中文','繁體中文']);
assert.equal(s.press(choice('关闭')),0);assert.equal(s.sandbox.readerTargetOverride,'关闭');assert.equal(refreshes,1);
assert.ok(choice('简体中文'));s.press(choice('繁體中文'));assert.equal(s.sandbox.readerTargetOverride,'繁體中文');assert.equal(choice('繁體中文').state,1);
// UIKit may copy UICommand. Dispatch uses the owned property list, not the old object identity.
const copied={respondsToSelector_:()=>true,propertyList:()=>({owner:'com.bytevalley.lyrics.ui.',language:'简体中文'})};s.press(copied);assert.equal(s.sandbox.readerTargetOverride,'简体中文');
const app={};assert.equal(s.hooks.get('UIResponder:canPerformAction:withSender:')(app,()=>false,'becomeFirstResponder',copied),true);
const commandTarget=s.hooks.get('UIResponder:targetForAction:withSender:')(app,()=>null,'accessibilityActivate',copied);assert.ok(commandTarget);assert.equal(commandTarget.window(),null);assert.equal(s.hooks.get('UIButton:accessibilityActivate')(commandTarget,()=>false),true);
assert.equal(s.hooks.get('UIResponder:canPerformAction:withSender:')(app,()=>false,'becomeFirstResponder',null),false);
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

// Retain the actual Spotify UIButton appearance, original menu, visibility and actions on removal.
const r=uiKit(),rc=r.view(),rh=r.view(),rs=r.view('UIControl','显示歌词'),rt=r.view('UIControl','翻译');r.window.addSubview_(rc);rc.addSubview_(rh);rc.addSubview_(rs);rh.addSubview_(rt);rh.rect=[0,0,380,36];const previous={children:[]};rt.setMenu_(previous);rt.setShowsMenuAsPrimaryAction_(false);r.aliases.set('Lyrics_CardElementImpl.CardView',[rc]);r.aliases.set('Lyrics_CardElementImpl.CardHeaderView',[rh]);Object.assign(r.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(r.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',r.sandbox);
assert.equal(rt.alpha(),1);assert.equal(rt.isUserInteractionEnabled(),true);assert.equal(rt.value,'翻译');assert.equal(rt.showsMenuAsPrimaryAction(),true);assert.equal(rt.menu().children.length,3);assert.equal(r.all.filter(v=>v.window()&&v.label==='翻译歌词').length,0);r.timers[0]();assert.equal(rt.menu().children.length,3);r.sandbox.toggle(false);assert.equal(rt.menu(),previous);assert.equal(rt.showsMenuAsPrimaryAction(),false);assert.equal(rt.alpha(),1);
console.log('ok 原生 UIMenu 挂在原翻译按钮上，保持外观和可见性，停用恢复原菜单');

// Clean up only the old owned overlay and restore its hidden native sibling.
const o=uiKit(),oc=o.view(),native=o.view('UIControl','翻译'),old=o.view('UIControl');o.window.addSubview_(oc);oc.addSubview_(native);oc.addSubview_(old);native.setAlpha_(0);native.setUserInteractionEnabled_(false);old.setAccessibilityIdentifier_('com.bytevalley.lyrics.ui.翻译歌词');old.setAccessibilityLabel_('翻译歌词');Object.assign(o.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(o.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',o.sandbox);assert.equal(native.alpha(),1);assert.equal(native.isUserInteractionEnabled(),true);assert.ok(!old.window());
console.log('ok 升级清理旧自绘按钮后恢复被遮住的原翻译按钮');

// UIKit also dispatches a UIMenu command directly to a responder, without UIApplication.sendAction.
s.sandbox.active=true;const directCommand=choice('繁體中文'),directTarget=s.hooks.get('UIResponder:targetForAction:withSender:')({},()=>null,directCommand.action,directCommand);assert.ok(directTarget);const beforeDirect=refreshes;s.sandbox.active=true;s.hooks.get('UIButton:accessibilityActivate')(directTarget,()=>false);assert.equal(s.sandbox.readerTargetOverride,'繁體中文');assert.equal(refreshes,beforeDirect+1);let forwarded=0;s.hooks.get('UIButton:accessibilityActivate')(card,()=>++forwarded);assert.equal(forwarded,1);
console.log('ok 原生菜单直接执行 responder 动作也能切换目标，普通按钮继续原行为');

// Translation must remain available when the native fullscreen button is absent.
const m=uiKit(),mc=m.view(),mh=m.view(),mt=m.view('UIControl','翻译');m.window.addSubview_(mc);mc.addSubview_(mh);mh.addSubview_(mt);m.aliases.set('Lyrics_CardElementImpl.CardView',[mc]);m.aliases.set('Lyrics_CardElementImpl.CardHeaderView',[mh]);Object.assign(m.sandbox,{readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(m.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',m.sandbox);assert.equal(mt.menu().children.length,3);assert.ok(!m.all.some(v=>v.window()&&v.label==='打开原生全屏歌词'));
const w=uiKit(),wc=w.view('Lyrics_NPVElementsKitImpl.LyricsElementWrapperView');w.window.addSubview_(wc);Object.assign(w.sandbox,{lines:[{t:0,a:'synthetic'}],readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics(){}});vm.createContext(w.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsToolbar()',w.sandbox);assert.equal(w.all.filter(v=>v.window()&&v.label==='翻译歌词').length,1);w.timers[0]();assert.equal(w.all.filter(v=>v.window()&&v.label==='翻译歌词').length,1);
console.log('ok 无原生展开入口仍保留翻译，只有歌词包装容器时支持菜单且不重复');
