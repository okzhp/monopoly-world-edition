import React, { useEffect } from 'react';
import { TileRuntimeState, PlayerState, MonopolyEngine, getTile, calculateMortgageValue, getMortgagePrincipal, calculateUnmortgageCost } from '@monopoly/core';
import { COLOR_GROUP_PALETTE, formatCurrency, getPlayerShortBadge } from '../utils/boardLayout.js';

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
  const palette = def.colorGroup ? COLOR_GROUP_PALETTE[def.colorGroup] : null;

  const currentHouses = runtime?.houses || 0;
  const isMortgaged = !!runtime?.isMortgaged;

  const mortgagePrice = isMortgaged?getMortgagePrincipal(def,runtime):calculateMortgageValue(def,currentHouses);
  const owner=players.find(p=>p.id===runtime?.ownerId);

  // 监听 Escape 键快速关闭弹窗
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // 判断是否为功能格（起点、监狱、停车场、前往监狱）
  const isFunctional =
    def.type === 'GO' ||
    def.type === 'JAIL' ||
    def.type === 'FREE_PARKING' ||
    def.type === 'GO_TO_JAIL';

  // 功能格的主题色与标题图标配置
  const getFunctionalTheme = () => {
    switch (def.type) {
      case 'GO':
        return {
          bg: '#059669',
          border: '#047857',
          icon: '🏁',
          title: '起点 (GO)',
          tag: '环形棋盘起跑线 · 薪水补给站',
        };
      case 'JAIL':
        return {
          bg: '#475569',
          border: '#334155',
          icon: '⛓️',
          title: '探监区 / 监狱 (JAIL)',
          tag: '日常探监参观 / 违规服刑区域',
        };
      case 'FREE_PARKING':
        return {
          bg: '#0284c7',
          border: '#0369a1',
          icon: '🚗',
          title: '免费停车场 (FREE PARKING)',
          tag: '安全休整驿站 / 房规累计奖池',
        };
      case 'GO_TO_JAIL':
        return {
          bg: '#dc2626',
          border: '#b91c1c',
          icon: '👮',
          title: '前往监狱 (GO TO JAIL)',
          tag: '强制立即逮捕 · 羁押押送',
        };
      default:
        return {
          bg: '#334155',
          border: '#1e293b',
          icon: 'ℹ️',
          title: def.name,
          tag: '地块规则说明',
        };
    }
  };

  const functionalTheme = isFunctional ? getFunctionalTheme() : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in duration-150"
    >
      {/* 卡片主体：外框颜色采用地块色组颜色或功能格主题色 */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="rounded-3xl overflow-hidden shadow-2xl flex flex-col w-full max-w-[360px] border-4 transition-transform animate-in zoom-in-95 duration-200 relative"
        style={{
          borderColor: isFunctional
            ? functionalTheme?.border
            : palette?.bg || (def.type === 'UTILITY' ? '#0d9488' : '#2563eb'),
          backgroundColor: '#eef2ff', // 浅蓝紫底色 (对齐图二)
        }}
      >
        {/* 顶部色块条与大标题 (对齐图二) */}
        <div
          className="py-3.5 px-4 text-center relative shadow-sm flex items-center justify-center"
          style={{
            backgroundColor: isFunctional
              ? functionalTheme?.bg
              : palette?.bg || (def.type === 'UTILITY' ? '#0f766e' : '#1d4ed8'),
          }}
        >
          <h2 className="text-2xl md:text-3xl font-black text-white tracking-wider drop-shadow-sm px-8 pointer-events-none select-none">
            {isFunctional ? functionalTheme?.title : def.name}
          </h2>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="absolute top-2.5 right-3 z-30 w-8 h-8 rounded-full bg-black/25 hover:bg-black/45 active:scale-90 text-white font-black text-base flex items-center justify-center transition cursor-pointer shadow-sm hover:shadow"
            aria-label="关闭弹窗"
            title="关闭"
          >
            ✕
          </button>
        </div>

        {/* 内部卡片内容 */}
        <div className="p-4 flex flex-col gap-3 text-slate-800">
          {def.price!==undefined&&<div data-testid="deed-ownership" className="text-xs text-center text-slate-600 font-semibold">
            {owner?`P${getPlayerShortBadge(owner)} 所有${owner.teamId?` · ${owner.teamId}队`:''}`:'无主地'}
            {isMortgaged&&<span className="block mt-1 text-rose-700">建筑冻结 · 暂停收租 · 赎回 {formatCurrency(calculateUnmortgageCost(def,runtime))}</span>}
          </div>}
          {/* 分支 1：功能格（起点、监狱、停车场、前往监狱）说明作用，不展示租金与抵押价格 */}
          {isFunctional && (
            <div className="flex flex-col gap-2.5 text-sm leading-relaxed text-slate-700">
              <div className="text-xs font-bold px-2 py-1 bg-white/70 rounded-lg text-slate-600 border border-slate-200 shadow-xs flex items-center gap-1.5">
                <span>{functionalTheme?.icon}</span>
                <span>{functionalTheme?.tag}</span>
              </div>

              {def.type === 'GO' && (
                <div className="flex flex-col gap-2 text-xs md:text-sm">
                  <div className="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl">
                    <span className="font-black text-emerald-800">💰 薪资发放：</span>
                    <span className="text-slate-700">
                      每次顺时针绕行棋盘<b>经过或停留</b>在起点时，银行自动发放薪资{' '}
                      <b className="text-emerald-700 text-base">{formatCurrency(engine.config.salaryAmount)}</b>。
                    </span>
                  </div>
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                    <span className="font-black text-amber-800">🎯 精准停靠奖励：</span>
                    <span className="text-slate-700">
                      若开启了“精准停留薪资翻倍”房规，棋子恰好<b>精确落入</b>本格时，可领取双倍薪资{' '}
                      <b className="text-amber-700 text-base">{formatCurrency(engine.config.salaryAmount * 2)}</b>！
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 px-1">
                    * 提示：被逮捕传送进监狱途中不经过起点，不领薪水。
                  </div>
                </div>
              )}

              {def.type === 'JAIL' && (
                <div className="flex flex-col gap-2 text-xs md:text-sm">
                  <div className="p-2.5 bg-slate-100 border border-slate-300 rounded-xl">
                    <span className="font-black text-slate-800">🚶 探监参观：</span>
                    <span className="text-slate-700">
                      正常移动停留在本格仅为探监，无需支付费用，下回合正常前行。
                    </span>
                  </div>
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl flex flex-col gap-1">
                    <span className="font-black text-rose-800">🔒 服刑脱身规则（任选其一）：</span>
                    <ul className="list-disc list-inside text-[11px] md:text-xs text-slate-700 flex flex-col gap-0.5">
                      <li><b>掷出双数</b>：3回合内投出两枚相同点数，立即免费出狱并前行。</li>
                      <li><b>支付保释金</b>：支付 <b className="text-rose-700">{formatCurrency(engine.config.bailCost)}</b> 保释金立即获得自由。</li>
                      <li><b>出狱许可证</b>：使用机会/命运获得的出狱卡脱身。</li>
                      <li><b>强制释放</b>：第3回合仍未出双数，强制支付 {formatCurrency(engine.config.bailCost)} 并按点数移动。</li>
                    </ul>
                  </div>
                  <div className="text-[11px] text-slate-500 px-1">
                    * 说明：{engine.config.jailRentCollection ? '当前房规允许在狱中收取租金。' : '当前房规禁止在狱中收取租金。'}
                  </div>
                </div>
              )}

              {def.type === 'FREE_PARKING' && (
                <div className="flex flex-col gap-2 text-xs md:text-sm">
                  <div className="p-2.5 bg-sky-50 border border-sky-200 rounded-xl">
                    <span className="font-black text-sky-800">☕ 安全休整区：</span>
                    <span className="text-slate-700">
                      官方经典规则下，免费停车场为安全休息格，停留在此不发生任何罚款或强制事件。
                    </span>
                  </div>
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                    <span className="font-black text-amber-800">🏆 房规累计奖池：</span>
                    <span className="text-slate-700">
                      若开启了“免费停车场累计奖池”房规，玩家缴纳的税金及向银行缴纳的卡牌罚款将汇入中央奖池；<b>首位精确停留在本格的幸运玩家将全额赢取所有奖池奖金</b>！
                    </span>
                  </div>
                </div>
              )}

              {def.type === 'GO_TO_JAIL' && (
                <div className="flex flex-col gap-2 text-xs md:text-sm">
                  <div className="p-2.5 bg-rose-50 border border-rose-200 rounded-xl">
                    <span className="font-black text-rose-800">🚨 强制逮捕：</span>
                    <span className="text-slate-700">
                      一旦棋子停留在本格，玩家将被<b>立即羁押并强制传送至监狱</b>服刑区！
                    </span>
                  </div>
                  <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-xl">
                    <span className="font-black text-amber-800">🚫 不经过起点：</span>
                    <span className="text-slate-700">
                      直接传送入狱，不计入经过起点，<b>不能领取 $200 薪资</b>。
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 px-1">
                    * 落入此格后本回合行动立即强制结束，即便此前投出双数也无法继续行动。
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 分支 2：普通地产与交通/公共事业 (对齐图二) */}
          {!isFunctional && (
            <>
              {/* 顶部说明与“租金”表头 */}
              <div className="flex items-end justify-between px-1 pb-1 border-b border-slate-300">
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
                <div className="flex flex-col gap-1.5 py-1">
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
                <div className="flex flex-col gap-1.5 py-1 text-sm font-bold text-slate-700">
                  <div className="flex justify-between py-1"><span>拥有 1 座火车站</span><span>$25</span></div>
                  <div className="flex justify-between py-1"><span>拥有 2 座火车站</span><span>$50</span></div>
                  <div className="flex justify-between py-1"><span>拥有 3 座火车站</span><span>$100</span></div>
                  <div className="flex justify-between py-1 text-emerald-600 font-black"><span>拥有 4 座火车站</span><span>$200</span></div>
                </div>
              )}

              {/* 公共事业特殊显示 (自来水公司 / 电力公司) */}
              {def.type === 'UTILITY' && (
                <div className="flex flex-col gap-2 py-1.5 text-xs md:text-sm font-bold text-slate-700">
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
              <div className="pt-2 border-t border-slate-300 text-center">
                <span className="text-base font-extrabold text-slate-600 tracking-wide">
                  抵押价格 {formatCurrency(mortgagePrice)}
                </span>
                {isMortgaged && (
                  <span className="block text-xs font-bold text-rose-600 mt-0.5">（当前处于抵押状态）</span>
                )}
              </div>
            </>
          )}

          {/* 返回按钮 */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="w-full mt-1 py-2.5 rounded-2xl bg-slate-800 hover:bg-slate-700 active:scale-[0.98] text-white font-black text-sm shadow transition cursor-pointer"
          >
            返回棋盘
          </button>
        </div>
      </div>
    </div>
  );
};
