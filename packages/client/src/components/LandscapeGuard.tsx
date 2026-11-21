import React,{useEffect,useState} from 'react';
export function LandscapeGuard({onChange}:{onChange:(blocked:boolean)=>void}) {
 const [blocked,setBlocked]=useState(false),[hint,setHint]=useState('请将手机横放，获得完整的棋盘与操作空间。');
 useEffect(()=>{const update=()=>{const value=window.innerWidth<=760&&window.innerHeight>window.innerWidth;setBlocked(value);onChange(value);};update();window.addEventListener('resize',update);return()=>window.removeEventListener('resize',update);},[onChange]);
 const rotate=async()=>{try{await document.documentElement.requestFullscreen?.();await (screen.orientation as ScreenOrientation & {lock?:(orientation:string)=>Promise<void>}).lock?.('landscape');}catch{}setHint('若未自动横屏，请开启系统自动旋转，然后横放手机。');};
 return blocked?<div className="landscape-guard" role="dialog" aria-label="请横屏游戏"><div><span className="rotate-phone">▯ ↻</span><h2>请横屏进行游戏</h2><p>{hint}</p><p>旋转期间游戏已暂停，不会倒计时或自动行动。</p><button onClick={rotate}>尝试全屏横屏</button></div></div>:null;
}
