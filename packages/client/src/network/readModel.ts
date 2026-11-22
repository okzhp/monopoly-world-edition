import { calculateMortgageValue, getTile, type MonopolyEngine, type ActionResult } from '@monopoly/core';
import type { RoomView } from '@monopoly/protocol';

/** UI-only queries over authoritative state; no browser engine or mutation methods. */
export function readModel(room: RoomView) {
  const game = room.game!;
  const deny: ActionResult = { success: false, message: '当前不可操作' };
  const debt = (id: string) => (game.pendingDebt?.debtorId === id ? game.pendingDebt.amount : 0) + (game.debtQueue ?? []).filter(d => d.debtorId === id).reduce((n, d) => n + d.amount, 0);
  const asset = (id: string) => room.assets[id] ?? 0;
  return {
    config: room.config,
    getSnapshot: () => game,
    getAssetHistory: () => game.assetHistory,
    calculateTotalAsset: (p: { id: string }) => asset(p.id),
    calculateTeamAsset: (team: string) => game.players.filter(p => p.teamId === team && !p.isBankrupt).reduce((n, p) => n + asset(p.id), 0),
    getTileRuntime: (id: number) => game.tiles[id],
    canMortgageProperty: (id: string, tile: number) => room.permissions[id]?.[tile]?.mortgage ?? deny,
    canUnmortgageProperty: (id: string, tile: number) => room.permissions[id]?.[tile]?.redeem ?? deny,
    canSellHouse: (id: string, tile: number) => room.permissions[id]?.[tile]?.sell ?? deny,
    canOfferPropertyForTrade: (id: string, tile: number) => room.permissions[id]?.[tile]?.trade ?? deny,
    validateTradeProposal: (data: Parameters<MonopolyEngine['validateTradeProposal']>[0]): ActionResult => {
      const sender = game.players.find(p => p.id === data.senderId), receiver = game.players.find(p => p.id === data.receiverId);
      if (!sender || !receiver || sender.id === receiver.id || sender.isBankrupt || receiver.isBankrupt) return deny;
      if (![data.offeredCash, data.requestedCash].every(n => Number.isSafeInteger(n) && n >= 0)) return { success: false, message: '请输入有效金额' };
      if (sender.cash < data.offeredCash || receiver.cash < data.requestedCash) return { success: false, message: '交易方现金不足' };
      if (!data.offeredPropertyIds.length && !data.requestedPropertyIds.length && !data.offeredCash && !data.requestedCash) return { success: false, message: '交易内容不能为空' };
      for (const [owner, ids] of [[sender.id, data.offeredPropertyIds], [receiver.id, data.requestedPropertyIds]] as const) for (const id of ids) {
        if (game.tiles[id]?.ownerId !== owner || !room.permissions[owner]?.[id]?.trade.success) return { success: false, message: '所选地产当前不可交易' };
      }
      return { success: true, message: '等待服务器确认' };
    },
    debt,
    displayAssets: (id: string) => { const p = game.players.find(p => p.id === id)!; return p.cash - debt(id) + p.properties.reduce((n, tile) => n + (game.tiles[tile].isMortgaged ? 0 : calculateMortgageValue(getTile(tile), game.tiles[tile].houses)), 0); },
  };
}
