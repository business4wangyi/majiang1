# 吃组终审修复波次报告

- 日期：2026-12-22
- 分支：`feat/majiang-chi-combination-tiles`
- 提交：无（本波禁止 commit）
- 范围：只修终审 4 条；未改 `src/majiang/core/`；未改 Task 1 既有断言；未设 `MAJIANG_VISUAL_UPDATE`；未代签 `MJ-MAN-*`

## Finding 1 — Critical：恢复 `.superpowers/sdd/.gitignore`

**改动：** 把工作区 setup 写成的单行 `*` 恢复为 HEAD 原文：

```
# SDD 过程产物须入库（见 91-superpowers-artifacts）；此处只拦截运行时 / 敏感态
*.pid
*.log
.last-token
.last-port
**/state/
```

**核对：** `git diff HEAD -- .superpowers/sdd/.gitignore` 为空。未再跑 `scripts/sdd-workspace`。

## Finding 2 — Important：PNG 图集吃组牌面去掉第二层陶瓷壳

**根因：** 默认 PNG 图集已含实体壳；手牌/副露/目标牌在 `.has-tile-atlas` 时去掉 CSS 底色与描边，吃组 `.chi-combination-tile` 仍保留奶油底 + 边框 + padding。

**改动：** `docs/majiang/web-ui-prototype/styles.css`

- 新增 `.chi-combination-tile.has-tile-atlas`：`background/border-color: transparent`，`box-shadow: none`，`padding: 0`
- 被吃张 `.chi-combination-tile.has-tile-atlas.chi-combination-tile--called` 改用 `outline` + `box-shadow` 金高亮，边框保持透明，避免再画一层壳
- 保留 Task 1 合同：`.chi-combination-btn`、`.chi-combination-tile--called`（非图集路径）、`:focus-visible` 金色描边

**覆盖测试：** `tests/majiang/web-table-v3.test.ts` 新增「默认 PNG 图集吃组牌面去掉 CSS 陶瓷壳，被吃张用 outline/shadow 高亮」；既有「吃组浅金细边且焦点不用网页蓝框」仍绿。

## Finding 3 — Important：倒计时重绘不得拆掉吃组按钮

**根因：** `startCountdown` 每 200ms `rerender()`；`renderChiCombinationChoices` 每次 `innerHTML = ""`，按钮被销毁，键盘焦点丢失，点击可能落空。

**改动：** `docs/majiang/web-ui-prototype/app.js`

- `chiCombinationRenderSignature`：组合列表 + 被吃张 + `sourcePlayerId` + latestEvent actor/verb/tile（不含 `remainingMs`）
- 签名与现有按钮数量不变：只更新 `disabled`，复用 DOM
- 组合列表或响应身份变化、或离开响应窗：才重建 / 清空
- `appState.chiCombinationRenderKey` 记录上次签名

**覆盖测试：** 新增「倒计时重绘时吃组未变则复用按钮，禁止每次清空 innerHTML」。E2E E07 / E18 仍绿。

## Finding 4 — Important：一组吃 Enter 防连点

**根因：** 点击路径已有 `if (btn.disabled) return`；一组吃 Enter 直接 `submitAction("chi", 0)`，提交中或按钮锁定时仍可能二次 POST。

**改动：** 一组吃 Enter 在 `appState.submitting` / `model.submitting` / 组合钮 `disabled` 时只 `preventDefault` 后返回，不调用 `submitAction`。

**覆盖测试：** 新增「一组吃 Enter 在提交中或组合钮锁定时不得再次提交」。既有「多组吃时 Enter 不得擅自选定一组」仍绿。

## 未做（本波范围外）

- 720 vs 820 断点、窄屏 44×60、e2e 矩阵标题、既有「副露牌面给出确定高度」、视觉金标、dual-smoke

## 命令与输出

### RED（实现前）

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts --grep '吃组牌面图集壳与响应窗复用'
```

```
0 passing (9ms)
3 failing
  1) 须有 .chi-combination-tile.has-tile-atlas 去壳规则
  2) 禁止函数开头无条件 chiChoicesEl.innerHTML = ""
  3) 一组吃 Enter 须检查 appState.submitting
```

### 修复后 Mocha

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts
```

```
44 passing (381ms)
1 failing
  1) CAP-T3 ... 副露牌面给出确定高度，避免图集百分比高度塌成空白
     （预先存在，本波按指示不修）
```

吃组合同与 meld fixture 全部通过，含：

- 吃组开窗即渲染实体牌
- 一组吃必须带下标 0
- 多组吃 Enter 不得擅自选定
- 吃组浅金细边且焦点不用网页蓝框
- 新增 3 条终审合同
- chi-ready / chi-multi-ready / 单组吃不回归

### E2E smoke

```bash
npm run majiang:web:e2e
```

```
majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":9,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1676,"E02":2536,"E03":1010,"E04":2664,"E05":0,"E06":637,"E07":634,"E08":668,"E19":1246,"total":11072}}
```

### E2E full

```bash
npm run majiang:web:e2e:full
```

```
majiang-web-e2e ok: {"suite":"full","summary":{"pass":18,"fail":0,"defer":1,"skip":0},"timingsMs":{"E01":1571,"E02":2544,"E03":1002,"E04":1699,"E05":0,"E06":650,"E07":633,"E08":651,"E09":649,"E10":667,"E11":632,"E12":619,"E13":651,"E14":631,"E15":652,"E16":633,"E17":0,"E18":901,"E19":1269,"total":16054}}
```

E07、E18 通过。E05/E17 为既有 defer。

## 人工验收

本波改了牌面/倒计时/响应窗交互，按触发表应提示 `MJ-MAN-02`、`MJ-MAN-03`、`MJ-MAN-04`、`MJ-MAN-08`。Agent 未代签；自动化通过 ≠ 人工验收通过 ≠ 视觉冲顶通过。

## 结论

四条 finding 均已落地。Mocha 仅余预先存在的副露高度合同失败。E2E smoke/full 通过。未提交。
