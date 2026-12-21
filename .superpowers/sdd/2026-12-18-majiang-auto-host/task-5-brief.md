### Task 5: API bridge 透传 `enabled`

**Files:**
- Modify: `docs/majiang/web-ui-prototype/api-bridge.js`
- Modify: `src/majiang/ui/api-server.ts`（仅当类型收窄丢掉 `enabled` 时才改；当前 `body as SessionActionInput` 一般已够）
- Test: `tests/majiang/auto-host.test.ts` 可加一条 HTTP 级（可选，参照 `meld-fixture.test.ts` 起服务写法）

**Interfaces:**
- Consumes: `SessionActionInput.enabled`
- Produces: bridge `apiActionHandler` 对 `auto_host` 写入 `body.enabled`

- [ ] **Step 1: 写失败测试（源码合同或 HTTP）**

优先源码合同（与 `web-table-v3` 风格一致），在 `tests/majiang/web-table-v3.test.ts` 或 `auto-host.test.ts`：

```typescript
  it('api-bridge：auto_host 请求体包含 enabled', () => {
    const fs = require('fs');
    const path = require('path');
    const bridge = fs.readFileSync(
      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
      'utf8'
    );
    expect(bridge).to.match(/auto_host/);
    expect(bridge).to.match(/enabled/);
  });
```

- [ ] **Step 2: 跑测确认失败**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "api-bridge" -v`  
Expected: FAIL

- [ ] **Step 3: 改 bridge**

在 `apiActionHandler` 内，`const body = { id: actionId };` 之后：

```javascript
    if (actionId === "auto_host") {
      if (payload == null || typeof payload.enabled !== "boolean") {
        return { ok: false, error: makeError("托管开关缺少 enabled") };
      }
      body.enabled = payload.enabled;
    }
```

- [ ] **Step 4: 跑测确认通过**

Run: `npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "api-bridge" -v`  
Expected: PASS

- [ ] **Step 5: Commit（仅当用户要求）**

```bash
git add docs/majiang/web-ui-prototype/api-bridge.js tests/majiang/auto-host.test.ts
git commit -m "$(cat <<'EOF'
feat(majiang): bridge 透传 auto_host.enabled

EOF
)"
```

---

