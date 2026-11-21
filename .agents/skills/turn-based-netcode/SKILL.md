---
name: turn-based-netcode
description: 回合制桌游房间网络协议、状态同步与断线重连规范。在设计 WebSocket 通信、权威状态广播、Action 流水号幂等、超时仲裁与离线重连快照时使用。
---

# 回合制桌游房间网络协议与断线恢复规范 (`turn-based-netcode`)

> **适用范围**：任何参与本项目的 AI 助手（Antigravity、ChatGPT、Claude 等）在开发 Node.js WebSocket 房间服（Colyseus / Socket.io）、定义联机通信数据协议、处理网络断线重连与增量同步时，必须严格执行本规范。

---

## 🏛️ 一、 核心架构：绝对权威服务器模式（Authoritative Server）

联机棋牌桌游严禁客户端自行结算金额或判定规则，必须遵循单向权威驱动流：

```
[客户端 Client]                    [权威服务器 Server]
      |                                   |
      | --- 1. 发送操作意图 (ActionIntent) ->|
      |    (含 seqId, actionType, payload) |
      |                                   | (校验身份、回合权限、资金)
      |                                   | (驱动 MonopolyEngine 状态转移)
      |                                   |
      |<-- 2. 广播权威增量/快照 (StateBroadcast) -|
      |                                   |
[本地 UI 动画展现]
```

1. **防作弊铁律**：骰子点数、卡牌抽取顺序、租金扣除计算 100% 由服务端生成并仲裁，客户端仅负责渲染。
2. **前后端同构复用**：服务端的房间控制器直接引入 `packages/core` 的纯 TypeScript `MonopolyEngine`，保证规则判定 100% 一致。

---

## 📦 二、 协议设计：流水号与幂等性保障（Idempotent Protocol）

网络不可靠环境中，必须避免因网络抖动、快速重试导致的“重复扣款”或“二次掷骰”：

```typescript
// 客户端上行数据包标准结构
export interface ClientActionMessage {
  actionId: string;       // 客户端唯一 UUID
  seq: number;            // 该玩家会话内的严格自增序列号
  roomId: string;
  playerId: string;
  type: 'ROLL_DICE' | 'BUY_PROPERTY' | 'PASS_BUY' | 'MORTGAGE' | 'REDEEM' | 'END_TURN';
  payload?: any;
  timestamp: number;
}

// 服务端广播下行数据包标准结构
export interface ServerBroadcastMessage {
  serverSeq: number;      // 房间全局递增事件序号
  actionType: string;     // 触发的动作
  actingPlayerId: string; // 触发者
  delta: {
    cashChanges?: Record<string, number>; // 玩家现金变动
    playerPositions?: Record<string, number>; // 棋子位置更新
    propertyOwnership?: Record<number, string>; // 地产归属变动
    houses?: Record<number, number>; // 房屋等级变动
  };
  newPhase: string;       // 引擎新阶段（如 WAITING_ACTION / AUCTION / DEBT_CLEARING）
  activePlayerId: string; // 下一个行动玩家
  turnTimeoutMs: number;  // 倒计时剩余毫秒数
}
```

---

## 🔌 三、 断线重连与全量快照恢复（Seamless Reconnection）

玩家因切后台、网络断开等情况重新连入时，**严禁重放所有历史动作**，必须采用全量快照瞬间对齐状态：

1. **重连握手（Reconnect Handshake）**：
   - 客户端发送 `RECONNECT { roomId, playerId, reconnectToken }`。
   - 服务端校验合法后，下发 `FULL_SYNC_SNAPSHOT`（包含 40 格完整所有权、所有存活玩家资产、手牌、当前子状态机阶段及倒计时剩余时间）。
2. **UI 原地恢复（State Restoration）**：
   - 客户端收到快照后直接覆盖本地内存状态，立即恢复当前面板（若处于拍卖中直接拉起拍卖浮窗，若处于负债中直接进入变现模式），消除“必须刷新重开”的糟糕体验。

---

## ⏱️ 四、 服务端权威倒计时与托管防挂机（Server Timeout & Auto-Play）

1. **权威定时器驱动**：
   - 思考倒计时必须由服务端的绝对时钟（如 Node.js `setTimeout` / `setInterval`）控制，客户端倒计时仅作平滑显示。
2. **超时平滑代打**：
   - 倒计时归零时，服务端自动触发托管机制，复用 `boardgame-ai-heuristics` 计算最优决策（自动投骰、按预算买地、资不抵债时自动按优先级抵押折现）。
   - 向全房间广播 `PLAYER_AUTO_PLAYED`，保证游戏永远不会因单人离线卡死。

---

## 🤖 五、 ChatGPT / 多 AI 协同提示词

当你在 **ChatGPT** 中编写联机网络层或处理断线重连时，可直接发送：
> “请遵循 `.agents/skills/turn-based-netcode/SKILL.md` 的规范：实现 [模块，如：房间状态同步 / 断线重连恢复逻辑]。遵循绝对权威服务器模型、Action 流水号幂等防重机制、全量快照重连对齐以及服务端权威超时托管。”
