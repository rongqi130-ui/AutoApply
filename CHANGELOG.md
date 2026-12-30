# 版本变更记录

## v0.1.0-rc.5 — 测试候选（2026-12-30）
- 飞书招聘租户自动适配模式（已有精确平台入口优先）。
- 明确编号项目名称、角色、链接、描述与多条项目匹配，提供序号核对提示；冲突、越界、已填写名称、安全边界保守处理。
- [CI 5/5](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339)：110 次测试执行通过。[候选安装包](https://github.com/rongqi130-ui/AutoApply/actions/runs/52743077339/artifacts/18237364406)，真实官网复验待完成。
- [PR #22](https://github.com/rongqi130-ui/AutoApply/pull/22) / [Issue #21](https://github.com/rongqi130-ui/AutoApply/issues/21)，未合并 main；日期等复杂控件仍人工处理。

## v0.1.0-rc.4 — 首个可用测试版（2026-12-30）
- 用户确认整体可用，合并主分支 [PR #19](https://github.com/rongqi130-ui/AutoApply/pull/19)，非正式稳定版、非浏览器商店发布。
- 扩展字节跳动静态标签识别、未命名字段定位和分类统计；仍存在真实表单项目匹配及复杂控件问题。
- [候选 CI 5/5](https://github.com/rongqi130-ui/AutoApply/actions/runs/52586429284)，[Issue #20](https://github.com/rongqi130-ui/AutoApply/issues/20) 保持开放。

RC1–RC3 的历史修复与验收见 [A8 交付文档](docs/A8-release.md)。
