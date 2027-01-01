// Native text conversion only; all lyric pages and card layout remain Spotify's.
let nativeTranslationActive = false;
let nativeLanguageOverride = "", readerTargetOverride = "", readerSoundOverride = "";
const effectiveTranslate = () => readerTargetOverride || pref("translate");
const effectiveSound = () => readerSoundOverride || pref("sound");
function nativeChineseTarget() {
  if (nativeLanguageOverride) return nativeLanguageOverride;
  const to = effectiveTranslate();
  return to === "简体中文" ? "简体" : to === "繁體中文" ? "繁体" : "";
}
function nativeLyricText(original, target, nativeRow = false) {
  if (!target) return original;
  // Only matched lyric rows may change; language labels and buttons stay native.
  const known = [...lines, ...(typeof rawLines === "undefined" ? [] : rawLines)].some(r => norm(r.a) === norm(original) || norm(script(r.a, "简体")) === norm(script(original, "简体")));
  if (!known && !nativeRow) return original;
  if (isChinese(original)) return script(original, target);
  const row = lines.find(r => norm(r.a) === norm(original) && r.b && isChinese(r.b));
  return row ? original + "\n" + script(row.b, target) : original;
}
function installNativeLyricControls() {
  const labels = new Map(); let lastIssue = "";
  const names = ["Lyrics_NPVElementsKitImpl.LyricsElementWrapperView", "_TtC22Lyrics_CardElementImpl8CardView", "Lyrics_CardElementImpl.CardView", "_TtC22Lyrics_CardElementImpl15CardContentView", "_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView", "Lyrics_FullscreenElementPageImpl.FullscreenView"];
  function setLabel(label, text, current) {
    const styled = label.attributedText();
    if (styled && text.length === current.length) {
      const copy = styled.mutableCopy();
      for (let i=text.length-1;i>=0;i--) if(text[i]!==current[i]) copy.replaceCharactersInRange_withString_([i,1],text[i]);
      label.setAttributedText_(copy);
    } else label.setText_(text);
  }
  function clear() {
    for(const entry of labels.values())try{if(entry.label.window()&&str(entry.label.text())===entry.rendered)setLabel(entry.label,entry.original,entry.rendered)}catch(_){}
    labels.clear();
  }
  function poll() {
    if(!active||(!pref("nativePage")&&!pref("nativeAdapter")&&!nativeTranslationActive)){clear();return;}
    if(typeof views!=="function")return;
    try{
      const app=cls("UIApplication");if(app&&Number(app.sharedApplication().applicationState())!==0)return;
      const roots=[];for(const name of names)for(const root of bvlViews(name)||[])if(root.window()&&!roots.some(r=>r.hash()===root.hash()))roots.push(root);
      if(!roots.length)return;
      // Enhanced rows have their own labels; this path is the native-lyrics fallback.
      if(lines.length&&pref("nativePage")&&(bvlViews("UIScrollView")||[]).some(v=>str(v.accessibilityIdentifier())==="com.bytevalley.lyrics.rows"&&!v.isHidden()&&Number(v.alpha())>0.01&&roots.some(root=>v.isDescendantOfView_(root)))){clear();return;}
      const owners=[];
      for(const name of ["Lyrics_TextElementImpl.LyricsLabelsView","_TtC22Lyrics_TextElementImpl16LyricsLabelsView","Lyrics_TextComponentImpl.LyricsCell","_TtC24Lyrics_TextComponentImpl10LyricsCell"])
        for(const owner of bvlViews(name)||[])if(owner.window()&&!owners.some(v=>v.hash()===owner.hash()))owners.push(owner);
      const target=nativeChineseTarget();
      for(const label of (bvlViews("UILabel")||[]).slice(0,200)){
        if(!roots.some(root=>label.isDescendantOfView_(root)))continue;
        const controlClass=cls("UIControl");let ancestor=label,controlLabel=false;
        if(controlClass)for(let i=0;ancestor&&i<12;i++,ancestor=ancestor.superview())if(ancestor.isKindOfClass_(controlClass)){controlLabel=true;break;}
        if(controlLabel)continue;
        const key=label.hash(),current=str(label.text());if(!current.trim())continue;
        const previous=labels.get(key),original=previous&&current===previous.rendered?previous.original:current;
        const nativeRow=owners.some(owner=>label.isDescendantOfView_(owner));
        const rendered=nativeLyricText(original,target,nativeRow);if(rendered!==current)setLabel(label,rendered,current);
        labels.set(key,{label,original,rendered});
      }
      for(const[key,entry]of labels)if(!entry.label.window())labels.delete(key);
    }catch(e){const message=str(e);if(message!==lastIssue){lastIssue=message;log("原生歌词文字适配",message)}}
  }
  every(2,poll);
  onPrefs(()=>{const previous=effectiveTranslate();nativeLanguageOverride="";readerTargetOverride="";if(previous!==effectiveTranslate())refreshCurrentLyrics();poll()});
  onSwitch(on=>{if(!on)clear();else poll()});poll();
}
