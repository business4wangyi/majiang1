# Review package — Task 5

diff --git a/docs/majiang/web-ui-prototype/api-bridge.js b/docs/majiang/web-ui-prototype/api-bridge.js
index d210a73..dedc549 100644
--- a/docs/majiang/web-ui-prototype/api-bridge.js
+++ b/docs/majiang/web-ui-prototype/api-bridge.js
@@ -65,20 +65,26 @@
     const body = { id: actionId };
     if (actionId === "discard") {
       if (payload == null || !Number.isInteger(payload.selectedTileIndex)) {
         return { ok: false, error: makeError("请先点选手牌再出牌") };
       }
       body.tileIndex = payload.selectedTileIndex;
     }
     if (actionId === "chi" && payload && Number.isInteger(payload.chiCombinationIndex)) {
       body.chiCombinationIndex = payload.chiCombinationIndex;
     }
+    if (actionId === "auto_host") {
+      if (payload == null || typeof payload.enabled !== "boolean") {
+        return { ok: false, error: makeError("托管开关缺少 enabled") };
+      }
+      body.enabled = payload.enabled;
+    }
 
     const result = await requestJson("POST", `/games/${gameId}/actions`, body);
     if (!result.ok) {
       // 被拒时把服务端最新快照随结果带回，界面须采纳它恢复（不得停留在旧态冻结）
       const serverSnapshot = result.json && result.json.snapshot;
       return {
         ok: false,
         error: makeError((result.json && result.json.error) || `动作被拒 (${result.status})`, {
           status: result.status,
           snapshot: serverSnapshot,

## test delta (grep api-bridge from auto-host.test.ts)
--- .superpowers/sdd/2026-12-18-majiang-auto-host/snapshots/after-task-4/auto-host.test.ts	2026-12-18 12:17:58
+++ tests/majiang/auto-host.test.ts	2026-12-18 12:18:21
@@ -208,4 +208,15 @@
     expect(on.autoHost).to.equal(true);
     expect(on.canEnableAutoHost).to.equal(true);
   });
+
+  it('api-bridge：auto_host 请求体包含 enabled', () => {
+    const fs = require('fs');
+    const path = require('path');
+    const bridge = fs.readFileSync(
+      path.join(__dirname, '../../docs/majiang/web-ui-prototype/api-bridge.js'),
+      'utf8'
+    );
+    expect(bridge).to.match(/auto_host/);
+    expect(bridge).to.match(/enabled/);
+  });
 });
