# A1 阶段测试记录

## 逻辑测试

执行方式：隔离 JavaScript 环境执行仓库 profile.test.mjs 的等价断言，注入 UTF-8 字节计数与 JSON 深复制兼容实现。存储使用模拟对象，非 Chrome 实际 storage。正式 Node.js 测试命令已提供，但当前工具环境无法启动 Node REPL（缺少可用 CODEX_CLI_PATH）。

结果：15/15 通过。

- [x] blank profile valid
- [x] round trip repeated groups
- [x] invalid JSON rejection
- [x] unsupported schema rejection
- [x] unknown keys rejection
- [x] type mismatch rejection
- [x] invalid date rejection
- [x] leap date accepted
- [x] reversed dates rejected
- [x] duplicate ID rejected
- [x] oversize JSON rejected
- [x] malformed email rejected
- [x] storage save and read
- [x] corrupt persisted data surfaced
- [x] oversize resulting profile rejected

静态检查：manifest.json 可解析；options.mjs 与 popup.js 的 JavaScript 语法检查通过（模块导入行移除后解析）。未进行 DOM 交互验证。

## 未验证

- [ ] Chrome/Edge 安装及实际 storage.local 刷新恢复。
- [ ] 导入导出实际文件交互、动态编辑、界面可用性。
- [ ] 正式 Node.js 测试命令原样执行。
- [ ] 并行打开设置页的冲突处理（当前单页工作方式）。

A1 源码已实现，需完成实际环境验收后关闭，不提前宣布全面通过。
