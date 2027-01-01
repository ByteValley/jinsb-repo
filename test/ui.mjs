import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/ui.js',import.meta.url),'utf8');
let value='測試',removed=false,refreshed=0;const timers=[],callbacks=[];
const card={window:()=>true,hash:()=>1,bounds:()=>[0,0,380,300],addSubview_(){}};
const control={index:-1,setAccessibilityLabel_(){},setSelectedSegmentIndex_(i){this.index=i},selectedSegmentIndex(){return this.index},setFrame_(){},removeFromSuperview(){removed=true}};
const label={hash:()=>2,window:()=>true,isDescendantOfView_:v=>v===card,text:()=>value,attributedText:()=>({mutableCopy:()=>({text:value,replaceCharactersInRange_withString_([start,length],text){this.text=this.text.slice(0,start)+text+this.text.slice(start+length)}})}),setAttributedText_(copy){value=copy.text},setText_(text){value=text}};
const sandbox={active:true,views:()=>[],pref:k=>(k==='fullscreenEntry'||k==='nativeAdapter')?true:k==='translate'?'简体中文':false,bvlViews:n=>n.includes('15CardContentView')?[card]:n==='UILabel'?[label]:[],cls:n=>n==='UISegmentedControl'?{alloc:()=>({initWithItems_:()=>control})}:null,every:(s,f)=>timers.push(f),onPrefs:f=>callbacks.push(f),onSwitch(){},str:String,dbg(){},lines:[{a:'alpha',b:'测试'},{a:'測試',b:''}],isChinese:s=>/[測試测试]/.test(s),norm:s=>s.toLowerCase(),script:(s,target)=>target==='简体'?s.replaceAll('測','测').replaceAll('試','试'):s.replaceAll('测','測').replaceAll('试','試'),refreshCurrentLyrics:()=>refreshed++};
vm.createContext(sandbox);vm.runInContext(code+'\ninstallNativeLyricControls();',sandbox);assert.equal(value,'测试');
vm.runInContext('readerTargetOverride="繁體中文";nativeLanguageOverride="繁体"',sandbox);timers[0]();assert.equal(value,'測試');
assert.equal(vm.runInContext('nativeLyricText("alpha","繁体")',sandbox),'alpha\n測試');
assert.equal(vm.runInContext('nativeLyricText("繁體中文","简体")',sandbox),'繁體中文');
assert.equal(vm.runInContext('nativeLyricText("翻譯","简体")',sandbox),'翻譯');
sandbox.active=false;timers[0]();assert.equal(value,'測試');
console.log('ok 原生文字转换保留属性、译文复用与关闭恢复，不增加原生页面控件');

assert.equal(vm.runInContext('nativeLyricText("測試原文","简体",true)',sandbox),"测试原文");
assert.equal(vm.runInContext('nativeLyricText("測試原文","简体",false)',sandbox),"測試原文");

// Fetched rows alone do not prove an enhanced body was mounted; retain native-text conversion fallback.
sandbox.active=true;const priorPref=sandbox.pref;sandbox.pref=k=>k==='nativePage'?true:priorPref(k);vm.runInContext('readerTargetOverride="简体中文";nativeLanguageOverride="简体"',sandbox);value='測試';timers[0]();assert.equal(value,'测试');console.log('ok 已获取歌词但正文覆盖层未挂上时仍转换原生歌词文字');
