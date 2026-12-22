# Task 1 报告：去掉「可」徽章

状态：DONE（未提交，改动留在工作区）

## 实现内容
- `app.js`：删除 `getResponseActionLabel`；`renderSeatActionSignal(node)` 改为清空并恒隐藏（调用点不变）。
- `index.html`：南位静态「可胡」徽章换成隐藏的空节点。
- `styles.css`：删除 `.seat-win-badge` 整块。
- `web-table-v3.test.ts`：文件末尾新增 describe `响应动作条：圆形印章钮`。

## TDD 证据
命令（RED 与 GREEN 相同）：`npx mocha -r ts-node/register tests/majiang/web-table-v3.test.ts`

RED（实现前）：`26 passing, 2 failing`
```
2) 响应动作条：圆形印章钮
   renderSeatActionSignal 不再渲染「可」徽章，信号节点恒隐藏:
   AssertionError: expected 'function renderSeatActionSignal(node,…' not to match /seat-win-badge/
```

GREEN（实现后）：`27 passing, 1 failing`
```
✔ renderSeatActionSignal 不再渲染「可」徽章，信号节点恒隐藏
1) 副露牌面给出确定高度…（既有失败，与本任务无关）
```

任务书预期的是「27 passing, 2 failing」（RED），实际为 26/2：新增用例后总数 28，所以 26+2 才正确，任务书数字有误。

中间有一次测试与文件编辑并行执行，读到了尚未写完的文件（仍报 index.html 含徽章）；编辑完成后重跑即为上述 GREEN。

## 自审
- `git diff` 仅含上述 4 个文件；`.superpowers/sdd/.gitignore` 的既有改动未碰。
- 未改 `src/majiang/core/`；未执行任何改动 git 索引或 HEAD 的命令。
- 原型目录内已无 `seat-win-badge` 引用；`node --check app.js` 通过。

## 顾虑
无。仅说明：未做浏览器目视验收（本任务只有自动化结构断言）。
