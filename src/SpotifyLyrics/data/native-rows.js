// Pure JS display adapter INSIDE existing Spotify lyric content views.
// Never replaces the controller or modifies the original Swift table's data source.
function installNativeLyricsRows(){
  const entries=new Map(),nativeDecisions=new Map(),emptyCards=new Map(),emptyFailures=new Map();let decisionTrack="",lastIssue="",lastSurface="",lastTree="";
  const fullNames=["Lyrics_FullscreenElementPageImpl.LyricsView","_TtC32Lyrics_FullscreenElementPageImpl10LyricsView"];
  const pageNames=["Lyrics_FullscreenElementPageImpl.FullscreenView","_TtC32Lyrics_FullscreenElementPageImpl14FullscreenView"];
  const textNames=["Lyrics_TextComponentImpl.LyricsView","_TtC24Lyrics_TextComponentImpl10LyricsView","Lyrics_TextElementImpl.LyricsTextView","_TtC22Lyrics_TextElementImpl14LyricsTextView"];
  const cardNames=["Lyrics_NPVElementsKitImpl.LyricsElementWrapperView","Lyrics_CardElementImpl.CardView","_TtC22Lyrics_CardElementImpl8CardView"];
  const owned="com.bytevalley.lyrics.rows";
  function roots(names){const out=[];for(const name of names)for(const v of bvlViews(name)||[])if(v.window()&&!out.some(x=>x.hash()===v.hash()))out.push(v);return out;}
  function restore(entry){for(const item of entry.originals){item.view.setAlpha_(item.alpha);item.view.setUserInteractionEnabled_(item.interaction);}}
  function cleanupPrevious(scrolls=bvlViews("UIScrollView")||[]){
    let cleaned=0;
    for(const panel of scrolls){
      if(Array.from(entries.values()).some(entry=>entry.scroll.hash()===panel.hash()))continue;
      if(str(panel.accessibilityIdentifier())!==owned)continue;
      const parent=panel.superview();if(!parent){panel.removeFromSuperview();continue;}
      let saved=null;try{saved=JSON.parse(str(panel.accessibilityValue()));}catch(_){}
      const siblings=parent.subviews()||[];
      if(saved&&saved.owner===owned&&Array.isArray(saved.originals)){
        for(const item of saved.originals){const v=siblings.find(v=>v.hash()===item.hash);if(v){v.setAlpha_(item.alpha);v.setUserInteractionEnabled_(item.interaction);}}
      }else{
        // Legacy versions did not save restoration metadata. Recover only native scroll siblings of our own panel.
        for(const v of siblings)if(v.hash()!==panel.hash()&&str(v.accessibilityIdentifier())!==owned&&v.isKindOfClass_(cls("UIScrollView"))&&Number(v.alpha())===0){v.setAlpha_(1);v.setUserInteractionEnabled_(true);}
      }
      panel.removeFromSuperview();cleaned++;
    }
    if(cleaned)log("原生歌词正文","已恢复并清理旧覆盖层",{count:cleaned});
  }
  function remove(entry){
    cls("NSLayoutConstraint").deactivateConstraints_(entry.constraints);entry.scroll.removeFromSuperview();
    restore(entry);
  }
  function clear(){for(const e of entries.values())remove(e);entries.clear();for(const e of emptyCards.values())restoreEmpty(e);emptyCards.clear();emptyFailures.clear();}
  const emptyBodyID="com.bytevalley.lyrics.empty-body",emptyHeightID="com.bytevalley.lyrics.empty-height";
  function wrapperConstraints(wrapper){const parent=wrapper.superview();return [...(wrapper.constraints()||[]),...(parent?parent.constraints()||[]:[])];}
  function priority(constraint,value){const installed=constraint.isActive();if(installed)constraint.setActive_(false);try{constraint.setPriority_(value);}finally{if(installed)constraint.setActive_(true);}}
  function restoreEmpty(entry){
    try{entry.body.removeFromSuperview();if(entry.height)entry.height.setActive_(false);
      for(const item of entry.changed||[])priority(item.constraint,item.priority);
      entry.wrapper.setHidden_(entry.hidden);entry.wrapper.layoutIfNeeded();const parent=entry.wrapper.superview();if(parent)parent.layoutIfNeeded();
    }catch(e){log("空歌词槽位恢复",str(e));}
  }
  function cleanupEmpty(){
    for(const body of bvlViews("UIView")||[])try{
      if(str(body.accessibilityIdentifier())!==emptyBodyID)continue;
      const wrapper=body.superview();if(!wrapper)continue;
      const saved=JSON.parse(str(body.accessibilityValue()));if(saved.owner!==emptyBodyID)continue;
      const constraints=wrapperConstraints(wrapper),changed=[];
      for(const constraint of constraints){if(str(constraint.identifier())===emptyHeightID)constraint.setActive_(false);const value=(saved.changed||[]).find(v=>v.hash===constraint.hash());if(value)changed.push({constraint,priority:value.priority});}
      restoreEmpty({body,wrapper,hidden:saved.hidden,changed});
    }catch(e){log("空歌词槽位清理",str(e));}
  }
  function emptyBodies(){
    for(const[key,entry]of emptyCards)if(entry.track!==track||!entry.wrapper.window()){restoreEmpty(entry);emptyCards.delete(key);}
    const selected=new Map();
    const normalCards=roots(["Lyrics_CardElementImpl.CardView","_TtC22Lyrics_CardElementImpl8CardView"]).filter(bvlViewVisible);
    const nativeRows=roots(["Lyrics_TextElementImpl.LyricsLabelsView","_TtC22Lyrics_TextElementImpl16LyricsLabelsView","Lyrics_TextComponentImpl.LyricsCell","_TtC24Lyrics_TextComponentImpl10LyricsCell"]).filter(bvlViewVisible);
    const populatedWindows=new Set(nativeRows.filter(view=>normalCards.some(card=>view.isDescendantOfView_(card))).map(view=>view.window().hash()));
    for(const entry of entries.values())if(entry.kind==="card"&&str(entry.anchor.accessibilityIdentifier())!==emptyBodyID&&bvlViewVisible(entry.anchor))populatedWindows.add(entry.anchor.window().hash());
    const tree=bvlUIKitTree();
    const wrappers=roots(["Lyrics_NPVElementsKitImpl.LyricsElementWrapperView"]).sort((a,b)=>tree.findIndex(v=>v.view.hash()===a.hash())-tree.findIndex(v=>v.view.hash()===b.hash()));
    for(const wrapper of wrappers){
      const key=wrapper.hash(),win=wrapper.window(),parent=wrapper.superview();if(!win||!parent||selected.has(win.hash())||populatedWindows.has(win.hash()))continue;
      let liveHost=parent;for(let i=0;liveHost&&!bvlViewVisible(liveHost)&&i<6;i++)liveHost=liveHost.superview();if(!liveHost||!bvlViewVisible(liveHost))continue;
      const box=wrapper.bounds();if(!bvlRect(box)||Number(box[2])<100||Number(box[3])>1&&!emptyCards.has(key))continue;
      const rect=bvlWindowRect(wrapper),windowBox=win.bounds();if(rect[1]<0||rect[1]>Number(windowBox[3])-60)continue;
      // Only expand the live player branch, never a cached controller behind it.
      try{const hit=win.hitTest_withEvent_([rect[0]+rect[2]/2,rect[1]+1],null);if(hit&&!hit.isDescendantOfView_(liveHost)&&!liveHost.isDescendantOfView_(hit))continue;}catch(_){}
      if(emptyFailures.get(key)===track)continue;
      selected.set(win.hash(),key);
      if(emptyCards.has(key)){wrapper.setHidden_(false);continue;}
      let entry={wrapper,track,hidden:wrapper.isHidden(),changed:[],body:null,height:null};
      try{
        wrapper.setHidden_(false);
        for(const constraint of wrapperConstraints(wrapper)){
          const item=constraint.firstItem();
          if(item&&item.hash()===key&&Number(constraint.firstAttribute())===8&&!constraint.secondItem()&&Number(constraint.relation())===0&&Number(constraint.constant())===0&&Number(constraint.priority())>=999){entry.changed.push({constraint,priority:constraint.priority()});priority(constraint,749);}
        }
        const height=wrapper.heightAnchor().constraintGreaterThanOrEqualToConstant_(300);entry.height=height;height.setIdentifier_(emptyHeightID);height.setPriority_(999);height.setActive_(true);
        parent.layoutIfNeeded();wrapper.layoutIfNeeded();
        if(Number(wrapper.bounds()[3])<100||Number(parent.bounds()[3])<100)throw Error("原歌词槽位仍被布局收起，保留原界面");
        const body=cls("UIView").alloc().initWithFrame_([0,48,Number(box[2]),Number(wrapper.bounds()[3])-48]);entry.body=body;body.setAccessibilityIdentifier_(emptyBodyID);body.setTranslatesAutoresizingMaskIntoConstraints_(false);
        body.setAccessibilityValue_(JSON.stringify({owner:emptyBodyID,hidden:entry.hidden,changed:entry.changed.map(v=>({hash:v.constraint.hash(),priority:v.priority}))}));wrapper.addSubview_(body);
        cls("NSLayoutConstraint").activateConstraints_([body.leadingAnchor().constraintEqualToAnchor_(wrapper.leadingAnchor()),body.trailingAnchor().constraintEqualToAnchor_(wrapper.trailingAnchor()),body.topAnchor().constraintEqualToAnchor_constant_(wrapper.topAnchor(),48),body.bottomAnchor().constraintEqualToAnchor_(wrapper.bottomAnchor())]);
        wrapper.layoutIfNeeded();emptyCards.set(key,entry);log("原生歌词正文","已恢复收起的原歌词槽位",{height:wrapper.bounds()[3],count:lines.length,title:currentSong&&currentSong.title});
      }catch(e){if(!entry.body)entry.body={removeFromSuperview(){}};restoreEmpty(entry);emptyFailures.set(key,track);selected.delete(win.hash());log("原生歌词正文",str(e));}
    }
    for(const[key,entry]of emptyCards)if(selected.get(entry.wrapper.window().hash())!==key){restoreEmpty(entry);emptyCards.delete(key);}
    return Array.from(emptyCards.values(),v=>v.body);
  }
  function keepNative(target){
    if(entries.has(target.anchor.hash()))return false;
    if(decisionTrack!==track){nativeDecisions.clear();decisionTrack=track;}
    const key=target.anchor.hash();if(nativeDecisions.has(key))return nativeDecisions.get(key);
    const labels=(bvlViews("UILabel")||[]).filter(v=>v.isDescendantOfView_(target.anchor)&&str(v.accessibilityIdentifier())!==owned&&/\p{L}/u.test(str(v.text())));
    const owners=roots(["Lyrics_TextElementImpl.LyricsLabelsView","_TtC22Lyrics_TextElementImpl16LyricsLabelsView","Lyrics_TextComponentImpl.LyricsCell","_TtC24Lyrics_TextComponentImpl10LyricsCell"]).filter(v=>v.isDescendantOfView_(target.anchor));
    const identity=value=>str(typeof script==="function"?script(value,"简体"):value).replace(/\s+/g,"").toLowerCase();
    const known=new Set(lines.map(row=>identity(row.a)));let matched=0;
    for(const v of labels)if(known.has(identity(v.text())))matched++;
    const preserve=matched>=2||owners.length>0&&labels.length>=2;
    nativeDecisions.set(key,preserve);
    if(preserve)log("原生歌词正文","保持原生正文，不在播放中途替换",{kind:target.kind,matched,owners:owners.length});
    return preserve;
  }
  function attach(root,kind,anchor=root,nativeOnly=null){
    const bounds=anchor.bounds();if(!bvlRect(bounds)||Number(bounds[2])<100||Number(bounds[3])<40)return null;
    const originalLabels=(bvlViews("UILabel")||[]).filter(label=>label.isDescendantOfView_(anchor)&&str(label.text()).trim());
    originalLabels.sort((a,b)=>Number(b.font().pointSize())-Number(a.font().pointSize()));
    const sample=originalLabels[0],font=sample?sample.font():cls("UIFont").boldSystemFontOfSize_(24),color=sample?sample.textColor():cls("UIColor").labelColor();
    const scroll=cls("UIScrollView").alloc().initWithFrame_([0,0,bounds[2],bounds[3]]);
    scroll.setAccessibilityIdentifier_(owned);scroll.setHidden_(true);scroll.setBackgroundColor_(cls("UIColor").clearColor());scroll.setClipsToBounds_(true);scroll.setContentInsetAdjustmentBehavior_(2);scroll.setScrollEnabled_(kind==="page");scroll.setTranslatesAutoresizingMaskIntoConstraints_(false);
    const originals=(nativeOnly?[nativeOnly]:(root.subviews()||[])).map(view=>({view,alpha:view.alpha(),interaction:view.isUserInteractionEnabled()}));
    scroll.setAccessibilityValue_(JSON.stringify({owner:owned,originals:originals.map(item=>({hash:item.view.hash(),alpha:item.alpha,interaction:item.interaction}))}));
    root.addSubview_(scroll);
    const constraints=[scroll.leadingAnchor().constraintEqualToAnchor_(anchor.leadingAnchor()),scroll.trailingAnchor().constraintEqualToAnchor_(anchor.trailingAnchor()),scroll.topAnchor().constraintEqualToAnchor_(anchor.topAnchor()),scroll.bottomAnchor().constraintEqualToAnchor_(anchor.bottomAnchor())];
    cls("NSLayoutConstraint").activateConstraints_(constraints);root.layoutIfNeeded();
    const entry={root,anchor,kind,scroll,originals,constraints,font,color,labels:[],rows:[],key:"",width:0,current:-1};entries.set(anchor.hash(),entry);
    log("原生歌词正文",kind==="page"?"已接入原歌词页正文容器":"已接入原歌词卡片正文容器");return entry;
  }
  function label(entry,text,secondary){
    const v=cls("UILabel").alloc().initWithFrame_([0,0,100,40]);v.setAccessibilityIdentifier_(owned);v.setText_(text);v.setNumberOfLines_(0);v.setBackgroundColor_(cls("UIColor").clearColor());v.setTextColor_(entry.color);
    v.setFont_(entry.font.fontWithSize_(secondary?16:24));entry.scroll.addSubview_(v);entry.labels.push(v);return v;
  }
  function render(entry,key){
    const box=entry.anchor.bounds(),width=Number(box&&box[2]);
    if(!bvlRect(box)||width<100||Number(box[3])<40){entry.scroll.setHidden_(true);restore(entry);return;}
    function height(label,w,minimum){const size=label.sizeThatFits_([w,10000]),h=Number(size&&size[1]);if(!Number.isFinite(h)||h<0||h>20000)throw Error("歌词行高度无效，恢复原文");return Math.max(minimum,h);}
    let readingAnchor=null;
    try{const offset=entry.scroll.contentOffset();let index=0;for(let i=0;i<entry.rows.length;i++)if(entry.rows[i].y<=Number(offset[1]))index=i;if(entry.rows[index])readingAnchor={index,distance:Number(offset[1])-entry.rows[index].y};}catch(_){}
    if(entry.key!==key){
      const sameTimeline=entry.track===track&&entry.rows.length===lines.length&&entry.rows.every((row,i)=>row.t===lines[i].t);
      if(sameTimeline){
        for(let i=0;i<lines.length;i++){
          const row=entry.rows[i],value=lines[i],supplement=extra(value);row.main.setText_(value.a);
          if(supplement&&!row.secondary)row.secondary=label(entry,supplement,true);
          if(row.secondary){row.secondary.setText_(supplement);row.secondary.setHidden_(!supplement);}
        }
      }else{
        for(const v of entry.labels)v.removeFromSuperview();entry.labels=[];
        entry.rows=lines.map(row=>({t:row.t,main:label(entry,row.a,false),secondary:extra(row)?label(entry,extra(row),true):null,y:0}));
        entry.footer=label(entry,"歌词增强",true);entry.current=-2;readingAnchor=null;
      }
      entry.track=track;entry.key=key;entry.width=0;log("原生歌词正文","已更新正文行",{kind:entry.kind,count:lines.length,title:currentSong&&currentSong.title,reusedRows:sameTimeline});
    }
    if(Math.abs(entry.width-width)>0.5){
      let y=12;const w=width-40;
      for(const row of entry.rows){row.y=y;const h=height(row.main,w,30);row.main.setFrame_([20,y,w,h]);y+=h;
        if(row.secondary&&!row.secondary.isHidden()){const h2=height(row.secondary,w,22);row.secondary.setFrame_([20,y+4,w,h2]);y+=h2+4;}
        y+=18;
      }
      entry.footer.setFrame_([20,y+12,w,24]);entry.scroll.setContentSize_([width,y+60]);entry.height=y+60;entry.width=width;
      if(readingAnchor&&entry.rows[readingAnchor.index]&&!entry.scroll.isDragging()&&!entry.scroll.isDecelerating()){
        const wanted=entry.rows[readingAnchor.index].y+readingAnchor.distance,limit=Math.max(0,entry.height-Number(box[3]));
        entry.scroll.setContentOffset_([0,Math.max(0,Math.min(wanted,limit))]);
      }
    }
    const panelBox=entry.scroll.bounds();
    if(!bvlRect(panelBox)||Number(panelBox[2])<100||Number(panelBox[3])<40){entry.scroll.setHidden_(true);restore(entry);return;}
    for(const item of entry.originals){item.view.setAlpha_(0);item.view.setUserInteractionEnabled_(false);}
    entry.scroll.setHidden_(false);entry.root.bringSubviewToFront_(entry.scroll);
    const current=lineNow(),index=current?lines.indexOf(current):-1;
    if(index!==entry.current){entry.current=index;
      for(let i=0;i<entry.rows.length;i++){const alpha=i===index?1:0.55;entry.rows[i].main.setAlpha_(alpha);if(entry.rows[i].secondary)entry.rows[i].secondary.setAlpha_(alpha);}
      if(index>=0&&!entry.scroll.isDragging()&&!entry.scroll.isDecelerating()){
        const height=Number(entry.anchor.bounds()[3]);const y=entry.rows[index].y-(entry.kind==="page"?height*0.25:0);entry.scroll.setContentOffset_([0,Math.max(0,Math.min(y,Math.max(0,entry.height-height)))]);
      }
    }
  }
  function poll(){
    if(!active||!pref("nativePage")||!lines.length){clear();return}if(typeof views!=="function")return;
    try{
      if(Number(cls("UIApplication").sharedApplication().applicationState())!==0)return;
      const allScrolls=bvlViews("UIScrollView")||[];cleanupPrevious(allScrolls);
      const recoveredBodies=emptyBodies();
      const rawPages=roots(pageNames),rawCards=roots(cardNames);
      const pages=rawPages.filter(bvlViewVisible),full=roots(fullNames).filter(bvlViewVisible),cards=rawCards.filter(bvlViewVisible),targets=[];
      const tables=[...(bvlViews("UITableView")||[]),...(bvlViews("UICollectionView")||[])];
      const nativeScrolls=allScrolls.filter(v=>str(v.accessibilityIdentifier())!==owned);
      const pageControls=(bvlViews("UIControl")||[]).filter(v=>{
        let title=str(v.accessibilityLabel());try{if(v.respondsToSelector_("currentTitle"))title+=" "+str(v.currentTitle());}catch(_){}
        return /(?:播放|暂停|暫停|关闭|關閉|\bplay\b|\bpause\b|\bclose\b)/i.test(title);
      });
      for(const page of pages){
        // Existing native tables are reliable even when a Swift wrapper class changed.
        const primary=tables.filter(v=>v.isDescendantOfView_(page)&&(bvlViewVisible(v)||entries.has(v.hash()))&&!pageControls.some(c=>c.isDescendantOfView_(v)));
        const candidates=primary.length?primary:nativeScrolls.filter(v=>v.isDescendantOfView_(page)&&(bvlViewVisible(v)||entries.has(v.hash()))&&!pageControls.some(c=>c.isDescendantOfView_(v)));
        const table=candidates.sort((a,b)=>Number(bvlViewVisible(b))-Number(bvlViewVisible(a))||Number(b.bounds()[2])*Number(b.bounds()[3])-Number(a.bounds()[2])*Number(a.bounds()[3]))[0];
        if(table&&table.superview())targets.push({root:table.superview(),anchor:table,nativeOnly:table,kind:"page"});
        else{const body=full.find(v=>v.isDescendantOfView_(page));if(body)targets.push({root:body,anchor:body,kind:"page"});}
      }
      // Also support the older full-page wrapper without a matching outer alias.
      if(!pages.length)for(const body of full)targets.push({root:body,anchor:body,kind:"page"});
      for(const root of [...roots(textNames),...recoveredBodies].filter(bvlViewVisible))if(!pages.some(page=>root.isDescendantOfView_(page))&&!full.some(page=>root.isDescendantOfView_(page))&&cards.some(card=>root.isDescendantOfView_(card))&&!targets.some(t=>root.isDescendantOfView_(t.root)))targets.push({root,anchor:root,kind:"card"});
      const distinct=targets.filter(target=>!targets.some(other=>other.kind===target.kind&&other.anchor.hash()!==target.anchor.hash()&&target.anchor.isDescendantOfView_(other.anchor)));
      targets.splice(0,targets.length,...distinct);
      for(const[k,e]of entries)if(!e.root.window()||!targets.some(t=>t.anchor.hash()===k)){remove(e);entries.delete(k);}
      const surface=JSON.stringify({rawPages:rawPages.length,pages:pages.length,legacyBodies:full.length,rawCards:rawCards.length,cards:cards.length,targets:targets.length});if(surface!==lastSurface){lastSurface=surface;log("原生歌词正文","可见容器",surface);
        if(!targets.length){const tree=bvlUIKitTree();const inventory=JSON.stringify({count:tree.length,classes:[...new Set(tree.map(v=>v.name).filter(n=>/lyric|hosting/i.test(n)))].slice(0,60)});if(inventory!==lastTree){lastTree=inventory;log("原生歌词视图目录",inventory);}}
        if(!targets.length&&(rawPages.length||rawCards.length))try{const v=rawPages[0]||rawCards[0];log("原生歌词几何","未显示容器",{bounds:v.bounds(),frame:v.frame(),windowBounds:v.window().bounds(),windowRect:bvlWindowRect(v),area:bvlVisibleArea(v)});}catch(e){log("原生歌词几何",str(e));}
      }
      const key=track+"|"+JSON.stringify(lines);
      for(const target of targets){if(keepNative(target))continue;const e=entries.get(target.anchor.hash())||attach(target.root,target.kind,target.anchor,target.nativeOnly);if(e)render(e,key);}
    }catch(e){clear();const message=str(e);if(message!==lastIssue){lastIssue=message;log("原生歌词正文",message)}}
  }
  if(typeof views==="function"){cleanupPrevious();cleanupEmpty();}
  every(0.5,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
