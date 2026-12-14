# UI 稿放置约定（本 PRD：大厅基线）

## 命名

| 文件 | 含义 |
|------|------|
| `lobby-hifi.html` | 大厅**整页**高保真（本 PRD 唯一必批页） |
| `lobby-hifi-mobile.html` | 可选；移动断点另帧 |
| `notes.md` | 可选；区块 ↔ F-01～F-06、P1 占位说明 |

## 硬规矩

1. **从已批 PRD 画终态**，禁止拓印 `web-ui-prototype` 现状当设计；真页只做差距对照。  
2. 须使用 `frontend-design`（棋牌布局可再跑 `majiang-ui-review`）；未安装则停下请人安装。  
3. P1（如 F-06 好友房）：面保留，标 **P1 占位** +「未接入」+ 功能编号。  
4. 配置芯片（F-04）只读，禁止画成可调。  
5. 状态句式遵守 `docs/product/minimal-design-system.md`。  

## 与历史 design-freeze

- 对照：`docs/majiang/design-freeze/stage-a-lobby-commercial/`  
- **人批对象**仍是本目录 `lobby-hifi.html`，旧稿不自动算已批。  

## 批准记录

人批后在父级 `human-verify-ledger.md`「页与 hifi」表填写批准日；聊天结论记入 `../.memlog.md`。
