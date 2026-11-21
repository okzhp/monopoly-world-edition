import type { TileType } from '@monopoly/core';

const artworkUrls: Partial<Record<TileType, string>> = {
  GO: new URL('../assets/board/go-clean.png', import.meta.url).href,
  JAIL: new URL('../assets/board/jail-clean.png', import.meta.url).href,
  FREE_PARKING: new URL('../assets/board/free-parking-clean.png', import.meta.url).href,
  GO_TO_JAIL: new URL('../assets/board/go-to-jail-clean.png', import.meta.url).href,
  CHEST: new URL('../assets/board/destiny-clean.png', import.meta.url).href,
  CHANCE: new URL('../assets/board/chance-clean.png', import.meta.url).href,
};

const loadedArtwork = new Map<TileType, HTMLImageElement>();
let loading: Promise<void> | undefined;

/** Load once per page; the canvas keeps its text fallback if an asset fails. */
export function loadBoardArtwork(): Promise<void> {
  return loading ??= Promise.all(Object.entries(artworkUrls).map(([type, url]) =>
    new Promise<void>((resolve) => {
      const image = new Image();
      image.onload = () => {
        loadedArtwork.set(type as TileType, image);
        resolve();
      };
      image.onerror = () => resolve();
      image.src = url;
    })
  )).then(() => undefined);
}

/** Draw cleaned artwork full-bleed; preserve a text fallback while loading. */
export function drawBoardArtwork(
  ctx: CanvasRenderingContext2D,
  type: TileType,
  x: number,
  y: number,
  width: number,
  height: number,
  goSalaryLabel?:string,
): boolean {
  const image = loadedArtwork.get(type);
  if (!image) return false;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, width, height);
  ctx.clip();
  // The jail corner faces the left edge of the physical board.
  if (type === 'JAIL') {
    ctx.translate(x + width / 2, y + height / 2);
    ctx.rotate(Math.PI / 2);
    [width, height] = [height, width];
    x = -width / 2;
    y = -height / 2;
  }
  // Full-bleed cover avoids the mismatched padding strips of contain sizing.
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const drawWidth = image.naturalWidth * scale;
  const drawHeight = image.naturalHeight * scale;
  if (type === 'CHANCE' || type === 'CHEST') {
    // Event tiles widen with the horizontal rows: keep the whole label/symbol visible.
    ctx.drawImage(image, x, y, width, height);
  } else {
    ctx.drawImage(image, x + (width - drawWidth) / 2, y + (height - drawHeight) / 2, drawWidth, drawHeight);
  }
  if(type==='GO'&&goSalaryLabel){
    // Replace the amount baked into the source artwork with the live denomination.
    ctx.fillStyle='#f4d864';ctx.beginPath();ctx.roundRect(x+width*.28,y+height*.52,width*.69,height*.22,3);ctx.fill();
    ctx.fillStyle='#622b14';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${Math.max(14,width*.12)}px sans-serif`;
    ctx.fillText(goSalaryLabel,x+width*.625,y+height*.63);
  }
  ctx.restore();
  return true;
}
