// Spotify 歌词增强 - 在 Spotify 内运行的 jinsb 插件。
// 取得系统播放信息 -> 后台匹配歌词 -> 补译文、简繁、发音 -> 按进度把当前行写回播放信息，或更新一条通知。
// 数据：T2S_PAIRS 来自 OpenCC；ToJyutping（粤拼）来自 CanCLID；HOKKIEN（台罗）由 Taibun 的词库精简而来。许可见 NOTICE.md。

const K = { title: "title", artist: "artist", album: "albumTitle", duration: "playbackDuration",
  elapsed: "MPNowPlayingInfoPropertyElapsedPlaybackTime", rate: "MPNowPlayingInfoPropertyPlaybackRate" };
const MARK = "com.bytevalley.lyrics";        // 写在我们自己写回的播放信息里，用来和 Spotify 上报的区分
const NOTE_ID = "com.bytevalley.spotify.lyrics.now";

let active = true, center = null;
let base = null, baseAt = 0, elapsed = 0, rate = 0;    // Spotify 最近一次上报
let writing = false, metadataRepairs = 0;
let wrote = false;                                    // 上次采集之后我们是否写回过
let track = "", lines = [], rawLines = [], currentSong = null, shown = null, job = 0;
const CACHE_REV = "3";
let lastWriteError = "";
const cache = new Map();

const str = x => x == null ? "" : String(x);
const now = () => Date.now() / 1000;
const dbg = (...a) => { if (pref("debug")) log(...a); };
const sleep = s => new Promise(done => after(s, done));

// ---------- 网络 ----------
// 桥接的每条消息都在 Spotify 主线程上执行，所以不能直接同步下载；交给 NSOperationQueue 在后台线程做，这里只轮询结果。
let queue = null;
async function get(url) {
  try {
    if (!queue) { queue = cls("NSOperationQueue").alloc().init(); queue.setMaxConcurrentOperationCount_(4); }
    const op = cls("NSInvocationOperation").alloc()
      .initWithTarget_selector_object_(cls("NSData"), "dataWithContentsOfURL:", cls("NSURL").URLWithString_(url));
    queue.addOperation_(op);
    const limit = now() + 10;
    while (!op.isFinished()) {
      if (now() > limit) { op.cancel(); dbg("超时", url.split("?")[0]); return null; }
      await sleep(0.2);
    }
    const data = op.result();
    if (!data) { dbg("无响应", url.split("?")[0]); return null; }
    return JSON.parse(unbase64(str(data.base64EncodedStringWithOptions_(0))));
  } catch (e) { dbg("请求失败", url.split("?")[0], str(e)); return null; }
}
const q = o => Object.keys(o).map(k => k + "=" + encodeURIComponent(str(o[k]))).join("&");

// JavaScriptCore 没有 atob / TextDecoder。
function unbase64(s) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let bits = 0, n = 0, hex = "";
  for (const ch of str(s)) {
    const v = abc.indexOf(ch); if (v < 0) continue;
    bits = (bits << 6 | v) & 0xffffff; n += 6;
    if (n >= 8) { n -= 8; hex += "%" + (bits >> n & 255).toString(16).padStart(2, "0"); }
  }
  try { return decodeURIComponent(hex).replace(/^\ufeff/, ""); } catch (e) { return ""; }
}

// ---------- 匹配 ----------
const T2S = new Map(); for (let i = 0; i < T2S_PAIRS.length; i += 2) T2S.set(T2S_PAIRS[i], T2S_PAIRS[i + 1]);
const simple = s => Array.from(str(s).normalize("NFKC")).map(c => T2S.get(c) || c).join("");
const VERSION = /live|remix|\bdj\b|cover|伴奏|instrumental|karaoke|现场|演唱会|翻唱|纯音乐|加速|慢速|demo|acoustic/i;
const plain = s => simple(s).replace(/\s*[(\[【「].*?[)\]】」]/g, "").replace(/\s+-\s+.*$/, "").trim() || simple(s).trim();
const norm = s => plain(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[\s\p{P}\p{S}]/gu, "");
const searchTitle = title => VERSION.test(simple(title)) ? simple(title).trim() : plain(title);
const names = s => simple(s).split(/[,&\/、;，]|\bfeat\.?|\bft\.?/i).map(norm).filter(Boolean);

function score(song, c) {
  const a = norm(song.title), b = norm(c.title);
  if (!a || !b) return 0;
  let points = a === b ? 4 : Math.min(a.length, b.length) >= 2 && (a.includes(b) || b.includes(a)) ? 2 : 0;
  if (!points) return 0;
  const mine = names(song.artist), theirs = names(c.artist);
  const same = mine.some(x => theirs.some(y => x === y || Math.min(x.length, y.length) >= 2 && (x.includes(y) || y.includes(x))));
  const gap = song.duration && c.duration ? Math.abs(song.duration - c.duration) : null;
  if (gap !== null && gap > 8) return 0;                       // 时间轴对不上
  if (same) points += 3;
  else if (a !== b || gap === null || gap > 2) return 0;       // 歌手写法不同（中英文名）时，歌名和时长必须都吻合
  if (gap !== null) points += gap <= 2 ? 2 : gap <= 4 ? 1 : 0;
  const versionTags = title => (simple(title).toLowerCase().match(/live|remix|\bdj\b|cover|伴奏|instrumental|karaoke|现场|演唱会|翻唱|纯音乐|加速|慢速|demo|acoustic/g) || []).map(x => /live|现场|演唱会/.test(x) ? "live" : /伴奏|instrumental|karaoke|纯音乐/.test(x) ? "instrumental" : /cover|翻唱/.test(x) ? "cover" : x).sort().join("|");
  if (versionTags(c.title) !== versionTags(song.title)) return 0;
  return points;
}
function best(song, list, source = "") {
  const ranked = list.map(c => ({ c, s: score(song, c) }));
  if (source) {
    song.matchTrace = song.matchTrace || [];
    if (song.matchTrace.length < 12) song.matchTrace.push({ source, candidates: ranked.slice(0, 10).map(({ c, s }) => ({
      title: c.title, artist: c.artist, duration: c.duration || null, score: s,
      titleMatches: norm(song.title) === norm(c.title),
      artistMatches: names(song.artist).some(a => names(c.artist).some(b => a === b)),
      durationGap: song.duration && c.duration ? Math.abs(song.duration - c.duration) : null,
      requestedVersion: (simple(song.title).match(VERSION) || [""])[0], candidateVersion: (simple(c.title).match(VERSION) || [""])[0]
    })) });
  }
  return ranked.filter(x => x.s >= 4).sort((x, y) => y.s - x.s).map(x => x.c);
}
async function searchCandidates(song, source, fetchCandidates) {
  const queries = [...new Set([song.query, searchTitle(song.title)].filter(Boolean))];
  for (const query of queries) {
    const list = await fetchCandidates(query);
    const found = best(song, list, source);
    if (found.length) return found;
  }
  return [];
}

// ---------- LRC ----------
const CREDIT = /^\s*(?:作?词|作?曲|编曲|制作人?|监制|混音|录音|母带|和声|吉他|贝斯|鼓|键盘|弦乐|出品|发行|统筹|策划|配唱|音频|主人声|电吉他|低音吉他|OP|SP|lyrics? by|composed by|produced by)[^:：]{0,12}[:：]/i;
function parse(lrc) {
  const out = [], seen = new Set();
  const offset = Number((str(lrc).match(/\[offset:([+-]?\d+)\]/i) || [])[1] || 0) / 1000;
  for (const row of str(lrc).split(/\r?\n/)) {
    const head = row.match(/^\s*((?:\[\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?\]\s*)+)(.*)$/); if (!head) continue;
    const text = head[2].trim();
    if (CREDIT.test(simple(text))) continue;
    for (const m of head[1].matchAll(/\[(\d+):(\d+)(?:[.:](\d+))?\]/g)) {
      if (+m[2] >= 60) continue;
      const t = Math.max(0, +m[1] * 60 + +m[2] + (m[3] ? +("0." + m[3]) : 0) + offset);
      const key = t + "|" + text;
      if (!seen.has(key)) { seen.add(key); out.push({ t, text }); }
    }
  }
  return out.sort((x, y) => x.t - y.t);
}
function usable(rows, song = {}) {
  if (!Array.isArray(rows) || rows.length < 2) return false;
  let previous = -1; const times = new Set();
  for (const row of rows) {
    if (!row || !Number.isFinite(row.t) || row.t < 0 || row.t < previous || typeof row.a !== "string") return false;
    previous = row.t; if (row.a.trim()) times.add(row.t);
  }
  return times.size >= 2 && !(song.duration > 0 && previous > song.duration + 5);
}
function merge(lrc, translation, roma) {
  const other = parse(translation).filter(r => r.text && r.text !== "//"), sound = parse(roma).filter(r => r.text && r.text !== "//");
  const nearest = (rows, t) => {
    let match = null, distance = 0.250001;
    for (const row of rows) { const d = Math.abs(row.t - t); if (d < distance) { match = row; distance = d; } }
    return match ? match.text : "";
  };
  const out = parse(lrc).map(r => ({ t: r.t, a: r.text, b: nearest(other, r.t), r: nearest(sound, r.t) }));
  return out.filter(r => r.a).length >= 2 ? out : [];
}

async function kugouSearch(song) {
  if (!song.kugou) {
    song.kugou = await searchCandidates(song, "kugou", async query => {
      const r = await get("https://mobiles.kugou.com/api/v3/search/song?" + q({ format: "json", keyword: query, page: 1, pagesize: 10, showtype: 1 }));
      return (((r || {}).data || {}).info || []).map(s => ({ hash: s.hash, title: s.songname, artist: s.singername, duration: s.duration, language: str((s.trans_param || {}).language) }));
    });
  }
  return song.kugou;
}

// ---------- 歌词源：都是不需要请求头的 GET ----------
const SOURCES = {
  async qq(song) {
    const candidates = await searchCandidates(song, "qq", async query => {
      const r = await get("https://c.y.qq.com/splcloud/fcgi-bin/smartbox_new.fcg?" + q({ format: "json", key: query }));
      const list = (((r || {}).data || {}).song || {}).itemlist || [];
      return list.map(s => ({ mid: s.mid, id: +s.id || 0, title: s.name, artist: s.singer }));
    });
    for (const c of candidates.slice(0, 2)) {
      const data = { req: { module: "music.musichallSong.PlayLyricInfo", method: "GetPlayLyricInfo", param: { songMID: c.mid, songID: c.id, trans: 1, roma: 1 } } };
      const l = ((await get("https://u.y.qq.com/cgi-bin/musicu.fcg?" + q({ format: "json", data: JSON.stringify(data) })) || {}).req || {}).data || {};
      const out = merge(unbase64(l.lyric), unbase64(l.trans), unbase64(l.roma));
      // QQ 的搜索不给时长：歌词比歌还长，就是别的版本
      if (out.length && !(song.duration && out[out.length - 1].t > song.duration + 5)) return out;
    }
    return [];
  },
  async netease(song) {
    const candidates = await searchCandidates(song, "netease", async query => {
      const r = await get("https://music.163.com/api/cloudsearch/pc?" + q({ type: 1, limit: 10, offset: 0, s: query }));
      return (((r || {}).result || {}).songs || []).map(s => ({ id: s.id, title: s.name, artist: (s.ar || []).map(x => x.name).join("/"), duration: (s.dt || 0) / 1000 }));
    });
    for (const c of candidates.slice(0, 2)) {
      const l = await get("https://music.163.com/api/song/lyric?" + q({ id: c.id, lv: -1, kv: -1, tv: -1, rv: -1 })) || {};
      const out = merge((l.lrc || {}).lyric, (l.tlyric || {}).lyric, (l.romalrc || {}).lyric);
      if (out.length) return out;
    }
    return [];
  },
  async kugou(song) {
    for (const c of (await kugouSearch(song)).slice(0, 2)) {
      const f = await get("https://lyrics.kugou.com/search?" + q({ ver: 1, man: "yes", client: "pc", keyword: c.artist + " - " + c.title, duration: Math.round(c.duration * 1000), hash: c.hash }));
      const item = ((f || {}).candidates || [])[0]; if (!item) continue;
      const l = await get("https://lyrics.kugou.com/download?" + q({ ver: 1, client: "pc", fmt: "lrc", charset: "utf8", id: item.id, accesskey: item.accesskey })) || {};
      const out = merge(unbase64(l.content));
      if (out.length) return out;
    }
    return [];
  },
  async lrclib(song) {
    const list = await get("https://lrclib.net/api/search?" + q({ track_name: searchTitle(song.title), artist_name: song.artist }));
    const found = (Array.isArray(list) ? list : []).filter(s => s.syncedLyrics).map(s => ({ title: s.trackName, artist: s.artistName, duration: s.duration, lrc: s.syncedLyrics }));
    const c = best(song, found, "lrclib")[0];
    return c ? merge(c.lrc) : [];
  },
};

// ---------- 简繁 ----------
// 一简对多繁时按歌词里的常用义取，再用词组修正（与 Surge / Loon 版同一套规则）。
const PREFER = "并並干乾系係个個伪偽尽盡净淨别別汇匯历歷参參启啟叹嘆尝嘗恶惡当當苏蘇团團坛壇墙牆夹夾奖獎岁歲荫蔭弥彌录錄径徑复復凄淒摆擺术術壳殼毁毀冲衝湿濕卤滷为為炼煉烟煙获獲产產画畫发發荡蕩众眾竖豎签簽绝絕绣繡绿綠线線绕繞骂罵脏髒铺鋪馆館艳豔药藥蕴蘊里裡证證说說赞讚迹跡针針钥鑰钩鉤钟鐘钻鑽锐銳锈鏽锤錘镇鎮鉴鑑闲閒阅閱鸡雞须須颜顏饥飢么麼勋勳哗嘩着著采採";
const KEEP = "只才范松谷卷合回同出克制致表姜征占秋注沈症咸借面曲台向升雕泛蒙胡札仑纤家真教吃即布周千志幸念娘查板佛局玩床秘修既席彩巨暗困棋杯群凄";
const FIX = [
  [/(頭|白|長|短|黑|秀|華|銀|鬢|金|捲|散|披|毛|理|假|燙|染|削)發/g, '$1髮'], [/發(絲|梢|型|際|簪|夾|髻|膚)/g, '髮$1'],
  [/(皇|太|王|天|母|影)後/g, '$1后'], [/乾(嘛|什|麼|啥|活|部|勁|掉|練)/g, '幹$1'], [/(能|苦|實|才|骨|樹|主)乾/g, '$1幹'],
  [/係統/g, '系統'], [/(聯|維|牽|心)係/g, '$1繫'], [/係(上|著|住|好|緊|鞋)/g, '繫$1'], [/鐘表/g, '鐘錶'], [/鐘(情|愛|意)/g, '鍾$1'], [/復(雜|製|習|數|印|蓋|眼)/g, '複$1'], [/重復/g, '重複'],
  [/(日|月|年|農|陰|陽|西|皇)歷/g, '$1曆'], [/台風/g, '颱風'], [/面(條|包|粉)/g, '麵$1'], [/(放|輕|寬|蓬|鬆)松/g, '$1鬆'],
  [/(公|英|海|千|萬)裡/g, '$1里'], [/(奮|戰|爭|搏|決|打)斗/g, '$1鬥'], [/(憂|抑|陰)郁/g, '$1鬱'], [/(一|兩|幾|每|單|那|這)只(?=[鳥貓狗羊船手眼腳蝴蝶])/g, '$1隻'],
  [/(席|翻|風)卷/g, '$1捲'], [/舍不得/g, '捨不得'], [/秋千/g, '鞦韆'], [/(取|割|施|難)舍/g, '$1捨'],
];
let S2T = null;
function traditional(s) {
  if (!S2T) {
    S2T = new Map(); for (const [t, c] of T2S) if (!S2T.has(c)) S2T.set(c, t);
    for (let i = 0; i < PREFER.length; i += 2) S2T.set(PREFER[i], PREFER[i + 1]);
    for (const c of KEEP) S2T.delete(c);
  }
  return FIX.reduce((x, [re, to]) => x.replace(re, to), Array.from(str(s)).map(c => S2T.get(c) || c).join(""));
}
const simplified = s => Array.from(str(s)).map(c => T2S.get(c) || c).join("");
function script(s, want) { return !isChinese(s) ? s : want === "简体" ? simplified(s) : want === "繁体" ? traditional(s) : s; }

// ---------- 语言 ----------
const HAN = /\p{Script=Han}/u, OTHER_CJK = /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const isChinese = s => HAN.test(s) && !OTHER_CJK.test(s);
const TARGETS = { "简体中文": "zh-CN", "繁體中文": "zh-TW", "English": "en", "日本語": "ja", "한국어": "ko" };
// 日语里也有整行都是汉字的句子，所以先看整首歌。
const isJapanese = rows => rows.some(r => /[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(r.a));
function needs(row, to, japanese) {
  const s = row.a; if (!/\p{L}/u.test(s)) return false;
  if (to.startsWith("zh")) return japanese || !isChinese(s);
  if (to === "ja") return !japanese;
  if (to === "ko") return !/\p{Script=Hangul}/u.test(s);
  return /[^\p{Script=Latin}\P{L}]/u.test(s);                  // 英文目标：只翻译含非拉丁字母的行；西语、法语等见下
}
// 拉丁字母的歌词是不是英文：看常用词。
function isEnglish(rows) {
  const words = rows.map(r => r.a).join(" ").toLowerCase().match(/\p{L}+/gu) || [];
  return words.filter(w => /^(the|and|you|i|to|a|my|me|in|it|is|of|your|that|on|for|we|be)$/.test(w)).length >= words.length * 0.12;
}

// ---------- 机器翻译（歌词源没有译文时） ----------
async function translate(texts, to) {
  const unique = Array.from(new Set(texts)), out = new Map(), groups = [[]]; let size = 0;
  for (const s of unique) { const n = encodeURIComponent(s).length + 3; if (size + n > 3500) { groups.push([]); size = 0; } groups[groups.length - 1].push(s); size += n; }
  await Promise.all(groups.map(async g => {
    const r = await get("https://translate.googleapis.com/translate_a/single?" + q({ client: "gtx", sl: "auto", tl: to, dt: "t", q: g.join("\n") }));
    const back = Array.isArray(r) && Array.isArray(r[0]) ? r[0].map(x => str(x && x[0])).join("").split("\n") : [];
    if (back.length === g.length) g.forEach((s, i) => out.set(s, back[i].trim())); else dbg("机器翻译没有可用结果");      // 行数对不上就不用，免得错行
  }));
  return out;
}

// ---------- 发音 ----------
const DIALECTS = { "闽南语": /[毋袂佇伫恁佮攏拢閣阁媠厝阮]|按怎|啥物|囡仔|查某|遮爾|遮尔|這馬|这马/g, "粤语": /[嘅咗唔喺嚟冇佢啲嘢睇乜噉囉啰嗰哋]/g };
async function dialectOf(song, rows) {
  const mode = effectiveSound();
  if (mode === "关闭") return "";
  const chinese = rows.filter(r => isChinese(r.a)).length;
  if (chinese < rows.filter(r => r.a).length * 0.3) return "";
  if (mode === "总按粤语") return "粤语";
  if (mode === "总按闽南语") return "闽南语";
  const text = rows.map(r => r.a).join("\n"), title = simple(song.title);
  if (/粤语|广东话|cantonese/i.test(title)) return "粤语";
  if (/闽南语|台语|taiwanese|hokkien/i.test(title)) return "闽南语";
  const n = Object.keys(DIALECTS).map(k => [k, (text.match(DIALECTS[k]) || []).length]).sort((x, y) => y[1] - x[1])[0];
  if (n[1] >= 4) return n[0];
  // 粤语歌词多用书面语写，光看字认不出来：用酷狗曲库标的语种
  const c = (await kugouSearch(song))[0], language = c ? simple(c.language) : "";
  return /粤/.test(language) ? "粤语" : /闽|台语/.test(language) ? "闽南语" : "";
}
let WORDS = null;
function hokkien(s) {
  if (!WORDS) { WORDS = new Map(); for (const e of HOKKIEN.split("|")) { const i = e.indexOf("="); WORDS.set(e.slice(0, i), e.slice(i + 1)); } }
  const c = Array.from(simplified(s)), out = []; let i = 0;
  while (i < c.length) {
    let n = Math.min(4, c.length - i), hit = "";
    for (; n > 0; n--) if ((hit = WORDS.get(c.slice(i, i + n).join("")))) break;
    if (hit) { out.push(" " + hit + " "); i += n; } else out.push(c[i++]);
  }
  return out.join("").replace(/\s+/g, " ").trim();
}
function cantonese(s) { return globalThis.ToJyutping.getJyutpingText(s); }

// 给歌词补上译文、简繁和发音。
async function enrich(song, rows) {
  const dialect = await dialectOf(song, rows), to = TARGETS[effectiveTranslate()] || "", japanese = isJapanese(rows);
  let out = rows.map(r => Object.assign({}, r));
  let want = [];
  if (to) {
    want = out.filter(r => needs(r, to, japanese));
    if (to === "en" && !want.length && !isEnglish(out)) want = out.filter(r => /\p{L}/u.test(r.a));
  }
  const own = to.startsWith("zh") && want.filter(r => r.b).length >= want.length * 0.3;      // 歌词源自带的译文是中文，质量也更好
  let machine = new Map();
  const missing = want.filter(r => !own || !r.b);
  if (missing.length && pref("machine")) machine = await translate(missing.map(r => r.a), to);
  const chosen = new Set(want);
  const chineseTarget = to === "zh-CN" ? "简体" : to === "zh-TW" ? "繁体" : "";
  out = out.map(r => ({ t: r.t,
    a: japanese ? r.a : script(r.a, chineseTarget || pref("script")),
    b: !chosen.has(r) ? "" : own && r.b ? script(r.b, to === "zh-TW" ? "繁体" : "简体") : script(machine.get(r.a) || "", chineseTarget || "原样"),
    r: !dialect || !isChinese(r.a) ? "" : r.r || (dialect === "粤语" ? cantonese(r.a) : hokkien(r.a)) }));
  dbg("译文 " + out.filter(r => r.b).length + " 行" + (want.length && !own ? "（机器翻译）" : "") + "，发音 " + (dialect ? dialect + " " + out.filter(r => r.r).length + " 行" : "不需要"));
  out.partial = !!pref("machine") && missing.some(r => !machine.get(r.a));      // 机器翻译没成功的不保存，下次再试
  return out;
}

// ---------- 离线保存：最近 100 首，存在 Spotify 自己的数据里 ----------
let box = null;
const store = () => box || (box = cls("NSUserDefaults").alloc().initWithSuiteName_("com.bytevalley.lyrics"));
const saveKey = key => CACHE_REV + "|" + settings() + "|" + key;
function saved(key, song) {
  if (!pref("offline")) return null;
  try { const s = store().stringForKey_(saveKey(key)); const rows = s ? JSON.parse(s) : null; return usable(rows, song) ? rows : null; } catch (e) { dbg("读取离线歌词出错", str(e)); return null; }
}
function save(key, rows) {
  if (!pref("offline")) return;
  try {
    const k = saveKey(key), index = (store().arrayForKey_("index") || []).filter(x => x !== k); index.push(k);
    while (index.length > 100) store().removeObjectForKey_(index.shift());
    store().setObject_forKey_(JSON.stringify(rows), k); store().setObject_forKey_(index, "index");
  } catch (e) { dbg("保存离线歌词出错", str(e)); }
}

async function load(song, key) {
  log("歌曲匹配输入", {title:song.title,artist:song.artist,duration:song.duration,query:song.query});
  const mine = ++job;
  let found = cache.get(key) || saved(key, song), from = "缓存";
  if (found && !usable(found, song)) { cache.delete(key); found = null; }
  if (!found) {
    found = [];
    for (const name of str(pref("sources")).toLowerCase().split("+").map(s => s.trim()).filter(Boolean)) {
      if (!Object.prototype.hasOwnProperty.call(SOURCES, name)) { log("不认识的歌词源：" + name); continue; }
      try { found = await SOURCES[name](song); } catch (e) { dbg(name, "出错", str(e)); found = []; }
      if (mine !== job) return;                               // 已经切歌
      dbg(name, found.length ? found.length + " 行" : "没有匹配");
      if (found.length && !usable(found, song)) { dbg(name, "时间轴无效，尝试下一源"); found = []; }
      if (found.length) { from = name; break; }
    }
    if (found.length) {
      rawLines = found.map(r => Object.assign({}, r));
      const initialScript=nativeChineseTarget()||pref("script"),japanese=isJapanese(found);
      lines = found.map(r => ({ t: r.t, a: japanese?r.a:script(r.a,initialScript), b: "", r: "" })); shown = null; tick();       // 先显示原文，译文和发音随后补上
      try { found = await enrich(song, found); } catch (e) { log("补充译文或发音出错：" + e); found = lines; found.partial = true; }
      if (mine !== job) return;
      if (!found.partial) { save(key, found); cache.set(key, found); if (cache.size > 30) cache.delete(cache.keys().next().value); } }
  }
  if (!rawLines.length) rawLines = found.map(r => Object.assign({}, r));
  lines = found; shown = null;
  if (!found.length) log("歌词匹配失败详情", { title: song.title, artist: song.artist, duration: song.duration, query: song.query, sources: song.matchTrace || [] });
  dbg("时间轴", { count: found.length, first: found[0] ? found[0].t : null, last: found.length ? found[found.length - 1].t : null, position: position(), duration: song.duration, source: from });
  log(song.title + " - " + song.artist + "：" + (found.length ? from + "，" + found.length + " 行" : "没有找到歌词"));
  tick();
}

// ---------- 播放信息 ----------
const position = () => { const p = elapsed + (rate > 0 ? (now() - baseAt) * rate : 0), d = Number(base && base[K.duration]) || 0; return Math.max(0, d ? Math.min(p, d) : p); };

function lineNow() {
  const p = position() + (Number(pref("offset")) || 0) / 1000;
  let line = null;
  for (const l of lines) { if (l.t > p) break; line = l; }
  return line && line.a ? line : null;
}
const lineIdentity = text => str(text).trim().replace(/\s+/g, " ");
const extra = line => {
  const seen = new Set([lineIdentity(line.a)]);
  return [line.r, line.b].filter(text => {
    const key = lineIdentity(text);
    if (!key || seen.has(key)) return false;
    seen.add(key); return true;
  }).join(" / ");
};
const whole = line => line ? [line.a, extra(line)].filter(Boolean).join(pref("display") === "通知" ? "\n" : " / ") : "";

// Spotify 的信息加上歌词；已播时间按现在算，否则每写一次锁屏进度条就倒退。
function overlay(line) {
  const info = Object.assign({}, base);
  info[K.elapsed] = position();
  const mode = pref("display");
  if (line && mode === "双行") {
    info[K.title] = line.a;
    // Migrate older secondaryLine choices too: the original is already on top.
    const supplement = ["仅歌词原文", "仅歌名和歌手"].includes(pref("secondaryLine")) ? "" : extra(line);
    const track = [base[K.title], base[K.artist]].filter(Boolean).join(" - ");
    info[K.artist] = supplement || (lineIdentity(track) !== lineIdentity(line.a) ? track : "");
  }
  else if (line && mode !== "通知") info[mode === "标题行" ? K.title : K.artist] = whole(line);
  info[MARK] = {version:2,originalTitle:base[K.title],originalArtist:base[K.artist],displayedTitle:info[K.title],displayedArtist:info[K.artist],elapsed:info[K.elapsed],rate:info[K.rate]};
  return info;
}

function capture(info) {
  const previous = base, before = previous ? position() : 0;
  const title = info[K.title] == null ? str(previous && previous[K.title]) : str(info[K.title]);
  const artist = info[K.artist] == null ? str(previous && previous[K.artist]) : str(info[K.artist]);
  const same = !!previous && title === str(previous[K.title]) && artist === str(previous[K.artist]);
  const merged = Object.assign({}, same ? previous : {}, info);
  const explicitTime = info[K.elapsed] != null && Number.isFinite(Number(info[K.elapsed]));
  elapsed = explicitTime ? Math.max(0, Number(info[K.elapsed])) : same ? before : 0;
  rate = info[K.rate] == null ? same ? rate : 1 : Math.max(0, Number(info[K.rate]) || 0);
  merged[K.title] = title; merged[K.artist] = artist;
  merged[K.elapsed] = elapsed; merged[K.rate] = rate;
  delete merged[MARK];
  base = merged; baseAt = now(); wrote = false;
  const song = { title, artist, duration: Number(merged[K.duration]) || 0 };
  const key = [song.title, song.artist, Math.round(song.duration)].join("|");
  if (key === track) return;
  track = key; currentSong = song; lines = []; rawLines = []; shown = null; job++; lastWriteError = "";
  dbg("播放采样", { timeField: explicitTime, position: elapsed, rate, duration: song.duration });
  if (!song.title || !song.artist) return;
  song.query = searchTitle(song.title) + " " + simple(song.artist).split(/[,&、;，]/)[0].trim();
  after(0.3, () => { if (track === key && active) load(song, key); });
}

function write(line) {
  if (!base || !center) return false;
  try { writing = true; center.setNowPlayingInfo_(overlay(line)); wrote = true; lastWriteError = ""; return true; }
  catch (e) { const message = str(e); if (message !== lastWriteError) { log("写回失败", message); lastWriteError = message; } return false; }
  finally { writing = false; }
}

function notify(text) {
  try {
    const content = cls("UNMutableNotificationContent").alloc().init();
    content.setTitle_(str(base[K.title]) + " - " + str(base[K.artist]));
    content.setBody_(text);
    content.setInterruptionLevel_(0);                         // passive：只更新通知中心，不亮屏、不响、不弹横幅
    cls("UNUserNotificationCenter").currentNotificationCenter()
      .addNotificationRequest_withCompletionHandler_(cls("UNNotificationRequest").requestWithIdentifier_content_trigger_(NOTE_ID, content, null), null);
  } catch (e) { dbg("通知失败", str(e)); }
}
function unnotify() { try { cls("UNUserNotificationCenter").currentNotificationCenter().removeDeliveredNotificationsWithIdentifiers_([NOTE_ID]); } catch (e) {} }

function tick() {
  if (!active || !base) return;
  const line = lineNow(), text = whole(line);
  if (text === shown) return;
  if (pref("display") === "通知") { if (text) notify(text); else unnotify(); shown = text; }
  else if (write(line)) shown = text;
}
function restore() {
  if (wrote && base && center) {
    const info = Object.assign({}, base, { [K.elapsed]: position() }); delete info[MARK];
    const wasActive = active; active = false;
    try { center.setNowPlayingInfo_(info); } finally { active = wasActive; }
    wrote = false;
  }
  unnotify(); shown = null;
}

// 挂钩只在主线程的调用上触发；Spotify 若在别的线程更新，由下面定期检查补上。
hook("MPNowPlayingInfoCenter", "setNowPlayingInfo:", (self, orig, info) => {
  if (!active || !info || writing) { orig(info); return; }
  let out = info;
  try {
    center = self; const source=sourceInfo(info);if(!source){orig(info);return;}capture(source);
    if (pref("display") !== "通知") { const line = lineNow(); if (line) { out = overlay(line); wrote = true; shown = whole(line); } else shown = null; }
  } catch (e) { log("读取播放信息出错：" + e); out = info; }
  orig(out);
});
// Spotify can copy our custom marker back while replacing title/artist or changing songs.
// A write flag identifies our own calls; provenance recovers real track fields from copied dictionaries.
function sourceInfo(info){
  const marker=info[MARK];if(!marker)return info;
  const out=Object.assign({},info);delete out[MARK];
  if(marker&&marker.version===2){
    const sameTitle=info[K.title]===marker.displayedTitle,sameArtist=info[K.artist]===marker.displayedArtist;
    if(sameTitle)out[K.title]=marker.originalTitle;
    if(sameArtist)out[K.artist]=marker.originalArtist;
    if(base&&sameTitle&&sameArtist&&Number(info[K.elapsed])===Number(marker.elapsed)&&Number(info[K.rate])===Number(marker.rate))out[K.elapsed]=position();
    return out;
  }
  if(!base){
    // Migrate a legacy marker only when native song labels independently confirm both real fields.
    const wanted=new Set([str(info[K.title]),str(info[K.artist])].filter(Boolean)),confirmed=new Set();
    if(wanted.size===2)for(const label of bvlViews("UILabel")||[]){
      const text=str(label.text()).trim();if(!wanted.has(text))continue;let v=label,inLyrics=false;
      for(let i=0;v&&i<20;i++,v=v.superview())if(/lyric/i.test(str(v.class().description()))||str(v.accessibilityIdentifier()).startsWith("com.bytevalley.lyrics.")){inLyrics=true;break;}
      if(!inLyrics)confirmed.add(text);
    }
    if(confirmed.size===2){log("播放信息校准","旧标记已通过原生曲目信息校准");return out;}
    return null;
  }
  const ownsTitle=lines.some(row=>info[K.title]===row.a||info[K.title]===whole(row));
  const ownsArtist=lines.some(row=>info[K.artist]===extra(row)||info[K.artist]===whole(row));
  if(ownsTitle)out[K.title]=base[K.title];if(ownsArtist)out[K.artist]=base[K.artist];
  if(ownsTitle&&ownsArtist)out[K.elapsed]=position();return out;
}
function check() {
  if (!active) return;
  try {
    if (!center) center = cls("MPNowPlayingInfoCenter").defaultCenter();
    const info = center.nowPlayingInfo();if(!info)return;
    const marker=info[MARK],ownSnapshot=marker&&marker.version===2&&base&&base[K.title]===marker.originalTitle&&base[K.artist]===marker.originalArtist&&info[K.title]===marker.displayedTitle&&info[K.artist]===marker.displayedArtist&&Number(info[K.elapsed])===Number(marker.elapsed)&&Number(info[K.rate])===Number(marker.rate)&&Number(info[K.duration])===Number(base[K.duration]);
    if(!ownSnapshot){const source=sourceInfo(info);if(source&&(!base||wrote||[K.title,K.artist,K.elapsed,K.rate,K.duration].some(k=>source[k]!==base[k]))){capture(source);shown=null;}}
    const line=lineNow();
    if(base&&line&&pref("display")!=="通知"){
      const expected=overlay(line);
      if(info[K.title]!==expected[K.title]||info[K.artist]!==expected[K.artist])if(write(line)){shown=whole(line);metadataRepairs++;if(metadataRepairs===1||metadataRepairs%20===0)dbg("播放信息覆盖已修复",{title:base[K.title],repairs:metadataRepairs});}
    }
  } catch (e) { dbg("检查播放信息出错", str(e)); }
}

const settings = () => ["sources", "translate", "machine", "script", "sound"].map(k => str(k === "translate" ? effectiveTranslate() : k === "sound" ? effectiveSound() : pref(k))).join("|");
let wanted = settings(), place = pref("display");
onPrefs(() => {
  if (pref("display") !== place) { place = pref("display"); restore(); }
  if (settings() !== wanted) { wanted = settings(); cache.clear(); track = ""; if (base) { const at = position(); capture(Object.assign({}, base, { [K.elapsed]: at })); } }
  shown = null; tick();
});
onSwitch(on => {
  if (on) { active = true; track = ""; check(); return; }
  active = false; job++; restore();
});
every(0.5, check);
every(0.3, tick);
every(5, () => {
  if (!active || !pref("debug") || !base) return;
  const line = lineNow();
  let matches = null;
  try {
    const actual = center && center.nowPlayingInfo(), expected = overlay(line);
    matches = !!actual && actual[K.title] === expected[K.title] && actual[K.artist] === expected[K.artist];
  } catch (e) { dbg("显示检查失败", str(e)); }
  dbg("显示状态", { position: position(), rate, count: lines.length, first: lines[0] ? lines[0].t : null, current: line ? line.t : null, display: pref("display"), metadataMatches: matches });
});
check();
log("Spotify 歌词增强 0.0.7-js.9 已载入");

function refreshCurrentLyrics() {
  cache.clear(); // A menu target change must not reuse rows enriched for a previous target.
  if (!currentSong || !rawLines.length) return;
  const mine = ++job;
  const target=nativeChineseTarget();
  if(target){
    const japanese=isJapanese(rawLines),before=lines;
    lines=rawLines.map(row=>{const previous=before.find(r=>r.t===row.t)||row;return {t:row.t,a:japanese?row.a:script(row.a,target),b:!japanese&&isChinese(row.a)?"":isChinese(previous.b||"")?script(previous.b,target):"",r:previous.r||row.r||""};});
    shown=null;tick();log("简繁转换结果",{target,rows:lines.length,changed:lines.filter((r,i)=>r.a!==rawLines[i].a).length,stage:"即时"});
  }
  enrich(currentSong, rawLines).then(updated => {
    if (mine !== job || !active) return;
    lines = updated; shown = null; tick();log("翻译结果已应用",{target:effectiveTranslate(),rows:lines.length,translated:lines.filter(r=>r.b).length});
  }).catch(e => log("切换翻译目标失败", str(e)));
}
installNativeLyricControls();
installNativeLyricsToolbar();
installNativeLyricsRows();

