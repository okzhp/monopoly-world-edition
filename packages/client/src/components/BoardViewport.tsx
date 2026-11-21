import React,{useRef,useState,useEffect} from 'react';
import {FIXED_BOARD_SIZE} from '../utils/boardLayout.js';
import {MOBILE_ADAPTATION_ENABLED} from '../utils/presentation.js';
export function BoardViewport({children,overlay}:{children:React.ReactNode;overlay:React.ReactNode}) {
 const root=useRef<HTMLDivElement>(null), pointers=useRef(new Map<number,{x:number;y:number}>());
 const drag=useRef({x:0,y:0,d:0,z:1,px:0,py:0,moved:false});
 const [mobile,setMobile]=useState(false),[fit,setFit]=useState(1),[view,setView]=useState({z:1,x:0,y:0});
 useEffect(()=>{const resize=()=>{const small=MOBILE_ADAPTATION_ENABLED && (window.innerWidth<=760 || (window.innerWidth<=960 && window.innerHeight<=600));setMobile(small);if(root.current)setFit(Math.min(root.current.clientWidth/FIXED_BOARD_SIZE.width,root.current.clientHeight/FIXED_BOARD_SIZE.height));};resize();window.addEventListener('resize',resize);const observer=typeof ResizeObserver!=='undefined'?new ResizeObserver(resize):null;if(root.current)observer?.observe(root.current);return()=>{observer?.disconnect();window.removeEventListener('resize',resize);};},[]);
 const distance=()=>{const p=[...pointers.current.values()];return p.length===2?Math.hypot(p[0].x-p[1].x,p[0].y-p[1].y):0;};
 return <div ref={root} className={`board-viewport w-full h-full min-h-0 relative select-none flex ${mobile?'overflow-hidden':'overflow-auto'}`}
 onClickCapture={e=>{if(drag.current.moved){e.stopPropagation();drag.current.moved=false;}}}
 onPointerDown={e=>{if(!mobile||(e.target as HTMLElement).closest('button,input,select'))return;e.currentTarget.setPointerCapture(e.pointerId);pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});drag.current={x:e.clientX,y:e.clientY,d:distance(),z:view.z,px:view.x,py:view.y,moved:false};}}
 onPointerMove={e=>{if(!mobile||!pointers.current.has(e.pointerId))return;pointers.current.set(e.pointerId,{x:e.clientX,y:e.clientY});const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>6)drag.current.moved=true;const d=distance();if(d&&drag.current.d)setView(v=>({...v,z:Math.max(1,Math.min(4,drag.current.z*d/drag.current.d))}));else setView(v=>({...v,x:Math.max(-FIXED_BOARD_SIZE.width*fit*v.z/2,Math.min(FIXED_BOARD_SIZE.width*fit*v.z/2,drag.current.px+dx)),y:Math.max(-FIXED_BOARD_SIZE.height*fit*v.z/2,Math.min(FIXED_BOARD_SIZE.height*fit*v.z/2,drag.current.py+dy))}));}}
 onPointerUp={e=>pointers.current.delete(e.pointerId)} onPointerCancel={e=>pointers.current.delete(e.pointerId)}>
 <div className="relative inline-flex items-center justify-center shrink-0 m-auto board-surface" style={mobile?{position:'absolute',left:'50%',top:'50%',width:FIXED_BOARD_SIZE.width,height:FIXED_BOARD_SIZE.height,transform:`translate(-50%,-50%) translate(${view.x}px,${view.y}px) scale(${fit*view.z})`}:undefined}>
 {children}{!mobile&&overlay}</div>
 {mobile&&<><div className="map-zoom-controls"><button aria-label="缩小棋盘" onClick={()=>setView(v=>({...v,z:Math.max(1,v.z-.5)}))}>−</button><button onClick={()=>setView({z:1,x:0,y:0})}>全图</button><button aria-label="放大棋盘" onClick={()=>setView(v=>({...v,z:Math.min(4,v.z+.5)}))}>＋</button></div>{overlay}</>}
 </div>;
}
