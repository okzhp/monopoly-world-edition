import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { FIXED_BOARD_SIZE } from '../utils/boardLayout.js';
import { fitBoard, mobileColumns } from '../utils/mobileLayout.js';
import { LandscapeGuard } from './LandscapeGuard.js';
import { useScreenAwake } from '../utils/screenAwake.js';

interface GameStageProps {
  mobile: boolean; portrait: boolean; online?: boolean; children: React.ReactNode;
  awake?: boolean;
  extra?: React.ReactNode;
  boardInfo: React.ReactNode; actionNotice?: React.ReactNode; jailActions?: React.ReactNode;
  controls: React.ReactNode; players: React.ReactNode; logs: React.ReactNode; showLogs: boolean; onToggleLogs: () => void;
  bgmControls?: React.ReactNode; fullscreen: boolean; onFullscreen: () => void;
  fullscreenError?: string;
  paused?: boolean; onPause?: () => void; onSetup?: () => void; onLeave?: () => void; leaveDisabled?: boolean;
}
export function GameStage(props: GameStageProps) {
  const { mobile, children, showLogs } = props;
  const awake = useScreenAwake(mobile && props.awake !== false && !props.paused);
  const root = useRef<HTMLElement>(null);
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight });
  const [leave, setLeave] = useState(false);
  const leaving = useRef(false);
  const [showFullscreenError, setShowFullscreenError] = useState(false);
  useEffect(() => {
    setShowFullscreenError(!!props.fullscreenError);
    if (!props.fullscreenError) return;
    const timer = setTimeout(() => setShowFullscreenError(false), 3200);
    return () => clearTimeout(timer);
  }, [props.fullscreenError]);
  useLayoutEffect(() => {
    if (!mobile || !root.current) return;
    const measure = () => {
      const element = root.current!, style = getComputedStyle(element);
      const width = element.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const height = element.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
      setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
    };
    measure(); const observer = new ResizeObserver(measure); observer.observe(root.current);
    return () => observer.disconnect();
  }, [mobile]);
  if (!mobile) return props.online
    ? <main className="game-stage-desktop flex-1 min-h-0 overflow-auto relative"><section className="min-w-max min-h-full p-2 flex items-center justify-center">{children}</section>{props.extra}</main>
    : <main className="game-stage-desktop flex-1 min-h-0 flex overflow-hidden relative"><section className="flex-1 flex items-center justify-center p-2 relative overflow-auto min-h-0">{children}</section>{props.extra}</main>;
  const columns = mobileColumns(size.width, size.height);
  const boardFit = fitBoard(columns.board, size.height);
  const bgm = React.isValidElement(props.bgmControls) ? React.cloneElement(props.bgmControls as React.ReactElement<{ iconOnly?: boolean }>, { iconOnly: true }) : props.bgmControls;
  return <>
    <main ref={root} className="game-stage-mobile" data-screen-awake={awake} style={{ gridTemplateColumns: `${columns.board}px ${columns.info}px ${columns.tools}px`, columnGap: columns.gap }}>
      <section className="mobile-map-pane" aria-label="地图" style={{ '--mobile-board-width': `${FIXED_BOARD_SIZE.width * boardFit}px`, '--mobile-board-height': `${FIXED_BOARD_SIZE.height * boardFit}px` } as React.CSSProperties}>
        {children}
        <div className="mobile-board-hud">
          <div className="mobile-board-status" data-show-notice={!!props.actionNotice}>
            {props.boardInfo}
            {props.actionNotice && <div className="mobile-board-notice">{props.actionNotice}</div>}
          </div>
          <section className="mobile-controls-pane" aria-label="游戏操作">{props.controls}</section>
        </div>
      </section>
      <section className="mobile-info-pane" aria-label={showLogs ? '详细日志' : '玩家列表'}>
        {!showLogs && <div className="mobile-player-list">{props.players}</div>}
        <div className="mobile-log-pane" hidden={!showLogs}>{props.logs}</div>
        {props.jailActions && <section className="mobile-jail-actions" aria-label="出狱选项">{props.jailActions}</section>}
      </section>
      <nav className="mobile-tool-rail" aria-label="游戏工具栏">
        {bgm}
        <button type="button" title={showLogs ? '返回玩家列表' : '查看详细日志'} aria-label={showLogs ? '返回玩家列表' : '查看详细日志'} aria-pressed={showLogs} onClick={props.onToggleLogs}><span aria-hidden="true">{showLogs ? '♟' : '▤'}</span></button>
        <button type="button" title={props.fullscreen ? '退出全屏' : '进入全屏'} aria-label={props.fullscreen ? '退出全屏' : '进入全屏'} onClick={props.onFullscreen}><span aria-hidden="true">{props.fullscreen ? '↙' : '⛶'}</span></button>
        {props.onPause && <button type="button" aria-label={props.paused ? '继续游戏' : '暂停游戏'} title={props.paused ? '继续游戏' : '暂停游戏'} onClick={props.onPause}><span aria-hidden="true">{props.paused ? '▶' : '⏸'}</span></button>}
        {props.onSetup && <button type="button" aria-label="开局设置" title="开局设置" onClick={props.onSetup}><span aria-hidden="true">⚙</span></button>}
        {props.onLeave && <button type="button" className="mobile-leave" disabled={props.leaveDisabled} aria-label="离开游戏" title="离开游戏" onClick={() => setLeave(true)}><span aria-hidden="true">↪</span></button>}
      </nav>
      {props.extra}
    </main>
    {props.portrait && <LandscapeGuard online={props.online} onFullscreen={props.onFullscreen}/>}
    {showFullscreenError && <div role="status" className="mobile-fullscreen-message">当前浏览器未进入原生全屏，仍可正常横屏操作。</div>}
    {leave && <div className="mobile-dialog-backdrop" role="dialog" aria-modal="true" aria-label="离开游戏确认" onClick={event => { if (event.target === event.currentTarget) setLeave(false); }}><div className="mobile-confirm-panel"><h2>离开游戏？</h2><p>{props.online ? '确认离开当前联机对局。' : '离开后当前本地对局将结束。'}</p><div><button type="button" onClick={() => setLeave(false)}>继续游戏</button><button type="button" disabled={props.leaveDisabled} onClick={() => { if (leaving.current) return; leaving.current = true; setLeave(false); void Promise.resolve(props.onLeave?.()).finally(() => { leaving.current = false; }); }}>确认离开</button></div></div></div>}
  </>;
}
