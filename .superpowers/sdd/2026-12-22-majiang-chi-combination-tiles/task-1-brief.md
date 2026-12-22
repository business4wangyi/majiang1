### Task 1: 源码合同 · 牌组直选与调试注先红

**Files:**
- Modify: `tests/majiang/web-table-v3.test.ts`
- Test: 同文件（读 HTML/CSS/JS 字符串合同）

**Interfaces:**
- Consumes: 规格 §4.1 出现规则、§4.2 主路径、§5 视觉合同、§6 调试说明、§8 验收 1～5
- Produces: 失败断言，驱动 Task 2–5；既有「胡钮主路径」「过不镀金」「可见序胡碰杠吃过」必须继续存在

- [ ] **Step 1: 改 DOM 序合同，并新增牌组/吃钮/调试注用例**

把现有用例 `印章条 DOM 视觉序：过在吃之后（过靠右）` **整段替换**为：

```typescript
  it('印章条 DOM 视觉序：胡碰杠之后是吃组槽，过仍靠右', () => {
    const bar = html.match(/action-seal-bar[\s\S]*?<\/section>/);
    expect(bar, '须有 action-seal-bar').to.exist;
    const hu = bar![0].search(/data-action-id=["']hu["']/);
    const peng = bar![0].search(/data-action-id=["']peng["']/);
    const gang = bar![0].search(/data-action-id=["']gang["']/);
    const chi = bar![0].search(/data-action-id=["']chi["']/);
    const chiSlot = bar![0].search(/id=["']chiCombinationChoices["']/);
    const pass = bar![0].search(/data-action-id=["']pass["']/);
    expect(hu).to.be.lessThan(peng);
    expect(peng).to.be.lessThan(gang);
    expect(gang).to.be.lessThan(chi);
    expect(chi).to.be.lessThan(chiSlot);
    expect(chiSlot).to.be.lessThan(pass);
    expect(bar![0]).to.match(/id=["']chiCombinationChoices["'][^>]*aria-label=["']吃法牌组["']/);
  });
```

在同一 `describe('CAP-T3 / MJ-T3-CENTER-01 / MJ-T3-TILE-01'` 内、过钮样式合同之后追加：

```typescript
  it('吃组开窗即渲染实体牌，禁止吃法文字两步', () => {
    expect(js).to.match(/function renderChiCombinationChoices/);
    expect(js).to.match(/applyTileVisual\(/);
    expect(js).to.match(/chiCombinations/);
    expect(js).to.match(/aria-label["'\s,]+[`'"]吃 /);
    expect(js).to.not.match(/吃法\$\{/);
    expect(js).to.not.match(/吃法1/);
    expect(js).to.match(/submitAction\(\s*["']chi["']\s*,\s*idx\s*\)/);
  });

  it('响应窗能吃时隐藏吃钮，且一组吃也必须带下标 0', () => {
    expect(js).to.match(/actionId === ["']chi["'][\s\S]{0,200}hidden-by-phase|chiCombinations[\s\S]{0,400}hidden-by-phase/);
    expect(js).to.match(/chiCombinationIndex\s*=\s*0|submitAction\(\s*["']chi["']\s*,\s*0\s*\)/);
  });

  it('多组吃时 Enter 不得擅自选定一组', () => {
    expect(js).to.match(/先选一组牌/);
    const enter = js.match(/if \(event\.key === ["']Enter["']\)[\s\S]*?event\.preventDefault\(\);\s*return;/);
    expect(enter, '须能截取 Enter 分支').to.exist;
    expect(enter![0]).to.match(/先选一组牌|chiCombinations/);
  });

  it('过钮可读下限：字号不低于兄弟印 16px，高度接近碰杠', () => {
    const passBlock = css.match(/\.action-btn\.action-seal(?:\.action-pass|\[data-action-id=["']pass["']\])[^{]*\{[^}]+\}/);
    expect(passBlock, '须有 pass 印章覆盖规则').to.exist;
    expect(passBlock![0]).to.match(/font-size:\s*16px/);
    expect(passBlock![0]).to.match(/min-height:\s*44px/);
    expect(passBlock![0]).to.not.match(/var\(--gold-1\)/);
  });

  it('吃组浅金细边且焦点不用网页蓝框', () => {
    expect(css).to.match(/\.chi-combination-btn/);
    expect(css).to.match(/\.chi-combination-tile--called/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible/);
    expect(css).to.match(/\.chi-combination-btn:focus-visible[\s\S]{0,180}(gold|--gold)/);
    expect(css).to.not.match(/\.chi-combination-btn:focus[^{]*\{[^}]*outline:\s*[^;]*blue/i);
  });
```

把 `F-Table` 里现有用例 `牌山空可读；响应窗 GD-CONV 暂定注诚实标注` **整段替换**为：

```typescript
  it('牌山空可读；正式对局不露 GD-CONV 调试注', () => {
    expect(js).to.match(/wallEmptyLabel|is-wall-empty/);
    expect(js).to.match(/wallCount\)\s*===\s*0|Number\(model\.wallCount\)\s*===\s*0/);
    expect(html).to.match(/id=["']responseConventionNote["']/);
    expect(css).to.match(/\.response-convention-note/);
    expect(js).to.match(/responseConventionNote/);
    expect(js).to.match(/IS_ACCEPTANCE_MODE/);
    expect(js).to.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,/);
    expect(js).to.not.match(/conventionNote\.classList\.toggle\(\s*["']hidden["']\s*,\s*scope !== ["']response["']\s*\)/);
  });
```

- [ ] **Step 2: 跑挂测，确认新合同为红**

Run:

```bash
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
```

Expected: FAIL。至少这些新/改用例红：`印章条 DOM 视觉序`、`吃组开窗即渲染实体牌`、`响应窗能吃时隐藏吃钮`、`多组吃时 Enter`、`过钮可读下限`、`吃组浅金细边`、`正式对局不露 GD-CONV`。既有胡主路径、过不镀金、可见序用例应仍绿。

- [ ] **Step 3: Commit（仅当用户明确要求时）**

```bash
git add tests/majiang/web-table-v3.test.ts
git commit -m "$(cat <<'EOF'
test: 先锁定响应窗吃牌组直选与过钮可读合同

EOF
)"
```

---

