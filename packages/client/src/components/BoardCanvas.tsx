import React, { useEffect, useRef, useState, useCallback } from 'react';
import { PlayerState, TileRuntimeState, TileDefinition, getTile } from '@monopoly/core';
import { computeBoardLayout, COLOR_GROUP_PALETTE, getTokenOffset, formatCurrency, getPlayerShortBadge, FIXED_BOARD_SIZE } from '../utils/boardLayout.js';
import { soundFx } from '../utils/audio.js';
import { drawBoardArtwork, loadBoardArtwork } from '../utils/boardArtwork.js';

interface BoardCanvasProps {
  players: readonly PlayerState[];
  tiles: readonly TileRuntimeState[];
  currentPlayerId: string;
  onTileClick: (tileId: number) => void;
  selectedTileId: number | null;
  movingPlayerId: string | null;
  targetPosition: number | null;
  freeParkingPool: number;
  highlightTileIds?: number[];
  interactionMode?: 'MORTGAGE' | 'UNMORTGAGE' | null;
  onMovementComplete?: () => void;
  children?: React.ReactNode;
}

interface TokenAnimState {
  playerId: string;
  currentPos: number;
  targetPos: number;
  isMoving: boolean;
  hopProgress: number;
}

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  players,
  tiles,
  currentPlayerId,
  onTileClick,
  selectedTileId,
  freeParkingPool,
  highlightTileIds,
  interactionMode,
  onMovementComplete,
  children,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // The board and its columns keep their CSS-pixel dimensions on window resize.
  const canvasSize = FIXED_BOARD_SIZE;
  const [hoveredTileId, setHoveredTileId] = useState<number | null>(null);

  // 动画状态：每个玩家的平滑跳跃坐标与单格跳跃进度
  const animStatesRef = useRef<Map<string, TokenAnimState>>(new Map());
  const prevPlayerPosRef = useRef<Map<string, number>>(new Map());
  const wasAnyMovingRef = useRef<boolean>(false);

  useEffect(() => {
    void loadBoardArtwork();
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
        anim.targetPos = p.position;
        anim.isMoving = true;
        wasAnyMovingRef.current = true;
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

    const boardWidth = canvasSize.width;
    const boardHeight = canvasSize.height;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = boardWidth * dpr;
    canvas.height = boardHeight * dpr;
    canvas.style.width = `${boardWidth}px`;
    canvas.style.height = `${boardHeight}px`;

    let lastTime = performance.now();

    const render = (time: number) => {
      const dt = Math.min(0.05, (time - lastTime) / 1000);
      lastTime = time;

      ctx.save();
      ctx.scale(dpr, dpr);

      // 1. 清空画布
      ctx.fillStyle = '#0b1329';
      ctx.fillRect(0, 0, boardWidth, boardHeight);

      const rects = computeBoardLayout(boardWidth, boardHeight);

      // 2. 绘制中央棋盘背景 (绿色草坪质感，对齐图一)
      const cornerSize = rects[0].width;
      const centerRect = {
        x: cornerSize,
        y: cornerSize,
        w: boardWidth - 2 * cornerSize,
        h: boardHeight - 2 * cornerSize,
      };

      // 中央区域绿色草坪渐变填充 (对齐图一)
      const grassGrad = ctx.createRadialGradient(
        boardWidth / 2,
        boardHeight / 2,
        40,
        boardWidth / 2,
        boardHeight / 2,
        centerRect.w / 1.3
      );
      grassGrad.addColorStop(0, '#22c55e');
      grassGrad.addColorStop(0.5, '#16a34a');
      grassGrad.addColorStop(1, '#15803d');
      ctx.fillStyle = grassGrad;
      ctx.fillRect(centerRect.x, centerRect.y, centerRect.w, centerRect.h);

      // 中央微弱方格纹理
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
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
      ctx.strokeStyle = '#14532d';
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
        if (rect.side !== 'CORNER') {
          ctx.fillStyle = isHovered ? '#cbd5e1' : '#f1f5f9';
        } else {
          ctx.fillStyle = isHovered ? '#1e293b' : '#0f172a';
        }
        ctx.fillRect(rect.x, rect.y, rect.width, rect.height);

        // 基础边框
        ctx.strokeStyle = rect.side === 'CORNER' ? '#334155' : '#94a3b8';
        ctx.lineWidth = 1;
        ctx.strokeRect(rect.x, rect.y, rect.width, rect.height);

        // 绘制地块内部属性（颜色条、明显小房子、地名、地价、角格）
        drawTileContent(ctx, rect, tileDef, tileRuntime);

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
        const isCurrentPlayerHere = players.find((p) => p.id === currentPlayerId)?.position === rect.id;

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
          drawTileContent(ctx, adjustedRect, tileDef, tileRuntime);

          // 4) 4 条边完整高亮边框 (3.5px)
          ctx.strokeStyle = isMortgage ? '#f59e0b' : '#0284c7';
          ctx.lineWidth = 3.5;
          ctx.strokeRect(drawX + 1.75, drawY + 1.75, drawW - 3.5, drawH - 3.5);

          // 5) 状态徽章
          ctx.fillStyle = isMortgage ? '#d97706' : '#0284c7';
          const badgeW = 54;
          const badgeH = 22;
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(adjustedRect.centerX - badgeW / 2, adjustedRect.centerY - badgeH / 2, badgeW, badgeH, 6);
          } else {
            ctx.rect(adjustedRect.centerX - badgeW / 2, adjustedRect.centerY - badgeH / 2, badgeW, badgeH);
          }
          ctx.fill();

          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 11px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(isMortgage ? '可抵押' : '可赎回', adjustedRect.centerX, adjustedRect.centerY);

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
        // 4.3 行动玩家停留地块光环
        else if (!isInteractionActive && isCurrentPlayerHere) {
          ctx.save();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(rect.x + 2, rect.y + 2, rect.width - 4, rect.height - 4);
          ctx.restore();
        }
      });

      // 4. 需求 7：在土地边界外绘制玩家代表色的便利贴标签 (凸出在中央草坪侧，对齐图一)
      rects.forEach((rect) => {
        const tileRuntime = tiles[rect.id];
        if (tileRuntime?.ownerId) {
          const owner = players.find((p) => p.id === tileRuntime.ownerId);
          if (owner) {
            drawOwnerStickyNote(ctx, rect, owner);
          }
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
          if (wasAnyMovingRef.current) {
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
  }, [canvasSize, tiles, players, currentPlayerId, hoveredTileId, selectedTileId, freeParkingPool, highlightTileIds, interactionMode, onMovementComplete]);

  // 鼠标点击地块
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) * canvasSize.width / rect.width;
    const y = (e.clientY - rect.top) * canvasSize.height / rect.height;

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
    <div
      className="w-full h-full min-h-0 relative select-none overflow-auto flex"
    >
      <div className="relative inline-flex items-center justify-center shrink-0 m-auto">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoveredTileId(null)}
          className="rounded-2xl shadow-2xl shadow-blue-950/60 cursor-pointer border border-slate-800 transition-transform active:scale-[0.999] block"
        />
        {children}
      </div>
    </div>
  );
};

/**
 * 绘制单个地块内容（色组条、明显立体小房子、地名、地价、角格）
 */
function drawTileContent(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition,
  runtime: TileRuntimeState | undefined
) {
  const { x, y, width: w, height: h, side } = rect;

  // A player facing either side reads the tile upright; horizontal rows stay as before.
  if (side === 'LEFT' || side === 'RIGHT') {
    ctx.save();
    ctx.translate(rect.centerX, rect.centerY);
    ctx.rotate(side === 'LEFT' ? Math.PI / 2 : -Math.PI / 2);
    drawTileContent(ctx, {
      ...rect, x: -h / 2, y: -w / 2, width: h, height: w,
      centerX: 0, centerY: 0, side: 'BOTTOM',
    }, def, runtime);
    ctx.restore();
    return;
  }

  if (drawBoardArtwork(ctx, def.type, x + 1, y + 1, w - 2, h - 2)) return;

  // Use a stable local coordinate system so names/prices fit at every board size.
  if (side !== 'CORNER' && Math.abs(h - 132) > 0.01) {
    const scale = h / 132;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    drawTileContent(ctx, {
      ...rect, x: 0, y: 0, width: w / scale, height: 132,
      centerX: w / scale / 2, centerY: 66,
    }, def, runtime);
    ctx.restore();
    return;
  }

  drawTileFace(ctx, rect, def, runtime);
}

function drawTileFace(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  def: TileDefinition,
  runtime: TileRuntimeState | undefined,
) {
  const { x, y, width: w, height: h, side } = rect;

  // 1. 角格特殊渲染
  if (side === 'CORNER') {
    drawCornerTile(ctx, rect, def);
    return;
  }

  // 2. 普通地产：绘制顶部/内侧色块条与明显的绿色小房子 (需求：增大50%土地颜色的面积，22 -> 33)
  const isProperty = def.type === 'PROPERTY' && !!def.colorGroup;
  const barSize = 33; // 土地颜色色块条厚度 (增加 50% 面积：22 * 1.5 = 33)

  if (isProperty && def.colorGroup) {
    const palette = COLOR_GROUP_PALETTE[def.colorGroup] || { bg: '#64748b', border: '#475569', text: '#fff' };

    ctx.save();
    ctx.fillStyle = palette.bg;

    if (side === 'BOTTOM') {
      ctx.fillRect(x, y, w, barSize);
      ctx.strokeStyle = palette.border;
      ctx.lineWidth = 1;
      ctx.strokeRect(x, y, w, barSize);
      // 在加大的色条上明显表明当前建造的房子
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

  // 3. 抵押中状态遮罩
  if (runtime?.isMortgaged) {
    ctx.save();
    ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 13px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('抵押中', rect.centerX, rect.centerY);
    ctx.restore();
    return;
  }

  // 4. 地名、图标与价格文字绘制 (需求：增大一些图标、文字、金额的间距，字号居中清晰加粗)
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  // 坐标布局计算：按地块朝向 (BOTTOM, TOP, LEFT, RIGHT) 计算充足宽松的垂直/水平间距
  let iconX = rect.centerX;
  let iconY = rect.centerY - 22;
  let nameX = rect.centerX;
  let nameY = rect.centerY;
  let priceX = rect.centerX;
  let priceY = rect.centerY + 24;

  const hasPrice = !!def.price || !!def.taxAmount;

  if (side === 'BOTTOM') {
    if (isProperty) {
      // 底边普通地产：色条在顶部 (y ~ y+33)，文字居中，金额在底部
      nameY = y + 33 + (h - 33) * 0.44; // y + 76
      priceY = y + h - 16;              // y + 116，间距达 40px
    } else {
      // 底边特殊格 (火车站、公用、税收、机会、命运)
      if (hasPrice) {
        iconY = y + 36;
        nameY = y + 76;
        priceY = y + 116; // 间距 40px & 40px
      } else {
        iconY = y + 48;
        nameY = y + 88;  // 间距 40px
      }
    }
  } else if (side === 'TOP') {
    if (isProperty) {
      // 顶边普通地产：金额在顶部，文字居中，色条在底部 (y+h-33 ~ y+h)
      priceY = y + 18;
      nameY = y + (h - 33) * 0.58;     // y + 57，间距达 40px
    } else {
      // 顶边特殊格
      if (hasPrice) {
        priceY = y + 18;
        iconY = y + 58;
        nameY = y + 98; // 间距 40px & 40px
      } else {
        iconY = y + 46;
        nameY = y + 86; // 间距 40px
      }
    }
  } else if (side === 'LEFT') {
    // 左边地块：色条在内侧 (右边 x+w-33 ~ x+w)，文字与金额在左侧浅灰区居中
    const contentCenterX = isProperty ? x + (w - barSize) / 2 : rect.centerX;
    nameX = contentCenterX;
    priceX = contentCenterX;
    iconX = contentCenterX;

    if (isProperty) {
      priceY = y + 22;
      nameY = y + 55; // 垂直间距 33px，上下边距各 22px
    } else {
      if (hasPrice) {
        priceY = y + 18;
        iconY = y + 39;
        nameY = y + 60; // 间距 21px & 21px
      } else {
        iconY = y + 28;
        nameY = y + 54; // 间距 26px
      }
    }
  } else if (side === 'RIGHT') {
    // 右边地块：色条在内侧 (左边 x ~ x+33)，文字与金额在右侧浅灰区居中
    const contentCenterX = isProperty ? x + barSize + (w - barSize) / 2 : rect.centerX;
    nameX = contentCenterX;
    priceX = contentCenterX;
    iconX = contentCenterX;

    if (isProperty) {
      priceY = y + 22;
      nameY = y + 55; // 垂直间距 33px
    } else {
      if (hasPrice) {
        priceY = y + 18;
        iconY = y + 39;
        nameY = y + 60; // 间距 21px & 21px
      } else {
        iconY = y + 28;
        nameY = y + 54; // 间距 26px
      }
    }
  }

  // 4.1 绘制分类图标 (与文字保持充裕间距)
  if (def.type === 'AIRPORT') {
    ctx.font = '22px sans-serif';
    ctx.fillText('🚆', iconX, iconY);
  } else if (def.type === 'UTILITY') {
    ctx.font = '22px sans-serif';
    ctx.fillText(def.id === 12 ? '⚡' : '💧', iconX, iconY);
  } else if (def.type === 'CHANCE') {
    ctx.fillStyle = '#ea580c';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('?', iconX, iconY);
  } else if (def.type === 'CHEST') {
    // 需求 4：命运格子的 logo 为醒目的红橙色感叹号徽章
    ctx.save();
    const badgeR = 12;
    ctx.fillStyle = '#ea580c';
    ctx.beginPath();
    ctx.arc(iconX, iconY, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '900 17px sans-serif';
    ctx.fillText('!', iconX, iconY + 0.5);
    ctx.restore();
  } else if (def.type === 'TAX') {
    ctx.font = '22px sans-serif';
    ctx.fillText('⚖️', iconX, iconY);
  }

  // 4.2 绘制中文地名：居中加粗，与金额保持充裕间距
  ctx.fillStyle = '#0f172a';
  const displayName = def.name;
  if (displayName.length > 4) {
    ctx.font = 'bold 14px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const lines: string[] = [];
    let line = '';
    for (const char of displayName) {
      if (line && ctx.measureText(line + char).width > w - 10) {
        lines.push(line);
        line = '';
      }
      line += char;
    }
    if (line) lines.push(line);
    lines.forEach((text, index) => ctx.fillText(text, nameX, nameY + (index - (lines.length - 1) / 2) * 16, w - 10));
  } else {
    ctx.font = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(displayName, nameX, nameY, w - 10);
  }

  // 4.3 绘制价格或税额：居中加粗，前缀使用 $，无英文逗号
  if (def.price) {
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 17px sans-serif';
    const priceStr = def.price >= 10_000 ? `${Math.round(def.price / 10_000)}` : `${def.price}`;
    ctx.fillText(`$${priceStr}`, priceX, priceY);
  } else if (def.taxAmount) {
    ctx.fillStyle = '#b91c1c';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText(`$${Math.round(def.taxAmount / 10_000)}`, priceX, priceY);
  }

  ctx.restore();
}

/**
 * 绘制单个明显的绿色立体小房子图标 (需求：盖的房屋加大一点)
 */
function drawSingleGreenHouse(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
) {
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

  // 2. 浅白墙身 (带深绿边框)
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#14532d';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.rect(cx - halfW * 0.85, roofBaseY, halfW * 1.7, bodyH);
  ctx.fill();
  ctx.stroke();

  // 门
  ctx.fillStyle = '#166534';
  ctx.fillRect(cx - halfW * 0.28, bottomY - bodyH * 0.65, halfW * 0.56, bodyH * 0.65);

  // 3. 翠绿立体斜面屋顶 (带醒目白边，对齐图一)
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + halfW * 1.15, roofBaseY);
  ctx.lineTo(cx - halfW * 1.15, roofBaseY);
  ctx.closePath();
  ctx.fillStyle = '#22c55e';
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.restore();
}

/**
 * 绘制单个红色高楼大厦图标 (地标大厦 Hotel，对齐图二，加大尺寸)
 */
function drawSingleRedHotel(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number
) {
  ctx.save();
  const halfW = w / 2;

  // 阴影
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + h / 2 + 1.5, halfW * 0.95, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // 大厦楼体
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(cx - halfW, cy - h / 2, w, h);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(cx - halfW, cy - h / 2, w, h);

  // 楼顶小塔
  ctx.fillStyle = '#991b1b';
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
 * 绘制房屋（需求：盖的房屋加大一点，1~4 栋为立体绿色小房子，5 栋为红色大厦）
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
    // 5 栋：地标大厦 (对齐图二红色大厦，加大尺寸)
    const hotelW = 18;
    const hotelH = 22;
    drawSingleRedHotel(ctx, bx + bw / 2, by + bh / 2, hotelW, hotelH);
    ctx.restore();
    return;
  }

  // 1 ~ 4 栋：明显的绿色立体小房子 (加大尺寸)
  const houseCount = Math.min(4, count);
  const houseW = 16.5;
  const houseH = 18;
  const spacing = 2;

  if (!vertical) {
    const totalW = houseCount * houseW + (houseCount - 1) * spacing;
    let startX = bx + (bw - totalW) / 2 + houseW / 2;
    const centerY = by + bh / 2;
    for (let i = 0; i < houseCount; i++) {
      drawSingleGreenHouse(ctx, startX, centerY, houseW, houseH);
      startX += houseW + spacing;
    }
  } else {
    const totalH = houseCount * houseH + (houseCount - 1) * spacing;
    const centerX = bx + bw / 2;
    let startY = by + (bh - totalH) / 2 + houseH / 2;
    for (let i = 0; i < houseCount; i++) {
      drawSingleGreenHouse(ctx, centerX, startY, houseW, houseH);
      startY += houseH + spacing;
    }
  }
  ctx.restore();
}

/**
 * 需求：便利贴加大一点，做成长方形，放在土地边界外 (草坪边缘，不写“玩”、“电”，对齐图一)
 */
function drawOwnerStickyNote(
  ctx: CanvasRenderingContext2D,
  rect: ReturnType<typeof computeBoardLayout>[0],
  owner: PlayerState
) {
  const { x, y, width: w, height: h, side } = rect;
  ctx.save();

  const isHoriz = side === 'BOTTOM' || side === 'TOP';
  // 需求：便利贴做成长方形并加大一点 (水平边 36x20，垂直边 20x36，对齐图一红框)
  const noteW = isHoriz ? 36 : 20;
  const noteH = isHoriz ? 20 : 36;

  let noteX = 0;
  let noteY = 0;

  // 放在土地边界外侧 (伸入中央草坪，绝不遮挡土地内部，对齐图一)
  if (side === 'BOTTOM') {
    // 底边地块的上边界是 y，便利贴位于土地边界外侧 (上方中央草坪)
    noteX = x + (w - noteW) / 2;
    noteY = y - noteH;
  } else if (side === 'TOP') {
    // 顶边地块的下边界是 y + h，便利贴位于土地边界外侧 (下方中央草坪)
    noteX = x + (w - noteW) / 2;
    noteY = y + h;
  } else if (side === 'LEFT') {
    // 左边地块的右边界是 x + w，便利贴位于土地边界外侧 (右方中央草坪)
    noteX = x + w;
    noteY = y + (h - noteH) / 2;
  } else if (side === 'RIGHT') {
    // 右边地块的左边界是 x，便利贴位于土地边界外侧 (左方中央草坪)
    noteX = x - noteW;
    noteY = y + (h - noteH) / 2;
  }

  // 1. 柔和深色阴影
  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 6;
  ctx.shadowOffsetX = 1;
  ctx.shadowOffsetY = 1.5;

  // 2. 长方形便利贴底色 (玩家代表色)
  ctx.fillStyle = owner.color;
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(noteX, noteY, noteW, noteH, 4);
  } else {
    ctx.rect(noteX, noteY, noteW, noteH);
  }
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;

  // 3. 醒目白色边框
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // 4. 书签圆孔徽章 (对齐图一)
  const dotX = isHoriz ? noteX + 6 : noteX + noteW / 2;
  const dotY = isHoriz ? noteY + noteH / 2 : noteY + 6;
  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.beginPath();
  ctx.arc(dotX, dotY, 2.2, 0, Math.PI * 2);
  ctx.fill();

  // 5. 便利贴文字 (玩家编号纯数字，绝不写“玩”、“电”)
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const textX = isHoriz ? noteX + noteW / 2 + 3 : noteX + noteW / 2;
  const textY = isHoriz ? noteY + noteH / 2 : noteY + noteH / 2 + 4;
  const label = getPlayerShortBadge(owner);
  ctx.fillText(label, textX, textY);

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
    ctx.fillStyle = '#ef4444';
    ctx.font = '900 28px sans-serif';
    ctx.fillText('GO ➡️', cx, cy - 16);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('领取薪资', cx, cy + 10);
    ctx.font = 'bold 13px sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('+$200', cx, cy + 28);
  } else if (id === 10) {
    ctx.fillStyle = '#f97316';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('⛓️ 监狱', cx, cy - 14);
    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('探监区 / 服刑', cx, cy + 14);
  } else if (id === 20) {
    ctx.fillStyle = '#eab308';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('🚗 停车', cx, cy - 14);
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('免费休息格', cx, cy + 14);
  } else if (id === 30) {
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText('👮 前往监狱', cx, cy - 14);
    ctx.fillStyle = '#f87171';
    ctx.font = 'bold 12px sans-serif';
    ctx.fillText('强制羁押', cx, cy + 14);
  }

  ctx.restore();
}

/**
 * 需求 8：国际象棋马 (Knight) 形状的 3D 效果棋子标志物 (对齐图一)
 */
function drawChessKnightToken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  label: string,
  jumpOffset: number
) {
  ctx.save();

  // 1. 地面柔和椭圆阴影 (随跳跃高度动态收缩淡化)
  const shadowScale = Math.max(0.4, 1 - jumpOffset / 28);
  ctx.fillStyle = `rgba(0, 0, 0, ${0.45 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(x, y + 6, 12 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. 棋子实体 (跳跃位移)
  const tokenY = y - jumpOffset;
  const s = 1.35; // 整体放大比例

  ctx.save();
  ctx.translate(x, tokenY);
  ctx.scale(s, s);

  // 底座厚度椭圆 (暗部阴影)
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(0, 5, 10, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // 底座上层椭圆 (玩家专属颜色渐变)
  const baseGrad = ctx.createLinearGradient(-10, 0, 10, 5);
  baseGrad.addColorStop(0, '#ffffff');
  baseGrad.addColorStop(0.25, color);
  baseGrad.addColorStop(0.75, color);
  baseGrad.addColorStop(1, '#000000');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(0, 3, 9.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
  ctx.lineWidth = 0.8;
  ctx.stroke();

  // 国际象棋马身与马头 (Knight 3D 轮廓，对齐图一)
  ctx.beginPath();
  ctx.moveTo(4, 2);
  ctx.bezierCurveTo(6, -4, 4, -10, 2, -15);
  ctx.lineTo(3, -19);
  ctx.lineTo(0.5, -16.5);
  ctx.bezierCurveTo(-1.5, -16.5, -6, -14, -8, -12);
  ctx.lineTo(-8.5, -9);
  ctx.lineTo(-6.5, -8);
  ctx.bezierCurveTo(-4.5, -7, -3.5, -5, -3, -1);
  ctx.bezierCurveTo(-3, 1, -4, 2, -5, 2.5);
  ctx.closePath();

  // 马身 3D 渐变高光着色
  const bodyGrad = ctx.createLinearGradient(-8, -18, 6, 2);
  bodyGrad.addColorStop(0, '#ffffff');
  bodyGrad.addColorStop(0.25, color);
  bodyGrad.addColorStop(0.75, color);
  bodyGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = bodyGrad;
  ctx.fill();

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // 马眼睛高光
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-3.5, -12, 1.1, 0, Math.PI * 2);
  ctx.fill();

  // 玩家首字符刻印在底座
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, -2);

  ctx.restore();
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
      const speed = 4.5;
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

  // 动画全部结束时通知父组件 (需求 2)
  if (!anyMoving && onMovementComplete) {
    onMovementComplete();
  }

  // 绘制各个玩家的 3D 国际象棋马棋子 (需求 8)
  players.forEach((p) => {
    if (p.isBankrupt) return;
    const anim = animStates.get(p.id);
    if (!anim) return;

    const fromTile = rects[Math.floor(anim.currentPos)];
    const toTile = rects[(Math.floor(anim.currentPos) + 1) % 40];

    const currentTileId = Math.floor(anim.currentPos);
    const occupants = tilePlayersMap.get(currentTileId) || [];
    const indexInTile = occupants.indexOf(p.id);
    const { dx, dy } = getTokenOffset(indexInTile, occupants.length, 14);

    let drawX: number;
    let drawY: number;
    let jumpOffset = 0;

    if (anim.isMoving) {
      const t = anim.hopProgress;
      drawX = fromTile.centerX + (toTile.centerX - fromTile.centerX) * t + dx;
      drawY = fromTile.centerY + (toTile.centerY - fromTile.centerY) * t + dy;
      const maxJump = 24;
      jumpOffset = 4 * maxJump * t * (1 - t);
    } else {
      drawX = fromTile.centerX + dx;
      drawY = fromTile.centerY + dy;
    }

    // 绘制 3D 国际象棋马形状 (使用纯数字编号，绝不写“玩”、“电”)
    drawChessKnightToken(ctx, drawX, drawY, p.color, getPlayerShortBadge(p), jumpOffset);
  });
}
