# Task 6 报告：E2E 旅程改为开窗直选牌组

## 状态

完成。未提交。只改 E2E 旅程、目录文案与目录规格 E18 行。未改 core、未改原型产品文件、未手改人读矩阵、未自批 MJ-MAN-*。

## 实现

规格 SSOT：`docs/superpowers/specs/2026-12-22-majiang-chi-combination-tiles-design.md`。旧两步「先点吃再展开文字吃法」已从 E2E 去掉；多组吃改为开窗后直接点 `[data-chi-combination-index]`。

```mermaid
flowchart TB
  Open["响应窗打开"] --> Visible["立刻出现牌组按钮"]
  Visible --> NoPost["点组前不得 POST actions"]
  NoPost --> Pick["点击所选组"]
  Pick --> Submit["提交 chi 带组编号"]
  Submit --> Meld["副露为所选组合"]
```

1. **随机局多组吃**（`playToEndViaUi`）  
   去掉 `submit('chi')`。组合数大于 1 时先等 `[data-chi-combination-index="0"]` 可见，再点第一组并等待 `/actions` POST。

2. **E18**（`assertChiMultiSelectViaUi`）  
   按简报原文重写：开窗后见 3 组实体牌、吃印章隐藏、无「吃法1/2/3」、开窗不得 POST；点下标 2 后副露为 `5万,6万,7万`。

3. **E07**  
   仍走 `assertMeldFixtureViaUi(..., 'chi-ready', 'chi')` + `submit('chi')`。本组 smoke/full 均绿，说明一组吃时 Task 3 补下标 `0` 仍生效。未改 core。

4. **目录文案**  
   catalog 标题改为「多组吃牌组直选」；`2026-11-18-majiang-web-e2e-catalog-design.md` E18 行按简报替换。`.cursor/rules/91-majiang-web-e2e-matrix.mdc` 未改。

## 测试

工作目录：worktree `feat-majiang-chi-combination-tiles`。E2E 自起静态 + API 临时端口，未依赖 `localhost:4100`。

### `npm run majiang:web:e2e`

退出码 0。

```
> majiang@1.0.0 majiang:web:e2e
> MAJIANG_E2E_SUITE=smoke node scripts/test/majiang-web-e2e.js

majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":9,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1818,"E02":2560,"E03":1114,"E04":2789,"E05":0,"E06":635,"E07":664,"E08":652,"E19":1251,"total":11484}}
```

| 场景 | 结果 | 耗时 |
|------|------|------|
| E07 必现吃（`chi-ready`） | pass | 664ms |

### `MAJIANG_E2E_SUITE=full node scripts/test/majiang-web-e2e.js`

退出码 0。full 结果 JSON 覆盖了 smoke 产物；E07/E18 明细如下。

```
majiang-web-e2e ok: {"suite":"full","summary":{"pass":18,"fail":0,"defer":1,"skip":0},"timingsMs":{"E01":1714,"E02":2573,"E03":1024,"E04":1895,"E05":0,"E06":668,"E07":681,"E08":632,"E09":635,"E10":669,"E11":632,"E12":619,"E13":628,"E14":635,"E15":669,"E16":651,"E17":0,"E18":931,"E19":1354,"total":16610}}
```

场景：`E01–E16 pass`，`E17 defer`，`E18 pass`，`E19 pass`。

| 场景 | 结果 | 耗时 | detail |
|------|------|------|--------|
| E07 必现吃 | pass | 681ms | `{"fixture":"chi-ready","did":"chi","phase":"player_turn"}` |
| E18 多组吃牌组直选 | pass | 931ms | `{"fixture":"chi-multi-ready","did":"chi","selectedIndex":2,"phase":"player_turn","meld":["5万","6万","7万"]}` |

full 随机局 E04：`actionsSeen.did:chi = 1`，未出现 `did:chi:selected-first`（本次抽到一组吃，走 `submit('chi')` + Task 3 补下标）。多组路径由 E18 覆盖，旅程已绿。

自动化通过 ≠ 视觉冲顶 ≠ 人工验收。未代签任何 MJ-MAN-*。

## 改动文件

| 文件 | 说明 |
|------|------|
| `scripts/test/majiang-web-e2e.js` | 随机局多组吃 + E18 改为开窗直选 |
| `scripts/test/majiang-web-e2e-catalog.js` | E18 标题 |
| `docs/superpowers/specs/2026-11-18-majiang-web-e2e-catalog-design.md` | E18 规格行 |
| `.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-6-report.md` | 本报告 |

## 自审

- 简报替换代码、catalog 标题、规格表行均按原文落入。
- 多组吃 E2E 不再先 `submit('chi')`；E18 断言开窗不得 POST `/actions`。
- E07 仍 `submit('chi')`，本轮未红。
- 未改 `src/majiang/core/`，未新增依赖，未改原型产品文件。
- 未手改 `91-majiang-web-e2e-matrix.mdc`（生成投影仍写「多组吃选组」，按计划留给后续同步）。
- 未提交。

## 关注点

- 人读矩阵 / 规则源仍是旧标题「多组吃选组」；本任务禁止手改投影。
- 本次随机局未抽到多组吃；多组直选由 E18 证明。
- E07 一组吃仍依赖 Task 3：仅一组时 `submit('chi')` 补 `chiCombinationIndex = 0`。
