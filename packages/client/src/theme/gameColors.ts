export const CITY_COLOR_GROUPS = ['DARK_BLUE', 'GREEN', 'YELLOW', 'RED', 'ORANGE', 'PINK', 'LIGHT_BLUE', 'BROWN'] as const;
export type ColorKey = 'background' | 'board' | 'panel' | 'assets' | `city${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8}`;
export type GameColors = Record<ColorKey, string>;
export type ColorGroupPalette = Record<string, { bg: string; border: string; text: string }>;
export const DEFAULT_GAME_COLORS: GameColors = {
  background: '#203c33', board: '#e7e7e7', panel: '#c8c8c8', assets: '#a7adaa',
  city1: '#3498db', city2: '#4d34db', city3: '#cb34db', city4: '#db346e',
  city5: '#db7734', city6: '#c2db34', city7: '#45db34', city8: '#34dba1',
};

export function normalizeColor(value: string): string | null {
  const text = value.trim().replace(/^#?/, '#');
  return /^#[0-9a-f]{6}$/i.test(text) ? text.toLowerCase() : null;
}

export function mixColor(color: string, target: string, weight: number): string {
  const channel = (hex: string, index: number) => parseInt(hex.slice(index, index + 2), 16);
  return '#' + [1, 3, 5].map(i => Math.round(channel(color, i) * (1 - weight) + channel(target, i) * weight).toString(16).padStart(2, '0')).join('');
}

function luminance(color: string) {
  const rgb = [1, 3, 5].map(i => {
    const value = parseInt(color.slice(i, i + 2), 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722;
}

export function readableColor(background: string, dark = '#263644', light = '#fff9ec') {
  const contrast = (foreground: string) => {
    const a = luminance(background), b = luminance(foreground);
    return (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
  };
  return contrast(dark) >= contrast(light) ? dark : light;
}

export function makeColorGroupPalette(colors: GameColors): ColorGroupPalette {
  return Object.fromEntries(CITY_COLOR_GROUPS.map((group, index) => {
    const bg = colors[`city${index + 1}` as ColorKey];
    return [group, { bg, border: mixColor(bg, '#172b3a', .28), text: readableColor(bg, '#0f172a', '#ffffff') }];
  }));
}
