# Task 6 Report: Web 开关贴槽（U1）

## Status
**DONE**

## Commits
none

## Changes

| File | Change |
| --- | --- |
| `docs/majiang/web-ui-prototype/index.html` | 手牌头旁「托管」checkbox（`#autoHostToggle`） |
| `docs/majiang/web-ui-prototype/view-model-adapter.js` | 透传 `autoHost` / `canEnableAutoHost`（只读快照） |
| `docs/majiang/web-ui-prototype/app.js` | 同步开关灰显；`submitAutoHost`→`auto_host`；托管中禁手牌点击/键盘出牌；demo `defaultActionHandler` |
| `docs/majiang/web-ui-prototype/styles.css` | `.auto-host-toggle`；手牌头由 sr-only 改为可见 flex 行（含移动端） |
| `tests/majiang/web-table-v3.test.ts` | DOM/文案/禁点源码合同两例 |

## Test summary

TDD：红（无 `autoHostToggle` / 无 `autoHost`）→ 实现 → 绿。

本仓 `npx mocha -r ts-node/register …` 易撞 ESM；与 Task 2/3 相同，用内联 CJS Mocha：

```bash
node -e "
const Mocha = require('mocha');
require('ts-node/register');
const mocha = new Mocha({ timeout: 60000, reporter: 'spec' });
mocha.addFile(require('path').resolve('tests/majiang/web-table-v3.test.ts'));
mocha.grep('托管');
mocha.run(f => { process.exitCode = f ? 1 : 0; });
"
```

- `web-table-v3` grep `托管`：**2 passing**
- `auto-host.test.ts` 全量：**11 passing**

## Concerns

- `title="听牌后可托管"` 按 brief 保留；主标签仍是「托管」，无「立直」
- 原 `.hand-head` 为 sr-only / 移动端 `display:none`，为让开关可点已改为可见；若冲顶布局敏感，U2 再收视觉
- 合同测为源码/HTML 字符串匹配，未跑浏览器交互；demo handler 仅翻 `autoHost`，不模拟 Session 环
