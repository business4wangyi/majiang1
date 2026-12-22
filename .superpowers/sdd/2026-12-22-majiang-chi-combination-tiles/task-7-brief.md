### Task 7: 门禁回归 · 人工待验（不代签）

**Files:**
- Test only；不改产品代码，除非前序任务漏网
- 人工清单：`docs/testing/manual-test-checklist.md`（只提示编号，不改签字栏）

**Interfaces:**
- Consumes: Task 1–6 全部完成
- Produces: 自动化证据；人工验收表留给真人。Agent 不得把 MJ-MAN 写成通过

- [ ] **Step 1: 跑合并门禁与相关自动化**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts
npm run test:gate
npm run majiang:web:e2e
```

Expected: 上述命令 PASS。`test:gate` 若因环境缺服务失败，记录真实失败原因，禁止假绿。

有桌面 Chrome 时再跑：

```bash
npm run majiang:web:e2e:full
```

视觉金标：本轮改了「过」尺寸，`npm run majiang:web:visual` **可能**像素漂移。visual 失败 ≠ 功能失败；禁止擅自 `MAJIANG_VISUAL_UPDATE=1`。把差异截图留给人复核。visual / e2e 通过 ≠ 视觉冲顶。

- [ ] **Step 2: 启动可玩入口，按规格验收 1～5 做人工对照（等人签字）**

```bash
npm run majiang:api-server
```

打开 `http://localhost:4100/`。夹具可用 `?fixture=chi-multi-ready` / `?fixture=chi-ready`（以服务端实际支持为准）。

| 规格验收 | 须看见 |
|----------|--------|
| 1 三组吃 | 三组实体牌；点中间一组吃成对应顺子；无「吃」钮、无「吃法1」 |
| 2 一组吃 | 一组牌可点；旁边「过」能看清 |
| 3 能胡又能吃 | 「胡」最大最前；「过」最右且非金色主钮 |
| 4 提交失败 | 牌组仍在，可重选或点「过」（若现场难造失败，记阻塞，不代签） |
| 5 正式对局 | 主桌面无「GD-CONV / 待人验」 |

- [ ] **Step 3: 提示人工编号，不代签**

本轮改 `docs/majiang/web-ui-prototype/`，按触发表提示：`MJ-MAN-02`、`MJ-MAN-03`、`MJ-MAN-04`、`MJ-MAN-05`、`MJ-MAN-08`（按实际改动裁剪）。可跑：

```bash
bash scripts/test/check_manual_test_scope.sh docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/styles.css
```

结论写「自动化已跑、待人验」，不得写「人工验收通过」。

- [ ] **Step 4: 人批通过后，可将本规格文首改为「实现完成，待视觉人批归档」；Agent 不得自行宣称视觉冲顶通过**

---

## Self-Review（写计划时已核对）

| 规格条款 | 对应任务 |
|----------|----------|
| §2 直选 / 一组也直选 / 取消两步 / 胡优先 / 过可读 / 无调试字 / 不改 core | T2–T5 + T7；Global Constraints |
| §3 硬不做 | Global Constraints |
| §4.1 出现规则、隐藏吃钮、按下标含 0 | T3 |
| §4.2 Enter 与数字键 | T4 |
| §5 视觉合同、读屏 aria-label、目标张匹配失败不改序 | T3 + T5 |
| §6 提交中锁定、失败可重选、离窗清空（随快照重渲）、调试注 | T2 + T3 |
| §7 改动落点 | File Structure；adapter/bridge 已具备故不改 |
| §8 验收 1～6 | T6 自动化 + T7 人工 |
| §9 范围边界 | 无整桌/移动端/改规则任务 |
| E2E 旧两步旅程（规格未单列但现状必红） | T6 |

无 TBD /「类似 Task N」占位。函数名统一为 `getChiCombinations` / `renderChiCombinationChoices` / `submitAction("chi", idx)`。`meld-fixture` 单组不带下标仍成功，与 UI 一组带 `0` 并存，不把 UI 判定写进 core 测试。
