# Task 2 报告：托管夹具换成真听牌手牌

**Status:** DONE
**Commit:** `42e653b fix(majiang): ting-peng-ready 与 ting-off-ready 夹具改为真听牌手牌`（已 push 到 `feat/majiang-ting-interaction`）

## 实现内容

- `src/majiang/session/game-session.ts`
  - `installTingPengReadyFixture`：人类手牌改为 `111 234 567万 55条 78筒`（id 9901–9913）；方法注释里的 ponytail 行替换为 `手牌 111 234 567万 55条 78筒：真听 6筒/9筒，碰 5条 不胡。`
  - `installTingOffReadyFixture`：人类手牌改为同一手牌（id 9921–9933）。
  - 两个夹具原有「向听 0」「需可碰不可胡」安装断言保持不动；弃牌 id（9914 / 9934）与新手牌 id 不冲突。
- `tests/majiang/ting-waits.test.ts`
  - 新增 import：`sinon`、`setAutoPlayMode`、`GameSession`、`input`（模块均未被导入过，无需合并）。
  - 末尾追加 `describe('托管夹具为真听牌')`，逐字按 brief。

## TDD 证据

RED — `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts`：

```
  5 passing (56ms)
  2 failing
  1) ting-peng-ready：… AssertionError: expected [] to deeply equal [ '6筒', '9筒' ]
  2) ting-off-ready：…  AssertionError: expected [] to deeply equal [ '6筒', '9筒' ]
```

符合预期（实际听口为 `[]`）。

GREEN — `npx mocha -r ts-node/register tests/majiang/ting-waits.test.ts tests/majiang/auto-host.test.ts`：

```
  20 passing (268ms)
```

auto-host 全部 13 条通过，包括 `ting-peng-ready：托管中响应窗不能胡 → 自动过，未形成人类碰`。

## 全量

`npm test`：`3556 passing, 1 failing`。3556 = 基线 3554 + 本次新增 2。唯一失败为已知的 `web-table-v3.test.ts`「副露牌面给出确定高度…」，与本任务无关。

## 自审

- 完整性：brief 的 Step 1–5 全部完成；只 `git add` 了两个改动文件，未触碰 `.superpowers/`（报告除外，未暂存）。
- YAGNI / 风格：仅替换手牌数组与一行注释，`FengValue` 仍被过滤逻辑使用，无未用 import。

## 顾虑

无。
