/** Review-only theme. Production remains unchanged until design approval. */
export const travelTheme = {
  page: '#101f24', mat: '#244d49', matEdge: '#193e3c',
  ivory: '#f5efdf', ivoryLight: '#fffaf0', paperEdge: '#c7bda9', ink: '#253e43',
  panel: '#1b353e', panelBottom: '#142b33', well: '#11262e',
  text: '#f3eedf', muted: '#b4c5c5', line: '#405a60',
  gold: '#d3b77b', goldLight: '#e7d3a3', goldEdge: '#8a7146',
  income: '#95d3b5', danger: '#f0a3a0', focus: '#b4e0df',
  roof: '#3b8065', hotel: '#ad5052',
  font: '"Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif',
  radiusPanel: '16px', radiusControl: '10px',
  panelShadow: 'inset 0 1px 0 #ffffff1c, 0 10px 24px #081b2533',
  boardShadow: '0 6px 0 #b2a58a, 0 11px 0 #766d5b, 0 22px 38px #0004',
} as const;

// Street groups describe location; player colours describe ownership, always with P labels.
export const travelGroups: Record<string, string> = {
  BROWN: '#956349', LIGHT_BLUE: '#86b9ca', PINK: '#bf7799', ORANGE: '#cb8a50',
  RED: '#ba5554', YELLOW: '#d3b54c', GREEN: '#54886d', DARK_BLUE: '#496b9b',
};
export const travelVariables = Object.fromEntries(
  Object.entries(travelTheme).map(([key, value]) => [`--travel-${key}`, value]),
);
