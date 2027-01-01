import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';import{uiKit}from'./uikit-mock.mjs';
const s=uiKit();
// The active lyric card lies after hundreds of other views; host search misses all of it.
for(let i=0;i<600;i++)s.window.addSubview_(s.view());
const card=s.view('Lyrics_CardElementImpl.CardView'),label=s.view('UILabel','synthetic row');s.window.addSubview_(card);card.addSubview_(label);
s.sandbox.views=()=>[];vm.createContext(s.sandbox);vm.runInContext(fs.readFileSync(new URL('../src/SpotifyLyrics/data/native-foundation.js',import.meta.url),'utf8'),s.sandbox);
assert.equal(vm.runInContext('bvlViews("Lyrics_CardElementImpl.CardView")[0]',s.sandbox),card);
assert.equal(vm.runInContext('bvlViews("UILabel")[0]',s.sandbox),label);
assert.equal(vm.runInContext('bvlUIKitTree().length',s.sandbox),603);
s.sandbox.views=n=>n==='UILabel'?[label]:[];assert.equal(vm.runInContext('bvlViews("UILabel").length',s.sandbox),1);
s.sandbox.views=()=>{throw Error('host lookup unavailable')};assert.equal(vm.runInContext('bvlViews("UILabel")[0]',s.sandbox),label);
console.log('ok 主机搜索截断或失败时仍识别窗口深处的歌词容器，合并结果去重');
