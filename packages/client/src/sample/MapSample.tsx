import React, { useEffect, useReducer, useRef, useState } from 'react';
import { createSampleScene, type SampleScene } from './createSampleScene.js';
import { initialSample, PLAYER_COLORS, SAMPLE_TILES, sampleReducer } from './sampleState.js';
import { formatCurrency } from '../utils/boardLayout.js';
import { AnimatedMoney } from '../components/AnimatedMoney.js';
import { PresentationSettings } from '../components/PresentationSettings.js';
import { soundFx } from '../utils/audio.js';
import './sample.css';

export default function MapSample(){
  const [state,dispatch]=useReducer(sampleReducer,undefined,initialSample);
  const [steps,setSteps]=useState(3),[error,setError]=useState('');
  const host=useRef<HTMLDivElement>(null),labels=useRef<(HTMLButtonElement|null)[]>([]),api=useRef<SampleScene|null>(null),latest=useRef(state);
  latest.current=state;
  useEffect(()=>{
    if(!host.current)return;
    try{api.current=createSampleScene(host.current,labels.current as HTMLElement[],()=>latest.current,id=>dispatch({type:'select',tile:id}),()=>dispatch({type:'arrive'}));}
    catch(err){setError('当前环境无法创建三维场景，请开启浏览器硬件加速后重试。');console.error(err);}
    return ()=>{api.current?.dispose();api.current=null;};
  },[]);
  const tile=SAMPLE_TILES[state.selected],asset=state.assets[state.selected],busy=!!state.movement||state.paused;
  const groupBlocked=tile.colorGroup&&SAMPLE_TILES.some(t=>t.colorGroup===tile.colorGroup&&state.assets[t.id]?.owner===state.player&&state.assets[t.id].level>0);
  const canBuy=!!asset&&asset.owner===null&&(tile.price??Infinity)<=state.cash[state.player];
  const canBuild=tile.type==='PROPERTY'&&asset?.owner===state.player&&!asset.mortgaged&&asset.level<5;
  const canMortgage=asset?.owner===state.player&&!groupBlocked&&(!asset.mortgaged||state.cash[state.player]>=(tile.mortgageValue??0)*1.1);
  const action=(type:'buy'|'build'|'mortgage')=>{const next=sampleReducer(state,{type});if(next===state)return;dispatch({type});if(type==='build')soundFx.playBuild();else if(type==='buy')soundFx.playBuy();else soundFx.playCash();};
  return <main className="map-sample" data-game-paused={state.paused}>
    <header className="sample-header"><div><span className="sample-eyebrow">WORLD JOURNEY / 3D STUDY 01</span><h1>沿着海岸，开始世界之旅<span>交互样板</span></h1></div><a href="/">返回完整游戏 ↗</a></header>
    <div className="sample-workspace">
      <section className="sample-stage" aria-label="微缩岛屿地图">
        <div className="sample-stage-heading"><span>海岸启程</span><p>起点 — 机会 · 8 格场景</p></div>
        <div className="sample-scene" ref={host}>
          {SAMPLE_TILES.map(t=><button key={t.id} ref={el=>{labels.current[t.id]=el;}} className={`sample-label ${state.selected===t.id?'is-selected':''}`} onClick={()=>dispatch({type:'select',tile:t.id})} aria-label={`查看${t.name}`} aria-pressed={state.selected===t.id}>
            <span>{t.name}</span>{t.price&&<small>{formatCurrency(t.price)}{state.assets[t.id]?.owner!=null&&` · P${state.assets[t.id].owner!+1}`}</small>}
          </button>)}
        </div>
        {error&&<div className="sample-render-error" role="alert">{error}<a href="/">返回完整游戏</a></div>}
        <div className="sample-camera"><button onClick={()=>api.current?.zoom(-.15)} aria-label="缩小地图">−</button><button onClick={()=>api.current?.home()}>一键全图</button><button onClick={()=>api.current?.zoom(.15)} aria-label="放大地图">＋</button><button onClick={()=>api.current?.angle()}>切换俯角</button></div>
        <p className="sample-gesture">拖动平移 · 滚轮缩放 · 点击地块查看</p>
        <div className="sample-notice" role="status">{state.paused?'样板已暂停':state.notice}</div>
      </section>
      <aside className="sample-sidebar">
        <section className="sample-console sample-player-panel"><div className="sample-section-title">同行玩家 <span>点击切换</span></div>
          <div className="sample-players">{state.positions.map((position,p)=><button key={p} disabled={busy} aria-pressed={state.player===p} onClick={()=>dispatch({type:'player',player:p})} style={{'--player-color':PLAYER_COLORS[p]} as React.CSSProperties}><b>P{p+1}</b><span>{SAMPLE_TILES[position].name}<small><AnimatedMoney value={state.cash[p]}/></small></span></button>)}</div>
        </section>
        <section className="sample-console sample-actions"><div className="sample-section-title"><span><i style={{background:PLAYER_COLORS[state.player]}}/> P{state.player+1}</span><button onClick={()=>dispatch({type:'pause'})}>{state.paused?'继续':'暂停'}</button></div>
          <h2>{tile.name}</h2><p className="sample-asset-state">{asset ? (asset.owner===null?'无主地':`P${asset.owner+1}的${tile.type==='AIRPORT'?'火车站':'地产'}${asset.mortgaged?' · 已抵押':asset.level===5?' · 地标大厦':asset.level?` · ${asset.level}栋房屋`:''}`):tile.type==='GO'?'旅途从这里开始':'事件地块 · 样板仅查看'} </p>
          <div className="sample-price"><span>{tile.price?'售价':'地块编号'}</span><strong>{tile.price?formatCurrency(tile.price):String(tile.id).padStart(2,'0')}</strong></div>
          <div className="sample-asset-actions"><button disabled={busy||!canBuy} onClick={()=>action('buy')}>购买</button><button disabled={busy||!canBuild} onClick={()=>action('build')}>升级建筑</button><button disabled={busy||!canMortgage} onClick={()=>action('mortgage')}>{asset?.mortgaged?'赎回':'抵押'}</button></div>
          <div className="sample-move"><label>移动格数<select disabled={busy} value={steps} onChange={e=>setSteps(Number(e.target.value))}>{[1,2,3].map(n=><option key={n} value={n}>{n} 格</option>)}</select></label><button className="sample-primary" disabled={busy||state.positions[state.player]===7||!!error} onClick={()=>dispatch({type:'move',steps})}>{state.movement?'棋子移动中…':`前进 ${steps} 格 →`}</button></div>
        </section>
        <div className="sample-footnote"><p>独立视觉样板 · 不影响完整对局</p><p>建筑升级为免费预览；事件、租金与回合尚未接入。到达第 8 格即停。</p><button onClick={()=>dispatch({type:'reset'})}>↻ 重置样板</button></div>
      </aside>
    </div><PresentationSettings/>
  </main>;
}
