import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

const rules = {
  allowTrading: {
    label: '自由交易',
    description: '开启后，玩家可在自己的自由行动阶段发起地产与现金的双向交易，对方可接受、拒绝或还价。有建筑的同色组地产不能参与交易。关闭后不能发起新交易。',
  },
  mandatoryAuction: {
    label: '强制公开拍卖',
    description: '开启后，玩家放弃购买无主地产时触发公开拍卖，符合资格的玩家可出价或弃权，最高有效出价者付款取得地产。关闭后，放弃购买的地产继续保持无主。',
  },
  doubleSalaryOnGo: {
    label: '精准起点双倍薪资',
    description: '开启后，精确停留在起点时领取双倍薪资，只是经过起点仍领取正常薪资。关闭后，经过或停留在起点都领取正常薪资。',
  },
  jailRentCollection: {
    label: '在狱中收租',
    description: '开启后，玩家在狱中仍可凭未抵押地产向对手收租。关闭后，在狱中暂停收租，出狱后恢复。队友免租、抵押地产停租的规则仍然生效。',
  },
} as const;

export function HouseRuleHelp({ rule }: { rule: keyof typeof rules }) {
  const { label, description } = rules[rule];
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    close.current?.focus();
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); }
      if (event.key === 'Tab') { event.preventDefault(); close.current?.focus(); }
    };
    window.addEventListener('keydown', keydown, true);
    return () => { window.removeEventListener('keydown', keydown, true); trigger.current?.focus(); };
  }, [open]);
  return <>
    <button ref={trigger} type="button" className="house-rule-help" title={`${label}规则说明`}
      aria-label={`${label}规则说明`} aria-expanded={open} aria-haspopup="dialog"
      onClick={event => { event.preventDefault(); event.stopPropagation(); setOpen(!open); }}>
      <span aria-hidden="true">ⓘ</span>
    </button>
    {open && createPortal(<div className="house-rule-backdrop" role="dialog" aria-modal="true" aria-labelledby={titleId}
      onClick={event => { event.preventDefault(); event.stopPropagation(); if (event.target === event.currentTarget) setOpen(false); }}>
      <section className="house-rule-panel">
        <header><h3 id={titleId}>{label}</h3></header>
        <p>{description}</p><button ref={close} type="button" aria-label="关闭房规详情" onClick={() => setOpen(false)}>关闭</button>
      </section>
    </div>, trigger.current?.closest('.game-screen') ?? document.body)}
  </>;
}
