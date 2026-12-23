# SolderBox

本地优先的个人焊接装备与电子元器件库存管理工具。  
基于 **Tauri v2 + React 19 + Fluent 2 + Three.js** 构建，数据完全保存在本地。

- **在线体验**：[0use-te.github.io/SolderBox](https://0use-te.github.io/SolderBox/)（浏览器 `localStorage` 存储，无需安装）
- **桌面端下载**：[GitHub Releases](https://github.com/0use-TE/SolderBox/releases/latest)

## 功能概览

- **焊接装备（3D 互动工作台）**
  - 内置 12 件常见焊接台装备/工具清单，一键切换「有 / 无」与编辑备注。
  - 纯 Three.js PBR 交互式 3D 模型（拖拽旋转、滚轮缩放），包含恒温加热台、电烙铁、ESD 直/弯尖镊子、低温锡膏、BGA 助焊膏、焊锡丝、数字万用表、铜丝清洁球、吸锡带、逻辑分析仪、耐高温硅胶垫、热风枪。
- **已购元件库存**
  - 分类筛选、关键词搜索、数量增减、料盒位置编辑、耐压/安全警示标签（如 `限 ≤12V` / `禁接 24V`）。
  - 支持 **淘宝订单文本粘贴导入** 与 JSON 导出/导入备份。
- **常用元件选型指南**
  - 速查常用电容、电阻、二极管/TVS、电感与保险丝的选型依据和适用场景。
- **Fluent 2 原生风格**
  - 默认跟随系统自动切换浅色 / 深色主题，桌面端支持基于 GitHub Releases 的应用内自动更新。

## 下载与版本说明

| 版本 | 文件名 | 自动更新 | 说明 |
| --- | --- | --- | --- |
| **安装版**（推荐） | `SolderBox_*_x64-setup.exe` | 支持 | NSIS 安装包，检测到新版本可应用内一键更新重启 |
| **便携版** | `SolderBox_*_x64_portable.exe` | 不支持 | 单文件免安装，升级需手动下载替换 |

> 桌面端默认数据位置：`%APPDATA%\com.ouse.solderbox\solderbox-data.json`

## 本地开发

```bash
npm install
npm run dev        # 浏览器开发模式
npm run tauri dev  # 桌面端开发模式
```

## 构建与自动发布

```bash
npm run build        # 构建前端静态资源 (dist/)
npm run tauri build  # 构建桌面端安装包
```

发布新版本：

1. 同步修改 `package.json` 与 `src-tauri/tauri.conf.json` 中的 `version`
2. 提交并推送版本标签：
   ```bash
   git tag v0.1.1
   git push origin main v0.1.1
   ```
3. GitHub Actions 会自动签名打包安装版、生成 `latest.json` 并附带上传便携版 `.exe` 到 Releases。
