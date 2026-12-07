# 测试资源总索引

> 本文件是本仓测试资源的**统一索引与落位规则**：找资源、加资源先看这里。规范正文以 Cursor 规则为准（[`91-testing-quality`](../.cursor/rules/91-testing-quality.mdc)）；结构说明见 [docs/testing/](../docs/testing/README.md)。本文件不搬动任何既有资产，只登记其权威位置。

**自动档覆盖验证结论（排除人工/视觉）**：[docs/testing/auto-coverage-verification.md](../docs/testing/auto-coverage-verification.md)（`majiang-auto-test-gap` / TEST-COV-REPORT，2026-12-07）。

## 1. 测试分层与命令速查

命令名已与 `package.json` 的 `scripts` 逐一对齐（核对于 2026-12-02）。

| 命令 | 跑什么（一句话） |
| --- | --- |
| `npm test` | 全部测试 `tests/**/*.test.ts`（单元 + 集成，默认回归入口） |
| `npm run test:unit` | 单元层：全部测试减去集成清单（分层单一事实源 `scripts/test/test-tiers.js`） |
| `npm run test:integration` | 集成层：`test-tiers.js` 显式清单 + `tests/*/integration/**` |
| `npm run majiang:dual:smoke` | 双表面（命令行界面 + Web 界面）验收的 smoke（冒烟，最小可用子集）层 |
| `npm run majiang:web:e2e` | Web 端到端（e2e，从界面入口走完整流程）smoke 场景 E01–E08 |
| `npm run majiang:web:e2e:full` | Web e2e 全量场景 E01–E18（含 smoke） |
| `npm run majiang:web:visual` | 视觉金标（与基准图逐像素比对）回归：大厅 + 局内桌 1440×900 |
| `npm run regression:web` | Web 独立回归：顺序执行 `majiang:web:e2e:full` 与 `majiang:web:visual`（不并入每日回归） |
| `npm run regression:daily` | 每日回归：默认纳入 `npm test` 并生成 `logs/daily-regression-report.md` |
| `bash scripts/test/verify_test_gate.sh` | 本地总门禁：对齐 CI `test-gate` 硬 job（单元+集成 → dual-smoke → e2e smoke） |
| `bash scripts/test/check_manual_test_scope.sh` | 按改动路径提示 `MJ-MAN-*`（不代签） |

## 2. 资源地图

| 资源类型 | 权威位置 | 说明 / 怎么用 |
| --- | --- | --- |
| 确定性场景夹具（fixture，预置牌局夹具） | [game-session.ts](../src/majiang/session/game-session.ts) 中的 `SessionFixtureId` / `MELD_FIXTURE_IDS`（别名 `SESSION_FIXTURE_IDS`）与 `parseMeldFixture`；经 [api-server.ts](../src/majiang/ui/api-server.ts) 按名注入 | 服务端按名注入的确定性造局能力，被 e2e 使用，**不是测试私有数据，勿搬入 `tests/`**。真实 ID 共 10 个：`peng-ready`（能碰）、`chi-ready`（能吃）、`chi-multi-ready`（多组吃选组）、`hu-ready`（点炮胡）、`pass-ready`（能过）、`gang-ready`（明杠）、`tsumo-ready`（自摸胡）、`draw-ready`（真流局）、`discard-ready`（合法出牌）、`angang-ready`（暗杠/补杠） |
| 共享测试构造器 | [tests/majiang/test-utils.ts](majiang/test-utils.ts) | 麻将测试共享构造器，当前导出 `createTestPlayer(handTiles?, revealedSets?)`；新增共享构造器优先加这里（见 quality.md 第 2 节） |
| 纯测试数据（今后新落位） | [tests/fixtures/](fixtures/README.md) | 与被测代码无关的静态数据今后一律放此目录，当前为空置落位 |
| Web e2e 场景目录 | [majiang-web-e2e-catalog.js](../scripts/test/majiang-web-e2e-catalog.js) | 场景 E01–E18 的脚本侧目录（id / tier / runner / fixture）；人读矩阵见规则 [91-majiang-web-e2e-matrix](../.cursor/rules/91-majiang-web-e2e-matrix.mdc)，目录守卫测试为 [web-e2e-catalog.test.ts](majiang/web-e2e-catalog.test.ts) |
| 双表面验收目录 | [majiang-dual-acceptance-catalog.js](../scripts/test/majiang-dual-acceptance-catalog.js) | 双表面验收场景（`MJ-ACC-*`）的脚本侧目录；人读单一事实源为 [majiang-dual-surface-acceptance-matrix.md](../docs/product/caps/majiang-dual-surface-acceptance-matrix.md) |
| 视觉金标（设计冻结资产） | [stage-b-lobby-commercial/2026-11-19-lobby-impl-desktop-1440x900.png](../docs/majiang/design-freeze/stage-b-lobby-commercial/2026-11-19-lobby-impl-desktop-1440x900.png)、[stage-b-v3-table/2026-11-19-table-impl-desktop-1440x900.png](../docs/majiang/design-freeze/stage-b-v3-table/2026-11-19-table-impl-desktop-1440x900.png)（两目录各含一份 `README.md`） | 阶段 B 实现帧金标，`scripts/test/majiang-web-visual.js` 按上述路径读取，**是设计冻结资产，勿搬动**；通过 ≠ 视觉冲顶通过 |
| 测试报告输出 | `.tmp/acceptance/`（代码路径，运行时产物） | e2e / 双表面 / 视觉等脚本的 JSON 报告输出目录（如 `majiang-web-e2e.json`、`majiang-dual-smoke.json`、`visual/` 子目录）；**不入库**：已核对 `.gitignore` 第 201 行 `.tmp/` 覆盖此目录（`git check-ignore` 可验证） |
| 人工验收清单 | [manual-test-checklist.md](../docs/testing/manual-test-checklist.md) | 给人签字的 MJ-MAN 长清单；判定规则见 [91-manual-acceptance](../.cursor/rules/91-manual-acceptance.mdc) |
| 新增集成目录 | [majiang/integration/](majiang/integration/) | 新集成用例落点；历史清单文件暂不搬迁 |

## 3. 新增资源落位规则

| 新增什么 | 须改哪里 | 守卫 / 备注 |
| --- | --- | --- |
| 纯测试数据（与被测代码无关的静态数据） | 只放 [tests/fixtures/](fixtures/README.md)，这是今后唯一落位 | 不要放进 `src/`，也不要放假数据凑数；测试私有小数据可随测试文件就近内联 |
| 新夹具 ID（确定性造局） | ① 会话定义：[game-session.ts](../src/majiang/session/game-session.ts) 中补 `SessionFixtureId` 类型成员、`MELD_FIXTURE_IDS` 白名单及该夹具的确定性造局逻辑；② 校验测试：[tests/majiang/meld-fixture.test.ts](majiang/meld-fixture.test.ts) 补该夹具的行为断言 | `api-server.ts` 经 `parseMeldFixture` 委托白名单校验，无需单独登记新 ID；若新夹具还要进入 e2e，另按下一行登记场景并同步 [web-e2e-catalog.test.ts](majiang/web-e2e-catalog.test.ts) 的目录守卫期望 |
| 新视觉金标 / 重写既有金标 | 既有两帧原地重写，不新建目录搬迁 | 仅在有意变更画面时执行 `MAJIANG_VISUAL_UPDATE=1 npm run majiang:web:visual`（口径见 [91-majiang-web-e2e-matrix](../.cursor/rules/91-majiang-web-e2e-matrix.mdc)），重写后必须人眼复核图片差异，不得盲目更新掩盖回退 |
| 新 Web e2e 场景 | ① 在 [majiang-web-e2e-catalog.js](../scripts/test/majiang-web-e2e-catalog.js) 登记（id / tier / runner / fixture），并在 `scripts/test/majiang-web-e2e.js` 实现 runner；② 同步人读矩阵规则源 `.cursor/rules-sources/majiang-web-e2e-matrix.md` | 目录守卫 [web-e2e-catalog.test.ts](majiang/web-e2e-catalog.test.ts) 断言编号连续齐全，新增场景须同步更新其期望 |
| 新集成测试 | 放 [majiang/integration/](majiang/integration/)（或其他游戏的 `tests/<game>/integration/`） | 勿再往游戏测试根目录堆集成用例；用户旅程归 E2E |

## 4. 硬边界（勿踩）

- 视觉金标在 `docs/majiang/design-freeze/stage-b-*/` 是设计冻结资产且脚本按此路径读，搬动即断链；确定性夹具在 `src/majiang/session/`、`src/majiang/ui/` 是服务端注入能力，搬入 `tests/` 即断链。本索引只登记位置，不做物理搬迁。
- 测试不得在前端重写麻将规则判定；功能自动化通过 ≠ 视觉冲顶通过 ≠ 人工验收通过（见 [docs/testing/manual-test-checklist.md](../docs/testing/manual-test-checklist.md)）。
