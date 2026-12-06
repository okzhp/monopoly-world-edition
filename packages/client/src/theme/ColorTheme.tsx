import React, { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';
import { DEFAULT_GAME_COLORS, makeColorGroupPalette, mixColor, normalizeColor, readableColor, type ColorKey, type GameColors } from './gameColors.js';

// Retain the editor's storage key so removing its UI preserves saved palettes.
const STORAGE_KEY = 'monopoly-color-preview-v1';
type ThemeContext = { colors: GameColors };
const Context = createContext<ThemeContext>({ colors: DEFAULT_GAME_COLORS });

function readColors(): GameColors {
  const colors = { ...DEFAULT_GAME_COLORS };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    for (const key of Object.keys(colors) as ColorKey[]) {
      if (typeof saved?.[key] === 'string') colors[key] = normalizeColor(saved[key]) ?? colors[key];
    }
    // Retire the old default palette on browsers that never used a custom palette.
    if (colors.background === '#ffb417' || colors.background === '#e7e7e7' || colors.board === '#ffb417') {
      if (colors.background === '#ffb417' || colors.background === '#e7e7e7') colors.background = DEFAULT_GAME_COLORS.background;
      if (colors.board === '#ffb417') colors.board = DEFAULT_GAME_COLORS.board;
      if (colors.panel === '#ffefcc') colors.panel = DEFAULT_GAME_COLORS.panel;
      if (colors.assets === '#ffd57d') colors.assets = DEFAULT_GAME_COLORS.assets;
    }
  } catch { /* Unavailable or invalid storage uses the current defaults. */ }
  return colors;
}

export function ColorThemeProvider({ children }: { children: React.ReactNode }) {
  const [colors] = useState(readColors);
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    const panelInk = readableColor(colors.panel), assetInk = readableColor(colors.assets);
    const controlBg = mixColor(colors.panel, '#d89b24', .18);
    const controlInk = readableColor(controlBg, '#76500e', '#fff4ce');
    const variables = {
      background: colors.background, board: colors.board, panel: colors.panel, assets: colors.assets,
      'board-line': mixColor(colors.board, '#172b3a', .18),
      'panel-ink': panelInk, 'panel-muted': mixColor(panelInk, colors.panel, .26),
      'panel-line': mixColor(colors.panel, panelInk, .18),
      'panel-accent': readableColor(colors.panel, '#76500e', '#fde68a'),
      'panel-danger': readableColor(colors.panel, '#a61b29', '#fda4af'),
      'control-bg': controlBg, 'control-ink': controlInk,
      'control-line': mixColor(controlBg, controlInk, .2),
      'control-muted': mixColor(controlInk, controlBg, .55),
      'asset-ink': assetInk, 'asset-muted': mixColor(assetInk, colors.assets, .2),
      'asset-line': mixColor(colors.assets, assetInk, .16),
      'asset-cash': readableColor(colors.assets, '#006449', '#86efac'),
      'asset-equity': readableColor(colors.assets, '#69420c', '#fde68a'),
      'asset-danger': readableColor(colors.assets, '#a61b29', '#fda4af'),
    };
    for (const [key, value] of Object.entries(variables)) root.setProperty(`--game-${key}`, value);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(colors)); } catch { /* The saved theme still renders without writable storage. */ }
  }, [colors]);
  const value = useMemo(() => ({ colors }), [colors]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export const useGameColors = () => useContext(Context);
export function useColorGroupPalette() {
  const { colors } = useGameColors();
  return useMemo(() => makeColorGroupPalette(colors), [colors]);
}
