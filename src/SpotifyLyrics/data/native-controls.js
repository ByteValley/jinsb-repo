// Keep Spotify's own translation icon, action handlers and menu presentation.
// Pure JS restores old plugin controls and observes the original menu structure.
const BVL_CONTROL_PREFIX="com.bytevalley.lyrics.ui.";
function installNativeLyricsToolbar(){
  if(typeof views!=="function")return;
  let until=Date.now()+120000,lastMenu="",lastLabels="",lastIssue="";
  const language=/^(?:关闭(?:翻译)?|關閉(?:翻譯)?|原文|简体中文|簡體中文|繁體中文|繁体中文|English|英语|英語|Türkçe|Turkish|土耳其语|日本語|日语|한국어|韩语|韓語|Off|Translate|翻译|翻譯)$/i;
  const text=view=>{let title="";try{if(view.respondsToSelector_("currentTitle"))title=str(view.currentTitle());}catch(_){}return title||str(view.accessibilityLabel());};
  function cleanup(){
    for(const control of bvlViews("UIControl")||[])try{
      if(str(control.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)){
        const parent=control.superview();
        if(parent){
          if(str(control.accessibilityLabel())==="翻译歌词")for(const sibling of parent.subviews()||[])if(!str(sibling.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)&&sibling.isKindOfClass_(cls("UIControl"))&&/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i.test(text(sibling))&&!sibling.isUserInteractionEnabled()){if(Number(sibling.alpha())===0)sibling.setAlpha_(1);sibling.setUserInteractionEnabled_(true);}
          const children=parent.subviews()||[];if(children.length>=6&&children.every(v=>str(v.accessibilityIdentifier()).startsWith(BVL_CONTROL_PREFIX)))parent.removeFromSuperview();
        }
        control.removeFromSuperview();continue;
      }
      if(control.respondsToSelector_("menu")&&control.respondsToSelector_("setMenu:")){
        const menu=control.menu();if(!menu)continue;
        const children=menu.children()||[];
        if(children.some(child=>child.respondsToSelector_("propertyList")&&(child.propertyList()||{}).owner===BVL_CONTROL_PREFIX)){
          control.setMenu_(null);control.setShowsMenuAsPrimaryAction_(false);control.setNeedsLayout();log("原生歌词控件","已移除旧系统菜单覆盖，恢复 Spotify 原动作");
        }
      }
    }catch(e){const message=str(e);if(message!==lastIssue){lastIssue=message;log("原生菜单恢复",message);}}
  }
  hook("UIApplication","sendAction:to:from:forEvent:",(self,orig,action,target,sender,event)=>{
    try{if(active&&sender){const title=text(sender);let owner=sender,inLyrics=false;for(let i=0;owner&&i<16;i++,owner=owner.superview())if(/lyric/i.test(str(owner.class().description()))){inLyrics=true;break;}
      if((inLyrics||language.test(title))&&/翻译|翻譯|translate|简体中文|簡體中文|繁體中文/i.test(title)){until=Date.now()+10000;lastMenu="";log("原生翻译入口",{class:str(sender.class().description()),title,action:str(action)});}
    }}catch(_){}
    return orig(action,target,sender,event);
  });
  function inspect(){
    if(!active||Date.now()>until)return;
    const labels=bvlViews("UILabel")||[];
    const menuLabels=labels.filter(label=>language.test(str(label.text()).trim())&&bvlViewVisible(label)).slice(0,20).map(label=>{const parents=[];let v=label;for(let i=0;v&&i<6;i++,v=v.superview())parents.push(str(v.class().description()));return {title:str(label.text()),parents};});
    const snapshot=JSON.stringify(menuLabels);if(menuLabels.length&&snapshot!==lastLabels){lastLabels=snapshot;log("Spotify 原翻译菜单标签",menuLabels);}
    const surfaces=[...(bvlViews("UITableView")||[]).map(view=>({view,kind:"table"})),...(bvlViews("UICollectionView")||[]).map(view=>({view,kind:"collection"}))];
    for(const {view,kind} of surfaces)try{
      if(!bvlViewVisible(view))continue;
      const cells=view.visibleCells()||[],rows=[];
      for(const cell of cells){const titles=labels.filter(label=>label.isDescendantOfView_(cell)).map(label=>str(label.text()).trim()).filter(title=>language.test(title));if(titles.length){const index=view.indexPathForCell_(cell);rows.push({row:index.row(),section:index.section(),titles,class:str(cell.class().description())});}}
      if(!rows.length||cells.length>20)continue;
      const delegate=view.delegate(),dataSource=view.dataSource();const record={kind,class:str(view.class().description()),delegate:delegate?str(delegate.class().description()):"",dataSource:dataSource?str(dataSource.class().description()):"",rows};
      const key=JSON.stringify(record);if(key!==lastMenu){lastMenu=key;log("Spotify 原翻译菜单结构",record);}
    }catch(e){const message=str(e);if(message!==lastIssue){lastIssue=message;log("原菜单结构读取",message);}}
  }
  cleanup();every(1,()=>{try{const app=cls("UIApplication");if(app&&Number(app.sharedApplication().applicationState())!==0)return;cleanup();inspect();}catch(e){const message=str(e);if(message!==lastIssue){lastIssue=message;log("原菜单观察",message);}}});onPrefs(cleanup);onSwitch(()=>cleanup());
  log("原生歌词控件","保留 Spotify 原图标和原菜单，已撤销自定义工具栏");
}
