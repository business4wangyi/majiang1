# 终审修复报告：响应印章钮

状态：4 项全部完成。改动仅在工作区，未 git add / commit（`git write-tree` 前后一致：`dff5cde601cc0a67ec82e96d517ac537dd74e232`）。

## 改动

| # | 问题 | 处理 |
|---|---|---|
| 1 | 抢杠胡换行贴边 | `app.js`：按标签字数切换 `action-seal--long`；`styles.css`：桌面 22px + `nowrap`，820px 断点内 18px |
| 2 | 缺配对金边选择器断言 | 测试新增一条 `it` |
| 3 | 过期注释 | 动作层、矩形印章两处注释改写 |
| 4 | 计划文档边距 | Task 3 Step 4 改为 `-28px / -12px` 并说明校准原因 |

特异性更正：新选择器 `.action-btn.action-seal.action-seal--long[data-action-id="hu"]` 是 (0,4,0)，不是 (0,5,0)。它与胡主路径规则同级，靠书写顺序胜出，已排在其后，CSS 注释已写明。浏览器计算字号证实生效。

## 测试

```
npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts
31 passing, 1 failing
失败项：副露牌面给出确定高度（既有问题，未处理）
```

## 浏览器实测（Playwright，抢杠胡态）

| 视口 | 字号 | 钮 client | 钮 scroll | 文字宽×高 | 行数 | 页面错误 |
|---|---|---|---|---|---|---|
| 1440×900 | 22px | 82×82 | 82×82 | 66×25 | 1 | 无 |
| 390×844 | 18px | 65×65 | 65×65 | 54×20 | 1 | 无 |

截图：
- `/tmp/majiang-seal-bar/robkong-desktop.png`
- `/tmp/majiang-seal-bar/robkong-mobile.png`

脚本：`/tmp/majiang-seal-bar/robkong.js`

## 备注

- 8080 端口被微信占用（未动它），改用 8087 起静态服务，用后已关闭。
- 桌面截图中，印章钮底部与下方「响应条按 GD-CONV…」小字略有重叠。本次未改边距，建议人工验收时看一眼。
- 视觉效果仍需人工验收。
