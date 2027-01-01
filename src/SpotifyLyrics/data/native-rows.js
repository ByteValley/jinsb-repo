// Pure JS display adapter INSIDE existing Spotify lyric content views.
// Never replaces the controller or modifies the original Swift table's data source.
function installNativeLyricsRows(){
  const entries=new Map();let lastIssue="",lastSurface="",lastTree="";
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
  function clear(){for(const e of entries.values())remove(e);entries.clear();}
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
    if(entry.key!==key){for(const v of entry.labels)v.removeFromSuperview();entry.labels=[];
      entry.rows=lines.map(row=>({t:row.t,main:label(entry,row.a,false),secondary:extra(row)?label(entry,extra(row),true):null,y:0}));
      entry.footer=label(entry,"歌词增强",true);entry.key=key;entry.width=0;entry.current=-2;log("原生歌词正文","已更新正文行",{kind:entry.kind,count:lines.length,title:currentSong&&currentSong.title});
    }
    if(Math.abs(entry.width-width)>0.5){
      let y=12;const w=width-40;
      for(const row of entry.rows){row.y=y;const h=height(row.main,w,30);row.main.setFrame_([20,y,w,h]);y+=h;
        if(row.secondary){const h2=height(row.secondary,w,22);row.secondary.setFrame_([20,y+4,w,h2]);y+=h2+4;}
        y+=18;
      }
      entry.footer.setFrame_([20,y+12,w,24]);entry.scroll.setContentSize_([width,y+60]);entry.height=y+60;entry.width=width;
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
      for(const root of roots(textNames).filter(bvlViewVisible))if(!pages.some(page=>root.isDescendantOfView_(page))&&!full.some(page=>root.isDescendantOfView_(page))&&cards.some(card=>root.isDescendantOfView_(card))&&!targets.some(t=>root.isDescendantOfView_(t.root)))targets.push({root,anchor:root,kind:"card"});
      for(const[k,e]of entries)if(!e.root.window()||!targets.some(t=>t.anchor.hash()===k)){remove(e);entries.delete(k);}
      const surface=JSON.stringify({rawPages:rawPages.length,pages:pages.length,legacyBodies:full.length,rawCards:rawCards.length,cards:cards.length,targets:targets.length});if(surface!==lastSurface){lastSurface=surface;log("原生歌词正文","可见容器",surface);
        if(!targets.length){const tree=bvlUIKitTree();const inventory=JSON.stringify({count:tree.length,classes:[...new Set(tree.map(v=>v.name).filter(n=>/lyric|hosting/i.test(n)))].slice(0,60)});if(inventory!==lastTree){lastTree=inventory;log("原生歌词视图目录",inventory);}}
        if(!targets.length&&(rawPages.length||rawCards.length))try{const v=rawPages[0]||rawCards[0];log("原生歌词几何","未显示容器",{bounds:v.bounds(),frame:v.frame(),windowBounds:v.window().bounds(),windowRect:bvlWindowRect(v),area:bvlVisibleArea(v)});}catch(e){log("原生歌词几何",str(e));}
      }
      const key=track+"|"+JSON.stringify(lines);
      for(const target of targets){const e=entries.get(target.anchor.hash())||attach(target.root,target.kind,target.anchor,target.nativeOnly);if(e)render(e,key);}
    }catch(e){clear();const message=str(e);if(message!==lastIssue){lastIssue=message;log("原生歌词正文",message)}}
  }
  if(typeof views==="function")cleanupPrevious();
  every(0.5,poll);onPrefs(poll);onSwitch(on=>{if(!on)clear();else poll()});poll();
}
