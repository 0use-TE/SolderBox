# SolderBox

本地优先的个人焊接装备与电子元器件库存管理工具。  
基于 **Tauri v2 + React 19 + Fluent 2 + Three.js** 构建，数据完全保存在本地。

- **在线体验 / PWA**：[0use.net/SolderBox](https://0use.net/SolderBox/)（浏览器 `localStorage` 存储，支持安装为离线应用）
- **桌面端下载**：[GitHub Releases](https://github.com/0use-TE/SolderBox/releases/latest)

## 功能概览

- **焊接装备（3D 互动工作台）**
  - 内置 12 件常见焊接台装备/工具清单，一键切换「有 / 无」与编辑备注。
  - 纯 Three.js PBR 交互式 3D 模型（拖拽旋转、滚轮缩放），包含恒温加热台、电烙铁、ESD 直/弯尖镊子、低温锡膏、BGA 助焊膏、焊锡丝、数字万用表、铜丝清洁球、吸锡带、逻辑分析仪、耐高温硅胶垫、热风枪。
- **已购元件库存**
  - 滚动库存时，搜索框、分类筛选和表头保持可见。切换分类或修改搜索条件后，列表回到首行。
  - 分类筛选、关键词搜索、数量增减、料盒位置编辑、耐压/安全警示标签（如 `限 ≤12V` / `禁接 24V`）。
  - 支持 **淘宝订单文本粘贴导入** 与 JSON 导出/导入备份。
- **设置与本机 CLI**
  - 在「设置 → 常规」选择主题、导入导出备份、查看版本和检查更新。
  - 在「设置 → AI 与 CLI」复制提示词，交给能执行本机命令的 AI 查询元件、调整库存、导入订单或更新装备。
  - 预览整批变更后再提交。写入前自动备份，桌面版运行中可同步。
- **常用元件选型指南**
  - 速查常用电容、电阻、二极管/TVS、电感与保险丝的选型依据和适用场景。
- **Fluent 2 原生风格**
  - 默认跟随系统自动切换浅色 / 深色主题，桌面端支持基于 GitHub Releases 的应用内自动更新。

## 下载与版本说明

| 版本 | 文件名 | 自动更新 | 说明 |
| --- | --- | --- | --- |
| **安装版**（推荐） | `SolderBox_*_x64-setup.exe` | 支持 | NSIS 安装包，检测到新版本可应用内一键更新重启 |
| **便携版** | `SolderBox_*_x64_portable.zip` | 不支持 | 解压后将两个 exe 放在同一目录 |
| **单文件版** | `SolderBox_*_x64_portable.exe` | 不支持 | 仅含桌面程序，AI 读写请用上面两个版本 |

> 桌面端默认数据位置：`%APPDATA%\com.ouse.solderbox\solderbox-data.json`

## 让 AI 管理库存

1. 退出旧版，启动新版桌面程序。打开「设置 → AI 与 CLI」并确认出现「已找到 CLI」。
2. 选择「查询与写入」或「仅查询」，点击「复制提示词」。提示词包含程序的绝对路径，移动程序后请重新复制。
3. 粘贴给有本机终端权限的 AI，再提出任务。例如「查找 0603、50V、22pF 的电容，告诉我格位和余量」或「按这段订单入库，按订单号和规格查重」。

提示词不包含库存明细。「仅查询」只改变给 AI 的指令，不会限制系统权限。请只给可信的工具授予终端访问权限。普通网页聊天无法通过这段提示词访问本机。网页版和 PWA 使用独立的浏览器存储。CLI 不启动网络服务，也不要求配置 PATH。

### 直接使用命令行

在两个 exe 所在目录打开 PowerShell。默认查已购元件，`--all` 包括购物车和心愿单。搜索可组合多个关键词，支持 `uF`、`µF` 和 `μF`。

```powershell
$cli = (Resolve-Path .\solderbox-cli.exe).Path
& $cli help
& $cli list --query '0603 10k'
& $cli list --all --query '订单号或型号'
& $cli gear --query '镊子'
& $cli schema
```

成功时标准输出为 UTF-8 JSON，`ok` 为 true。失败时退出码非零，标准错误包含 `ok: false` 和 `error`。Windows PowerShell 5.1 解析中文输出前可在当前终端执行 `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)`。

### 预览与提交

`schema` 列出字段、枚举和示例。批次通过 UTF-8 JSON 文件或 `--file -` 的标准输入传递。下面以扣减两只元件并更新格位为例。在 `changes.json` 中用查到的真实 ID 替换 `PART_ID`。

```json
{
  "operations": [
    { "op": "adjust", "id": "PART_ID", "delta": -2 },
    { "op": "update", "id": "PART_ID", "fields": { "binLocation": "C-04" } }
  ]
}
```

```powershell
& $cli get 'PART_ID'
$preview = & $cli preview --file .\changes.json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or !$preview.ok) { throw '预览失败，请检查错误信息' }
$preview.changes | ConvertTo-Json -Depth 10
```

核对每项的 `before` 和 `after`，确定需要提交后在同一终端运行以下命令。

```powershell
& $cli apply --file .\changes.json --revision $preview.revision
& $cli get 'PART_ID'
```

- 新增元件用 `add`，装备使用 `gear-add` 和 `gear-update`。新增记录的 ID 必须唯一，采购建议用「订单号 + 商品序号」。订单号保存为字符串，数量按实物件数填写，`priceTotal` 记录该行总价。CLI 不支持删除或整库覆盖。
- 任何一条验证失败都取消整批。库存或批次在预览后变化会返回 `CONFLICT`。先查询现状，再决定是否重做预览。请勿直接重复扣减。
- 提交成功后 `backup` 指向库存目录下 `backups` 中写入前的完整 JSON。可用桌面版「设置 → 常规 → 导入备份」恢复，恢复会替换当前整库。备份不会自动过期。
- 新桌面程序和 CLI 共用文件锁、版本校验与原子替换。界面可见时约每两秒读取一次变化。若本地编辑与外部更新冲突，可导出尚未保存的编辑，再载入最新库存。旧版没有冲突保护，请避免新旧版同时使用。

## 本地开发

```bash
npm install
npm run dev        # 浏览器开发模式
npm run tauri dev  # 桌面端开发模式
cargo test --manifest-path src-tauri/Cargo.toml --workspace  # 在临时数据上测试
```

可设置环境变量 `SOLDERBOX_DATA_DIR` 为独立测试目录的绝对路径。桌面程序和 CLI 都需使用同一个值。首次启动由桌面程序初始化库存。CLI 找不到数据时不会创建样例库存。

## 构建与自动发布

```bash
npm run build        # 构建前端静态资源 (dist/)
npm run tauri build  # 构建桌面端安装包
```

发布新版本：

1. 同步修改 `package.json`、`src-tauri/Cargo.toml` 与 `src-tauri/tauri.conf.json` 中的版本，并更新锁文件
2. 提交并推送版本标签：
   ```bash
   git tag v0.2.2
   git push origin main v0.2.2
   ```
3. GitHub Actions 会自动签名打包安装版、生成 `latest.json`，同时上传含两个程序的便携版 ZIP 和单文件桌面版。
