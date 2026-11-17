# 《大富翁·世界之旅》中文版 (Monopoly: World Edition)

1:1 还原经典桌游《大富翁·世界之旅》的数字化中文游戏：40 格世界城市棋盘、完整商业规则引擎、本地热座对战，并逐步演进至 WebSocket 多人联机。

## 📊 当前进度

| 阶段 | 内容 | 状态 |
|------|------|------|
| 阶段零 | 工程架构与工作流体系 | ✅ 完成 |
| 阶段一 | 纯逻辑规则引擎（数据模型/双骰/移动/卡牌/监狱） | ✅ 完成 |
| 阶段二 | 资产运作（建造/拍卖/抵押/破产清算） | ✅ 完成 |
| 阶段 2.5 | 阶段一/二审查缺陷修复（14 项 BUG + 守恒回归） | ✅ 完成 |
| 阶段三 | 本地单机/热座 UI 与动画（React + Canvas + Web Audio） | ✅ 完成 |
| 阶段 3.5 | 阶段三审查整改 | ✅ 完成 |
| 阶段四 | 开局配置 + 玩家交易系统 + 终局可视化 | ✅ 完成 |
| 阶段 4.5 | 阶段四审查整改（T-1 越权拦截 + 热座交易交接） | ✅ 完成 |
| 阶段五 | WebSocket 权威服务器与多人联机 | 🔜 就绪待启动 |

测试基线：**Core 52 项 + Client 11 项单测全绿**，reverify 竞态复现场景 A~H 全部通过。

## 🚀 快速开始

**环境要求**：Node.js ≥ 22（推荐 24），npm ≥ 10

```bash
npm install     # 安装依赖并链接 monorepo workspaces
npm run dev     # 启动前端开发服务器（Vite，默认 http://localhost:5173）
```

打开浏览器访问提示地址，在开局设置面板配置玩家（2~6 人、人类/AI 自由分配、初始资金、胜利模式、房规开关）后即可开始本地热座对局。

> **PowerShell 用户注意**：若执行 `npm` 报错"禁止运行脚本"，属 Windows 执行策略限制，任选其一解决：
> - 改用 `npm.cmd install`（绕过 .ps1 入口）
> - 执行 `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`（一次性永久放行）

## 🧰 常用命令（根目录执行）

| 命令 | 作用 |
|------|------|
| `npm run dev` | 启动前端开发服务器 |
| `npm run build` | 全量构建（core tsc + client tsc/vite） |
| `npm test` | 全量单测（core + client） |
| `npm run test:core` / `npm run test:client` | 单独跑某包测试 |
| `npm run simulate` | 4 名 AI 玩家 25 回合控制台推演模拟器 |

## 📁 目录结构

```
大富翁/
├── AGENTS.md                  # AI 协同开发规范（主系统提示词，含完整规则定义）
├── workflow/                  # 工作流状态追踪
│   ├── current_state.json     # 机器可读当前状态（开发前必读）
│   ├── STAGE_PROGRESS.md      # 阶段检查单与变更日志（开发前必读）
│   └── CODE_REVIEW_*.md       # 各阶段代码审查报告
└── packages/
    ├── core/                  # 纯 TS 无头规则引擎（零 DOM/网络依赖）
    │   ├── src/
    │   │   ├── board/         # 40 格地块元数据与世界城市数据
    │   │   ├── engine/        # MonopolyEngine 状态机（移动/租金/建造/拍卖/交易/破产）
    │   │   ├── cards/         # 机会卡与命运行李箱卡池（32 张）
    │   │   └── types/         # 全局类型定义
    │   └── test/              # 规则单测 + 回归 + 推演模拟器
    ├── client/                # React 18 + Vite 6 + Tailwind CSS 前端
    │   ├── src/
    │   │   ├── components/    # 棋盘 Canvas/交易/拍卖/债务/地契等弹窗组件
    │   │   ├── ai/            # LocalAIAgent 本地 AI 代理
    │   │   └── utils/         # 音效合成器、棋盘布局、货币格式化
    │   └── test/              # AI 单测 + UI 修复回归 + 竞态复现脚本
    └── server/                # （阶段五）WebSocket 权威房间服务器【待开发】
```

## 🧪 测试与验证

```bash
npm test                                # 全量单测
cd packages/client && node --experimental-strip-types test/reverify_phase4.ts   # 交易竞态复现场景 A~H
npm run simulate                        # AI 推演（含资金守恒 invariant 校验）
```

## 🤖 AI 协同开发协议

本项目采用多阶段工作流管理，任何 AI Agent 或开发者**修改代码前必须**：
1. 读取 `workflow/current_state.json` 与 `workflow/STAGE_PROGRESS.md` 确认当前阶段与门禁状态；
2. 完成任务后同步更新上述两文件并在 Changelog 追加记录；
3. 每个阶段完成后须经代码审查（报告写入 `workflow/CODE_REVIEW_*.md`），按"审查 → 修复 → 复验 → 解除门禁"流程进入下一阶段。

详细规范见 [AGENTS.md](AGENTS.md)。

## 🛠️ 技术栈

- **语言**：全栈 TypeScript（前后端 100% 共享规则代码）
- **规则内核**：纯 TS Headless Engine（本地热座与联机服务端完全复用）
- **前端**：React 18 + Vite 6 + Tailwind CSS + Canvas 2D 渲染 + Web Audio API 程序化音效
- **联机（规划）**：Node.js + Colyseus/Socket.io 权威房间服务器

## 📄 License

MIT
