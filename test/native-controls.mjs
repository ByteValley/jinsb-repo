import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-controls.js',import.meta.url),'utf8');
const timers=[],switches=[],webs=[],layouts=[];let navigations=0,eventCalls=[],refreshes=0,cardLive=true,activate=true;
const anchor=(owner,axis)=>({constraintEqualToAnchor_:other=>({owner,axis,other}),constraintEqualToAnchor_constant_:(other,constant)=>({owner,axis,other,constant}),constraintEqualToConstant_:constant=>({owner,axis,constant})});
function anchored(view){for(const axis of ['leading','trailing','top','bottom','width','height'])view[axis+'Anchor']=()=>anchor(view,axis);view.addSubview_=web=>{web.parent=view};view.bringSubviewToFront_=()=>{};view.layoutIfNeeded=()=>{};return view}
const window=anchored({hash:()=>1,safeAreaInsets:()=>[59,0,34,0]});
const card=anchored({hash:()=>2,window:()=>cardLive?window:null,bounds:()=>[0,0,380,400],isDescendantOfView_:()=>false});
const original={hash:()=>3,window:()=>cardLive?window:null,respondsToSelector_:s=>['currentTitle','sendActionsForControlEvents:'].includes(s),currentTitle:()=> '显示歌词',accessibilityLabel:()=> '显示歌词',isDescendantOfView_:root=>root===card,accessibilityActivate(){if(activate){navigations++;return true}return false},allControlEvents:()=>8192,sendActionsForControlEvents_(event){eventCalls.push(event)}};
function createWeb(){const web=anchored({setAccessibilityIdentifier_(id){this.identifier=id},parent:null,caption:'BVL_READY',setOpaque_(){},setBackgroundColor_(){},scrollView:()=>({setBackgroundColor_(){},setScrollEnabled_(){},setContentInsetAdjustmentBehavior_(){}}),loadHTMLString_baseURL_(html,base){this.html=html;assert.equal(base,null);new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]);assert.ok(!html.includes('reader.update'));assert.ok(!html.includes('id="rows"'));},setTranslatesAutoresizingMaskIntoConstraints_(value){assert.equal(value,false)},superview(){return this.parent},isLoading:()=>false,title(){return this.caption},evaluateJavaScript_completionHandler_(){},stopLoading(){this.stopped=true},removeFromSuperview(){this.removed=true;this.parent=null}});webs.push(web);return web}
const legacy={accessibilityIdentifier:()=>'',accessibilityLabel:()=> '全屏歌词',title:()=> 'bvl=open&n=1',stopLoading(){this.stopped=true},removeFromSuperview(){this.removed=true}};
const nativeWeb={accessibilityIdentifier:()=> 'spotify.help',accessibilityLabel:()=> 'Help',title:()=> 'Support',stopLoading(){this.stopped=true},removeFromSuperview(){this.removed=true}};
const C={UIApplication:{sharedApplication:()=>({applicationState:()=>0})},WKWebView:{alloc:()=>({initWithFrame_configuration_:()=>createWeb()})},WKWebViewConfiguration:{alloc:()=>({init:()=>({})})},UIColor:{clearColor:()=>({})},NSLayoutConstraint:{activateConstraints_:c=>layouts.push(c),deactivateConstraints_(){}},UIControl:{}};
const sandbox={cls:n=>C[n]||null,views:n=>n.includes('8CardView')?[card]:n==='UIControl'?[original]:n==='WKWebView'?[legacy,nativeWeb]:[],active:true,pref:()=>true,str:String,log(){},every:(s,f)=>timers.push(f),onPrefs(){},onSwitch:f=>switches.push(f),effectiveTranslate:()=>sandbox.readerTargetOverride||'简体中文',readerTargetOverride:'',nativeLanguageOverride:'',nativeTranslationActive:false,refreshCurrentLyrics:()=>refreshes++};
vm.createContext(sandbox);vm.runInContext(code+'\ninstallNativeLyricsToolbar();',sandbox);
assert.ok(legacy.removed&&legacy.stopped);assert.ok(!nativeWeb.removed);
assert.equal(webs.length,1);const toolbar=webs[0];assert.equal(toolbar.parent,card);assert.ok(toolbar.html.includes('打开原生全屏歌词'));assert.ok(layouts[0].some(c=>c.axis==='trailing'&&c.constant===-14));
toolbar.caption='bvl=expand&n=1';timers[0]();assert.equal(navigations,1);assert.equal(webs.length,1);assert.equal(eventCalls.length,0); // native route only, no replacement page
activate=false;toolbar.caption='bvl=expand&n=2';timers[0]();assert.deepEqual(eventCalls,[8192]);
toolbar.caption='bvl=menu&n=3';timers[0]();assert.equal(webs.length,2);let menu=webs[1];assert.equal(menu.parent,window);assert.ok(!menu.html.includes('同步歌词'));
const choices=vm.runInContext('BVL_LANGUAGE_CHOICES',sandbox);assert.equal(choices.filter(c=>c[0]==='简体中文').length,1);assert.equal(choices.filter(c=>c[0]==='繁體中文').length,1);
menu.caption='bvl=target&value='+encodeURIComponent('关闭')+'&n=4';timers[0]();assert.equal(sandbox.readerTargetOverride,'关闭');assert.ok(menu.removed);assert.equal(refreshes,1);
toolbar.caption='bvl=menu&n=5';timers[0]();menu=webs[2];assert.ok(menu.html.includes('简体中文')&&menu.html.includes('繁體中文'));
menu.caption='bvl=target&value='+encodeURIComponent('繁體中文')+'&n=6';timers[0]();assert.equal(sandbox.nativeTranslationActive,true);assert.equal(sandbox.readerTargetOverride,'繁體中文');
cardLive=false;timers[0]();assert.ok(toolbar.removed);for(let i=0;i<5;i++)timers[0]();assert.equal(webs.length,3); // no card means no floating/header substitute
switches[0](false);
console.log('ok 卡片内图标、原生全屏动作、UIAction 回退、无替代歌词页、固定语言项与关闭后重开');
