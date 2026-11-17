import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PlayerState, TileRuntimeState, TileDefinition, getTile } from '@monopoly/core';
import { computeBoardLayout, COLOR_GROUP_PALETTE, getTokenOffset } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';

interface BoardCanvasProps {
  players: readonly PlayerState[];
  tiles: readonly TileRuntimeState[];
  currentPlayerId: string;
  onTileClick: (tileId: number) => void;
  selectedTileId: number | null;
  movingPlayerId: string | null;
  targetPosition: number | null;
  freeParkingPool: number;
}

interface TokenAnimState {
  playerId: string;
  currentPos: number; // float representing current path position (e.g. 1.4)
  targetPos: number;
  isMoving: boolean;
  hopProgress: number; // 0 to 1 for current single hop
}

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  players,
  tiles,
  currentPlayerId,
  onTileClick,
  selectedTileId,
  freeParkingPool,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [canvasSize, setCanvasSize] = useState<number>(840);
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null);

  // 动画状态：每个玩家的平滑跳跃坐标与单格跳跃进度
  const animStatesRef = useRef<Map<string, TokenAnimState>>(new Map());
  const prevPlayerPosRef = useRef<Map<string, number>>(new Map());

  // 响应式尺寸计算
  useEffect(() => {
    const updateSize = () => {
      if (containerRef.current) {
        const { clientWidth, clientHeight } = containerRef.current;
        const available = Math.min(clientWidth, clientHeight || clientWidth);
        // 限制在 640 ~ 960 之间
        const clamped = Math.max(580, Math.min(940, available));
        setCanvasSize(clamped);
      }
    };

    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  // 监听玩家位置变化，触发跳跃队列
  useEffect(() => {
    players.forEach((p) => {
      const prevPos = prevPlayerPosRef.current.get(p.id);
      let anim = animStatesRef.current.get(p.id);

      if (!anim) {
        anim = {
          playerId: p.id,
          currentPos: p.position,
          targetPos: p.position,
          isMoving: false,
          hopProgress: 0,
        };
        animStatesRef.current.set(p.id, anim);
        prevPlayerPosRef.current.set(p.id, p.position);
      } else if (prevPos !== undefined && prevPos !== p.position) {
        // 位置发生了变化
        anim.targetPos = p.position;
        anim.isMoving = true;
        prevPlayerPosRef.current.set(p.id, p.position);
      }
    });
  }, [players]);

  // 绘制循环 (RequestAnimationFrame)
  useEffect(() => {
    let animFrameId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const boardSize = canvasSize;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = boardSize * dpr;
    canvas.height = boardSize * dpr;
    canvas.style.width = `${boardSize}px`;
    canvas.style.height = `${boardSize}px`;

    let lastTime = performance.now();

    const render = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. 清空画布
      ctx.fillStyle = '#0b1329';
      ctx.fillRect(0, 0, boardSize, boardSize);

      const rects = computeBoardLayout(boardSize);

      // 2. 绘制中央棋盘背景与水印
      const cornerSize = rects[0].width;
      const centerRect = {
        x: cornerSize,
        y: cornerSize,
        w: boardSize - 2 * cornerSize,
        h: boardSize - 2 * cornerSize,
      };

      // 中央区域渐变填充
      const centerGrad = ctx.createRadialGradient(
        boardSize / 2,
        boardSize / 2,
        50,
        boardSize / 2,
        boardSize / 2,
        centerRect.w / 1.4
      );
      centerGrad.addColorStop(0, '#132147');
      centerGrad.addColorStop(0.7, '#0b1329');
      centerGrad.addColorStop(1, '#080d1d');
      ctx.fillStyle = centerGrad;
      ctx.fillRect(centerRect.x, centerRect.y, centerRect.w, centerRect.h);

      // 中央装饰内边框
      ctx.strokeStyle = '#273863';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(centerRect.x + 8, centerRect.y + 8, centerRect.w - 16, centerRect.h - 16);

      // 中央大徽标与世界地图设计
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      // 浅色大富翁英文水印
      ctx.font = '900 48px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
      ctx.fillText('MONOPOLY', boardSize / 2, boardSize / 2 - 80);
      ctx.font = '700 24px -apple-system, BlinkMacSystemFont, sans-serif';
      ctx.fillText('WORLD EDITION', boardSize / 2, boardSize / 2 - 40);

      // 金色世界之旅徽章
      const titleGrad = ctx.createLinearGradient(
        boardSize / 2 - 120,
        boardSize / 2,
        boardSize / 2 + 120,
        boardSize / 2
      );
      titleGrad.addColorStop(0, '#f59e0b');
      titleGrad.addColorStop(0.5, '#fde68a');
      titleGrad.addColorStop(1, '#d97706');
      ctx.fillStyle = titleGrad;
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('大富翁 · 世界之旅', boardSize / 2, boardSize / 2 + 10);

      // 免费停车累计奖池浮雕卡
      if (freeParkingPool > 0) {
        const poolW = 220;
        const poolH = 46;
        const poolX = boardSize / 2 - poolW / 2;
        const poolY = boardSize / 2 + 55;

        ctx.fillStyle = 'rgba(245, 158, 11, 0.12)';
        ctx.strokeStyle = '#f59e0b';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        if (typeof ctx.roundRect === 'function') {
          ctx.roundRect(poolX, poolY, poolW, poolH, 8);
        } else {
          ctx.rect(poolX, poolY, poolW, poolH);
        }
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#fbbf24';
        ctx.font = '12px sans-serif';
        ctx.fillText('💰 免费停车场累计奖池', boardSize / 2, poolY + 16);
        ctx.font = 'bold 15px sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(`¥${freeParkingPool.toLocaleString()}`, boardSize / 2, poolY + 34);
      }
      ctx.restore();

      // 3. 绘制 40 格棋盘地块
      rects.forEach((rect) => {
        const tileDef = getTile(rect.id);
        const tileRuntime = tiles[rect.id];
        const isHovered = hoveredTileId === rect.id;
        const isSelected = selectedTileId === rect.id;
        const isCurrentPlayerHere = players.find((p) => p.id === currentPlayerId)?.position === rect.id;

        // 地块背景
        ctx.fillStyle = isHovered ? '#1e293b' : isSelected ? '#1b2d4f' : '#141d33';
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

        // 边框
        ctx.strokeStyle = isSelected ? '#f59e0b' : isHovered ? '#60a5fa' : '#273863';
        ctx.lineWidth = isSelected ? 2.5 : 1;
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

        // 当前行动玩家位置光环脉冲
        if (isCurrentPlayerHere) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.7)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4);
        }

        // 绘制地块内部属性（颜色条、建筑、地名、地价、角格）
        drawTileContent(ctx, rect, tileDef, tileRuntime, players);
      });

      // 4. 更新与绘制所有玩家棋子跳跃动画
      updateAndDrawTokens(ctx, rects, players, animStatesRef.current, dt);

      ctx.restore();
      animFrameId = requestAnimationFrame(render);
    };

    animFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameId);
  }, [canvasSize, tiles, players, currentPlayerId, hoveredTileId, selectedTileId, freeParkingPool]);

  // 鼠标点击地块
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const rects = computeBoardLayout(canvasSize);
    for (const r of rects) {
      if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
        soundFx.playHop();
        onTileClick(r.id);
        break;
      }
    }
  };

  // 鼠标悬停高亮
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const rects = computeBoardLayout(canvasSize);
    let hit: number | null = null;
    for (const r of rects) {
      if (x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height) {
        hit = r.id;
        break;
      }
    }
    setHoveredTileId(hit);
  };

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex items-center justify-center p-2 relative select-none"
    >
      <canvas
        ref={canvasRef}
        onClick={handleCanvasClick}
        onMouseMove={handleMouseMove}
        onMouseLeave={() => setHoveredTileId(null)}
        className="rounded-2xl shadow-2xl shadow-blue-950/60 cursor-pointer border border-slate-800 transition-transform active:scale-[0.999]"
      />
    </div>
  );
};

/**
 * 绘制单个地块内容（色组条、建筑、地名、地价、所有者标识）
 */
function drawTileContent(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition,
  runtime: TileRuntimeState | undefined,
  players: readonly PlayerState[]
) {
  const { x, y, width: w, height: h, side } = rect;

  // 1. 角格特殊渲染
  if (side === 'CORNER') {
    drawCornerTile(ctx, rect, def);
    return;
  }

  // 2. 普通地产：绘制顶部/内侧色块条
  if (def.type === 'PROPERTY' && def.colorGroup) {
    const palette = COLOR_GROUP_PALETTE[def.colorGroup] || { bg: '#64748b', border: '#475569', text: '#fff' };
    const barSize = 18; // 色条厚度

    ctx.save();
    ctx.fillStyle = palette.bg;

    if (side === 'BOTTOM') {
      ctx.fillRect(x, y, w, barSize);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, barSize);
      // 绘制房屋/地标
      drawHouses(ctx, x, y, w, barSize, runtime?.houses || 0);
    } else if (side === 'LEFT') {
      ctx.fillRect(x + w - barSize, y, barSize, h);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + w - barSize, y, barSize, h);
      drawHouses(ctx, x + w - barSize, y, barSize, h, runtime?.houses || 0, true);
    } else if (side === 'TOP') {
      ctx.fillRect(x, y + h - barSize, w, barSize);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y + h - barSize, w, barSize);
      drawHouses(ctx, x, y + h - barSize, w, barSize, runtime?.houses || 0);
    } else if (side === 'RIGHT') {
      ctx.fillRect(x, y, barSize, h);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, barSize, h);
      drawHouses(ctx, x, y, barSize, h, runtime?.houses || 0, true);
    }
    ctx.restore();
  }

  // 3. 所有者色环标识（右上角或内侧角落小圆点）
  if (runtime?.ownerId) {
    const owner = players.find((p) => p.id === runtime.ownerId);
    if (owner) {
      ctx.save();
      ctx.fillStyle = owner.color;
      ctx.beginPath();
      // 在色块条外围放一个拥有者徽章小圆点
      const badgeX = side === 'LEFT' ? x + 10 : side === 'RIGHT' ? x + w - 10 : x + w - 8;
      const badgeY = side === 'TOP' ? y + 10 : side === 'BOTTOM' ? y + h - 10 : y + 8;
      ctx.arc(badgeX, badgeY, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.restore();
    }
  }

  // 4. 抵押中状态遮罩
  if (runtime?.isMortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.2)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#ef4444';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('抵押中', rect.centerX, rect.centerY);
    ctx.restore();
    return;
  }

  // 5. 地名与价格文字绘制
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 图标或分类提示
  if (def.type === 'AIRPORT') {
    ctx.font = '14px sans-serif';
    ctx.fillText('✈️', rect.centerX, rect.centerY - 14);
  } else if (def.type === 'UTILITY') {
    ctx.font = '14px sans-serif';
    ctx.fillText(def.id === 12 ? '💧' : '⚡', rect.centerX, rect.centerY - 14);
  } else if (def.type === 'CHANCE') {
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('?', rect.centerX, rect.centerY - 12);
  } else if (def.type === 'CHEST') {
    ctx.font = '16px sans-serif';
    ctx.fillText('🧰', rect.centerX, rect.centerY - 12);
  } else if (def.type === 'TAX') {
    ctx.font = '14px sans-serif';
    ctx.fillText('⚖️', rect.centerX, rect.centerY - 14);
  }

  // 中文地名
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

  // 多行处理或截断
  const displayName = def.name;
  if (displayName.length > 5) {
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(displayName.slice(0, 4), rect.centerX, rect.centerY + (def.type === 'PROPERTY' ? 4 : 2));
    ctx.fillText(displayName.slice(4), rect.centerX, rect.centerY + (def.type === 'PROPERTY' ? 16 : 14));
  } else {
    ctx.fillText(displayName, rect.centerX, rect.centerY + (def.type === 'PROPERTY' ? 4 : 2));
  }

  // 价格或说明
  if (def.price) {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px sans-serif';
    const priceStr = def.price >= 10_000 ? `${def.price / 10_000}万` : `${def.price}`;
    const priceY = side === 'BOTTOM' ? y + h - 10 : side === 'TOP' ? y + 10 : rect.centerY + 24;
    ctx.fillText(`¥${priceStr}`, rect.centerX, priceY);
  } else if (def.taxAmount) {
    ctx.fillStyle = '#f87171';
    ctx.font = '9px sans-serif';
    ctx.fillText(`¥${def.taxAmount / 10_000}万`, rect.centerX, rect.centerY + 24);
  }

  ctx.restore();
}

/**
 * 绘制房屋与地标大厦
 */
function drawHouses(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  count: number,
  vertical: boolean = false
) {
  if (count <= 0) return;

  ctx.save();
  if (count === 5) {
    // 地标大厦 (Hotel/Landmark)：金色豪华大厦
    ctx.fillStyle = '#fbbf24';
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1;
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const size = 11;
    ctx.fillRect(cx - size / 2, cy - size / 2, size, size);
    ctx.strokeRect(cx - size / 2, cy - size / 2, size, size);

    ctx.fillStyle = '#b45309';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('H', cx, cy);
  } else {
    // 1 ~ 4 栋绿色小房子
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = '#14532d';
    ctx.lineWidth = 1;

    const houseSize = 6;
    const spacing = 2;
    const totalW = count * houseSize + (count - 1) * spacing;

    if (!vertical) {
      let startX = bx + (bw - totalW) / 2;
      const startY = by + (bh - houseSize) / 2;
      for (let i = 0; i < count; i++) {
        ctx.fillRect(startX, startY, houseSize, houseSize);
        ctx.strokeRect(startX, startY, houseSize, houseSize);
        startX += houseSize + spacing;
      }
    } else {
      const startX = bx + (bw - houseSize) / 2;
      let startY = by + (bh - totalW) / 2;
      for (let i = 0; i < count; i++) {
        ctx.fillRect(startX, startY, houseSize, houseSize);
        ctx.strokeRect(startX, startY, houseSize, houseSize);
        startY += houseSize + spacing;
      }
    }
  }
  ctx.restore();
}

/**
 * 绘制四个角格
 */
function drawCornerTile(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition
) {
  const { id, centerX: cx, centerY: cy } = rect;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (id === 0) {
    // 0: 起点 (GO)
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 24px sans-serif';
    ctx.fillText('GO ➡️', cx, cy - 14);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('领取薪资', cx, cy + 10);
    ctx.font = '10px sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText('+¥2,000,000', cx, cy + 26);
  } else if (id === 10) {
    // 10: 探监 / 监狱
    ctx.fillStyle = '#f97316';
    ctx.font = '18px sans-serif';
    ctx.fillText('⛓️ 监狱', cx, cy - 14);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '10px sans-serif';
    ctx.fillText('探监区 / 服刑', cx, cy + 12);
  } else if (id === 20) {
    // 20: 免费停车场
    ctx.fillStyle = '#eab308';
    ctx.font = '20px sans-serif';
    ctx.fillText('🚗 停车', cx, cy - 14);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 11px sans-serif';
    ctx.fillText('免费休息格', cx, cy + 12);
  } else if (id === 30) {
    // 30: 前往监狱
    ctx.fillStyle = '#dc2626';
    ctx.font = '22px sans-serif';
    ctx.fillText('👮 前往监狱', cx, cy - 14);
    ctx.fillStyle = '#f87171';
    ctx.font = '10px sans-serif';
    ctx.fillText('强制羁押', cx, cy + 12);
  }

  ctx.restore();
}

/**
 * 更新与渲染所有玩家跳跃动画与棋子
 */
function updateAndDrawTokens(
  ctx: CanvasRenderingContext2D,
  rects: ReturnType<typeof computeBoardLayout>,
  players: readonly PlayerState[],
  animStates: Map<string, TokenAnimState>,
  dt: number
) {
  // 统计每个格子上停留的玩家
  const tilePlayersMap = new Map<number, string[]>();

  players.forEach((p) => {
    if (p.isBankrupt) return;
    const anim = animStates.get(p.id);
    if (!anim) return;

    if (anim.isMoving) {
      // 逐格跳跃：步进速度
      const speed = 4.5; // 每秒跳跃格数
      anim.hopProgress += dt * speed;

      if (anim.hopProgress >= 1) {
        soundFx.playHop();
        anim.hopProgress = 0;
        anim.currentPos = (anim.currentPos + 1) % 40;
        if (anim.currentPos === anim.targetPos) {
          anim.isMoving = false;
        }
      }
    } else {
      anim.currentPos = p.position;
      anim.targetPos = p.position;
      anim.hopProgress = 0;
    }

    const currentTileId = Math.floor(anim.currentPos);
    const list = tilePlayersMap.get(currentTileId) || [];
    list.push(p.id);
    tilePlayersMap.set(currentTileId, list);
  });

  // 绘制各个玩家的棋子
  players.forEach((p) => {
    if (p.isBankrupt) return;
    const anim = animStates.get(p.id);
    if (!anim) return;

    const fromTile = rects[Math.floor(anim.currentPos)];
    const toTile = rects[(Math.floor(anim.currentPos) + 1) % 40];

    // 计算当前格内部的偏移，避免重叠
    const currentTileId = Math.floor(anim.currentPos);
    const occupants = tilePlayersMap.get(currentTileId) || [];
    const indexInTile = occupants.indexOf(p.id);
    const { dx, dy } = getTokenOffset(indexInTile, occupants.length, 12);

    let drawX: number;
    let drawY: number;
    let jumpOffset = 0;

    if (anim.isMoving) {
      const t = anim.hopProgress;
      // 线性插值
      drawX = fromTile.centerX + (toTile.centerX - fromTile.centerX) * t + dx;
      drawY = fromTile.centerY + (toTile.centerY - fromTile.centerY) * t + dy;
      // 抛物线跳跃弧高
      const maxJump = 22;
      jumpOffset = 4 * maxJump * t * (1 - t);
    } else {
      drawX = fromTile.centerX + dx;
      drawY = fromTile.centerY + dy;
    }

    ctx.save();

    // 1. 棋子阴影
    ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
    const shadowScale = anim.isMoving ? Math.max(0.6, 1 - jumpOffset / 30) : 1;
    ctx.beginPath();
    ctx.ellipse(drawX, drawY + 4, 8 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. 棋子实体（外圈光环 + 彩色实体球 + 编号/标志）
    const tokenRadius = 10;
    const tokenY = drawY - jumpOffset;

    // 外圈光晕
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(drawX, tokenY, tokenRadius, 0, Math.PI * 2);
    ctx.fill();

    // 渐变高光
    const highlight = ctx.createRadialGradient(
      drawX - 3,
      tokenY - 3,
      1,
      drawX,
      tokenY,
      tokenRadius
    );
    highlight.addColorStop(0, 'rgba(255, 255, 255, 0.7)');
    highlight.addColorStop(0.5, p.color);
    highlight.addColorStop(1, '#000000');
    ctx.fillStyle = highlight;
    ctx.beginPath();
    ctx.arc(drawX, tokenY, tokenRadius, 0, Math.PI * 2);
    ctx.fill();

    // 白色描边
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // 玩家首字符或 AI 标签
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(p.name.slice(0, 1), drawX, tokenY);

    ctx.restore();
  });
}
