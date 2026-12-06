import React, { useEffect, useRef, useState } from 'react';
import type { GameConfig } from '@monopoly/core';
import type { RoomPacket, Member } from '@monopoly/protocol';
import { DEFAULT_BGM_ID, roundDisplayMoney } from '@monopoly/protocol';
import { BgmAudio, BgmControls } from '../components/BgmControls.js';
import { useBgm } from '../utils/bgm.js';
import { useAudioUnlock } from '../utils/audioUnlock.js';
import { RoomConnection } from './connection.js';
import { HouseRuleHelp } from '../components/HouseRuleHelp.js';
import { PixelAvatar } from '../components/PixelAvatar.js';
import { copyInvitation, invitationUrl } from '../utils/invitation.js';
import './lobby.css';
const LocalGame = React.lazy(() => import('../App.js').then(m => ({ default: m.App })));
const NetworkGame = React.lazy(() => import('./NetworkGame.js').then(m => ({ default: m.NetworkGame })));

const ruleOptions = [['mandatoryAuction', '强制公开拍卖'], ['doubleSalaryOnGo', '精准起点双倍薪资'], ['jailRentCollection', '在狱中收租'], ['allowTrading', '自由交易']] as const;
const modes = { LAST_MAN_STANDING: '经典', TARGET_CASH: '资产竞速', MAX_TURNS: '限制回合' };
type Page = 'home' | 'online' | 'create' | 'join' | 'local';
const NICKNAME_STORAGE_KEY = 'monopoly.roomNickname';

export function EntryApp() {
  useAudioUnlock();
  const invite = new URLSearchParams(location.search).get('room');
  const [page, setPage] = useState<Page>(invite ? 'join' : 'home');
  const [connection, setConnection] = useState<RoomConnection | null>(null);
  const [connected, setConnected] = useState(false);
  const [packet, setPacket] = useState<RoomPacket | null>(null);
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [notice, setNotice] = useState('');
  const [capacity, setCapacity] = useState(4), [team, setTeam] = useState(false), [code, setCode] = useState(invite ?? '');
  const [draft, setDraft] = useState<GameConfig | null>(null), [nickname, setNickname] = useState<string | null>(null);
  const inviteInput = useRef<HTMLInputElement>(null);
  const [moving, setMoving] = useState(false), [confirmRemove, setConfirmRemove] = useState<string | null>(null), [showInvite, setShowInvite] = useState(false);
  const latest = useRef<RoomPacket | null>(null);
  useEffect(() => {
    const c = new RoomConnection(); setConnection(c);
    c.onStatus = message => { setConnected(c.connected && c.ready); if (message) setError(message); else setError(''); };
    c.onPacket = next => {
      if (latest.current?.room.id === next.room.id && next.room.version < latest.current.room.version) return;
      const previous = latest.current?.room;
      latest.current = next; setPacket(next);
      if (!previous || previous.id !== next.room.id || previous.configRevision !== next.room.configRevision || previous.hostId !== next.room.hostId || next.room.phase !== 'WAITING') setDraft(null);
      setMoving(false); setConfirmRemove(null);
    };
    c.onRemoved = message => { latest.current = null; setPacket(null); setError(message); setPage('online'); setDraft(null); };
    if (invite || c.hasStoredSession) c.connect();
    return () => c.close();
  }, []);
  const room = packet?.room, myself = room?.members.find(m => m.id === connection?.memberId), host = myself?.id === room?.hostId;
  const bgm = useBgm(room?.bgmId ?? DEFAULT_BGM_ID, !!room && connected);
  const rpc = async (type: string, payload: Record<string, unknown> = {}) => {
    if (!connection) return;
    setBusy(true); setError(''); setNotice('');
    try {
      if (type === 'CREATE' || type === 'JOIN') {
        try {
          const cached = localStorage.getItem(NICKNAME_STORAGE_KEY);
          if (cached) payload = { ...payload, nickname: cached };
        } catch { /* Browser storage may be unavailable. */ }
      }
      const response = await connection.command(type, payload, { roomId: room?.id, configRevision: room?.configRevision });
      if (type === 'NICKNAME' && typeof payload.nickname === 'string') {
        try { localStorage.setItem(NICKNAME_STORAGE_KEY, payload.nickname.trim()); }
        catch { /* The room nickname has already been saved. */ }
      }
      if (type === 'LEAVE') { setPacket(null); latest.current = null; setPage('online'); }
      return response;
    } catch (e) { setError(e instanceof Error ? e.message : '操作失败'); }
    finally { setBusy(false); }
  };
  const nav = (next: Page) => { setPage(next); setError(''); setNotice(''); if (['online', 'create', 'join'].includes(next)) connection?.connect(); };
  if (page === 'local' && !room) return <React.Suspense fallback={<p>正在打开本地游戏…</p>}><LocalGame onExit={() => nav('home')}/></React.Suspense>;
  if (packet?.room.game && myself?.playerId) return <><BgmAudio player={bgm}/><React.Suspense fallback={<p>正在进入对局…</p>}><NetworkGame packet={packet} memberId={myself.id} connection={connection!} connected={connected} onLeave={() => rpc('LEAVE')} onError={setError} error={error} bgmControls={<BgmControls player={bgm} selectionLabel="房间BGM"
    selectionDisabled={!connected || busy} onChange={host && room?.phase === 'PLAYING' ? bgmId => { void rpc('SET_BGM', { bgmId }); } : undefined}/>}/></React.Suspense></>;
  const eligible = !!room && room.seats.every(Boolean) && !room.swap && room.members.every(m => m.kind === 'AI' || (m.connected && (m.id === room.hostId || m.readyRevision === room.configRevision)));
  const btn = (text: string, click: () => void, primary = false, disabled = false) => <button type="button" className={`r-btn${primary ? ' r-primary' : ''}`} disabled={disabled || busy} onClick={click}>{text}</button>;
  const choice = (text: string, desc: string, action?: () => void, featured = false) => <button className={`r-choice${featured ? ' r-feature' : ''}`} disabled={!action} onClick={action}><strong>{text}</strong><small>{desc}</small><span className="r-choice-tail">{action ? '进入 ↗' : '暂未开放'}</span></button>;
  const seat = (index: number) => {
    if (!room) return null;
    const member = room.members.find(m => m.id === room.seats[index]);
    const mine = member?.id === myself?.id;
    return <section key={index} className={`r-seat${member ? '' : ' r-empty'}${mine ? ' r-self' : ''}`} data-testid={`room-seat-${index}`}>
      <span className="r-seat-index">席位 {index + 1}</span>
      {member ? <><PixelAvatar seed={member.id} className="r-avatar"/><span className="r-playername">{member.nickname}</span><span className="r-seat-meta">{member.id === room.hostId ? '房主' : member.kind === 'AI' ? '电脑' : '玩家'}{mine ? ' · 你' : ''}</span><span className={member.connected ? 'r-ready' : 'r-notready'}>{!member.connected ? '离线，等待重连' : member.id === room.hostId ? '房主就绪' : member.kind === 'AI' ? '自动准备' : member.readyRevision === room.configRevision ? '✓ 已准备' : '尚未准备'}</span></> : <span>等待加入</span>}
      <div className="r-seat-actions">
        {moving && !mine ? btn(member?.kind === 'HUMAN' ? '请求换位' : '换到此席', () => rpc('SWAP', { seat: index }), false, !!room.swap || !connected) : !member && host ? btn('添加电脑', () => rpc('ADD_AI', { seat: index }), false, !connected) : member && host && member.id !== room.hostId ? confirmRemove === member.id ? <>{btn(member.kind === 'AI' ? '确认删除' : '确认踢出', () => rpc('REMOVE', { memberId: member.id }))}{btn('取消', () => setConfirmRemove(null))}</> : <button className={`r-link${member.kind === 'HUMAN' ? ' r-danger' : ''}`} disabled={busy || !connected} onClick={() => member.kind === 'AI' ? rpc('REMOVE', { memberId: member.id }) : setConfirmRemove(member.id)}>{member.kind === 'AI' ? '删除电脑' : '踢出玩家'}</button> : null}
      </div>
    </section>;
  };
  const configPanel = () => {
    if (!room) return null;
    const c = draft ?? room.config;
    const update = <K extends keyof GameConfig>(key: K, value: GameConfig[K]) => setDraft(current => current ? { ...current, [key]: value } : current);
    return <aside className="r-side"><div className="r-sidehead"><h3>游戏设置</h3>{host && !draft && <button className="r-link" disabled={!connected || busy} onClick={() => setDraft({ ...room.config })}>设置</button>}</div>
      {draft ? <form onSubmit={e => { e.preventDefault(); rpc('CONFIG', { config: Object.fromEntries(['startingCash', 'turnTimeoutSeconds', 'victoryCondition', 'targetCashGoal', 'maxTurnLimit', ...ruleOptions.map(([key]) => key)].map(key => [key, c[key as keyof GameConfig]])) }).then(response => { if (response) { setDraft(null); setNotice('游戏设置已保存。'); } }); }}>
        <div className="r-settings-edit"><label className="r-field r-full"><span>模式</span><select value={c.victoryCondition} onChange={e => update('victoryCondition', e.target.value as GameConfig['victoryCondition'])}>{Object.entries(modes).map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
          {c.victoryCondition === 'TARGET_CASH' && <label className="r-field r-full"><span>{room.team ? '队伍目标净资产' : '目标净资产'}（$）</span><input type="number" min="100" max="100000" step="100" required value={(c.targetCashGoal ?? 30000000) / 10000} onChange={e => update('targetCashGoal', Number(e.target.value) * 10000)}/></label>}
          {c.victoryCondition === 'MAX_TURNS' && <label className="r-field r-full"><span>回合上限</span><input type="number" min="1" max="500" required value={c.maxTurnLimit ?? 50} onChange={e => update('maxTurnLimit', Number(e.target.value))}/></label>}
          <label className="r-field"><span>初始经济（$）</span><input type="number" min="100" max="100000" step="100" required value={c.startingCash / 10000} onChange={e => update('startingCash', Number(e.target.value) * 10000)}/></label>
          <label className="r-field"><span>思考时长（秒）</span><input type="number" inputMode="numeric" aria-label="房间思考时长" min={0} max={3600} step={1} required value={Number.isFinite(c.turnTimeoutSeconds) ? c.turnTimeoutSeconds : ''} onChange={e => update('turnTimeoutSeconds', e.currentTarget.valueAsNumber)}/><small className="r-muted">0 为不限时</small></label>
          <div className="r-full">{ruleOptions.map(([key, text]) => <label className="r-switchline" key={key}><span>{text}<HouseRuleHelp rule={key}/></span><input type="checkbox" checked={c[key]} onChange={e => update(key, e.target.checked)}/></label>)}</div>
          <p className="r-sub r-small r-full">保存后同步给所有成员，保留当前准备状态。</p><div className="r-actions r-full">{btn('取消', () => setDraft(null))}<button className="r-btn r-primary" disabled={busy || !connected}>保存设置</button></div>
        </div></form> : <><div className="r-config-summary"><div className="r-settings-line"><span>模式</span><strong>{modes[c.victoryCondition]}</strong></div>{c.victoryCondition === 'TARGET_CASH' && <div className="r-settings-line"><span>目标净资产</span><strong>${roundDisplayMoney(c.targetCashGoal ?? 0)}</strong></div>}{c.victoryCondition === 'MAX_TURNS' && <div className="r-settings-line"><span>回合上限</span><strong>{c.maxTurnLimit} 轮</strong></div>}<div className="r-settings-line"><span>初始经济</span><strong>${roundDisplayMoney(c.startingCash)}</strong></div><div className="r-settings-line"><span>思考时长</span><strong>{c.turnTimeoutSeconds ? `${c.turnTimeoutSeconds} 秒` : '不限时'}</strong></div>{ruleOptions.map(([key, text]) => <div className="r-switchline" key={key}><span>{text}<HouseRuleHelp rule={key}/></span><span className="r-off">{c[key] ? '开启' : '关闭'}</span></div>)}</div><p className="r-sub r-small">{host ? '仅房主可以修改游戏设置。' : '由房主设置，所有成员同步查看。'}</p></>}
    </aside>;
  };
  return <><BgmAudio player={bgm}/><div className="entry-stage"><div className="online-shell">
    <header className="r-top"><div className="r-brand"><span className="r-seal" aria-hidden="true">♞</span><div><strong>大富翁 · 世界之旅</strong><small>MONOPOLY · WORLD TOUR</small></div></div><span className="r-prototype">{connected ? '已连接房间服务' : '本地游戏随时可玩'}</span></header>
    <main className="r-main">
      {!room && page !== 'home' && <button className="r-back" onClick={() => nav(page === 'online' ? 'home' : 'online')}>← {page === 'online' ? '返回首页' : '返回联机大厅'}</button>}
      {!room && page === 'home' && <div className="r-home"><div className="r-heading"><div className="r-eyebrow">YOUR NEXT JOURNEY</div><h1>今晚，一起环游世界。</h1><p className="r-sub">选择出发方式，和旅伴围坐同一张棋盘。</p></div><div className="r-choices">{choice('本地游戏', '与身边好友同屏轮流操作，也可添加电脑。', () => nav('local'))}{choice('联机游戏', '创建专属房间，邀请远方好友一起对战。', () => nav('online'), true)}</div><div className="r-home-note">2—4 人个人对战 · 四人 2v2</div></div>}
      {!room && page === 'online' && <><div className="r-heading"><div className="r-eyebrow">PLAY TOGETHER</div><h2>联机游戏</h2><p className="r-sub">创建一个房间，等朋友们一起出发。</p></div><div className="r-choices r-three">{choice('快速匹配', '自动寻找对手，开启个人对战。')}{choice('组队匹配', '与好友组队，寻找另一支队伍。')}{choice('创建房间', '选择人数与组队方式，再邀请好友入席。', () => nav('create'), true)}</div><div className="r-online-extra">已有房间号？ <button className="r-link" onClick={() => nav('join')}>加入房间 →</button></div></>}
      {!room && page === 'create' && <form className="r-form" onSubmit={e => { e.preventDefault(); rpc('CREATE', { capacity, team }); }}><div className="r-heading"><div className="r-eyebrow">CREATE A ROOM</div><h2>创建房间</h2><p className="r-sub">先选择人数与组队方式，游戏规则进入房间后设置。</p></div><div className="r-fields"><div className="r-field r-full"><span>人数</span><div className="r-picks">{[2, 3, 4].map(n => <button type="button" className="r-pick" aria-pressed={capacity === n} key={n} onClick={() => { setCapacity(n); if (n !== 4) setTeam(false); }}>{n} 人</button>)}</div></div>{capacity === 4 && <div className="r-field r-full"><span>组队</span><div className="r-picks r-two">{[false, true].map(value => <button className="r-pick" type="button" key={String(value)} aria-pressed={team === value} onClick={() => setTeam(value)}>{value ? '2v2' : '无'}</button>)}</div></div>}</div><div className="r-info">{team ? '四人分为左右两队，每队两席，加入后随机入席并支持换位。' : '成员加入后准备，房主确认后开始。'}</div><div className="r-actions"><button className="r-btn r-primary" disabled={!connected || busy}>创建房间 →</button></div></form>}
      {!room && page === 'join' && <form className="r-form" onSubmit={e => { e.preventDefault(); rpc('JOIN', { code }); }}><div className="r-heading"><div className="r-eyebrow">JOIN A ROOM</div><h2>加入房间</h2><p className="r-sub">输入房间号，入席后可以修改自己的昵称。</p></div><label className="r-field"><span>房间号</span><input value={code} inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required onChange={e => setCode(e.target.value)} placeholder="输入 6 位房间号"/></label><div className="r-actions"><button className="r-btn r-primary" disabled={!connected || busy}>加入房间</button></div></form>}
      {room && myself && <>
        <div className="r-room-head"><div><div className="r-eyebrow">PRIVATE ROOM</div><div className="r-room-id"><h2>房间</h2><strong>{room.code}</strong><span className="r-chip">{room.capacity} 人 · {room.team ? '2v2' : '无组队'}</span></div></div><div className="r-buttons">{btn('修改昵称', () => setNickname(myself.nickname))}{btn('邀请好友', () => setShowInvite(!showInvite))}{btn('离开房间', () => rpc('LEAVE'))}</div></div>
        {showInvite && <div className="r-inline"><h3>邀请好友</h3><p className="r-sub r-small">将房间号 {room.code} 发给好友，或分享下方邀请链接。</p><input ref={inviteInput} readOnly aria-label="邀请链接" value={invitationUrl(location.href, room.code)} onFocus={e => e.target.select()}/>{btn('复制邀请链接', async () => { if (inviteInput.current) setNotice(await copyInvitation(inviteInput.current) ? '邀请链接已复制。' : '自动复制不可用，链接已选中，请长按或按 Ctrl+C 复制。'); })}</div>}
        {nickname !== null && <form className="r-inline r-nickform" onSubmit={e => { e.preventDefault(); rpc('NICKNAME', { nickname }).then(r => { if (r) setNickname(null); }); }}><label className="r-field"><span>你的昵称</span><input value={nickname} maxLength={12} required onChange={e => setNickname(e.target.value)}/></label><button className="r-btn r-primary" disabled={busy || !connected}>保存昵称</button>{btn('取消', () => setNickname(null))}</form>}
        <div className="r-room-grid"><div><div className="r-table"><div className="r-tablehead"><h3>{room.team ? '左右两队 · 2v2' : '个人对战'}</h3><span>{room.members.length} / {room.capacity} 人已入席</span></div>{room.team ? <div className="r-teamcols">{[[0, 2], [1, 3]].map((ids, i) => <div className={`r-teamcol${i ? ' r-team-b' : ''}`} key={i}><div className="r-teamname"><strong>{i ? 'B' : 'A'} 队</strong><span className="r-team-label">{ids.filter(index => room.seats[index]).length} / 2 人</span></div>{ids.map(seat)}</div>)}</div> : <div className={`r-seats r-count-${room.capacity}`}>{room.seats.map((_, index) => seat(index))}</div>}<div className="r-table-bottom"><span className="r-muted">{moving ? '请选择目标席位。' : '加入时随机入席，换位可调整位置。'}</span>{btn(moving ? '取消换位' : '换位', () => setMoving(!moving), false, !connected || !!room.swap || !!draft)}</div></div>
          {room.swap && <div className="r-inline"><h3>换位请求</h3><p className="r-sub r-small">{room.members.find(m => m.id === room.swap!.from)?.nickname} 请求与 {room.members.find(m => m.id === room.swap!.to)?.nickname} 换位，30 秒内有效。</p><div className="r-buttons">{myself.id === room.swap.to ? <>{btn('同意换位', () => rpc('SWAP_REPLY', { requestId: room.swap!.id, accept: true }), true)}{btn('拒绝', () => rpc('SWAP_REPLY', { requestId: room.swap!.id, accept: false }))}</> : myself.id === room.swap.from ? btn('撤回请求', () => rpc('SWAP_REPLY', { requestId: room.swap!.id, accept: false })) : <span className="r-muted r-small">等待对方确认。</span>}</div></div>}
          <div className="r-actions"><span className="r-muted" role="status">{eligible ? '全员就绪，可以开始游戏。' : '等待满员、在线并完成准备。'}</span>{host ? btn('开始游戏 →', () => rpc('START'), true, !eligible || !connected || !!draft) : btn(myself.readyRevision === room.configRevision ? '取消准备' : '准备', () => rpc('READY', { ready: myself.readyRevision !== room.configRevision }), true, !connected || !!room.swap)}</div>
        </div>{configPanel()}</div>
      </>}
      {error && <p className="r-error" role="alert">{error}</p>}{notice && <p className="r-toast" role="status">{notice}</p>}
      {page !== 'home' && !connected && <div className="r-info">请先启动联机服务。{btn('重试连接', () => connection?.connect())}</div>}
    </main><footer className="r-footer"><span>相聚一桌，一起环游世界。</span>{room && <BgmControls player={bgm} selectionLabel="房间BGM" selectionDisabled={!connected || busy} onChange={host ? id => { void rpc('CONFIG', { config: {}, bgmId: id }); } : undefined}/>}<span>{connected ? '服务端权威房间' : '本地模式无需连接'}</span></footer>
  </div></div></>;
}
