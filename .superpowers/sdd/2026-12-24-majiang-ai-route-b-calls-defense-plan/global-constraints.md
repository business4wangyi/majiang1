# Global Constraints（逐字摘自计划）

- 规格 SSOT：`docs/superpowers/specs/2026-12-24-majiang-ai-route-b-calls-defense-design.md`
- 只改 P1：legacy、P2、人类托管（`game-session.ts` 的 `pickDiscardIndex` 调用）行为不变；默认对局 AI 仍为 legacy
- 不改 `src/majiang/core/` 的胡 / 吃 / 碰 / 杠合法性判定、UI 展示、Session 行为
- 不引入新依赖；不做模拟对局 / 强化学习（路线 C）；不做对手听牌概率推断、不细化危险度分级
- 危险模式阈值一次定死、验收前后不调：`tilesLeft ≤ 24`、任一对手 `revealedSets.length ≥ 2`、`ownShanten ≥ 2`（三条同时满足）
- 危险度沿用 `scoreDanger`（现物 0、字牌 1、其余 2），不另造
- `defense-mode.ts` 必须带 `ponytail:` 注释（只看副露数与牌墙，不读对手弃牌节奏；升级路径为按对手弃牌推断听牌概率）
- 闸门：第一步 1000 局 `p1WinRateAmongDecidedPct` ≥ 36.95；第二步 ≥ 第一步实测值 − 1.5 且合计 ≥ 40 达标；低于门槛停下排查根因，不调参、不改评测脚本计数口径
- 提交说明中文

## 本仓测试运行注意
`npx mocha -r ts-node/register <file>` 在本仓会因 ESM 加载报 ERR_MODULE_NOT_FOUND。单文件运行改用：
node -e "require('ts-node/register');const M=require('mocha');const m=new M({timeout:30000});['tests/majiang/X.test.ts'].forEach(f=>m.addFile(require('path').resolve(f)));m.run(f=>process.exitCode=f?1:0)"
全量：`npm test`
