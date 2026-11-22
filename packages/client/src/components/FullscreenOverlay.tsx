import React from 'react';

export function FullscreenOverlay({ active, error, onExit, children }: { active: boolean; error: string; onExit: () => void; children?: React.ReactNode }) {
  return <>
    {active && <div className="fullscreen-exit-zone">{children}<button type="button" onClick={onExit} aria-label="退出全屏">退出全屏 · Esc</button></div>}
    {error && <div role="status" className="fullscreen-error">{error}</div>}
  </>;
}
