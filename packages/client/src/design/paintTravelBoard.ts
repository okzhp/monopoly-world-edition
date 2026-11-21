import type { PlayerState, TileDefinition, TileRuntimeState } from '@monopoly/core';
import { formatCurrency, getOwnershipMarkLayout, type BoardTileRect } from '../utils/boardLayout.js';
import { modelFrame } from '../three/models.js';
import { travelGroups, travelTheme as t } from './travelTheme.js';

export function paintTravelMat(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const gradient = ctx.createRadialGradient(width * .4, height * .3, 15, width / 2, height / 2, width * .8);
  gradient.addColorStop(0, t.mat); gradient.addColorStop(1, t.matEdge);
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, width, height);
  // Deterministic woven specks: no random shimmer between frames.
  ctx.fillStyle = '#f5efdf05';
  for (let y = 0; y < height; y += 5) for (let x = 0; x < width; x += 7) {
    ctx.fillRect(x + (y % 3), y, 1, 1);
  }
  ctx.strokeStyle = '#cfbc8d26'; ctx.lineWidth = 1;
  ctx.strokeRect(12.5, 12.5, width - 25, height - 25);
  ctx.strokeStyle = '#cfbc8d10'; ctx.strokeRect(17.5, 17.5, width - 35, height - 35);
  // A faint route and compass, kept outside the console and notice areas.
  ctx.save(); ctx.globalAlpha = .075; ctx.strokeStyle = t.ivory; ctx.lineWidth = 1;
  const cx = width - 115, cy = 112;
  for (const radius of [39, 45]) { ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.stroke(); }
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4; ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 12, cy + Math.sin(a) * 12);
    ctx.lineTo(cx + Math.cos(a) * (i % 2 ? 29 : 54), cy + Math.sin(a) * (i % 2 ? 29 : 54)); ctx.stroke();
  }
  ctx.setLineDash([3, 7]); ctx.beginPath(); ctx.moveTo(60, 92);
  ctx.bezierCurveTo(155, 32, 205, 168, 320, 90); ctx.stroke(); ctx.setLineDash([]);
  for (const [x, y] of [[60, 92], [320, 90]]) { ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

function label(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, weight = 600) {
  ctx.font = `${weight} ${size}px ${t.font}`; ctx.fillStyle = color;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y);
}

/** Print-like symbols, all with the same rounded stroke and inset medallion. */
export function paintTravelSymbol(ctx: CanvasRenderingContext2D, type: string, x: number, y: number, size = 36) {
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 36, size / 36);
  ctx.strokeStyle = t.ink; ctx.fillStyle = t.ink; ctx.lineWidth = 1.8;
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.strokeStyle = '#a596754a'; ctx.stroke(); ctx.strokeStyle = t.ink;
  if (type === 'CHANCE' || type === 'CHEST') {
    label(ctx, type === 'CHANCE' ? '?' : '!', 0, 1, 31, type === 'CHANCE' ? '#9a663d' : '#98605a', 700);
  } else if (type === 'GO') {
    ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-12, 0); ctx.moveTo(5, -9); ctx.lineTo(14, 0); ctx.lineTo(5, 9); ctx.stroke();
  } else if (type === 'JAIL' || type === 'GO_TO_JAIL') {
    ctx.strokeRect(-12, -13, 24, 26);
    for (const sx of [-5, 3]) { ctx.beginPath(); ctx.moveTo(sx, -13); ctx.lineTo(sx, 13); ctx.stroke(); }
    if (type === 'GO_TO_JAIL') { ctx.beginPath(); ctx.moveTo(-18, 1); ctx.lineTo(7, 1); ctx.lineTo(1, -5); ctx.moveTo(7, 1); ctx.lineTo(1, 7); ctx.stroke(); }
  } else if (type === 'FREE_PARKING' || type === 'AIRPORT') {
    ctx.beginPath(); ctx.roundRect(-14, -6, 28, 17, 4); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, -6); ctx.lineTo(-7, -14); ctx.lineTo(7, -14); ctx.lineTo(11, -6); ctx.stroke();
    for (const sx of [-9, 9]) { ctx.beginPath(); ctx.arc(sx, 12, 2.5, 0, Math.PI * 2); ctx.fill(); }
    if (type === 'AIRPORT') { ctx.beginPath(); ctx.moveTo(-10, 17); ctx.lineTo(10, 17); ctx.stroke(); }
  } else if (type === 'TAX') {
    ctx.beginPath(); ctx.moveTo(0, -14); ctx.lineTo(0, 15); ctx.moveTo(-13, -8); ctx.lineTo(13, -8);
    ctx.moveTo(-9, -8); ctx.lineTo(-15, 3); ctx.lineTo(-3, 3); ctx.closePath();
    ctx.moveTo(9, -8); ctx.lineTo(3, 3); ctx.lineTo(15, 3); ctx.closePath(); ctx.stroke();
  }
  ctx.restore();
}

export type TravelTileState = 'normal' | 'selected' | 'actionable' | 'landing';
/** Review painter uses existing geometry and engine data, never adjusts rules. */
export function paintTravelTile(ctx: CanvasRenderingContext2D, rect: BoardTileRect, def: TileDefinition,
  runtime: TileRuntimeState, owner: PlayerState | undefined, state: TravelTileState = 'normal') {
  const { x, y, width: w, height: h } = rect;
  ctx.save();
  const face = ctx.createLinearGradient(x, y, x + w * .35, y + h);
  face.addColorStop(0, t.ivoryLight); face.addColorStop(1, t.ivory);
  ctx.fillStyle = face; ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = t.paperEdge; ctx.lineWidth = 1; ctx.strokeRect(x + .5, y + .5, w - 1, h - 1);
  ctx.fillStyle = '#ffffffb0'; ctx.fillRect(x + 1, y + 1, w - 2, 1);
  ctx.fillStyle = '#66593d18'; ctx.fillRect(x + 1, y + h - 4, w - 2, 3);
  const band = 36.25;
  if (def.colorGroup) {
    ctx.fillStyle = travelGroups[def.colorGroup]; ctx.fillRect(x + 1, y + 1, w - 2, band);
    ctx.fillStyle = '#ffffff20'; ctx.fillRect(x + 1, y + 1, w - 2, 2);
    ctx.fillStyle = '#172c2b24'; ctx.fillRect(x + 1, y + band - 1, w - 2, 2);
    // Same Three.js meshes and cache as the live game. Retain 36 × 45 hotel sizing.
    const count = runtime.houses, hotel = count === 5;
    for (let i = 0; i < (hotel ? 1 : count); i++) {
      const frame = modelFrame(hotel ? 'hotel' : 'house', hotel ? t.hotel : t.roof);
      const bw = hotel ? 36 : 22, bh = hotel ? 45 : 24;
      const cx = x + w / 2 + (i - (count - 1) / 2) * 23 * (hotel ? 0 : 1);
      if (frame) ctx.drawImage(frame, cx - bw * .85, y + band / 2 - bh * .8 - (hotel ? 8 : 0), bw * 1.7, bh * 1.6);
    }
    label(ctx, def.name, x + w / 2, y + 58, def.name.length > 4 ? 15 : 18, t.ink);
    label(ctx, formatCurrency(def.price ?? 0), x + w / 2, y + 83, 16, '#496268');
  } else {
    paintTravelSymbol(ctx, def.type, x + w / 2, y + 42, 30);
    label(ctx, def.name, x + w / 2, y + 88, def.name.length > 4 ? 13 : 16, t.ink);
    label(ctx, def.price ? formatCurrency(def.price) : def.taxAmount ? formatCurrency(def.taxAmount) : def.type === 'GO' ? '+$200' : '', x + w / 2, y + 116, 15, def.taxAmount ? '#985550' : '#496268');
  }
  if (runtime.isMortgaged) {
    // Keep the city and price legible, with hatching limited to the bottom state rail.
    ctx.fillStyle = '#e2dfd599'; ctx.fillRect(x + 1, y + 1, w - 2, band);
    ctx.save(); ctx.beginPath(); ctx.rect(x + 4, y + h - 28, w - 8, 24); ctx.clip();
    ctx.strokeStyle = '#7f77751a'; ctx.lineWidth = 3;
    for (let sx = x - h; sx < x + w; sx += 9) { ctx.beginPath(); ctx.moveTo(sx, y + h); ctx.lineTo(sx + 24, y + h - 24); ctx.stroke(); }
    ctx.restore(); label(ctx, '已抵押', x + w / 2, y + h - 16, 12, '#925a55');
  }
  if (owner) {
    const { strip, badge } = getOwnershipMarkLayout(rect);
    ctx.save(); ctx.globalAlpha = runtime.isMortgaged ? .45 : 1; ctx.fillStyle = owner.color;
    ctx.fillRect(strip.x, strip.y, strip.width, strip.height);
    ctx.fillStyle = t.ivoryLight; ctx.fillRect(badge.x, badge.y, badge.width, badge.height);
    ctx.strokeStyle = owner.color; ctx.strokeRect(badge.x + .5, badge.y + .5, badge.width - 1, badge.height - 1);
    label(ctx, owner.id.toUpperCase(), badge.x + badge.width / 2, badge.y + badge.height / 2, 10, t.ink); ctx.restore();
  }
  if (state !== 'normal') {
    ctx.strokeStyle = state === 'actionable' ? '#56988f' : t.goldEdge;
    ctx.lineWidth = state === 'selected' ? 2 : 1.5;
    ctx.setLineDash(state === 'actionable' ? [4, 3] : []);
    ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
  }
  ctx.restore();
}

export function paintTravelPawn(ctx: CanvasRenderingContext2D, x: number, ground: number, player: PlayerState, scale = 1) {
  const frame = modelFrame('knight', player.color);
  ctx.save(); ctx.fillStyle = '#142c2730'; ctx.beginPath(); ctx.ellipse(x, ground, 12 * scale, 3 * scale, 0, 0, Math.PI * 2); ctx.fill();
  if (frame) ctx.drawImage(frame, x - 27 * scale, ground - 62 * scale * .8943257571, 54 * scale, 62 * scale);
  label(ctx, player.id.toUpperCase(), x, ground + 6, 9, t.ink, 700); ctx.restore();
}
