# UI 稿放置约定（本 PRD 目录）

## 命名

| 文件 | 含义 |
|------|------|
| `<页>-hifi.html` | 该页**整页**高保真，可截帧（主交付物） |
| `<页>-hifi-mobile.html` | 可选；移动断点另帧时使用 |
| `notes.md` | 可选；区块 ↔ 功能编号、P1 占位说明 |

页名与 `prd.md` 的 `pages` / 功能表一致，本仓常用：`lobby`、`table`。

## 硬规矩

1. **从已批 PRD 画终态**，禁止拓印 `web-ui-prototype` 现状当设计；真页只做差距对照。  
2. 须使用 `frontend-design`（棋牌布局可再跑 `majiang-ui-review`）；未安装则停下请人安装。  
3. 终态面上有、代码未接线的块：**保留在图上**，标 **P1 占位**，文案用固定词 **「未接入」**，并写上 PRD 功能编号（如 `F-03`）。  
4. 禁止把未接线画成已生效可调（例如可点的配置芯片、可拖的进度）。  
5. 状态句式遵守 `docs/product/minimal-design-system.md`（空 / 忙 / 错 / 未接入）。  

## 与历史 design-freeze

- 旧稿在 `docs/majiang/design-freeze/` 的，可链接对照，**不必搬迁**。  
- **本 PRD 新开的页**：默认只认本目录 `ui/*-hifi.html` 为人批对象。  

## 批准记录

人批后在父级 `human-verify-ledger.md`「页与 hifi」表填写批准日；聊天结论可记入 `../.memlog.md`。
