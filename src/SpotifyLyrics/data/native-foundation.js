// UIKit visibility and geometry; a cached view may still have a window after dismissal.
function bvlWindowRect(view){return view.convertRect_toView_(view.bounds(),view.window());}
function bvlVisibleArea(view){
  try{const window=view.window();if(!window)return 0;let current=view;for(let i=0;current&&i<32;i++,current=current.superview())if(current.isHidden()||Number(current.alpha())<0.03)return 0;
    const a=bvlWindowRect(view),b=window.bounds();return Math.max(0,Math.min(a[0]+a[2],b[0]+b[2])-Math.max(a[0],b[0]))*Math.max(0,Math.min(a[1]+a[3],b[1]+b[3])-Math.max(a[1],b[1]));
  }catch(_){return 0;}
}
const bvlViewVisible=view=>bvlVisibleArea(view)>4;
