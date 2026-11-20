export interface PlayerSetupConfig {
  id: string;
  name: string;
  isAI: boolean;
  color: string;
  teamId?: 'A' | 'B';
}

export interface BoardTileRect {
  id: number;
  x: number;
  y: number;
  width: number;
  height: number;
  side: 'BOTTOM' | 'LEFT' | 'TOP' | 'RIGHT' | 'CORNER';
  centerX: number;
  centerY: number;
}

export type GameSpeed = 0.3 | 1.0 | 2.5; // multiplier: normal 1x, fast 2.5x, slow 0.3x

export interface ToastMessage {
  id: string;
  type: 'info' | 'warning' | 'error' | 'success';
  message: string;
}
