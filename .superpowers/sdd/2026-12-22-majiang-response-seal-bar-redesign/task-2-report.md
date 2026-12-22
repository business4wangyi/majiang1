# Task 2 报告：圆形印章钮（桌面样式）

状态：DONE_WITH_CONCERNS（未提交、未暂存）

## 实现内容
- `styles.css`：从 `.action-btn.action-seal[data-action-id="peng"],` 到胡规则结束的区块，整块替换为任务书 CSS（脚本直接从任务书代码块提取，逐字一致）。未改基础矩形块、`::after`、820px 断点。
- `web-table-v3.test.ts`：在 `响应动作条：圆形印章钮` 内追加 1 条 `it`。

## TDD 证据
命令：`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`

RED（仅加测试）：`27 passing, 2 failing`
```
2) 响应动作条：圆形印章钮 五颗响应钮为圆形且按 胡84 > 主72 > 次60 > 过48 分级:
   AssertionError: expected '.action-btn.action-seal.action-pass,…' to match /--seal-d:\s*48px/
```
GREEN（替换 CSS 后）：`28 passing, 1 failing`。唯一失败是既有的「副露牌面给出确定高度」；「过钮印章样式合同」仍通过。

## 浏览器检查（1440x900，Playwright）
- `/tmp/majiang-seal-bar/task2-forced.png`、`task2-forced-bar.png`：胡在场五钮
- `/tmp/majiang-seal-bar/task2-nohu.png`、`task2-nohu-bar.png`：无胡，碰为主路径
- `/tmp/majiang-seal-bar/task2-live.png`：演示页实际初始状态（只有「查看结算」）

实测尺寸：胡 84、碰(主路径) 72、碰/杠/吃(次) 60、过 48，圆角均 50%；「查看结算」仍为矩形 102x44。胡金色最大，过灰色且左侧有空隙。

说明：
- 响应态是在页面里手动改按钮类名强制显示的（仅看样式），不是真实对局流程。
- 胡的呼吸动画只有测试与样式保证，静态截图看不出；确认/取消未在画面中出现，未肉眼验证（其样式未改）。
- 任务书里的地址 `/index.html?acceptance=1` 会被 `serve` 重定向并丢掉参数；实际用的是 `/?acceptance=1&prototypeDemo=1`。
- 检查后服务已关闭。

## 改动文件
- `docs/majiang/web-ui-prototype/styles.css`
- `tests/majiang/web-table-v3.test.ts`

## 自查
- `.hidden-by-phase` 带 `!important`，不会被新的 `display: inline-flex` 覆盖。
- 全局 `prefers-reduced-motion` 规则已关闭动画与过渡。
- 吃法组合钮没有 `data-action-id`，不受新规则影响。

## 顾虑
1. 1440x900 强制显示时，圆钮条与南家头像/分数区域很近，84px 胡钮位于头像左侧，碰/杠钮紧贴头像名牌下方。建议后续任务或人工验收时关注。
2. 样式观感仍需人工验收，自动化通过不代表视觉通过。

## Fix round 1
改动：
1. `:active:not(.action-disabled)` 的内阴影加 `!important`，胡与主路径圆钮按下也生效。
2. 测试中两条恒真断言（`border-radius: 50%`、`:focus-visible`）改为限定到圆钮规则块，并新增 `:active` 含 `inset` + `!important` 的断言。
3. `@keyframes seal-rise` 的 `to` 去掉 `opacity: 1`，禁用钮不再闪到全不透明。

命令：`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
输出：`28 passing, 1 failing`（既有「副露牌面给出确定高度」）。

变异校验（临时删除对应 CSS 后均为 `27 passing, 2 failing`，新测试失败；已逐字节还原）：圆钮基础规则的 `border-radius: 50%`、焦点 `outline`、按下的 `!important`。

本轮未重新做浏览器截图，按下态未肉眼验证。未提交、未改暂存区。
