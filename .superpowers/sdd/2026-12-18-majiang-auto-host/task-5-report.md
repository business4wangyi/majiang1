# Task 5 Report: API bridge 透传 enabled

## Status
**DONE**

## Commits
none

## Changes
| File | Change |
| --- | --- |
| `docs/majiang/web-ui-prototype/api-bridge.js` | `apiActionHandler` 对 `auto_host` 校验 `payload.enabled` 为 boolean，写入 `body.enabled` |
| `tests/majiang/auto-host.test.ts` | 源码合同：bridge 含 `auto_host` 与 `enabled` |
| `src/majiang/ui/api-server.ts` | 未改（`body as SessionActionInput` 且类型已有 `enabled?: boolean`） |

## Test summary
```bash
npx mocha -r ts-node/register tests/majiang/auto-host.test.ts --grep "api-bridge" -v
```
- TDD：红（无 `auto_host`）→ 改 bridge → 绿
- Result: **1 passing**

## Concerns
- 合同测为源码字符串匹配，不验证运行时 fetch body；HTTP 级测未加（brief 标可选）
- bridge 另有 `cfg.enabled`（bridge-config），`/enabled/` 匹配非仅限 auto_host；真正闸门是 `/auto_host/`
