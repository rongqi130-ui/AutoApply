# A2 · 当前网页表单识别

## 实现范围
- 仅在用户点击扩展中的识别按钮后，利用 activeTab 和 scripting 临时授权，扫描当前 HTTP(S) 顶层文档。
- 识别原生 input（常见填写类型）、select、textarea。提取 label/aria-label/aria-labelledby/placeholder/name/id、fieldset legend、控件类型、必填和已有内容状态。
- 不返回当前字段实际值，不读取密码、验证码、敏感身份/支付字段，不扫描隐藏、禁用、只读字段。
- 扫描结果最多 250 项，最多检查 3000 个候选，截断时提示。
- 不进行填写、提交、外部网络请求；展示使用 textContent。
- 动态表单通过重新扫描更新。scanId 仅标识本次结果，不是跨页面稳定定位器。

## 已知限制
- 暂不遍历 iframe、Shadow DOM、contenteditable、非原生自定义控件；后续 A5/A6 适配。
- 可见性基于 DOM/CSS 与布局，有复杂裁剪、遮挡等边缘情况。
- 敏感字段排除基于类型、标签、标识符与 autocomplete 的保守规则，不能保证覆盖所有网站；A3 仍须用户逐项确认。
- A2 本身不存储或上传扫描结果。

## 验收
- 浏览器真实 DOM 样例：字段标签及类型、状态、隐私排除、动态扫描、结果上限与无提交。
- A1 资料编辑回归。
- 真实招聘官网的 activeTab 点击注入与显示验证待本机安装后执行。

## 后续状态 · RC5
- 上文「暂不遍历 iframe、Shadow DOM」是 A2 历史范围：A5 已支持可访问的同源 iframe 与开放 Shadow DOM，复杂控件仍保守处理。详见 [A5](A5-dynamic.md)。
- RC5 未改变扫描器代码、权限及返回值隐私边界。扫描器既有 `domId`、label、ariaLabel、name、group、hasValue 及 frameDepth/shadowDepth 描述供飞书匹配引擎使用；明确项目编号的专用匹配发生在 matcher，不在扫描时写入，也不额外读取控件真实值。
- 在真实深势科技招聘页的可访问性结构中观察到 `project[0].name/role/link/desc`；日期范围未取证，不宣称能够扫描或填写所有自定义日期。详见 [飞书模式](feishu-mode.md)。
