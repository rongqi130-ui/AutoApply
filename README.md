# AutoApply · AI 智能网申助手

面向企业官网在线简历的个人填写助手，优先支持 Windows Chrome / Edge。当前版本为 **v0.1.0-rc.5（飞书招聘适配测试候选）**，待官网复验；main 的已批准测试版仍为 RC4，合并前不宣称 RC5 已通过现场验收。

## 安装测试版

1. 登录 GitHub，进入本仓库 [Actions](https://github.com/rongqi130-ui/AutoApply/actions)，选择对应测试候选 PR 的 Extension verification 通过运行；[RC5 已验证安装包](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339/artifacts/18237364406)（artifact 有效期 30 天）；也可 [查看 PR #22](https://github.com/rongqi130-ui/AutoApply/pull/22)。
2. 下载 Artifacts 中的 AutoApply-0.1.0-rc.5，解压外层下载包，再解压内部 AutoApply-0.1.0-rc.5.zip。
3. Chrome 打开 `chrome://extensions/`，Edge 打开 `edge://extensions/`。
4. 启用开发者模式，选择加载已解压的扩展程序，选择直接包含 manifest.json 的目录。
5. 固定 AutoApply 图标；首次使用先在资料管理页录入或导入资料。

也可从 RC5 候选 PR 的分支下载源代码（main 仍是 RC4），解压后加载 extension 目录；无需等待或依赖临时 artifact。更新时先备份资料及投递记录，在原扩展目录替换文件后重新加载，不要先卸载。详见 [A8 安装和验收](docs/A8-release.md)。

## 主要功能
- 本地资料管理、教育经历、项目经历、技能及证书、求职意向，JSON 导入导出。
- 当前网页扫描、字段匹配、人工预览与选择；仅按用户指令填写，不覆盖已有内容。
- 同源 iframe、开放 Shadow DOM、重复经历保守匹配、附件和未匹配字段定位、分类统计；复杂控件仍需手动处理。
- 可选 AI 语义匹配，默认关闭；仅在确认后发送经审阅的字段标签，不默认发送简历内容。
- 字节跳动、阿里巴巴、京东公开招聘域名识别及通用别名；新增飞书招聘租户域名独立模式，识别实际观察到的 project[n].name/role/link/desc；字节跳动专用入口继续优先，其他官网及实际多项目仍待复验。
- 本地投递记录 CRUD、筛选、排序及 JSON 导入导出。

## 平台模式
自动根据当前 HTTPS 招聘域名选择模式，扫描结果显示适配器名称；用户无需手动切换。已有企业精确入口优先，其他符合单租户 `*.jobs.feishu.cn` 的入口使用飞书招聘模式，未知域名回退通用规则。

详见 [A6 兼容矩阵](docs/A6-compatibility.md)、[飞书模式设计与验收](docs/feishu-mode.md)及 [版本变更记录](CHANGELOG.md)。

## 隐私与限制
- 不自动提交网申，不绕过验证码、登录验证或反自动化限制；不编造简历经历。
- 不在 Git 中提交真实简历、个人数据、密钥、登录态。备份 JSON 是明文，请妥善保管。
- 资料和投递记录存储于浏览器本地，不是加密保险库。卸载扩展前请备份。
- AI 可选站点权限按用户配置请求；密钥仅保存在当前浏览器会话。字段标签可能含隐私，发送前务必核对。
- 附件由用户手动选择；不保证所有网站/动态控件可填写。

## 已知问题
- 字节跳动等官网仍有未命名、未匹配字段，项目经历部分字段及多条经历的分组匹配不完整。
- 复杂日期、下拉、自定义组件及附件可能需要人工处理；填写后用户必须核对，无自动提交。
- 欢迎通过 [字节跳动问题 #20](https://github.com/rongqi130-ui/AutoApply/issues/20) 或 [飞书招聘问题 #21](https://github.com/rongqi130-ui/AutoApply/issues/21) 反馈匿名字段结构或复现步骤，勿上传个人简历信息、账号凭据或未脱敏截图。

## 开发及验收
- A0–A7 已实现，A8 集成、打包并进入测试版；详情见 docs/。
- 自动化 CI：Node 单元、Chromium MV3 和打包校验；候选 ZIP 通过校验后由 Actions 提供。
- RC4 历史候选 CI 5/5 通过，用户确认实际使用总体可用；[RC5 CI 5/5](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339) 已通过（68 项 Node、30 项 Chromium、Windows/Linux 各 6 项打包测试，共 110 次执行），真实招聘表单仍需复验。完整跨网站、复杂项目经历及实际 AI 提供者仍需后续验收；不自动发布至浏览器商店。

本地打包（Python 3.10+，无第三方库）：`python tools/package_extension.py`。输出至 dist/，含 SHA256SUMS.txt。
