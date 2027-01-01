// UIKit geometry can be unavailable during transitions; don't silently drop every known lyric view.
let bvlGeometryIssue="";
function bvlRect(value){return value&&value.length===4&&Array.from(value).every(v=>Number.isFinite(Number(v)));}
function bvlWindowRect(view){
  try{const result=view.convertRect_toView_(view.bounds(),view.window());if(bvlRect(result)&&(!(Number(result[2])===0&&Number(result[3])===0)||!(Number(view.bounds()[2])>0)))return result;}catch(_){}
  const frame=view.frame();if(!bvlRect(frame))throw Error("UIView frame is unavailable");
  const out=Array.from(frame,Number);let parent=view.superview(),window=view.window();
  for(let i=0;parent&&i<32&&parent.hash()!==window.hash();i++,parent=parent.superview()){
    const f=parent.frame(),b=parent.bounds();if(!bvlRect(f)||!bvlRect(b))throw Error("UIView parent geometry is unavailable");out[0]+=Number(f[0])-Number(b[0]);out[1]+=Number(f[1])-Number(b[1]);
  }
  return out;
}
function bvlVisibleArea(view){
  try{
    const window=view.window();if(!window)return 0;let current=view;
    for(let i=0;current&&i<32;i++,current=current.superview())if(current.isHidden()||Number(current.alpha())<0.03)return 0;
    const a=bvlWindowRect(view),b=window.bounds();if(!bvlRect(a)||!bvlRect(b))throw Error("UIView visibility geometry is unavailable");
    return Math.max(0,Math.min(Number(a[0])+Number(a[2]),Number(b[0])+Number(b[2]))-Math.max(Number(a[0]),Number(b[0])))*Math.max(0,Math.min(Number(a[1])+Number(a[3]),Number(b[1])+Number(b[3]))-Math.max(Number(a[1]),Number(b[1])));
  }catch(e){const message=str(e);if(message!==bvlGeometryIssue){bvlGeometryIssue=message;log("原生歌词几何",message);}return 0;}
}
const bvlViewVisible=view=>bvlVisibleArea(view)>4;
