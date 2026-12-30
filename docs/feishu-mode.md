# RC5 · 飞书招聘专用模式（#21）

- HTTPS 单租户子域 *.jobs.feishu.cn 自动选择飞书招聘模式；已有精确平台入口优先（包括字节跳动）。不匹配 HTTP、非标准端口、伪装域名，不新增主机权限。
- 实际观察：深势科技的 project[0].name/role/link/desc 具备明确零基编号。RC5 在飞书模式使用确切 DOM ID 与标签核对，按零基序号匹配资料库并显示人工核对提示，不猜测未验证的字段。
- 必须有空白且合法的项目名称锚点；不同语义、重复 ID、越界、已填写项目名称及 iframe/Shadow DOM 中的项目组保守拒绝。已有内容不覆盖；动态新增项目由用户操作，不自动点击。日期范围复杂控件仍人工填写。
- 自动化测试为匿名结构，包括两条项目、各字段值、域名边界、冲突、变化后停止写入。真实 RC5 多项目与日期尚待现场复验，不代表全部使用飞书的企业表单兼容。
- 版本为候选，主分支 RC4 保持不变直到用户批准。

## 现场复验与结果
- 2026-12-30 RC4 Computer Use 已观察深势科技真实页面及已存在扫描结果：项目名称/角色/链接均因缺少明确分组编号标记待确认，描述未匹配；没有修改或提交简历。RC5 尚未在该真实页面复验。
- RC5 [交付 CI](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339) 5/5 通过：68 Node + 30 Chromium + 6 Ubuntu 打包 + 6 Windows 打包 = 110 次执行，通过的 ZIP [下载](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339/artifacts/18237364406)，SHA256 `ca3813bffc8fa67189b920d885ba05d8d7fb341a6f55d0f0efebe98d78b2a671`。
- [ ] 真实飞书模式自动识别；[ ] 用户核对单条及多条项目编号、内容、已有值保护；[ ] 日期控件后续取证；[ ] 其他租户兼容；[ ] 用户批准后合并。
- 关联 [Issue #21](https://github.com/rongqi130-ui/AutoApply/issues/21) / [Draft PR #22](https://github.com/rongqi130-ui/AutoApply/pull/22)；主分支 RC4 不变。
