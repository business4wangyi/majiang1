# Task 10 Report: 网页可选手动试打

## Status

DONE_WITH_CONCERNS

## What I implemented

大厅增加可选第三档「搜索试打」（`p1_mc`）。默认选中仍是「新 AI」/`p1_enhanced`，没有把试打档画成新默认。

锁定接口：

- `#aiProfileGroup` 现有两档后增加：`data-ai-profile="p1_mc"`，文案「搜索试打」，`aria-pressed="false"`
- `VALID_AI_PROFILES = ["p1_enhanced", "legacy", "p1_mc"]`
- `ui-copy.js` `profiles` 增加 `p1_mc: "搜索试打"`
- 大厅提示改为：「试打档只换对手算法；军师理由仍按新 AI」
- `view-model-adapter.js` 与 `api-bridge.js` 继续透传；缺省仍 `"p1_enhanced"`（已核对，无需改代码）

分段按钮原是两列网格。第三档加上后改为三列，避免「搜索试打」掉到下一行。未改 core 规则、`DEFAULT_AI_PROFILE`、评测脚本。

## Tests and results

```bash
npm run majiang:web:e2e
```

结果摘录：

```
> majiang@1.0.0 majiang:web:e2e
> MAJIANG_E2E_SUITE=smoke node scripts/test/majiang-web-e2e.js

majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":10,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1944,"E02":2617,"E03":1071,"E04":2386,"E05":0,"E06":746,"E07":706,"E08":696,"E19":1336,"E21":1608,"total":13111}}
```

E21 仍判定大厅默认 `p1_enhanced` 选中，且其它档 `aria-pressed` 不为 true；新增 `p1_mc` 按钮没有把默认态改成选中试打档。exit 0。

## TDD Evidence

brief 要求跑现有 smoke，未要求新测试文件。验收用上述 e2e。

## Files changed

- `docs/majiang/web-ui-prototype/index.html` — 第三档按钮与提示文案
- `docs/majiang/web-ui-prototype/app.js` — 白名单加入 `p1_mc`
- `docs/majiang/web-ui-prototype/ui-copy.js` — 文案与提示
- `docs/majiang/web-ui-prototype/styles.css` — 分段按钮三列
- `.superpowers/sdd/2026-12-28-majiang-p1-mc-search/task-10-report.md` — 本报告

`view-model-adapter.js` / `api-bridge.js` 已透传，缺省仍 `p1_enhanced`，未改文件。

## Manual acceptance (not signed)

请真人做 **MJ-MAN-06**（AI 节奏 / 等待提示），Agent 不代签：

1. 打开大厅，选「搜索试打」
2. 无鬼局打几手，再开鬼牌局打几手
3. 看单步是否大约 2 秒内出牌、会不会卡死

自动化通过 ≠ 人工验收通过。本任务不把 `p1_mc` 写成交付默认。

改动落在 `docs/majiang/web-ui-prototype/`，按触发表也可裁剪提示 MJ-MAN-02/03/05/08（大厅布局观感）；本任务 brief 指定只盯 MJ-MAN-06 速度。

## Self-review

- 默认不动：HTML 仍是「新 AI」`aria-pressed="true"`；e2e 断言其它档未选中。
- 透传：开局请求继续带大厅 `aiProfile`，缺省 `p1_enhanced`。
- YAGNI：未改军师理由、未改默认档。

## Concerns

1. **MJ-MAN-06 未执行**：搜索试打单步是否约 2 秒、会否卡死，只能真人看。
2. **大厅视觉金标**：第三档 + 新提示会改变默认大厅画面；本任务只跑 smoke，未跑 `majiang:web:visual`。
3. **三列挤字**：窄屏「经典旧 AI」可能省略号截断，需人眼看一眼。
