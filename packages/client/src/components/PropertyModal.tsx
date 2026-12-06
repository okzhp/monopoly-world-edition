import React from 'react';
import { TileRuntimeState, PlayerState, MonopolyEngine, getTile, calculateMortgageValue, getMortgagePrincipal, calculateUnmortgageCost } from '@monopoly/core';
import { playerLogLabel } from '@monopoly/protocol';
import { formatCurrency } from '../utils/boardLayout.js';
import { DeedDialog } from './DeedDialog.js';

interface PropertyModalProps {
  tileId: number;
  tiles: readonly TileRuntimeState[];
  players: readonly PlayerState[];
  currentPlayerId: string;
  engine: Pick<MonopolyEngine, 'config'>;
  onClose: () => void;
  onBuildHouse?: (tileId: number) => void;
  onSellHouse?: (tileId: number) => void;
  onMortgage?: (tileId: number) => void;
  onUnmortgage?: (tileId: number) => void;
}

const functionalTileTypes = new Set(['GO', 'JAIL', 'FREE_PARKING', 'GO_TO_JAIL', 'CHANCE', 'CHEST']);
const functionalTileTheme = { border: '#047857', header: '#059669' };

// 绿色立体小房子 SVG (对齐图二)
const GreenHouseIcon: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" className="inline-block shrink-0 drop-shadow-sm" fill="none">
    {/* 三角屋顶 */}
    <path d="M12 2.5L2 11.5H5V21H19V11.5H22L12 2.5Z" fill="#16a34a" stroke="#14532d" strokeWidth="1.2" strokeLinejoin="round" />
    <path d="M12 4.2L4.5 11H6.5V19.5H17.5V11H19.5L12 4.2Z" fill="#22c55e" />
    {/* 门 */}
    <rect x="10" y="13.5" width="4" height="6" rx="0.5" fill="#0f3d20" />
    <rect x="10.8" y="14.5" width="2.4" height="5" rx="0.2" fill="#86efac" />
  </svg>
);

// 红色立体大厦 SVG (对齐图二)
const RedHotelIcon: React.FC<{ size?: number }> = ({ size = 24 }) => (
  <svg width={size} height={size * 1.15} viewBox="0 0 24 28" className="inline-block shrink-0 drop-shadow-sm" fill="none">
    {/* 大厦楼体 */}
    <rect x="4" y="6" width="16" height="20" rx="1.5" fill="#dc2626" stroke="#7f1d1d" strokeWidth="1.2" />
    {/* 楼顶装饰 */}
    <rect x="8" y="2" width="8" height="4" rx="0.5" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="1" />
    <line x1="12" y1="0.5" x2="12" y2="2" stroke="#7f1d1d" strokeWidth="1.2" />
    {/* 金黄窗户 */}
    <rect x="6.5" y="8.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="8.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="6.5" y="13" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="13" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="6.5" y="17.5" width="3" height="3" fill="#fde047" rx="0.2" />
    <rect x="14.5" y="17.5" width="3" height="3" fill="#fde047" rx="0.2" />
    {/* 大门 */}
    <rect x="10" y="21" width="4" height="5" fill="#450a0a" />
  </svg>
);

export const PropertyModal: React.FC<PropertyModalProps> = ({
  tileId,
  tiles,
  engine,
  players,
  onClose,
}) => {
  const def = getTile(tileId);
  const runtime = tiles[tileId];

  const currentHouses = runtime?.houses || 0;
  const isMortgaged = !!runtime?.isMortgaged;

  const mortgagePrice = isMortgaged?getMortgagePrincipal(def,runtime):calculateMortgageValue(def,currentHouses);
  const owner=players.find(p=>p.id===runtime?.ownerId);

  const theme = functionalTileTypes.has(def.type) ? functionalTileTheme : undefined;

  return (
    <DeedDialog label={def.name + '地块详情'} title={def.name} tile={def} theme={theme}
      cardClass={theme ? 'property-card property-card-brief' : 'property-card'} onClose={onClose}>
        {/* 内部卡片内容 */}
        <div className="deed-body property-card-body p-4 flex flex-col gap-3 text-slate-800">
          {def.price!==undefined&&<div data-testid="deed-ownership" className="text-xs text-center text-slate-600 font-semibold">
            {owner ? `【${playerLogLabel(owner)}】所有${owner.teamId ? ` · ${owner.teamId}队` : ''}` : '无主地'}
            {isMortgaged&&<span className="block mt-1 text-rose-700">建筑冻结 · 暂停收租 · 赎回 {formatCurrency(calculateUnmortgageCost(def,runtime))}</span>}
          </div>}
          {theme && (
            <div className="deed-notes rounded-xl border border-slate-300 bg-white/80 p-3 text-sm">
              {def.type === 'GO' && <p>前进经过或到达起点，领取 {formatCurrency(engine.config.salaryAmount)}。
                {engine.config.doubleSalaryOnGo && <>精确到达领取 {formatCurrency(engine.config.salaryAmount * 2)}。</>}</p>}
              {def.type === 'JAIL' && <>
                <p>探监可正常行动。入狱后可掷双数、付保释金或用已有出狱卡离开。</p>
                <p>第三回合仍未掷出双数，付 {formatCurrency(engine.config.bailCost)} 后前进。</p>
              </>}
              {def.type === 'FREE_PARKING' && <p>停在这里期间暂停收租。
                {engine.config.freeParkingPool && <>到达时领取停车奖池。</>}</p>}
              {def.type === 'GO_TO_JAIL' && <p>立即入狱，跳过起点薪资。</p>}
              {def.type === 'CHANCE' && <p>停在这里时抽一张机会卡。可能获得奖金、支付款项，或移动棋子。</p>}
              {def.type === 'CHEST' && <p>停在这里时抽一张命运卡。可能获得收入、支付费用，或移动棋子。</p>}
            </div>
          )}

          {/* 分支 2：普通地产与交通/公共事业 (对齐图二) */}
          {!theme && (
            <>
              {/* 顶部说明与“租金”表头 */}
              <div className="deed-rent-heading flex items-end justify-between px-1 pb-1 border-b border-slate-300">
                <span className="text-[12px] text-slate-500 font-semibold leading-tight max-w-[190px]">
                  {def.type === 'PROPERTY'
                    ? '拥有所有同一色地块时，租金翻倍'
                    : def.type === 'AIRPORT'
                    ? '按拥有火车站数量计算租金'
                    : '根据投掷两枚骰子点数之和计算租金'}
                </span>
                <span className="text-2xl font-black text-slate-900 tracking-tight">
                  租金
                </span>
              </div>

              {/* 租金等级列表 (普通地产：阶梯 0 ~ 5) */}
              {def.type === 'PROPERTY' && def.rentTiers && (
                <div className="deed-rent-table flex flex-col gap-1.5 py-1">
                  {/* 0 栋 (空地) */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 0 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <span className="text-sm text-slate-500 font-semibold">空地</span>
                    <div className="flex items-center gap-1.5 text-xl">
                      <span>{formatCurrency(def.rentTiers[0])}</span>
                      {currentHouses === 0 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>

                  {/* 1 栋小房子 */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 1 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <GreenHouseIcon size={22} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xl">
                      <span>{formatCurrency(def.rentTiers[1])}</span>
                      {currentHouses === 1 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>

                  {/* 2 栋小房子 */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 2 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <GreenHouseIcon size={22} />
                      <GreenHouseIcon size={22} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xl">
                      <span>{formatCurrency(def.rentTiers[2])}</span>
                      {currentHouses === 2 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>

                  {/* 3 栋小房子 */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 3 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <GreenHouseIcon size={22} />
                      <GreenHouseIcon size={22} />
                      <GreenHouseIcon size={22} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xl">
                      <span>{formatCurrency(def.rentTiers[3])}</span>
                      {currentHouses === 3 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>

                  {/* 4 栋小房子 */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 4 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <GreenHouseIcon size={20} />
                      <GreenHouseIcon size={20} />
                      <GreenHouseIcon size={20} />
                      <GreenHouseIcon size={20} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xl">
                      <span>{formatCurrency(def.rentTiers[4])}</span>
                      {currentHouses === 4 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>

                  {/* 5 栋：红色大厦 (Hotel) */}
                  <div
                    className={`flex items-center justify-between px-2 py-1 rounded-xl transition ${
                      currentHouses === 5 && !isMortgaged
                        ? 'bg-amber-100/90 font-black text-slate-900 ring-2 ring-amber-400'
                        : 'text-slate-700 font-bold'
                    }`}
                  >
                    <div className="flex items-center gap-1">
                      <RedHotelIcon size={23} />
                    </div>
                    <div className="flex items-center gap-1.5 text-xl text-rose-600 font-black">
                      <span>{formatCurrency(def.rentTiers[5])}</span>
                      {currentHouses === 5 && !isMortgaged && (
                        <span className="text-amber-500 text-sm font-black animate-pulse">◀</span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* 火车站特殊显示 */}
              {def.type === 'AIRPORT' && (
                <div className="deed-rent-table flex flex-col gap-1.5 py-1 text-sm font-bold text-slate-700">
                  <div className="flex justify-between py-1"><span>拥有 1 座火车站</span><span>$25</span></div>
                  <div className="flex justify-between py-1"><span>拥有 2 座火车站</span><span>$50</span></div>
                  <div className="flex justify-between py-1"><span>拥有 3 座火车站</span><span>$100</span></div>
                  <div className="flex justify-between py-1 text-emerald-600 font-black"><span>拥有 4 座火车站</span><span>$200</span></div>
                </div>
              )}

              {/* 公共事业特殊显示 (自来水公司 / 电力公司) */}
              {def.type === 'UTILITY' && (
                <div className="deed-rent-table flex flex-col gap-2 py-1.5 text-xs md:text-sm font-bold text-slate-700">
                  <div className="p-2 bg-white/70 rounded-xl border border-slate-200 flex justify-between items-center">
                    <span>拥有 1 处公共事业</span>
                    <span className="text-teal-700 font-black">点数和 × 4</span>
                  </div>
                  <div className="p-2 bg-white/70 rounded-xl border border-slate-200 flex justify-between items-center">
                    <span>拥有 2 处公共事业</span>
                    <span className="text-teal-700 font-black">点数和 × 10</span>
                  </div>
                  <div className="text-[11px] text-slate-500">
                    * 租金金额按停留时投掷的两枚骰子点数之和计算。
                  </div>
                </div>
              )}

              {/* 最下方抵押金额 (对齐图二：“抵押价格 $80”) */}
              <div className="deed-mortgage pt-2 border-t border-slate-300 text-center">
                <span className="text-base font-extrabold text-slate-600 tracking-wide">
                  抵押价格 {formatCurrency(mortgagePrice)}
                </span>
                {isMortgaged && (
                  <span className="block text-xs font-bold text-rose-600 mt-0.5">（当前处于抵押状态）</span>
                )}
              </div>
            </>
          )}

        </div>
    </DeedDialog>
  );
};
