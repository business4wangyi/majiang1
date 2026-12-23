# Task 6 报告：浏览器 e2e E20「听口条与托管终局」

**状态：DONE**
**提交：** `2c71af6` test(majiang): 新增 E20 听口条、出牌听角标与托管终局弹结算浏览器用例（已推送 `feat/majiang-ting-interaction`）

## 实现内容（按 brief 原文）
- `tests/majiang/web-e2e-catalog.test.ts`：标题改 `E01–E20`，`length: 20`，`full` 长度 20，新增 E20 runner=`tingBarAutoHost`、tier=`full` 断言。
- `scripts/test/majiang-web-e2e-catalog.js`：`CASES` 末尾加 E20（full，fixture `hu-ready`）。
- `scripts/test/majiang-web-e2e.js`：`assertTsumoReadyViaUi` 之后新增 `assertTingBarAutoHostViaUi`；RUNNERS 中 `replayAndRecent` 之后加 `tingBarAutoHost`。

## RED / GREEN
- RED：改目录测试后 `npx mocha -r ts-node/register tests/majiang/web-e2e-catalog.test.ts` → 3 failing（只有 19 条；`byId.E20` undefined）。
- GREEN：加目录项后 → 3 passing。

## 浏览器 e2e（`npm run majiang:web:e2e:full`，退出码 0）
摘要：`pass 19 / fail 0 / defer 1 / skip 0`，总耗时约 33s。

| 场景 | 结果 | 耗时 ms |
|---|---|---|
| E01–E16 | pass | 2938/3183/1553/3994/0/1233/1262/1548/1490/1238/1640/1369/1424/1267/1350/1297 |
| E17 | defer（不变） | 0 |
| E18 | pass | 1698 |
| E19 | pass | 2145 |
| E20 | **pass** | 2334 |

E01–E19 结果与预期基线一致（全部 pass，E17 仍 defer）。脚本无单用例选择开关（仅 `MAJIANG_E2E_SUITE=smoke|full`），故直接跑 full 一次。

## 单元全量（`npm test`）
3563 passing，1 failing（既有无关失败「副露牌面给出确定高度，避免图集百分比高度塌成空白」），与基线一致。

## 自审
- 代码与 brief 逐字一致；仅 stage 三个改动文件，未触碰 `.superpowers/`（本报告除外，未入暂存）。
- E20 覆盖：出牌态听角标存在 → 点非摸牌听提示牌 → `#discardTingTip` 以「打出后 听」开头；`hu-ready` 听口条可见且托管可点 → 文案匹配 `^听 .+ 剩\d` → 点托管触发 `/actions` → phase=ended → `#resultModal` 显示。

## 顾虑
无。
