# Task 5 报告：出牌听角标 + 「打出后 听 …」浮层

**Status:** DONE
**Commit:** `db6109b feat(majiang-ui): 14 张出牌态听角标与打出后听口浮层`（已 push 到 `origin/feat/majiang-ting-interaction`）

## 实现内容（按 brief 原样）
- `index.html`：`#tingBar` 闭合后新增 `<p id="discardTingTip" class="discard-ting-tip hidden" role="status" aria-live="polite">`。
- `app.js`
  - `renderHand`：`huReady` 下方建 `tingHintIndexes`（来自快照 `discardTingHints[].tileIndex`）；在 `applyTileVisual` **之后**追加 `span.tile-ting-mark`（textContent「听」、aria-hidden），按钮加 `tile--ting-hint`，aria-label 追加「，打出可听」。
  - 新增 `renderDiscardTingTip(model)`（紧跟 `renderTingBar`）：按 `appState.selectedTileIndex` 找 hint，`textContent = "打出后 听 "` 后复用 `appendTingWaits`；无 hint 时隐藏并清空。
  - `rerender()`：`renderTingBar(model);` 下方调用 `renderDiscardTingTip(model);`。
- `styles.css`：`.ting-bar.is-hosting .ting-bar__host` 之后加 `.discard-ting-tip`、`.discard-ting-tip.hidden`、`.hand-tiles .tile .tile-ting-mark`（左上，避开鬼牌右上「鬼」）。
- `tests/majiang/web-table-v3.test.ts`：「听口条与托管入口」describe 内追加 brief 中的用例。

## TDD 证据
- RED：`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`
  → `2) 14 张出牌态…: AssertionError: expected '<!doctype html>…' to match /id="discardTingTip"/`
- GREEN：同命令 → `✔ 14 张出牌态：带听角标，选中浮出「打出后 听 …」`，43 passing / 1 failing（仅既有「副露牌面给出确定高度…」）。

## 全量与语法
- `node --check docs/majiang/web-ui-prototype/app.js` → OK
- `npm test` → **3563 passing, 1 failing**（基线 3562 + 本次新增 1；唯一失败为既有无关的「副露牌面给出确定高度，避免图集百分比高度塌成空白」）。

## 自审
- 完整性：brief 五步全部落实，文案/数值逐字一致。
- 边界：UI 只读 `discardTingHints`，不计算听口；全程 createElement/textContent，无 innerHTML 拼接快照字符串。
- YAGNI：复用 `appendTingWaits`，未新增抽象。
- 只 add 了 4 个改动文件，未触碰 `.superpowers/` 入库。

## 关注点
- 角标依赖 `.hand-tiles .tile` 已有定位上下文（鬼牌 `::after` 同样使用 absolute，故成立）；未做浏览器视觉验证（自动化通过 ≠ 视觉/人工验收）。
- 浮层在响应窗等非出牌阶段若选中的索引恰好命中 hint 也会显示——取决于快照是否只在 14 张出牌态下发 `discardTingHints`（Task 3 约定），UI 侧未额外按 phase 过滤。
