// Original optional UIKit adapter. The independent reader supplies fullscreen.
// Native label conversion stays opt-in; native visible text can supply a fallback.
let nativeLanguageOverride = "", readerTargetOverride = "", readerSoundOverride = "", nativeFallbackRows = [];
const effectiveTranslate = () => readerTargetOverride || pref("translate");
const effectiveSound = () => readerSoundOverride || pref("sound");
function nativeChineseTarget() {
  if (nativeLanguageOverride) return nativeLanguageOverride;
  const to = effectiveTranslate();
  return to === "简体中文" ? "简体" : to === "繁體中文" ? "繁体" : "";
}
function nativeLyricText(original, target) {
  if (!target) return original;
  if (isChinese(original)) return script(original, target);
  const row = lines.find(r => norm(r.a) === norm(original) && r.b && isChinese(r.b));
  return row ? original + "\n" + script(row.b, target) : original;
}
function installNativeLyricControls() {
  const entries = new Map(), labels = new Map();
  const cardNames = ["_TtC22Lyrics_CardElementImpl15CardContentView", "_TtC22Lyrics_CardElementImpl8CardView"];
  const pageNames = ["_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView"];
  let lastIssue = "", changed = false;
  const issue = message => { if (message !== lastIssue) { lastIssue = message; dbg("歌词页控件", message); } };
  const remove = e => { for (const view of [e.button, e.control]) { try { if (view) view.removeFromSuperview(); } catch (_) {} } };
  function setLabel(label, text, original) {
    const styled = label.attributedText();
    if (styled && text.length === original.length) {
      const copy = styled.mutableCopy();
      for (let i = text.length - 1; i >= 0; i--) if (text[i] !== original[i]) copy.replaceCharactersInRange_withString_([i, 1], text[i]);
      label.setAttributedText_(copy);
    } else label.setText_(text);
  }
  function clear() {
    for (const e of entries.values()) remove(e);
    entries.clear();
    for (const e of labels.values()) {
      try { if (e.label.window() && str(e.label.text()) === e.rendered) setLabel(e.label, e.original, e.rendered); } catch (_) {}
    }
    labels.clear(); nativeLanguageOverride = "";
  }
  function surfaces(names) {
    const result = [];
    for (const name of names) for (const view of views(name) || []) {
      if (view.window() && !result.some(v => v.hash() === view.hash())) result.push(view);
    }
    return result;
  }
  function poll() {
    if (!active || !pref("fullscreenEntry")) { clear(); return; }
    if (typeof views !== "function") return;
    const adapt = !!pref("nativeAdapter");
    if (!adapt && lines.length) { clear(); return; }
    try {
      const app = cls("UIApplication");
      if (app && Number(app.sharedApplication().applicationState()) !== 0) return;
      for (const [key, e] of entries) if (!e.card.window()) { remove(e); entries.delete(key); }
      const cards = surfaces(cardNames), pages = surfaces(pageNames);
      if (!cards.length && !pages.length) return;
      for (const card of adapt ? cards : []) {
        const key = card.hash(), size = card.bounds();
        if (!Array.isArray(size) || size[2] < 340) continue;
        let e = entries.get(key);
        if (!e) {
          const control = cls("UISegmentedControl").alloc().initWithItems_(["简", "繁"]);
          control.setAccessibilityLabel_("歌词简体繁体转换");
          const target = nativeChineseTarget(), selection = target === "简体" ? 0 : target === "繁体" ? 1 : -1;
          control.setSelectedSegmentIndex_(selection);
          control.setFrame_([size[2] - 260, 10, 108, 36]);
          card.addSubview_(control);
          e = { card, control, selection, button: null }; entries.set(key, e);
          dbg("歌词页控件", "已添加简繁切换");
        }
        e.control.setFrame_([size[2] - 260, 10, 108, 36]);
        const selection = Number(e.control.selectedSegmentIndex());
        if (selection !== e.selection && (selection === 0 || selection === 1)) {
          e.selection = selection; nativeLanguageOverride = selection === 0 ? "简体" : "繁体";
          readerTargetOverride = selection === 0 ? "简体中文" : "繁體中文";
          refreshCurrentLyrics(); changed = true;
        }

      }
      const roots = [...cards, ...pages], target = nativeChineseTarget(), fallback = [], seen = new Set();
      for (const label of (views("UILabel") || []).slice(0, 200)) {
        if (!roots.some(root => label.isDescendantOfView_(root))) continue;
        const key = label.hash(), current = str(label.text());
        if (!current.trim()) continue;
        let e = labels.get(key);
        const original = e && current === e.rendered ? e.original : current;
        let largeEnough = true;
        try { largeEnough = Number(label.font().pointSize()) >= 17; } catch (_) {}
        if (largeEnough && original.length >= 4 && !/^(?:歌词预览|歌詞預覽|显示歌词|顯示歌詞|翻译|翻譯|全屏|Lyrics preview|Show lyrics)$/i.test(original) && !/Musixmatch|歌词提供|歌詞提供/i.test(original) && !CREDIT.test(simple(original)) && norm(original) !== norm(str(base && base[K.title])) && norm(original) !== norm(str(base && base[K.artist])) && !seen.has(original)) {
          seen.add(original); fallback.push({ t: null, a: original, b: "", r: "" });
        }
        const rendered = nativeLyricText(original, target);
        if (adapt && rendered !== current) setLabel(label, rendered, current);
        labels.set(key, { label, original, rendered: adapt ? rendered : current });
      }
      nativeFallbackRows = fallback;
      for (const [key, e] of labels) if (!e.label.window()) labels.delete(key);
      if (changed) { dbg("歌词页控件", "中文字形", nativeLanguageOverride); changed = false; }
    } catch (e) { issue(str(e)); }
  }
  every(2, poll);
  onPrefs(() => {
    nativeLanguageOverride = ""; readerTargetOverride = "";
    const target = nativeChineseTarget(), selection = target === "简体" ? 0 : target === "繁体" ? 1 : -1;
    for (const e of entries.values()) { e.selection = selection; e.control.setSelectedSegmentIndex_(selection); }
    refreshCurrentLyrics(); poll();
  });
  onSwitch(on => { if (!on) clear(); else poll(); });
  poll();
}
