# Task 1 报告：洗牌可传随机源（core 可复现）

**状态**：DONE_WITH_CONCERNS（实现与 brief 逐字一致；仅 brief 中单文件测试命令在本仓不可用，已改用等价 CJS 方式）

**提交**：`23de8a2 feat(majiang): 洗牌支持传入种子随机源，评测可复现`（已推送 origin/develop）

## 实现内容
- 新建 `scripts/training/majiang/selfplay/rng.ts`：`mulberry32(seed)`，原样照搬 brief。
- `src/majiang/core/tile.ts`：`shuffleTiles(tiles, random = Math.random)`，Fisher-Yates 改用 `random()`。
- `src/majiang/core/tile-manager.ts`：新增私有字段 `random = Math.random`、`setRandomSource(random = Math.random)`；`reset()` 透传 `this.random`。
- 新建 `tests/majiang/selfplay-tuning.test.ts`：brief 原文 3 个用例。

未改动任何胡/吃/碰/杠判定，未碰 `src/majiang/ui/`。线上不传参 → 行为与原来完全一致（默认 `Math.random`）。

## TDD 证据

单文件命令（见“顾虑”）：
```
node -e "require('ts-node/register'); const M=require('mocha'); const m=new M(); m.addFile(require('path').resolve('tests/majiang/selfplay-tuning.test.ts')); m.run(f=>process.exitCode=f?1:0)"
```

**RED**（实现前）：ts-node 编译失败，诊断码 `[2307, 2554, 2339, 2339]`：
- 2307 找不到模块 `../../scripts/training/majiang/selfplay/rng`（符合 brief 预期）
- 2554 `shuffleTiles` 只接受 1 个参数
- 2339 `TileManager` 上不存在 `setRandomSource`
三者都是待实现功能缺失导致，符合预期。

**GREEN**（实现后）：
```
selfplay · 可复现洗牌
  ✔ 同一种子两次洗牌顺序一致，不同种子不一致
  ✔ 不传随机源时仍正常洗牌（线上默认 Math.random）
  ✔ TileManager 设随机源后牌山可复现，恢复后不影响默认
3 passing
```

**回归**：`npm run test:unit` → `3483 passing`，0 failing，退出码 0（新测试已被 unit 层收录）。

## 改动文件
| 文件 | 变更 |
|---|---|
| scripts/training/majiang/selfplay/rng.ts | 新增 11 行 |
| src/majiang/core/tile.ts | +3 −3 |
| src/majiang/core/tile-manager.ts | +7 −1 |
| tests/majiang/selfplay-tuning.test.ts | 新增 33 行 |

只 `git add` 了以上 4 个文件；`.superpowers/sdd/.gitignore` 及其他既有未提交改动均未暂存。

## 自查
- 完整性：brief 3 个接口全部实现，代码逐字照搬。
- YAGNI：无额外抽象；字段默认值 + 参数默认值，零调用方改动。
- 既有模式：沿用单例 `TileManager` 与 `reset()` 流程；字段初始化先于构造函数体执行，构造时 `reset()` 拿到的是 `Math.random`。
- 测试输出：通过；测试会打印 `牌山初始化完成…` 日志，这是 `reset()` 既有行为，非新增噪音。
- 测试在 `finally` 中恢复默认随机源并重置牌山，不污染其他用例共享的单例。

## 顾虑
1. **brief 的单文件命令 `npx mocha -r ts-node/register <file>` 在本仓不可用**：mocha CLI 走 ESM 加载器，报 `ERR_MODULE_NOT_FOUND`（无扩展名导入解析失败），与本任务无关。改用与 `scripts/test/run-mocha-cjs.js` 相同的 CJS 方式（上方命令）。后续任务的 brief 若沿用该命令，需同样替换。
2. `scripts/training/` 对 Agent 的文件写入工具是隐身路径，`rng.ts` 通过 shell 创建；内容已核对与 brief 一致。
