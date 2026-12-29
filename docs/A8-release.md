# A8 · v0.1.0-rc.1 交付与验收

## 发布候选
- A7 基线：89d9f9be1168e1366d84bb5f06a3f374e52d989a（88 项历史自动回归通过）。
- 采用独立 release/v0.1.0-candidate 分支，保留堆叠 PR；不提前合并或发布稳定版。
- Manifest version 0.1.0、version_name 0.1.0-rc.1；正式版版本命名留待验收。
- ZIP 根目录直接包含 manifest.json。固定文件白名单、顺序、时间戳、权限、LF 换行；拒绝额外文件、符号链接及 Manifest 权限/入口变化。不将 docs、tests、个人导出、环境文件打入安装包。
- 该白名单防止意外附带额外文件，不等同于内容级秘密扫描或全面安全审计。
- CI 在 Ubuntu/Windows 运行打包测试，并在 Ubuntu Chromium 中对解压的候选代码执行浏览器回归；通过后上传 ZIP 及 SHA-256 校验值。

## Windows 安装
1. 从通过的 A8 Actions 运行中下载候选 artifact，解压外层 ZIP，然后解压内部 AutoApply-0.1.0-rc.1.zip。
2. 可在 PowerShell 用 `Get-FileHash .\AutoApply-0.1.0-rc.1.zip -Algorithm SHA256` 核对 SHA256SUMS.txt。
3. Chrome: chrome://extensions/；Edge: edge://extensions/；开启开发者模式，加载已解压扩展，选择 manifest.json 所在文件夹。
4. 将工具栏 AutoApply 固定。首次用虚构资料测试；点击管理资料，保存、关闭后重开；检查 AI 默认关闭。
5. 在本机示例页面测试（源代码根目录运行 `python -m http.server 8765 --bind 127.0.0.1`，浏览器打开 http://127.0.0.1:8765/fixtures/resume-demo.html）。须从源码仓库启动该本地示例，安装包不包含 fixtures。
6. 扫描并匹配、核对且勾选字段，填写后核验；已有内容不覆盖、附件手动选择、没有自动提交。打开投递记录，保存和导出一条虚构记录。
7. 用户自行登录官方招聘站点后，先只扫描与核对。真实填入由用户明确选择；不得提交测试资料。用匿名字段结构记录不兼容项。
8. 可选 AI：仅在用户明确配置并同意时测试，确认请求目标、字段内容、权限与清除密钥。不要将密钥或真实资料放入 GitHub。

## 最终验收门禁
| 项目 | 要求 |
|---|---|
| 单元、浏览器、打包 | 以本次 A8 CI 实际运行结果为准 |
| Windows Chrome、Edge 实际工具栏操作 | 待用户实际设备验证 |
| 字节、阿里、京东真实登录态 | 待授权真实站点验收，不将匿名模拟等同于真实兼容 |
| 实际 AI 请求 | 可选；仅用户授权后验证 |
| 稳定版发布 | 以上阻塞项处理并获批准后；候选 artifact 不等于稳定版 |

## 卸载与备份
先导出个人资料、投递记录；JSON 明文存放在用户控制的位置，勿提交 Git。删除扩展可能清除本地存储。重新安装时资料需自行导入；不同解压路径可能产生不同扩展 ID。
