# 集成测试落点（新增用例）

新集成测试放本目录（`tests/majiang/integration/*.test.ts`）。

- 路径含 `integration/` 时，`npm run test:integration` 会自动纳入（见 `scripts/test/test-tiers.js`）。
- 历史已登记在游戏测试根目录、仅靠显式清单过滤的文件**暂不搬迁**。
- 禁止再往 `tests/majiang/` 根目录堆新的集成性质用例。
- 用户可见旅程归 E2E，不放这里。
