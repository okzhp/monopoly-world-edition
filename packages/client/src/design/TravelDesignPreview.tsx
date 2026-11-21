import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MonopolyEngine, getTile, type PlayerState, type TileRuntimeState } from '@monopoly/core';
import { DiceView } from '../components/DiceView.js';
import { PlayerCard } from '../components/PlayerCard.js';
import { computeBoardLayout, FIXED_BOARD_SIZE, formatCurrency } from '../utils/boardLayout.js';
import { paintTravelMat, paintTravelPawn, paintTravelSymbol, paintTravelTile, type TravelTileState } from './paintTravelBoard.js';
import { travelGroups, travelTheme, travelVariables } from './travelTheme.js';
import './travelPreview.css';

type Scenario = 'two' | 'four' | 'team' | 'debt';
const rects = computeBoardLayout(FIXED_BOARD_SIZE.width, FIXED_BOARD_SIZE.height);
const corner = rects[0].width;
const inner = { width: FIXED_BOARD_SIZE.width - 2 * corner, height: FIXED_BOARD_SIZE.height - 2 * corner };
const noop = () => {};

function ReviewCanvas({ width, height, paint, label }: {
  width: number; height: number; paint: (ctx: CanvasRenderingContext2D) => void; label: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * dpr); canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    ctx.scale(dpr, dpr); paint(ctx);
  }, [width, height, paint]);
  return <canvas ref={ref} style={{ width, height }} role="img" aria-label={label} />;
}

export default function TravelDesignPreview() {
  const [scenario, setScenario] = useState<Scenario>('two');
  const [paused, setPaused] = useState(false);
  const [selected, setSelected] = useState(6);
  const [tileState, setTileState] = useState<TravelTileState>('selected');
  const [highlightOwner, setHighlightOwner] = useState<string | null>(null);
  const [showNotice, setShowNotice] = useState(true);
  const [managed, setManaged] = useState<Set<string>>(new Set());
  const data = useMemo(() => {
    const count = scenario === 'two' ? 2 : 4;
    const colors = ['#ce6b5e', '#648fb9', '#b29a54', '#a48cba'];
    const engine = new MonopolyEngine(Array.from({ length: count }, (_, i) => ({
      id: `p${i + 1}`, name: `P${i + 1}`, color: colors[i], isAI: i > 1,
      teamId: scenario === 'team' ? (i % 2 ? 'B' : 'A') : undefined,
    })), { gameMode: scenario === 'team' ? 'TEAM_2V2' : 'FREE_FOR_ALL', turnTimeoutSeconds: 0 });
    engine.start();
    // Detached snapshots only: illustrative visual fixtures never enter the live engine.
    const snapshot = engine.getSnapshot();
    const tiles: TileRuntimeState[] = snapshot.tiles.map(tile => ({ ...tile }));
    const players: PlayerState[] = snapshot.players.map((p, i) => ({ ...p,
      cash: [8_000_000, 6_400_000, 7_250_000, 5_800_000][i],
      position: i === 0 ? 6 : 8, properties: [],
    }));
    for (const [id, owner, houses, mortgaged] of [[1, 0, 2, 0], [3, 1, 5, 0], [6, 0, 0, 0], [9, 1, 1, 1]]) {
      tiles[id] = { ...tiles[id], ownerId: players[owner].id, houses, isMortgaged: !!mortgaged };
      players[owner].properties.push(id);
    }
    return { engine, tiles, players };
  }, [scenario]);
  const left = data.players.filter((_, i) => i % 2 === 0);
  const right = data.players.filter((_, i) => i % 2 === 1);
  const card = (p: PlayerState) => <PlayerCard key={p.id} player={p} isCurrentTurn={p.id === 'p1'}
    engine={data.engine} tiles={data.tiles} pendingDebtAmount={scenario === 'debt' && p.id === 'p1' ? 9_000_000 : 0}
    isManaged={managed.has(p.id)} onHighlightChange={setHighlightOwner}
    onToggleManaged={p.isAI ? undefined : () => setManaged(old => {
      const next = new Set(old); if (next.has(p.id)) next.delete(p.id); else next.add(p.id); return next;
    })} />;
  const changeScenario = (value: Scenario) => { setScenario(value); setManaged(new Set()); };
  return <div className="travel-review" style={travelVariables as React.CSSProperties} data-game-paused={paused}>
    <header className="review-header">
      <div><span className="review-eyebrow">WORLD TOUR · MATERIAL STUDY 01</span><h1>世界旅行，落在一张实体棋盘上。</h1></div>
      <div className="review-header-end"><span className="review-status">视觉提案 · 待确认</span><a href="/">返回正式游戏 ↗</a></div>
    </header>
    <main>
      <div className="review-caption"><div><span className="review-section-number">01</span><h2>中央桌垫与操作区</h2><p>原尺寸三栏 · 开阔留白 · 低对比旅行暗纹</p></div>
        <div className="review-tools" aria-label="样板状态">
          {([['two', '双人'], ['four', '四人'], ['team', '2v2'], ['debt', '负债']] as const).map(([value, text]) =>
            <button key={value} aria-pressed={scenario === value} onClick={() => changeScenario(value)}>{text}</button>)}
          <button aria-pressed={paused} onClick={() => setPaused(p => !p)}>{paused ? '继续' : '暂停'}</button>
        </div>
      </div>
      <div className="review-scroll">
        <section className="review-center" style={{ width: inner.width, height: inner.height }} aria-label="中央区域视觉样板">
          <ReviewCanvas width={inner.width} height={inner.height} label="低饱和深青绿桌垫与织物纹理"
            paint={ctx => paintTravelMat(ctx, inner.width, inner.height)} />
          <div className="review-notice-anchor" style={{ top: FIXED_BOARD_SIZE.height / 2 - 260 + (460 * 2 / 3) / 4 - corner }}>
            {showNotice && <div className="review-notice"><span className="review-notice-icon">↗</span><span>P1 建筑+1</span></div>}
          </div>
          <div className="review-hud-position"><div className="board-hub-grid">
            <div className="player-list-panel" data-player-count={left.length}>
              {scenario === 'team' && <span className="review-team">A 队</span>}{left.map(card)}
            </div>
            <div className="review-console">
              <DiceView currentPlayer={data.players[0]} lastRoll={{ die1: 3, die2: 5, total: 8, isDoubles: false, consecutiveDoubles: 0 }}
                countdown={{ seconds: 15 }} turnPhase="TURN_START" mustRollAgain={false} consecutiveDoubles={0}
                disabled={paused} paused={paused} onRollDice={() => setShowNotice(v => !v)}
                onPayBail={noop} onUseJailCard={noop} onEndTurn={noop} canMortgage canUnmortgage={false}
                onToggleMortgageMode={() => setTileState(s => s === 'actionable' ? 'selected' : 'actionable')}
                debtControls={scenario === 'debt' ? <div className="review-debt">
                  <span>待付 $900 · 结算后现金 $-100</span><p>选择地产筹资</p>
                  <select aria-label="筹资地产样式预览"><option>马尔代夫 · 2级建筑</option><option>迪拜 · 空地</option></select>
                  <div><button disabled={paused}>拆卖一栋</button><button disabled={paused}>抵押所选地产</button></div>
                  <small>整体抵押保留建筑并冻结</small><button disabled>偿还债务</button>
                </div> : undefined} />
            </div>
            <div className="player-list-panel" data-player-count={right.length}>
              {scenario === 'team' && <span className="review-team">B 队</span>}{right.map(card)}
            </div>
          </div></div>
          {paused && <div className="review-paused" role="status"><strong>游戏已暂停</strong><span>此处预览暂停样式</span><button onClick={() => setPaused(false)}>继续</button></div>}
        </section>
      </div>
      <div className="review-footnote"><span>深青蓝磨砂面板 / 香槟金主操作 / 象牙白主信息</span><span>每栏 280 × 306.667 px · 下移 76.667 px</span></div>
      <div className="review-caption"><div><span className="review-section-number">02</span><h2>棋盘底边 · 连续地块材质样板</h2><p>正式 10 → 0 号顺序 · 原有几何 · Three.js 缓存模型</p></div><div className="review-tools">
        <button aria-pressed={tileState === 'selected'} onClick={() => setTileState('selected')}>选中</button>
        <button aria-pressed={tileState === 'actionable'} onClick={() => setTileState('actionable')}>可操作</button>
        <button aria-pressed={tileState === 'landing'} onClick={() => setTileState('landing')}>落点</button>
      </div></div>
      <div className="review-scroll">
        <div className="review-strip" style={{ width: FIXED_BOARD_SIZE.width, height: corner + 45 }}>
          <ReviewCanvas width={FIXED_BOARD_SIZE.width} height={corner + 45} label="普通城市、产权线与P铭牌、房屋、旅馆、棋子和抵押地产连续样板" paint={ctx => {
            ctx.fillStyle = travelTheme.matEdge; ctx.fillRect(0, 0, FIXED_BOARD_SIZE.width, 45);
            ctx.translate(0, 45 - rects[0].y);
            for (let id = 0; id <= 10; id++) {
              const rect = rects[id], runtime = data.tiles[id];
              const owner = data.players.find(p => p.id === runtime.ownerId);
              paintTravelTile(ctx, rect, getTile(id), runtime, owner,
                selected === id ? tileState : highlightOwner && owner?.id === highlightOwner ? 'selected' : 'normal');
              const occupants = data.players.filter(p => p.position === id);
              occupants.forEach((p, i) => {
                const multi = occupants.length > 1;
                const sx = multi ? (i % 2 ? 13 : -13) : 0;
                const sy = multi && occupants.length > 2 ? (i < 2 ? -17 : 0) : 0;
                paintTravelPawn(ctx, rect.centerX + sx, rect.y + 128 + sy, p, multi ? .5 : .7);
              });
            }
          }} />
          <div className="review-tile-hits" style={{ top: 45 }}>
            {rects.slice(0, 11).map(rect => <button key={rect.id} aria-label={`查看${getTile(rect.id).name}`} aria-pressed={selected === rect.id}
              style={{ left: rect.x, width: rect.width, height: rect.height }} onClick={() => setSelected(rect.id)} />)}
          </div>
        </div>
      </div>
      <div className="review-footnote"><span>内侧色带＝街区　·　外沿 3px 色线 + P 编号＝产权　·　抵押仍保留名称与价格</span><span>旅馆 36 × 45 · 骰子 96 × 96</span></div>
      <section className="review-details">
        <div className="review-functional"><span className="review-eyebrow">六类功能格 · 同一印刷语言</span><div>
          {([['GO', '起点'], ['JAIL', '探监 / 监狱'], ['FREE_PARKING', '免费停车场'], ['GO_TO_JAIL', '前往监狱'], ['CHANCE', '机会'], ['CHEST', '命运']] as const).map(([type, title]) =>
            <div key={type}><ReviewCanvas width={70} height={70} label={title} paint={ctx => paintTravelSymbol(ctx, type, 35, 35, 29)} /><span>{title}</span></div>)}
        </div></div>
        <div className="review-deed" style={{ '--deed-color': travelGroups[getTile(selected).colorGroup ?? 'LIGHT_BLUE'] } as React.CSSProperties}>
          <div><span>世界之旅 · 地契</span><strong>{getTile(selected).name}</strong></div>
          {getTile(selected).price ? <>
            <p><span>售价</span><strong>{formatCurrency(getTile(selected).price!)}</strong></p>
            <p><span>基础租金</span><strong>{getTile(selected).rentTiers ? formatCurrency(getTile(selected).rentTiers![0]) : '按既定规则'}</strong></p>
          </> : <p>{getTile(selected).description}</p>}
          <small>纸质地契材质示意 · 数值取自正式引擎</small>
        </div>
      </section>
      <footer className="review-footer">视觉评审样板：切换状态仅供样式预览，未接入正式对局操作、AI 或计时。正式界面待确认后统一实施。</footer>
    </main>
  </div>;
}
