let visualTime=0;
const buildingStages=new Map<string,{count:number;start:number}>();
import {modelFrame} from '../three/models.js';
import {BoardViewport} from './BoardViewport.js';
import React, { useLayoutEffect, useRef, useState } from 'react';
import { PlayerState, TileRuntimeState, TileDefinition, getTile } from '@monopoly/core';
import { computeBoardLayout, COLOR_GROUP_PALETTE, getTokenPlacement, getOwnershipMarkLayout, formatCurrency, getPlayerShortBadge, FIXED_BOARD_SIZE } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';
import { drawBoardArtwork } from '../utils/boardArtwork.js';
import { useGameColors, useColorGroupPalette } from '../theme/ColorTheme.js';
import { mixColor, type ColorGroupPalette } from '../theme/gameColors.js';
import { useGameViewport } from '../utils/gameViewport.js';
import { mobileColumns } from '../utils/mobileLayout.js';
import type { VisualMovement } from '../animations/EventPresentationQueue.js';

interface BoardCanvasProps {
  players: readonly PlayerState[];
  tiles: readonly TileRuntimeState[];
  onTileClick: (tileId: number) => void;
  selectedTileId: number | null;
  movingPlayerId: string | null;
  targetPosition: number | null;
  freeParkingPool: number;
  highlightTileIds?: number[];
  interactionMode?: 'MORTGAGE' | 'UNMORTGAGE' | null;
  onMovementComplete?: () => void;
  children?: React.ReactNode;
  paused?: boolean;
  movement?: VisualMovement|null;
  managedMotion?: boolean;
}

interface TokenAnimState {
  currentPos: number;
  targetPos: number;
  isMoving: boolean;
  hopProgress: number;
  direction?:number;
  stepsRemaining?:number;
  teleport?:boolean;
}

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  players,
  tiles,
  onTileClick,
  selectedTileId,
  freeParkingPool,
  highlightTileIds,
  interactionMode,
  onMovementComplete,
  children,
  paused = false,
  movement,
  managedMotion=false,
}) => {
  const { colors } = useGameColors();
  const palette = useColorGroupPalette();
  const viewport = useGameViewport();
  const mobileFit = mobileColumns(viewport.width, viewport.height).board / FIXED_BOARD_SIZE.width;
  const fontScale = viewport.mobile ? Math.min(1.55, Math.max(1, .54 / mobileFit)) : 1;
  const mortgageFontSize = viewport.mobile ? Math.round(20 * fontScale) : 13;
  const pausedRef=useRef(paused); pausedRef.current=paused;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The board and its columns keep their CSS-pixel dimensions on window resize.
  const canvasSize = FIXED_BOARD_SIZE;
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null);

  // 动画状态：每个玩家的平滑跳跃坐标与单格跳跃进度
  const animStatesRef = useRef<Map<string, TokenAnimState>>(new Map());
  const prevPlayerPosRef = useRef<Map<string, number>>(new Map());
  const wasAnyMovingRef = useRef<boolean>(false);
  const appliedMovementId = useRef<number>();

  // Install source positions before any canvas frame can see the updated snapshot.
  useLayoutEffect(() => {
    if (!movement) {
      appliedMovementId.current = undefined;
      if (managedMotion) wasAnyMovingRef.current = false;
    }
    players.forEach((p) => {
      const prevPos = prevPlayerPosRef.current.get(p.id);
      const anim = animStatesRef.current.get(p.id);

      if (!anim || (managedMotion && movement?.playerId !== p.id)) {
        animStatesRef.current.set(p.id, {
          currentPos: p.position,
          targetPos: p.position,
          isMoving: false,
          hopProgress: 0,
        });
      } else if (!managedMotion && prevPos !== undefined && prevPos !== p.position) {
        anim.targetPos = p.position;
        anim.isMoving = true;
        wasAnyMovingRef.current = true;
      }
      prevPlayerPosRef.current.set(p.id, p.position);
    });
    if (!movement || appliedMovementId.current === movement.id) return;
    appliedMovementId.current = movement.id;
    animStatesRef.current.set(movement.playerId, {
      currentPos: movement.from, targetPos: movement.to, isMoving: true, hopProgress: 0,
      direction: movement.steps < 0 ? -1 : 1, stepsRemaining: Math.abs(movement.steps), teleport: movement.teleport,
    });
    wasAnyMovingRef.current = true;
  }, [players, managedMotion, movement]);

  // 绘制循环 (RequestAnimationFrame)
  useLayoutEffect(() => {
    let animFrameId: number;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      // Non-visual environments still complete the same ordered movement contract.
      if(movement){const id=setTimeout(()=>onMovementComplete?.(),Math.max(1,Math.abs(movement.steps))*150);return ()=>clearTimeout(id);}
      return;
    }

    const boardWidth = canvasSize.width;
    const boardHeight = canvasSize.height;
      const dpr = viewport.mobile ? Math.min(2, window.devicePixelRatio || 1) : window.devicePixelRatio || 1;
    canvas.width = boardWidth * dpr;
    canvas.height = boardHeight * dpr;
    canvas.style.width = `${boardWidth}px`;
    canvas.style.height = `${boardHeight}px`;

    let lastTime = performance.now();

    const render = (time: number) => {
      const dt = pausedRef.current ? 0 : Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;
      visualTime += dt;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. 清空画布
      ctx.fillStyle = colors.board;
      ctx.fillRect(0, 0, boardWidth, boardHeight);

      const rects = computeBoardLayout(boardWidth, boardHeight);

      // 2. 浅蓝棋盘底板，保留低对比度纹理和边框。
      const cornerSize = rects[0].width;
      const centerRect = {
        x: cornerSize,
        y: cornerSize,
        w: boardWidth - 2 * cornerSize,
        h: boardHeight - 2 * cornerSize,
      };

      ctx.fillStyle = colors.board;
      ctx.fillRect(centerRect.x, centerRect.y, centerRect.w, centerRect.h);

      // 中央微弱方格纹理
      ctx.strokeStyle = 'rgba(69, 111, 143, 0.045)';
      ctx.lineWidth = 1;
      const gridSize = centerRect.w / 6;
      const gridHeight = centerRect.h / 6;
      for (let i = 1; i < 6; i++) {
        ctx.beginPath();
        ctx.moveTo(centerRect.x + i * gridSize, centerRect.y);
        ctx.lineTo(centerRect.x + i * gridSize, centerRect.y + centerRect.h);
        ctx.stroke();

        ctx.beginPath();
        ctx.moveTo(centerRect.x, centerRect.y + i * gridHeight);
        ctx.lineTo(centerRect.x + centerRect.w, centerRect.y + i * gridHeight);
        ctx.stroke();
      }

      // 中央装饰内边框
      ctx.strokeStyle = mixColor(colors.board, '#172b3a', .18);
      ctx.lineWidth = 2;
      ctx.strokeRect(centerRect.x + 4, centerRect.y + 4, centerRect.w - 8, centerRect.h - 8);

      // 3. 第一轮 (Pass 1)：绘制所有 40 格棋盘地块的基础底色、内容与暗化遮罩
      const isInteractionActive = !!interactionMode;

      rects.forEach((rect) => {
        const tileDef = getTile(rect.id);
        const tileRuntime = tiles[rect.id];
        const isHovered = hoveredTileId === rect.id;
        const isHighlighted = highlightTileIds?.includes(rect.id);

        ctx.save();

        // 基础地块背景 (需求 5：地皮底色浅灰色)
        ctx.fillStyle = isHovered ? '#fff6e3' : '#f4efe3';
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

        // 基础边框
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

        // 绘制地块内部属性（颜色条、明显小房子、地名、地价、角格）
        drawTileContent(ctx, rect, tileDef, tileRuntime, players.find(p => p.id === tileRuntime?.ownerId)?.color, palette, fontScale, mortgageFontSize);

        // 如果处于抵押/赎回模式且该地块不可操作，加盖暗化遮罩
        if (isInteractionActive && !isHighlighted) {
          ctx.fillStyle = 'rgba(11, 19, 41, 0.72)';
          ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        }

        ctx.restore();
      });

      // 4. 第二轮 (Pass 2)：在所有地块最顶层，重绘“高亮弹出”或“选中”的地块，确保 4 条边完整发光无相邻遮挡 (解决“只亮了一半”)
      rects.forEach((rect) => {
        const tileDef = getTile(rect.id);
        const tileRuntime = tiles[rect.id];
        const isSelected = selectedTileId === rect.id;
        const isHighlighted = highlightTileIds?.includes(rect.id);

        // 4.1 抵押/赎回模式下符合条件的地块：弹出放大 + 4 条边完整高亮金色/蓝色边框 + 顶部浮雕徽章
        if (isInteractionActive && isHighlighted) {
          ctx.save();
          const isMortgage = interactionMode === 'MORTGAGE';

          // 计算外扩坐标，确保不会溢出外侧画布边界
          const expand = 6;
          let drawX = rect.x - expand;
          let drawY = rect.y - expand;
          let drawW = rect.width + expand * 2;
          let drawH = rect.height + expand * 2;

          // 边缘保护：贴画布边缘的一侧不向外溢出，改为向棋盘内侧延伸
          if (rect.side === 'BOTTOM') {
            drawY = rect.y - expand * 1.5;
            drawH = rect.height + expand * 1.5;
            drawX = Math.max(1, rect.x - expand);
            drawW = Math.min(boardWidth - 2 - drawX, rect.width + expand * 2);
          } else if (rect.side === 'TOP') {
            drawY = Math.max(1, rect.y);
            drawH = rect.height + expand * 1.5;
            drawX = Math.max(1, rect.x - expand);
            drawW = Math.min(boardWidth - 2 - drawX, rect.width + expand * 2);
          } else if (rect.side === 'LEFT') {
            drawX = Math.max(1, rect.x);
            drawW = rect.width + expand * 1.5;
            drawY = Math.max(1, rect.y - expand);
            drawH = Math.min(boardHeight - 2 - drawY, rect.height + expand * 2);
          } else if (rect.side === 'RIGHT') {
            drawX = rect.x - expand * 1.5;
            drawW = rect.width + expand * 1.5;
            drawY = Math.max(1, rect.y - expand);
            drawH = Math.min(boardHeight - 2 - drawY, rect.height + expand * 2);
          }

          // 1) 360 度立体发光光晕
          ctx.shadowColor = isMortgage ? 'rgba(245, 158, 11, 0.95)' : 'rgba(56, 189, 248, 0.95)';
          ctx.shadowBlur = 24;

          // 2) 重新填充高亮纯白底色（盖住下方基础背景）
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(drawX, drawY, drawW, drawH);

          // 3) 内部内容按缩放区域重新绘制
          const adjustedRect = {
            ...rect,
            x: drawX,
            y: drawY,
            width: drawW,
            height: drawH,
            centerX: drawX + drawW / 2,
            centerY: drawY + drawH / 2,
          };
          drawTileContent(ctx, adjustedRect, tileDef, tileRuntime, players.find(p => p.id === tileRuntime?.ownerId)?.color, palette, fontScale, mortgageFontSize);

          // 4) 4 条边完整高亮边框 (3.5px)
          ctx.strokeStyle = isMortgage ? '#f59e0b' : '#0284c7';
          ctx.lineWidth = 3.5;
          ctx.strokeRect(drawX + 1.75, drawY + 1.75, drawW - 3.5, drawH - 3.5);

          ctx.restore();
        }
        // 4.2 非交互模式下，用户点击查看的地块：4 条边完整金色选中高亮框
        else if (!isInteractionActive && isSelected) {
          ctx.save();
          ctx.shadowColor = 'rgba(245, 158, 11, 0.85)';
          ctx.shadowBlur = 18;
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 3.5;
          ctx.strokeRect(rect.x + 1.75, rect.y + 1.75, rect.width - 3.5, rect.height - 3.5);
          ctx.restore();
        }
      });

      // 4. Keep the owner stripe inset, preserving the open central board.
      rects.forEach((rect) => {
        const tileRuntime = tiles[rect.id];
        if (tileRuntime?.ownerId) {
          const owner = players.find((p) => p.id === tileRuntime.ownerId);
          if (owner) drawOwnershipMark(ctx, rect, owner, !!tileRuntime.isMortgaged);
        }
      });

      // 5. 更新与绘制所有玩家国际象棋马 (Knight) 3D 棋子跳跃动画
      updateAndDrawTokens(
        ctx,
        rects,
        players,
        animStatesRef.current,
        dt,
        () => {
          if (wasAnyMovingRef.current && !pausedRef.current) {
            wasAnyMovingRef.current = false;
            onMovementComplete?.();
          }
        }
      );

      ctx.restore();
      animFrameId = requestAnimationFrame(render);
    };

    animFrameId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animFrameId);
  }, [canvasSize, tiles, players, hoveredTileId, selectedTileId, freeParkingPool, highlightTileIds, interactionMode, onMovementComplete,movement?.id,colors.board,palette,fontScale,mortgageFontSize,viewport.mobile]);

  // 鼠标点击地块
  const handleCanvasPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * canvasSize.width / rect.width;
    const y = (clientY - rect.top) * canvasSize.height / rect.height;

    const rects = computeBoardLayout(canvasSize.width, canvasSize.height);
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
    const x = (e.clientX - rect.left) * canvasSize.width / rect.width;
    const y = (e.clientY - rect.top) * canvasSize.height / rect.height;

    const rects = computeBoardLayout(canvasSize.width, canvasSize.height);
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
    <BoardViewport overlay={children} onBoardTap={handleCanvasPoint}>
        <canvas
          ref={canvasRef}
          data-testid="board-canvas"
          data-movement-from={movement?.from}
          data-movement-to={movement?.to}
          data-movement-steps={movement?.steps}
          onClick={event => handleCanvasPoint(event.clientX, event.clientY)}
          onMouseMove={viewport.mobile ? undefined : handleMouseMove}
          onMouseLeave={() => setHoveredTileId(null)}
          className="rounded-2xl cursor-pointer border transition-transform active:scale-[0.999] block"
          style={{ borderColor: 'var(--game-board-line, #c2c4c7)' }}
        />
    </BoardViewport>
  );
};

/**
 * 绘制单个地块内容（色组条、明显立体小房子、地名、地价、角格）
 */
function drawTileContent(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition,
  runtime: TileRuntimeState | undefined,
  ownerColor = '#16965e',
  palette: ColorGroupPalette = COLOR_GROUP_PALETTE,
  fontScale = 1,
  mortgageFontSize = 13
) {
  const { x, y, width: w, height: h, side } = rect;

  // Normalize only the top and bottom rows. Side tiles use their screen-aligned rectangles.
  if ((side === 'TOP' || side === 'BOTTOM') && Math.abs(h - 132) > 0.01) {
    const scale = h / 132;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawTileContent(ctx, {
      ...rect, x: 0, y: 0, width: w / scale, height: 132,
      centerX: w / scale / 2, centerY: 66,
    }, def, runtime, ownerColor, palette, fontScale, mortgageFontSize);
    ctx.restore();
    return;
  }

  drawTileFace(ctx, rect, def, runtime, ownerColor, palette, fontScale, mortgageFontSize);
}

function drawTileFace(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition,
  runtime: TileRuntimeState | undefined,
  ownerColor = '#16965e',
  colorPalette: ColorGroupPalette = COLOR_GROUP_PALETTE,
  fontScale: number,
  mortgageFontSize: number
) {
  const { x, y, width: w, height: h, side } = rect;

  const sideTile = side === 'LEFT' || side === 'RIGHT';
  if (drawBoardArtwork(ctx, def, x, y, w, h, fontScale)) return;

  // 2. 普通地产：绘制顶部/内侧色块条与明显的绿色小房子 (需求：增大50%土地颜色的面积，22 -> 33)
  const isProperty = def.type === 'PROPERTY' && !!def.colorGroup;
  const barSize = sideTile ? w / 4 : 33;

  if (isProperty && def.colorGroup) {
    const palette = colorPalette[def.colorGroup] || { bg: '#64748b', border: '#475569', text: '#fff' };

    ctx.save();
    ctx.fillStyle = palette.bg;

    if (side === 'BOTTOM') {
      ctx.fillRect(x, y, w, barSize);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, barSize);
      // 在加大的色条上明显表明当前建造的房子
      drawHouses(ctx, x, y, w, barSize, runtime?.houses || 0, false, ownerColor);
    } else if (side === 'LEFT') {
      ctx.fillRect(x + w - barSize, y, barSize, h);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + w - barSize, y, barSize, h);
      drawHouses(ctx, x + w - barSize, y, barSize, h, runtime?.houses || 0, true, ownerColor);
    } else if (side === 'TOP') {
      ctx.fillRect(x, y + h - barSize, w, barSize);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y + h - barSize, w, barSize);
      drawHouses(ctx, x, y + h - barSize, w, barSize, runtime?.houses || 0, false, ownerColor);
    } else if (side === 'RIGHT') {
      ctx.fillRect(x, y, barSize, h);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, barSize, h);
      drawHouses(ctx, x, y, barSize, h, runtime?.houses || 0, true, ownerColor);
    }
    ctx.restore();
  }

  // 3. 抵押中状态遮罩
  if (runtime?.isMortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.font = `bold ${mortgageFontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('抵押中', rect.centerX, rect.centerY);
    ctx.restore();
    return;
  }

  // 地名与价格使用同一阅读方向。
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const amount = def.price ?? def.taxAmount;
  const icon = def.type === 'AIRPORT' ? '🚆' : def.type === 'UTILITY' ? (def.id === 12 ? '⚡' : '💧') : def.type === 'TAX' ? '⚖️' : '';

  const isBottom = side === 'BOTTOM';
  const labelWidth = sideTile && isProperty ? w - barSize : w;
  const nameX = x + (side === 'RIGHT' && isProperty ? barSize : 0) + labelWidth / 2;
  const nameY = sideTile ? y + h * 0.73 :
    isProperty ? (isBottom ? y + barSize + (h - barSize) * 0.44 : y + (h - barSize) * 0.58) :
    y + (isBottom ? (amount ? 76 : 88) : (amount ? 98 : 86));
  const priceY = sideTile ? y + h * .22 : isBottom ? y + h - 25 : y + 26;
  const iconY = sideTile ? y + h * 0.48 : y + (isBottom ? (amount ? 36 : 48) : (amount ? 58 : 46));
  if (icon) {
    ctx.font = '22px sans-serif';
    ctx.fillText(icon, nameX, iconY);
  }

  ctx.fillStyle = '#0f172a';
  const nameSize = (def.name.length > 4 ? 15 : 18) * fontScale;
  ctx.font = nameSize + 'px "Microsoft YaHei", "PingFang SC", "Segoe UI", sans-serif';
  ctx.fillText(def.name, nameX, nameY, labelWidth - 10);

  if (amount !== undefined) {
    ctx.fillStyle = def.taxAmount ? '#b91c1c' : '#1e3a8a';
    ctx.font = 'bold ' + 17 * fontScale + 'px sans-serif';
    ctx.fillText(formatCurrency(amount).slice(1), nameX, priceY);
  }

  ctx.restore();
}

/**
 * 绘制单个明显的绿色立体小房子图标 (需求：盖的房屋加大一点)
 */
function drawHouse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  color: string
) {
  const frame=modelFrame('house',color);
  if(frame){ctx.drawImage(frame,cx-w*.85,cy-h*.8,w*1.7,h*1.6);return;}
  ctx.save();
  const roofH = h * 0.48;
  const bodyH = h * 0.52;
  const topY = cy - h / 2;
  const roofBaseY = topY + roofH;
  const bottomY = cy + h / 2;
  const halfW = w / 2;

  // 1. 房屋投影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, bottomY + 1.5, halfW * 0.95, 2.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 玩家色墙身与深色轮廓。
  ctx.fillStyle = color;
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.rect(cx - halfW * 0.85, roofBaseY, halfW * 1.7, bodyH);
  ctx.fill();
  ctx.stroke();

  // 门
  ctx.fillStyle = '#166534';
  ctx.fillRect(cx - halfW * 0.28, bottomY - bodyH * 0.65, halfW * 0.56, bodyH * 0.65);

  // 3. 玩家色立体斜面屋顶与白色高光边。
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + halfW * 1.15, roofBaseY);
  ctx.lineTo(cx - halfW * 1.15, roofBaseY);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

/**
 * 绘制所属玩家颜色的地标大厦。
 */
function drawHotel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  color: string
) {
  const frame=modelFrame('hotel',color);
  if(frame){ctx.drawImage(frame,cx-w*.85,cy-h*.8,w*1.7,h*1.6);return;}
  ctx.save();
  const halfW = w / 2;

  // 阴影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + h / 2 + 1.5, halfW * 0.95, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // 大厦楼体
  ctx.fillStyle = color;
  ctx.fillRect(cx - halfW, cy - h / 2, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - halfW, cy - h / 2, w, h);

  // 楼顶小塔
  ctx.fillStyle = color;
  ctx.fillRect(cx - halfW * 0.4, cy - h / 2 - 4, halfW * 0.8, 4);

  // 金黄小窗户
  ctx.fillStyle = '#fef08a';
  const winW = 3;
  const winH = 3;
  ctx.fillRect(cx - halfW * 0.65, cy - h / 4, winW, winH);
  ctx.fillRect(cx + halfW * 0.65 - winW, cy - h / 4, winW, winH);
  ctx.fillRect(cx - halfW * 0.65, cy + 1.5, winW, winH);
  ctx.fillRect(cx + halfW * 0.65 - winW, cy + 1.5, winW, winH);

  ctx.restore();
}

/**
 * 绘制玩家色建筑：1~4 栋房屋，5级为地标大厦。
 */
function drawHouses(
  ctx: CanvasRenderingContext2D,
  bx: number,
  by: number,
  bw: number,
  bh: number,
  count: number,
  vertical: boolean = false,
  ownerColor = '#16965e'
) {
  const matrix=ctx.getTransform();const key=matrix.e+':'+matrix.f+':'+bx+':'+by;let stage=buildingStages.get(key);if(!stage||stage.count!==count){stage={count,start:visualTime};buildingStages.set(key,stage);}
  if (count <= 0) return;

  ctx.save();
  const progress=Math.min(1,(visualTime-stage.start)/.32);const scale=1-Math.pow(1-progress,3)+Math.sin(progress*Math.PI)*.08;
  ctx.translate(bx+bw/2,by+bh/2);ctx.scale(Math.max(.01,scale),Math.max(.01,scale));ctx.translate(-bx-bw/2,-by-bh/2);

  if (count === 5) {
    // 5级：地标大厦，保留放大后的尺寸。
    const hotelW = 36;
    const hotelH = 45;
    drawHotel(ctx, bx + bw / 2, by + bh / 2, hotelW, hotelH, ownerColor);
    ctx.restore();
    return;
  }

  // 1 ~ 4 栋：玩家色立体房屋。
  const houseCount = Math.min(4, count);
  const houseW = Math.min(22,vertical ? bw-4 : (bw-(houseCount-1)*2)/houseCount);
  const houseH = Math.min(24,vertical ? (bh-(houseCount-1)*2)/houseCount : bh-4);
  const spacing = 2;

  if (!vertical) {
    const totalW = houseCount * houseW + (houseCount - 1) * spacing;
    let startX = bx + (bw - totalW) / 2 + houseW / 2;
    const centerY = by + bh / 2;
    for (let i = 0; i < houseCount; i++) {
      drawHouse(ctx, startX, centerY, houseW, houseH, ownerColor);
      startX += houseW + spacing;
    }
  } else {
    const totalH = houseCount * houseH + (houseCount - 1) * spacing;
    const centerX = bx + bw / 2;
    let startY = by + (bh - totalH) / 2 + houseH / 2;
    for (let i = 0; i < houseCount; i++) {
      drawHouse(ctx, centerX, startY, houseW, houseH, ownerColor);
      startY += houseH + spacing;
    }
  }
  ctx.restore();
}

function drawOwnershipMark(ctx: CanvasRenderingContext2D, rect: ReturnType<typeof computeBoardLayout>[number], owner: PlayerState, mortgaged: boolean) {
  const { strip } = getOwnershipMarkLayout(rect);
  ctx.save();
  ctx.globalAlpha = mortgaged ? 0.4 : 1;
  ctx.fillStyle = owner.color;
  ctx.fillRect(strip.x, strip.y, strip.width, strip.height);
  ctx.restore();
}

let knightTokenImage: HTMLImageElement | null = null;

function getKnightTokenImage(): HTMLImageElement | null {
  if (typeof window === 'undefined') return null;
  if (!knightTokenImage) {
    knightTokenImage = new Image();
    try {
      knightTokenImage.src = new URL('../assets/tokens/pawn_knight.png', import.meta.url).href;
    } catch {
      knightTokenImage.src = '/tokens/pawn_knight.png';
    }
  }
  return knightTokenImage;
}

if (typeof window !== 'undefined') {
  getKnightTokenImage();
}

/**
 * 需求 8：现代低多边形黑曜石几何雕塑战马 (Low-Poly Knight) 棋子标志物
 */
function drawChessKnightToken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  label: string,
  jumpOffset: number,
  sizeScale = 1
) {
  const frame=modelFrame('knight',color);
  // The model's ground projects to 89.43% of its transparent render, not the image bottom.
  if(frame){ctx.save();ctx.globalAlpha=.22;ctx.fillStyle='#06131a';ctx.beginPath();ctx.ellipse(x,y,Math.max(4,13*sizeScale-jumpOffset*.12),4*sizeScale,0,0,Math.PI*2);ctx.fill();ctx.restore();ctx.drawImage(frame,x-27*sizeScale,y-jumpOffset-62*sizeScale*.8943257571,54*sizeScale,62*sizeScale);ctx.fillStyle='white';ctx.font='bold 10px sans-serif';ctx.textAlign='center';ctx.fillText(label,x,y-jumpOffset+10);return;}
  ctx.save();
  ctx.translate(x,y);ctx.scale(sizeScale,sizeScale);x=0;y=0;jumpOffset/=sizeScale;

  // 1. 地面柔和椭圆阴影 (随跳跃高度动态收缩淡化)
  const shadowScale = Math.max(0.35, 1 - jumpOffset / 28);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.5 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 14 * shadowScale, 6.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 棋子实体 (跳跃位移)
  const tokenY = y - jumpOffset;

  // 3. 路线 A 核心：绘制玩家专属颜色的发光立体底托
  ctx.save();
  ctx.translate(x, tokenY + 3);

  // 底部霓虹光晕 (带当前行动玩家专属高饱和颜色)
  ctx.shadowColor = color;
  ctx.shadowBlur = 9;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, 15, 6.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0; // 重置阴影

  // 底托立体金属暗面
  ctx.fillStyle = '#090d16';
  ctx.beginPath();
  ctx.ellipse(0, 2, 13, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 底托表面微渐变
  const baseGrad = ctx.createLinearGradient(-12, -3, 12, 3);
  baseGrad.addColorStop(0, '#ffffff');
  baseGrad.addColorStop(0.25, color);
  baseGrad.addColorStop(1, '#05070a');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // 4. 绘制硬朗几何多面体黑曜石战马贴图
  const img = getKnightTokenImage();
  if (img && img.complete && img.naturalWidth > 0) {
    const renderWidth = 38;
    const renderHeight = 42;

    ctx.drawImage(
      img,
      x - renderWidth / 2,
      tokenY - renderHeight + 6,
      renderWidth,
      renderHeight
    );
  } else {
    // 降级兜底：深色低多边形剪影
    ctx.save();
    ctx.translate(x, tokenY);
    ctx.scale(1.2, 1.2);
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(3, 2);
    ctx.lineTo(2, -15);
    ctx.lineTo(-7, -10);
    ctx.lineTo(-5, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // 5. 玩家数字编号 (在发光底盘中央微雕印刻)
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 8px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x, tokenY + 2);

  ctx.restore();
}

/**
 * 更新与渲染所有玩家跳跃动画与 3D 国际象棋马棋子
 */

function updateAndDrawTokens(
  ctx: CanvasRenderingContext2D,
  rects: ReturnType<typeof computeBoardLayout>,
  players: readonly PlayerState[],
  animStates: Map<string, TokenAnimState>,
  dt: number,
  onMovementComplete?: () => void
) {
  let anyMoving = false;
  const tilePlayersMap = new Map<number, string[]>();

  players.forEach((p) => {
    if (p.isBankrupt) return;
    const anim = animStates.get(p.id);
    if (!anim) return;

    if (anim.isMoving) {
      anyMoving = true;
      const speed = 6.7;
      anim.hopProgress += dt * speed;

      if (anim.hopProgress >= 1) {
        soundFx.playHop();
        anim.hopProgress -= 1;
        anim.currentPos = anim.teleport?anim.targetPos:(anim.currentPos+(anim.direction??1)+40)%40;
        if(anim.stepsRemaining!==undefined)anim.stepsRemaining--;
        if (anim.stepsRemaining===0 || (anim.stepsRemaining===undefined&&anim.currentPos === anim.targetPos)) {
          anim.isMoving = false;
          anim.hopProgress = 0;
        }
      }
    }

    const currentTileId = Math.floor(anim.currentPos);
    const list = tilePlayersMap.get(currentTileId) || [];
    list.push(p.id);
    tilePlayersMap.set(currentTileId, list);
  });

  // 绘制各个玩家的 3D 国际象棋马棋子 (需求 8)
  players.forEach((p) => {
    if (p.isBankrupt) return;
    const anim = animStates.get(p.id);
    if (!anim) return;

    const currentTileId = Math.floor(anim.currentPos);
    const occupants = tilePlayersMap.get(currentTileId) || [];
    const indexInTile = occupants.indexOf(p.id);
    const fromTile=getTokenPlacement(rects[currentTileId],indexInTile,occupants.length);
    const next=anim.teleport?anim.targetPos:(currentTileId+(anim.direction??1)+40)%40;
    const toTile=getTokenPlacement(rects[next],indexInTile,occupants.length);

    let drawX: number;
    let drawY: number;
    let jumpOffset = 0;
    let tokenScale = fromTile.scale;

    if (anim.isMoving) {
      const t = anim.hopProgress;
      drawX = fromTile.x + (toTile.x - fromTile.x) * t;
      drawY = fromTile.y + (toTile.y - fromTile.y) * t;
      const lift = 4 * t * (1 - t);
      jumpOffset = 24 * lift;
      tokenScale *= 1 + 0.24 * lift;
    } else {
      drawX = fromTile.x;
      drawY = fromTile.y;
    }

    // 绘制 3D 国际象棋马形状 (使用纯数字编号，绝不写“玩”、“电”)
    drawChessKnightToken(ctx, drawX, drawY, p.color, getPlayerShortBadge(p), jumpOffset, tokenScale);
  });

  if (!anyMoving) onMovementComplete?.();
}
