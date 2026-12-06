import React from 'react';
export function LandscapeGuard({ online = false, onFullscreen }: { online?: boolean; onFullscreen: () => void }) {
  return <div className="landscape-guard" role="dialog" aria-label="请横屏游戏"><div>
    <span className="rotate-phone" aria-hidden="true">▯ ↻</span><h2>请横屏进行游戏</h2>
    <p>请将手机横放，地图和操作区会自动适配。</p>
    <p>{online ? '联机对局继续计时，请及时恢复横屏。' : '旋转期间本地对局已暂停。'}</p>
    <button type="button" onClick={onFullscreen}>尝试全屏</button>
  </div></div>;
}
