import fs from'node:fs';import vm from'node:vm';import assert from'node:assert/strict';import{uiKit}from'./uikit-mock.mjs';
const code=fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-rows.js',import.meta.url),'utf8');
assert.ok(!code.includes('setDataSource_'));assert.ok(!code.includes('UIViewController'));
const s=uiKit(),body=s.view(),old=s.view('UILabel','native baseline'),header=s.view('UILabel','header');body.rect=[0,0,380,100];s.window.addSubview_(header);s.window.addSubview_(body);body.addSubview_(old);s.aliases.set('Lyrics_FullscreenElementPageImpl.LyricsView',[body]);
Object.assign(s.sandbox,{track:'example',currentSong:{title:'Example'},lines:[{t:1,a:'alpha',r:'pron',b:'one'},{t:2,a:'beta'},{t:3,a:'gamma'}],extra:row=>[row.r,row.b].filter(Boolean).join(' / ')});s.sandbox.lineNow=()=>s.sandbox.lines[2];
vm.createContext(s.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsRows()',s.sandbox);
const panel=s.all.find(v=>v.type==='UIScrollView'&&v.window());assert.ok(panel);assert.equal(panel.parent,body);assert.equal(header.opacity,1);assert.equal(old.opacity,0);
const texts=s.all.filter(v=>v.window()&&v.type==='UILabel').map(v=>v.value);assert.ok(texts.includes('alpha')&&texts.includes('pron / one')&&texts.includes('gamma'));
assert.ok(panel.offset[1]>0);const count=s.all.filter(v=>v.window()&&v.type==='UIScrollView').length;s.timers[0]();assert.equal(s.all.filter(v=>v.window()&&v.type==='UIScrollView').length,count);
s.sandbox.lines=[];s.timers[0]();assert.equal(old.opacity,1);assert.equal(old.interaction,true);assert.ok(!panel.window());assert.equal(header.opacity,1);
console.log('ok 原页面正文内显示完整获取歌词和补充行、同步滚动、无新页面、不改原数据源、缺歌词恢复原文');

// Newer page with no Swift LyricsView wrapper: use the native table's frame as an anchor.
const t=uiKit(),page=t.view(),header2=t.view('UILabel','untouched header'),table=t.view('UITableView');t.window.addSubview_(page);page.addSubview_(header2);page.addSubview_(table);table.rect=[0,20,380,150];t.aliases.set('Lyrics_FullscreenElementPageImpl.FullscreenView',[page]);
Object.assign(t.sandbox,{track:'newpage',currentSong:{title:'Example'},lines:[{t:1,a:'alpha'},{t:2,a:'beta'}],extra:()=>'',lineNow:()=>null});vm.createContext(t.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8')+'\n'+code+'\ninstallNativeLyricsRows()',t.sandbox);
assert.equal(table.opacity,0);table.opacity=1;t.timers[0]();assert.equal(table.opacity,0);assert.equal(header2.opacity,1);assert.ok(t.all.some(v=>v.type==='UIScrollView'&&v.parent===page));t.timers[0]();assert.equal(t.all.filter(v=>v.type==='UIScrollView'&&v.window()).length,1);
t.sandbox.lines=[];t.timers[0]();assert.equal(table.opacity,1);assert.equal(header2.opacity,1);
console.log('ok 新版全屏页直接匹配原生表格区域，保留页头，重复轮询不重复挂载');
