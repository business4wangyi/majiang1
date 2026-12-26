### Task 1: 新增参数 `shapeLookahead`（默认关闭）

**Files:**
- Modify: `src/majiang/strategy/heuristics/p1-params.ts`
- Modify: `src/majiang/strategy/heuristics/p1-default-params.ts`
- Test: `tests/majiang/p1-params.test.ts:18-47`

**Interfaces:**
- Produces: `P1Params.shapeLookahead: number`；`P1_PARAM_SPACE.shapeLookahead = { min: 0, max: 1, step: 1 }`；`DEFAULT_P1_PARAMS.shapeLookahead = 0`。

- [ ] **Step 1: 改测试期望（先失败）**

`tests/majiang/p1-params.test.ts` 的「默认值与改造前写死的数一致」，在 `defenseDangerWeight: 0,` 后加一行：

```ts
      shapeLookahead: 0,
```

「搜索范围与设计文档一致」，在 `defenseDangerWeight: { min: 0, max: 6, step: 1 },` 后加一行：

```ts
      shapeLookahead: { min: 0, max: 1, step: 1 },
```

- [ ] **Step 2: 运行，确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts`
Expected: 上述两条 FAIL（缺少 `shapeLookahead`）。

- [ ] **Step 3: 加参数**

`p1-params.ts` 接口末尾（`defenseDangerWeight` 之后）：

```ts
  /** 1 向听候选算二步进张好形分：0 关，1 开 */
  shapeLookahead: number;
```

`P1_PARAM_SPACE` 末尾：

```ts
  shapeLookahead: { min: 0, max: 1, step: 1 },
```

`p1-default-params.ts` 末尾（`defenseDangerWeight: 0,` 之后）：

```ts
  shapeLookahead: 0,
```

- [ ] **Step 4: 运行相关测试，确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/p1-params.test.ts tests/majiang/selfplay-tuning.test.ts`
Expected: 全部 PASS（`selfplay-tuning.test.ts` 的变异器与默认参数写回测试按参数表遍历，会自动覆盖新参数）。

- [ ] **Step 5: 提交并推送（先征得用户授权）**

```bash
git add src/majiang/strategy/heuristics/p1-params.ts src/majiang/strategy/heuristics/p1-default-params.ts tests/majiang/p1-params.test.ts
git commit -m "feat(majiang): P1 参数新增好形二步进张开关（默认关闭）"
git push
```

---

