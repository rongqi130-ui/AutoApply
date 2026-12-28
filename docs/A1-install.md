# A1 · 安装与资料库验证

当前版本尚未具备自动填写能力。仅包含本地个人资料维护与 JSON 导入导出。

## 安装
1. 获取 feature/a1-profile 分支代码。
2. 打开 Chrome 的 chrome://extensions/ 或 Edge 的 edge://extensions/。
3. 启用开发者模式，选择“加载已解压的扩展程序”，选择 extension 目录。
4. 点击 AutoApply 图标，再点击管理个人资料。

## 验证
- 新建基本信息、两个教育/项目记录，保存并关闭重开，验证恢复。
- 导出 JSON，用有效文件重新导入，确认不会自动保存，手动保存后恢复。
- 尝试损坏 JSON 或 schemaVersion 非 1 的资料，确认已有内容不受影响。
- 核对扩展仅请求 storage 权限，没有外部网络接口。
- 使用虚构信息测试，不将真实简历导出文件提交到仓库。

自动化：在 Node.js 20+ 环境执行 `node --test tests/profile.test.mjs`。
