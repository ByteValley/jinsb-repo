import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/reader.js',import.meta.url),'utf8');
let title='BVL_READY', parent=null, stopped=false,removed=false,refreshed=0,cardLive=true;
const calls=[],timers=[],switches=[],layouts=[],attachments=[];
const anchor=(owner,axis)=>({constraintEqualToAnchor_:other=>({owner,axis,other}),constraintEqualToAnchor_constant_:(other,constant)=>({owner,axis,other,constant}),constraintEqualToConstant_:constant=>({owner,axis,constant})});
function anchors(view){for(const axis of ['leading','trailing','top','bottom','width','height'])view[axis+'Anchor']=()=>anchor(view,axis);view.safeAreaLayoutGuide=()=>view;view.addSubview_=web=>{parent=view;attachments.push(view)};view.bringSubviewToFront_=()=>{};view.layoutIfNeeded=()=>{};return view}
const header=anchors({hash:()=>3,window:()=>window});
const controller={toString:()=> 'Lyrics.FullscreenViewController',view:()=>header,presentedViewController:()=>null,respondsToSelector_:()=>false};
const window=anchors({hash:()=>1,isHidden:()=>false,windowLevel:()=>0,isKeyWindow:()=>true,bounds:()=>[0,0,430,932],safeAreaInsets:()=>[59,0,34,0],rootViewController:()=>controller,hitTest_withEvent_:()=>({hash:()=>20,isDescendantOfView_:v=>v===card})});
const card=anchors({hash:()=>2,window:()=>cardLive?window:null,isHidden:()=>false,alpha:()=>1,bounds:()=>[0,0,380,300],convertRect_toView_:()=>[20,200,24,24]});
let offered=card;
const web={setOpaque_(){},setBackgroundColor_(){},scrollView:()=>({setBackgroundColor_(){},setScrollEnabled_(){}}),setAccessibilityLabel_(){},loadHTMLString_baseURL_(html,base){assert.equal(base,null);assert.ok(html.includes('document.title='));assert.ok(!html.includes('location.hash='));new vm.Script(html.match(/<script>([\s\S]*)<\/script>/)[1]);const choices=vm.runInNewContext(html.match(/const choices=(\[.*?\]);const used/)[1]);assert.equal(new Set(choices.map(c=>c[0])).size,choices.length);assert.equal(choices.filter(c=>c[1]==='简体中文').length,1);assert.equal(choices.filter(c=>c[1]==='繁體中文').length,1);assert.ok(html.includes('<svg'));},title:()=>title,superview:()=>parent,setHidden_(){},setTranslatesAutoresizingMaskIntoConstraints_(value){assert.equal(value,false)},leadingAnchor:()=>anchor(web,'leading'),trailingAnchor:()=>anchor(web,'trailing'),topAnchor:()=>anchor(web,'top'),bottomAnchor:()=>anchor(web,'bottom'),widthAnchor:()=>anchor(web,'width'),heightAnchor:()=>anchor(web,'height'),isLoading:()=>false,evaluateJavaScript_completionHandler_(code,cb){assert.equal(cb,null);calls.push(code)},removeFromSuperview(){removed=true;parent=null},stopLoading(){stopped=true}};
const C={UIApplication:{sharedApplication:()=>({windows:()=>[window],applicationState:()=>0})},WKWebView:{alloc:()=>({initWithFrame_configuration_:()=>web})},WKWebViewConfiguration:{alloc:()=>({init:()=>({})})},UIColor:{clearColor:()=>({})},NSLayoutConstraint:{activateConstraints_:c=>layouts.push(c),deactivateConstraints_(){}}};
const sandbox={cls:n=>C[n]||null,views:n=>n.includes('15CardContentView')?[offered]:[],active:true,pref:()=>true,base:{title:'Synthetic track',artist:'Test artist'},K:{title:'title',artist:'artist'},str:String,log(...a){throw Error(a.join(' '))},dbg(){},every:(s,f)=>timers.push(f),onPrefs(){},onSwitch:f=>switches.push(f),lines:[{t:1,a:'alpha',b:'示例',r:''},{t:20,a:'beta',b:'测试',r:''}],nativeFallbackRows:[],nativeChineseTarget:()=> '简体',script:s=>s,cantonese:()=> 'sample',hokkien:()=> 'sample',effectiveSound:()=> '自动识别',effectiveTranslate:()=>sandbox.readerTargetOverride||'简体中文',position:()=>12,refreshCurrentLyrics:()=>refreshed++,readerTargetOverride:'',nativeLanguageOverride:'',lyricReaderBridge:{ready:false,request:''}};
vm.createContext(sandbox);vm.runInContext(code+'\ninstallLyricsReader();',sandbox);
assert.equal(parent,card);assert.ok(calls.some(c=>c.startsWith('reader.update(')));assert.equal(layouts[0].length,4);
const attached=attachments.length,laidOut=layouts.length;
offered=anchors({...card,hash:()=>4});timers[0]();assert.equal(attachments.length,attached);assert.equal(layouts.length,laidOut);assert.equal(parent,card);
parent=null;timers[0]();assert.equal(parent,card);assert.equal(attachments.length,attached+1);
title='bvl=open&n=1';timers[0]();assert.equal(parent,window);assert.ok(calls.some(c=>c.startsWith('reader.mode("full"')));
title='bvl=target&value='+encodeURIComponent('繁體中文')+'&n=2';timers[0]();assert.equal(sandbox.readerTargetOverride,'繁體中文');assert.equal(refreshed,1);
title='bvl=close&n=3';timers[0]();assert.equal(parent,card);
sandbox.lyricReaderBridge.request='menu';timers[0]();assert.equal(parent,window);assert.ok(layouts.at(-1).some(c=>c.axis==='height'&&c.constant===340));
title='bvl=target&value='+encodeURIComponent('关闭')+'&n=4';timers[0]();assert.equal(parent,card);assert.equal(sandbox.readerTargetOverride,'关闭');
sandbox.lyricReaderBridge.request='menu';timers[0]();assert.equal(parent,window); // closing never removes available languages
sandbox.lines=[];sandbox.nativeFallbackRows=[{t:null,a:'默认原文示例',b:'',r:''}];timers[0]();assert.ok(calls.some(c=>c.includes('"timed":false')&&c.includes('默认原文示例')));
switches[0](false);assert.ok(stopped&&removed);assert.equal(sandbox.lyricReaderBridge.ready,false);
console.log('ok title 命令通信、图标、约束定位、宿主不漂移、全屏收起、固定语言菜单及关闭后重开');
