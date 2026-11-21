import React,{useEffect,useState} from 'react';
import {soundFx} from '../utils/audio.js';
export function PresentationSettings(){
 const [open,setOpen]=useState(false),[volume,setVolume]=useState(soundFx.volume),[reduced,setReduced]=useState(false);
 useEffect(()=>{const saved=window.localStorage.getItem('world-tour-presentation');if(saved)try{const v=JSON.parse(saved);setVolume(v.volume??.5);setReduced(!!v.reduced);}catch{}},[]);
 useEffect(()=>{soundFx.volume=volume;document.documentElement.classList.toggle('reduced-motion',reduced);window.localStorage.setItem('world-tour-presentation',JSON.stringify({volume,reduced}));},[volume,reduced]);
 return <div className="presentation-settings"><button aria-expanded={open} onClick={()=>setOpen(!open)}>视听设置</button>{open&&<div className="settings-popover"><label>音效音量 <input aria-label="音效音量" type="range" min="0" max="1" step=".05" value={volume} onChange={e=>setVolume(Number(e.target.value))}/></label><label><input type="checkbox" checked={reduced} onChange={e=>setReduced(e.target.checked)}/> 减少动态效果</label><p>背景音乐暂未配置</p><button onClick={()=>setOpen(false)}>完成</button></div>}</div>;
}
