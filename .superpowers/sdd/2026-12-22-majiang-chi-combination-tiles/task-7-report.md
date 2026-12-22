# Task 7 报告：门禁回归 · 人工待验（不代签）

## 状态

**自动化已跑、待人验。**

Agent 未代签任何 `MJ-MAN-*`，未宣称人工验收通过，未宣称视觉冲顶通过，未改规格文首，未提交。

```mermaid
flowchart TB
  subgraph AUTO["本轮已跑自动化"]
    M["mocha 相关用例"]
    G["test:gate 总门禁"]
    E["e2e smoke 与 full"]
    V["visual 金标观察"]
  end
  subgraph HUMAN["仍须真人"]
    S["规格验收 1 至 5"]
    MAN["MJ-MAN-02 03 04 05 08"]
  end
  M --> G
  G --> E
  E --> V
  V --> S
  S --> MAN
```

工作目录：`/Users/felix/Desktop/AIUse/majiang/majiang1/.worktrees/feat-majiang-chi-combination-tiles`  
未改产品代码。未杀占用 4100 的进程（pid 67545，cwd 为另一份 checkout：`/Users/felix/Desktop/AIUse/majiang/majiang1`）。  
可玩入口改用 `MAJIANG_API_PORT=4110`。

---

## Step 1：合并门禁与相关自动化

### 1. mocha 相关用例

命令：

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts
```

退出码：**1**

关键输出：

```
41 passing (153ms)
1 failing

1) CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01
     副露牌面给出确定高度，避免图集百分比高度塌成空白:
   AssertionError: expected ':root {\n  --bg-0: #05080c;\n  --bg-1…' to match /\.meld-zone\s+\.tile-mini\.has-tile-atlas\s*\{[^}]*height:\s*44px/
    at Context.<anonymous> (tests/majiang/web-table-v3.test.ts:163:20)
```

本轮新增/改动的吃组直选用例全部通过，包括：吃组开窗即渲染实体牌、能吃时隐藏吃钮、一组吃也带下标 0、多组 Enter 不擅自选定、过钮可读下限、浅金细边。`meld-fixture` 9 条全过，含 `chi-multi-ready` 三组透传与单组不带下标仍成功。

预存红灯说明（按任务要求不修）：

- 用例断言 CSS（层叠样式表）必须匹配「选择器后立刻 `{`，再出现 `height: 44px`」。
- 当前与 `develop` 的真实 CSS 都是分组选择器：

```css
.meld-zone .tile-mini.has-tile-atlas,
.meld-zone .tile-mini.tile-back {
  width: 32px;
  height: 44px;
}
```

- `develop` 与本工作区对该正则的匹配结果都是 False。本轮 `styles.css` 改动未触及该副露高度块。
- 完整日志：`.superpowers/sdd/2026-12-22-majiang-chi-combination-tiles/task-7-evidence/mocha.txt`

### 2. 总门禁 `npm run test:gate`

命令：

```bash
npm run test:gate
```

退出码：**1**

阶段结果：

| 阶段 | 结果 |
|------|------|
| Stage1 unit | `3430 passing` |
| Stage1 integration | `110 passing` / `1 failing`，随后 `verify_test_gate.sh` 因 `set -e` 中止 |
| Stage1b dual-smoke | **未跑到**（被上一阶段失败打断） |
| Stage2 web e2e smoke | **未跑到**（同上） |

失败用例与上面 mocha 相同：`副露牌面给出确定高度，避免图集百分比高度塌成空白`。  
不是环境缺服务。按真实失败记录，不假绿。  
完整日志：`task-7-evidence/test-gate.txt`

因 gate 内 Stage2 未执行，下面单独补跑 e2e。

### 3. E2E smoke

命令：

```bash
npm run majiang:web:e2e
```

退出码：**0**

```
majiang-web-e2e ok: {"suite":"smoke","summary":{"pass":9,"fail":0,"defer":0,"skip":0},"timingsMs":{"E01":1658,"E02":2544,"E03":1002,"E04":2217,"E05":0,"E06":630,"E07":635,"E08":669,"E19":1183,"total":10539}}
```

E07 必现吃通过。桌面 Chrome 可用：Google Chrome 159.0.8154.112。

### 4. E2E full

命令：

```bash
npm run majiang:web:e2e:full
```

退出码：**0**

```
majiang-web-e2e ok: {"suite":"full","summary":{"pass":18,"fail":0,"defer":1,"skip":0},"timingsMs":{...,"E17":0,"E18":931,"E19":1303,"total":16399}}
```

E18 多组吃牌组直选通过。E17 异常终止为既有 defer，不是本轮失败。

### 5. 视觉金标 `npm run majiang:web:visual`

命令：

```bash
npm run majiang:web:visual
```

退出码：**1**  
未设置 `MAJIANG_VISUAL_UPDATE=1`，未改金标。

```
[visual] lobby: fail diff=86.505% (diffRatio 86.505% > 0.200%)
[visual] table: fail diff=47.299% (diffRatio 47.299% > 0.200%)
[visual] pass=0 fail=2 report=.../.tmp/acceptance/visual/majiang-web-visual.json
[visual] note: pass ≠ 视觉冲顶毕业；金标为阶段 B 实现帧
```

差异不是「过」钮尺寸漂移能单独解释的量级：

| 帧 | 金标（2026-11-19/20 冻结） | 本轮实拍 | 差异 |
|----|---------------------------|----------|------|
| lobby | 旧大厅：圆桌 +「开始对局」 | 现大厅：快速开局 + 模式卡 | 86.505%，整页换皮 |
| table | 旧局内桌，动作条为胡/过/碰/杠 | 现局内桌，含本轮过钮与布局 | 47.299%，整桌已演进 |

本轮计划改了原型样式，table 帧会叠加「过」尺寸变化；但 lobby 本轮未改，失败主因是金标相对当前产品已过期。visual 失败 ≠ 功能失败。差异图留给人复核：

- `task-7-evidence/visual-lobby-actual.png` / `visual-lobby-diff.png`
- `task-7-evidence/visual-table-actual.png` / `visual-table-diff.png`

Agent 不更新金标，也不宣称视觉冲顶。

---

## Step 2：可玩入口与规格验收 1～5（等人看、等人签）

### 启动

4100 已被另一 checkout 占用，未动。本 worktree 另起：

```bash
MAJIANG_API_PORT=4110 npm run majiang:api-server
```

日志：`麻将对局 API 运行在 http://localhost:4110`  
HTTP：`/` 与 `/index.html` 均为 200。4110 提供的 `app.js` 含本轮 `renderChiCombinationChoices`。

夹具 URL（服务端已支持）：

| 用途 | URL |
|------|-----|
| 入口 | http://localhost:4110/ |
| 一组吃 | http://localhost:4110/index.html?fixture=chi-ready |
| 三组吃 | http://localhost:4110/index.html?fixture=chi-multi-ready |
| 能胡（不能吃） | http://localhost:4110/index.html?fixture=hu-ready |
| 正式对局 | http://localhost:4110/index.html 后点「快速开局」 |
| 验收模式（会露调试字，不是正式对局） | http://localhost:4110/index.html?acceptance=1 |

服务端夹具探测（`POST /games`）：

- `chi-ready`：`chi` 一组 `4万 5万 6万` + `pass`
- `chi-multi-ready`：三组 `3/4/5`、`4/5/6`、`5/6/7` 万 + `pass`
- `hu-ready`：只有 `hu` + `pass`，目标牌是东风，**不能吃**
- 无夹具正式局：开局后是 `player_turn` / `discard`

大厅主推文案含「不能吃」。规格 1～3 请用夹具或打到真实响应窗，不要只靠默认正式局碰运气。

### Agent 对照观察（不是人签）

下列只说明「自动化浏览器里看见了什么」，**不能**代替真人验收。证据图在 `task-7-evidence/`。

| 规格验收 | 须看见 | Agent 对照 | 人还必须做 |
|----------|--------|------------|------------|
| 1 三组吃 | 三组实体牌；点中间一组吃成对应顺子；无「吃」钮、无「吃法1」 | 夹具开窗后见 3 组实体牌，吃印章隐藏，无「吃法1」。E18 已自动点下标 2 吃成 5/6/7 万 | 真人亲手点**中间一组**（4/5/6 万），确认副露是这一组，手感与辨识度由人判 |
| 2 一组吃 | 一组牌可点；旁边「过」能看清 | 夹具见一组 `4万 5万 6万` + 「过」 | 「能看清」是感官标准，须真人看 |
| 3 能胡又能吃 | 「胡」最大最前；「过」最右且非金色主钮 | **无现成夹具**。`hu-ready` 只有胡+过；`?acceptance=1` 演示是胡/碰/杠/过，也无吃组 | **阻塞于缺夹具**。须真人打到「又能胡又能吃」的响应窗，或接受暂记阻塞 |
| 4 提交失败 | 牌组仍在，可重选或点「过」 | 用浏览器拦截把 `/actions` 打成 500 后：三组仍在且可点，「过」仍可点，底部出现「操作失败：task7 induced submit failure」 | 这是人造失败，不是自然断网。真人仍须自己看失败后能否重选/点过；Agent 不代签 |
| 5 正式对局 | 主桌面无「GD-CONV / 待人验」 | 无夹具正式局截图未见这两词；`?acceptance=1` 会故意显示调试注 | 真人在正式对局主桌面再看一眼，含响应窗出现时 |

人工验收结论：**未执行 = 未通过**。本报告不写「人工验收通过」。

---

## Step 3：人工编号提示（不代签）

命令：

```bash
bash scripts/test/check_manual_test_scope.sh docs/majiang/web-ui-prototype/app.js docs/majiang/web-ui-prototype/index.html docs/majiang/web-ui-prototype/styles.css
```

退出码：**0**

```
人工范围提示（Agent 不代签；清单: docs/testing/manual-test-checklist.md）
- MJ-MAN-02/03/04/05/08 ← docs/majiang/web-ui-prototype/app.js (Web UI / 设计冻结 / U2)
- MJ-MAN-02/03/04/05/08 ← docs/majiang/web-ui-prototype/index.html (Web UI / 设计冻结 / U2)
- MJ-MAN-02/03/04/05/08 ← docs/majiang/web-ui-prototype/styles.css (Web UI / 设计冻结 / U2)
请在 PR 中提示上述编号，由真人签字并附证据路径。
```

提示编号：`MJ-MAN-02`、`MJ-MAN-03`、`MJ-MAN-04`、`MJ-MAN-05`、`MJ-MAN-08`。  
未改 `docs/testing/manual-test-checklist.md` 签字栏。

---

## Step 4：规格文首

未改。当前仍是：

> **状态**：设计已人批（聊天分段确认方案 A + 三段设计）；待人审本规格后进入实现计划

「实现完成，待视觉人批归档」须等人批通过后才能改。Agent 不得自行宣称视觉冲顶通过。

---

## 命令总表

| 命令 | 退出码 | 摘要 |
|------|--------|------|
| `npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts tests/majiang/meld-fixture.test.ts` | 1 | 41 passing，1 条预存失败「副露牌面给出确定高度」 |
| `npm run test:gate` | 1 | unit 3430 passing；integration 110 passing + 同一条预存失败；后续阶段未跑 |
| `npm run majiang:web:e2e` | 0 | smoke 9 pass |
| `npm run majiang:web:e2e:full` | 0 | full 18 pass，1 defer（E17） |
| `npm run majiang:web:visual` | 1 | lobby 86.505%，table 47.299%；未更新金标 |
| `MAJIANG_API_PORT=4110 npm run majiang:api-server` | 仍在跑 | http://localhost:4110/ |
| `bash scripts/test/check_manual_test_scope.sh ...` | 0 | MJ-MAN-02/03/04/05/08 |

提交：无。

---

## 给人的下一步

1. 打开 http://localhost:4110/ ，按规格验收 1～5 亲手看；夹具见上表。不要用 4100，那是另一份 checkout。
2. 在 `docs/testing/manual-test-checklist.md` 由真人签 `MJ-MAN-02/03/04/05/08`。
3. 金标是否重冻由人决定；禁止把本轮 visual 失败当成功能失败，也禁止 Agent 代更金标。
4. 预存红灯「副露牌面给出确定高度」若要进绿门禁，需另开任务修测试正则或 CSS 选择器写法，不在本计划范围。
