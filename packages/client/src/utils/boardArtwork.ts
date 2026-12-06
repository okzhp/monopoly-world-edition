import type { TileDefinition, TileType } from '@monopoly/core';

// All four symbols use the same 40-unit view box. The start arrow points towards tile 1.
const cornerIcons = {
  GO: 'M35 20H5L16 9M5 20L16 31',
  JAIL: 'M8 6H32V34H8ZM16 6V34M24 6V34',
  FREE_PARKING: 'M13 34V6H22A8 8 0 0 1 22 22H13',
  GO_TO_JAIL: 'M9 17H31V34H9ZM14 17V12A6 6 0 0 1 26 12V17M20 24V27',
};

const ink = '#383838';
const faces = new Map<string, HTMLCanvasElement>();

export function drawSpecialTileSymbol(ctx: CanvasRenderingContext2D, type: TileType, x: number, y: number, size: number): boolean {
  if (type === 'CHANCE' || type === 'CHEST') {
    const glyph = type === 'CHANCE' ? '?' : '!';
    ctx.save();
    ctx.fillStyle = ink;
    ctx.font = `700 ${size}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    const metrics = ctx.measureText(glyph);
    ctx.fillText(glyph, x, y + (metrics.actualBoundingBoxAscent - metrics.actualBoundingBoxDescent) / 2);
    ctx.restore();
    return true;
  }

  if (!(type in cornerIcons)) return false;
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 40, size / 40);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 2.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D(cornerIcons[type as keyof typeof cornerIcons]));
  ctx.restore();
  return true;
}

function paintFace(ctx: CanvasRenderingContext2D, { type, name }: TileDefinition, width: number, height: number, fontScale: number) {
  const paper = ctx.createLinearGradient(0, 0, 0, height);
  paper.addColorStop(0, '#f7f7f7');
  paper.addColorStop(1, '#eaeaea');
  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = '#b2b2b2';
  ctx.lineWidth = 1;
  ctx.strokeRect(.5, .5, width - 1, height - 1);

  if (type === 'CHANCE' || type === 'CHEST') {
    drawSpecialTileSymbol(ctx, type, width / 2, height / 2, Math.min(width * .61, height * .82));
    return;
  }

  drawSpecialTileSymbol(ctx, type, width / 2, height * .28, Math.min(width, height) * .36);
  ctx.fillStyle = ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const labelSize = Math.min(19 * fontScale, height * .2);
  ctx.font = `600 ${labelSize}px "Microsoft YaHei", "PingFang SC", sans-serif`;
  ctx.fillText(name, width / 2, height * .74, width - 14);
}

/** Cache full-bleed artwork at each tile's display resolution. */
export function drawBoardArtwork(ctx: CanvasRenderingContext2D, tile: TileDefinition, x: number, y: number, width: number, height: number, fontScale = 1): boolean {
  const { type } = tile;
  if (type !== 'CHANCE' && type !== 'CHEST' && !(type in cornerIcons)) return false;
  const scale = Math.max(2, window.devicePixelRatio || 1);
  const key = `${type}:${tile.name}:${width}:${height}:${scale}:${fontScale.toFixed(3)}`;
  let face = faces.get(key);
  if (!face) {
    face = document.createElement('canvas');
    face.width = Math.ceil(width * scale);
    face.height = Math.ceil(height * scale);
    const context = face.getContext('2d');
    if (!context) {
      ctx.save();
      ctx.translate(x, y);
      paintFace(ctx, tile, width, height, fontScale);
      ctx.restore();
      return true;
    }
    context.scale(face.width / width, face.height / height);
    paintFace(context, tile, width, height, fontScale);
    if (faces.size >= 64) faces.delete(faces.keys().next().value!);
    faces.set(key, face);
  }
  ctx.drawImage(face, x, y, width, height);
  return true;
}
