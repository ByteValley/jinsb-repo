// 用假的桥接跑 tweak.js：node test/run.mjs
import fs from 'node:fs'; import vm from 'node:vm'; import assert from 'node:assert/strict';
const repo = JSON.parse(fs.readFileSync(new URL('../repo.json', import.meta.url)));
const code = JSON.parse(fs.readFileSync(new URL('../' + repo.packages[0].file, import.meta.url))).script;
const b64 = s => Buffer.from(s).toString('base64'); const wait = ms => new Promise(r => setTimeout(r, ms));
const LRC0 = '[00:00.00]作词 : 某人\n[00:01.00]line one\n[00:30.00]line two', TR0 = '[00:01.00]第一行\n[00:30.00]第二行';
const disk = {};
function start({ net = true, keep = false, hits, prefs = {}, delay = 0, LRC = LRC0, TR = TR0, language = '国语', uiLabels = [] }) {
  const P = { display: '歌手行', secondaryLine: '仅发音与译文', sources: 'qq+netease+kugou+lrclib', translate: '简体中文', machine: true, script: '原样', sound: '自动识别', offline: true, offset: 0, debug: false, ...prefs };
  const S = { writes: [], notes: [], urls: [], info: null, P }; const timers = []; let hooked; if (!keep) for (const k in disk) delete disk[k];
  const answer = u => { S.urls.push(decodeURIComponent(u));
    if (u.includes('smartbox')) return { data: { song: { itemlist: hits.qq ? [{ id: '1', mid: 'm', ...hits.qq }] : [] } } };
    if (u.includes('musicu.fcg')) return { req: { data: { lyric: b64(LRC), trans: b64(TR) } } };
    if (u.includes('cloudsearch')) return { result: { songs: hits.netease ? [hits.netease] : [] } };
    if (u.includes('/song/lyric')) return { lrc: { lyric: LRC }, tlyric: { lyric: TR } };
    if (u.includes('mobiles.kugou')) return { data: { info: hits.kugou ? [{ trans_param: { language }, ...hits.kugou }] : [] } };
    if (u.includes('kugou.com/search')) return { candidates: [{ id: '9', accesskey: 'k' }] };
    if (u.includes('kugou.com/download')) return { content: b64('\ufeff' + LRC.replace(/\n/g, '\r\n')) };
    if (u.includes('lrclib')) return hits.lrclib ? [{ ...hits.lrclib, syncedLyrics: LRC }] : [];
    if (u.includes('translate')) { const p = new URL(u).searchParams; return [p.get('q').split('\n').map((x, i, a) => [p.get('tl') + ':' + x + (i < a.length - 1 ? '\n' : ''), x]), null, 'xx']; }
    throw Error(u); };
  const center = { nowPlayingInfo: () => S.info, setNowPlayingInfo_(i) { hooked(center, x => { S.info = x; S.writes.push(x); }, i); } };
  const note = () => { const o = { setTitle_: t => o.t = t, setBody_: t => o.b = t, setInterruptionLevel_() {} }; return o; };
  const C = { NSUserDefaults: { alloc: () => ({ initWithSuiteName_: () => ({ stringForKey_: k => disk[k] || null, arrayForKey_: k => disk[k] || null, setObject_forKey_: (v, k) => { disk[k] = v; }, removeObjectForKey_: k => { delete disk[k]; } }) }) }, MPNowPlayingInfoCenter: { defaultCenter: () => center }, NSData: {}, NSURL: { URLWithString_: u => u },
    NSOperationQueue: { alloc: () => ({ init: () => ({ setMaxConcurrentOperationCount_() {}, addOperation_(o) { o.at = Date.now(); } }) }) },
    NSInvocationOperation: { alloc: () => ({ initWithTarget_selector_object_: (t, s, u) => { const o = { isFinished: () => Date.now() - o.at >= delay, result: () => !net || (net === 'no-mt' && u.includes('translate')) ? null : { base64EncodedStringWithOptions_: () => b64(JSON.stringify(answer(u))) } }; return o; } }) },
    UNMutableNotificationContent: { alloc: () => ({ init: note }) },
    UNNotificationRequest: { requestWithIdentifier_content_trigger_: (i, c) => c },
    UNUserNotificationCenter: { currentNotificationCenter: () => ({ addNotificationRequest_withCompletionHandler_: r => S.notes.push(r.b), removeDeliveredNotificationsWithIdentifiers_() {} }) } };
  S.helpers = vm.runInNewContext(code + "\n;({parse, score, merge, usable, position, capture, extra, searchTitle, searchCandidates,check,getSong:()=>currentSong,setChineseTarget:value=>{readerTargetOverride=value;nativeLanguageOverride=value==='简体中文'?'简体':'繁体';refreshCurrentLyrics();}})", { cls: n => C[n] || null, views:n=>n==="UILabel"?uiLabels:[], hook: (c, s, f) => { if (c === "MPNowPlayingInfoCenter") hooked = f; else S.uiHook = f; }, pref: k => P[k], log: (...a) => (S.log ||= []).push(a.join(' ')),
    onPrefs: f => { const previous = S.prefs; S.prefs = () => { if (previous) previous(); f(); }; }, onSwitch: f => { const previous = S.toggle; S.toggle = on => { if (previous) previous(on); f(on); }; }, after: (s, f) => { setTimeout(f, s * 1000 / 10); }, every: (s, f) => { timers.push(setInterval(f, s * 1000 / 10)); }, encodeURIComponent, decodeURIComponent });
  S.play = (title, artist, duration, e = 5, r = 1) => center.setNowPlayingInfo_({ title, artist, playbackDuration: duration, MPNowPlayingInfoPropertyElapsedPlaybackTime: e, MPNowPlayingInfoPropertyPlaybackRate: r });
  S.stop = () => timers.forEach(clearInterval); return S;
}
const E = 'MPNowPlayingInfoPropertyElapsedPlaybackTime';
let s = start({ hits: { qq: { name: '说好不哭', singer: '周杰伦' } } }); s.play('說好不哭 (with 五月天阿信)', '周杰倫', 200); await wait(200);
assert.equal(s.info.artist, 'line one / 第一行'); assert.equal(s.info.title, '說好不哭 (with 五月天阿信)'); assert.ok(s.info[E] > 5); assert.ok(s.urls[0].includes('说好不哭 周杰伦'));
s.play('說好不哭 (with 五月天阿信)', '周杰倫', 200, 31); assert.equal(s.info.artist, 'line two / 第二行');
s.toggle(false); assert.equal(s.info.artist, '周杰倫'); assert.ok(s.info[E] >= 31); s.stop(); console.log('ok QQ、繁体匹配、双语、跳转、关闭还原');
s = start({ hits: { kugou: { hash: 'h', songname: '晴天', singername: '周杰伦', duration: 269 } } }); s.play('晴天', 'Jay Chou', 269); await wait(300);
assert.equal(s.info.artist, 'line one / zh-CN:line one'); s.stop(); console.log('ok 酷狗、机器翻译、英文歌手名');
s = start({ hits: { netease: { id: 1, name: 'Yellow', ar: [{ name: 'Coldplay' }], dt: 266843 } }, prefs: { sources: 'netease', display: '标题行', translate: '关闭' } }); s.play('Yellow', 'Coldplay', 267); await wait(150);
assert.equal(s.info.title, 'line one'); assert.equal(s.info.artist, 'Coldplay'); s.stop(); console.log('ok 网易云、标题行');
s = start({ hits: { lrclib: { trackName: 'Yellow', artistName: 'Coldplay', duration: 300 } } }); s.play('Yellow', 'Coldplay', 267); await wait(300);
assert.equal(s.info.artist, 'Coldplay'); s.stop(); console.log('ok 时长不符时拒绝');
s = start({ hits: { lrclib: { trackName: 'B', artistName: 'Y', duration: 100 } }, prefs: { sources: 'lrclib' }, delay: 60 }); s.play('A', 'X', 100); await wait(60); s.play('B', 'Y', 100); await wait(250);
assert.equal(s.info.artist, 'line one / zh-CN:line one'); s.stop(); console.log('ok 拉取途中切歌');
s = start({ hits: { qq: { name: 'A', singer: 'X' } }, prefs: { display: '通知' } }); s.play('A', 'X', 100); await wait(150);
assert.deepEqual(s.notes, ['line one', 'line one\n第一行']); assert.equal(s.info.artist, 'X'); s.stop(); console.log('ok 通知');
s = start({ hits: { qq: { name: 'A', singer: 'X' } } }); s.info = { title: 'A', artist: 'X', playbackDuration: 100, [E]: 5, MPNowPlayingInfoPropertyPlaybackRate: 1 }; await wait(300);
assert.equal(s.info.artist, 'line one / 第一行'); s.stop(); console.log('ok 后台线程更新（未触发挂钩）');

const one = (...a) => a.map((x, i) => `[00:0${i + 1}.00]${x}`).join('\n');
async function show(o) { const s = start({ hits: { qq: { name: 'A', singer: 'X' }, kugou: { hash: 'h', songname: 'A', singername: 'X', duration: 100 } }, TR: '', ...o, prefs: { display: '双行', ...o.prefs } }); s.play('A', 'X', 100, 1.5); await wait(400); s.stop(); return [s.info.title, s.info.artist, s]; }
let r = await show({ LRC: one('今天天氣很好', '我們去海邊'), language: '粤语' }); assert.deepEqual(r.slice(0, 2), ['今天天气很好', 'gam1 tin1 tin1 hei3 han2 hou2']); console.log('ok 粤语（书面语，按曲库语种）', r[1]);
r = await show({ LRC: one('今仔日天氣真好', '阮欲去海邊'), language: '闽南语' }); assert.match(r[1], /kin á ji̍t thinn khì tsin hó/); console.log('ok 闽南语', r[1]);
let sim = await show({ LRC: one('今仔日天气真好', '阮欲去海边'), language: '闽南语' }); assert.equal(sim[1], r[1]); console.log('ok 闽南语简体同音');
r = await show({ LRC: one('头发乱了', '日历后面'), prefs: { script: '繁体', translate: '关闭' } }); assert.deepEqual(r.slice(0, 2), ['頭髮亂了', 'A - X']); r = await show({ LRC: one('頭髮亂了', '日曆後面'), prefs: { script: '简体', translate: '关闭' } }); assert.equal(r[0], '头发乱了'); console.log('ok 简繁互转');
r = await show({ LRC: one('今天天氣很好', '我們去海邊'), prefs: { translate: 'English' } }); assert.equal(r[1], 'en:今天天氣很好'); r = await show({ LRC: one('the sun is up', 'and you are here'), prefs: { translate: 'English' } }); assert.equal(r[1], 'A - X'); r = await show({ LRC: one('hola amigo', 'buenos dias'), prefs: { translate: 'English' } }); assert.equal(r[1], 'en:hola amigo'); console.log('ok 中译英、英文不重复译、西语译英');
r = await show({ LRC: one('東京', 'ありがとう') }); assert.deepEqual(r.slice(0, 2), ['東京', 'zh-CN:东京']); console.log('ok 日语歌里的纯汉字行');
r = await show({ LRC: one('hello', 'world'), TR: one('你们好', '世界'), prefs: { translate: '繁體中文' } }); assert.equal(r[1], '你們好'); assert.ok(!r[2].urls.some(u => u.includes('translate'))); console.log('ok 自带译文优先并转繁体');
r = await show({ LRC: one('hello', 'world'), prefs: { machine: false } }); assert.equal(r[1], 'A - X'); console.log('ok 关闭机器翻译时不联网翻译');

r = await show({ LRC: one('hello', 'world') }); r = await show({ net: false, keep: true }); assert.deepEqual(r.slice(0, 2), ['hello', 'zh-CN:hello']); console.log('ok 断网后用离线歌词');
r = await show({ net: 'no-mt', LRC: one('hello', 'world') }); assert.equal(r[0], 'hello'); assert.equal(r[1], 'A - X'); assert.equal(Object.keys(disk).length, 0); console.log('ok 翻译失败仍显示原文，且不存残缺结果');

// Regression checks use synthetic text and the packaged script.
s = start({ hits: { qq: { name: 'A', singer: 'X' } } });
assert.equal(s.helpers.parse('[offset:500]\n[00:01.00]alpha\n[00:01.00]alpha\n[00:99.00]bad')[0].t, 1.5);
assert.equal(s.helpers.parse('[offset:500]\n[00:01.00]alpha\n[00:01.00]alpha\n[00:99.00]bad').length, 1);
assert.equal(s.helpers.merge('[00:01]alpha\n[00:02]beta', '[00:01.20]uno\n[00:02.25]dos')[1].b, 'dos');
assert.equal(s.helpers.score({title:'A (live)',artist:'X',duration:100}, {title:'A (remix)',artist:'X',duration:100}), 0);
s.play('A', 'X', 100); await wait(180); s.toggle(false);
assert.equal(s.info['com.bytevalley.lyrics'], undefined);
s.toggle(true); await wait(180); assert.equal(s.info.artist, 'line one / 第一行'); s.stop();
console.log('ok offset、重复行、无效秒数、近邻译文、版本拒绝、重新启用');

// Chinese targets convert Chinese originals locally, without requesting translation.
r = await show({ LRC: one('測試文字轉換', '學習繁體中文'), prefs: { translate: '简体中文' } });
assert.equal(r[0], '测试文字转换'); assert.ok(!r[2].urls.some(u => u.includes('translate')));
r = await show({ LRC: one('测试文字转换', '学习简体中文'), prefs: { translate: '繁體中文' } });
assert.equal(r[0], '測試文字轉換'); assert.ok(!r[2].urls.some(u => u.includes('translate')));
console.log('ok 中文目标控制简繁双向转换，不调用机器翻译');
s = start({ hits: {}, prefs: { translate: '关闭' } });
s.play('A', 'X', 100, 31, 0); s.helpers.capture({title:'A', artist:'X'});
assert.equal(s.helpers.position(),31);
assert.equal(s.helpers.usable([{t:0,a:'alpha'},{t:0,a:'beta'}], {duration:100}), false);
assert.equal(s.helpers.usable([{t:2,a:'alpha'},{t:30,a:'beta'}], {duration:100}), true);
assert.equal(s.helpers.usable([{t:2,a:'alpha'},{t:120,a:'beta'}], {duration:100}), false);
s.stop(); console.log('ok 缺少时间字段保留进度，拒绝无效时间轴');

r = await show({ LRC: one('alpha', 'beta'), TR: one('第一行', '第二行'), prefs: { secondaryLine: '歌词 + 发音与译文' } });
assert.equal(r[0], 'alpha'); assert.equal(r[1], '第一行');
r = await show({ LRC: one('alpha', 'beta'), prefs: { secondaryLine: '仅歌词原文' } });
assert.equal(r[0], 'alpha'); assert.equal(r[1], 'A - X');
r = await show({ LRC: one('alpha', 'beta'), TR: one('alpha', 'beta'), prefs: { machine: false, secondaryLine: '歌词 + 发音与译文' } });
assert.equal(r[0], 'alpha'); assert.equal(r[1], 'A - X');
assert.equal(r[2].helpers.extra({a:'alpha',r:' alpha ',b:'alpha'}),'');
assert.equal(r[2].helpers.extra({a:'alpha',r:'pronunciation',b:'pronunciation'}),'pronunciation');
console.log('ok 双行原文不重复，旧设置迁移、原文模式、相同译文和发音去重');

// Synthetic version-tagged title: lookup keeps the remix tag, matching stays strict.
s = start({ hits: {} });
assert.equal(s.helpers.searchTitle('Example (DJ版)'), 'Example (DJ版)');
assert.equal(s.helpers.searchTitle('Example (with Guest)'), 'Example');
const lookupQueries=[];
const candidate = await s.helpers.searchCandidates({title:'Example (DJ版)',artist:'Artist',duration:100,query:'Example (DJ版) Artist'},'fixture',async query=>{
  lookupQueries.push(query);
  return query.endsWith(' Artist') ? [] : [{title:'Example (DJ版)',artist:'Artist',duration:100}];
});
assert.deepEqual(lookupQueries,['Example (DJ版) Artist','Example (DJ版)']);
assert.equal(candidate.length,1);
assert.equal(s.helpers.score({title:'Example (DJ版)',artist:'Artist',duration:100},{title:'Example',artist:'Artist',duration:100}),0);
assert.equal(s.helpers.score({title:'Example (DJ版)',artist:'Artist',duration:100},{title:'Example (DJ版)',artist:'Artist',duration:120}),0);
s.stop();console.log('ok DJ/Live 搜索保留版本词、歌名回退搜索，继续拒绝原版和错时长');

const immediate=start({hits:{qq:{name:'A',singer:'X'}},LRC:one('测试文字','下一段'),TR:'',delay:80,prefs:{display:'双行'}});immediate.play('A','X',100,1.5,0);await wait(600);assert.equal(immediate.info.title,'测试文字');immediate.helpers.setChineseTarget('繁體中文');assert.equal(immediate.info.title,'測試文字');immediate.helpers.setChineseTarget('简体中文');assert.equal(immediate.info.title,'测试文字');immediate.stop();console.log('ok 简繁点选立即更新共享播放信息，不等待曲库语种请求');

// A native/background writer can preserve unknown keys while restoring real track fields.
const overwriteHits={qq:{name:'A',singer:'X'}};const repair=start({hits:overwriteHits,prefs:{display:'双行'}});repair.play('A','X',100,5,0);await wait(180);const marker='com.bytevalley.lyrics';assert.equal(repair.info[marker].version,2);repair.info={...repair.info,title:'A',artist:'X'};repair.helpers.check();assert.equal(repair.info.title,'line one');assert.equal(repair.info.artist,'第一行');
overwriteHits.qq={name:'B',singer:'Y'};repair.info={...repair.info,title:'B',artist:'Y',[E]:5};repair.helpers.check();assert.equal(repair.helpers.getSong().title,'B');await wait(180);assert.ok(repair.urls.some(u=>u.includes('B Y')));assert.equal(repair.info.title,'line one');repair.stop();console.log('ok 原生恢复标题仍保留标记时及时补回双行；带旧标记切歌仍正确检索新歌');
const legacyHits={qq:{name:'A',singer:'X'}};const legacy=start({hits:legacyHits,prefs:{display:'双行'}});legacy.play('A','X',100,5,0);await wait(180);legacyHits.qq={name:'B',singer:'Y'};legacy.info={...legacy.info,title:'B',artist:'Y',[marker]:1};legacy.helpers.check();assert.equal(legacy.helpers.getSong().title,'B');legacy.stop();console.log('ok 旧版布尔标记不会让已有会话漏掉新曲目');

const metadataLabel=(text,id)=>({text:()=>text,hash:()=>id,class:()=>({description:()=>"NativeTrackMetadataLabel"}),accessibilityIdentifier:()=>"",superview:()=>null});
const bootstrap=start({hits:{qq:{name:'B',singer:'Y'}},uiLabels:[metadataLabel('B',1),metadataLabel('Y',2)],prefs:{display:'双行'}});bootstrap.info={title:'B',artist:'Y',playbackDuration:100,[E]:5,MPNowPlayingInfoPropertyPlaybackRate:0,[marker]:1};bootstrap.helpers.check();assert.equal(bootstrap.helpers.getSong().title,'B');await wait(180);assert.equal(bootstrap.info.title,'line one');bootstrap.stop();console.log('ok 升级首次遇到旧标记时，用原生曲目标签校准后重新检索');
