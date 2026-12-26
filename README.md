# TestFlow 本机 AI 测试工作台

在 Windows 上双击 [start.bat](./start.bat) 即可打开 [本机工作台](http://127.0.0.1:3344)。需要 Node.js 24 或更新版本。当前工作区已经安装依赖，复制源码到其他电脑后首次启动会执行 npm ci。保持服务窗口运行，按 Ctrl+C 可停止。启动脚本检测到现有服务时会直接打开浏览器。换端口可在 PowerShell 设置 `$env:PORT=3345` 后执行 `.\start.bat`。

## 先试一次

1. 选择「示例项目」，点首页「支付故障排查」，再点「开始分析」。检查 Bug、日志、SQL、回归四个步骤的依据和待补充项。SQL 只做静态检查，不连接数据库。日志来自输入，不会访问线上环境。
2. 在回归清单展开步骤，点击「未执行」记录状态和备注。点「生成报告」，补齐真实缺陷统计，确认总数和建议。用例由人执行，平台负责记录和统计。
3. 在「人工复核」提交前检查风险、原因和引用，必要时先修改草稿。有执行记录后锁定用例内容。复核后仍可更新执行状态。支持导出 Excel、Markdown 和浏览器打印为 PDF。
4. 用左上角切换到「我的项目」或新建项目。项目之间隔离任务与知识。示例数据仅用于演示。知识库支持历史用例、历史缺陷、需求文档、日志规范、表结构。点击「新增知识」导入或粘贴，确认后发布。草稿不参与检索。修改内容会产生新版本，已生成的任务保留引用快照。

相同项目中，输入、生成方式、知识开关、技能版本和知识引用都相同的任务会在生成期间合并；生成完成后两分钟内重复提交会打开已有任务。任务详情里的「重新生成」会明确创建新任务。失败的生成不会留下任务记录。

未来生成的用例和回归清单会按规范化标题去重并保留首次出现的用例；去重结果会提示人工复核。若去重后达不到最低数量，生成会明确失败。既有历史任务不会被修改。

## 网页读取与受控执行

1. 在「网页测试」中填写你有权测试的 QA 站 HTTPS 地址并确认。地址按项目保存在本机数据库，不写入源码。点击「打开浏览器并登录」会启动独立 Chrome；请在该窗口手动登录，TestFlow 不读取或保存密码。浏览器资料和登录会话保存在 `data/web-test-profile`，应与其他本机凭据一样妥善保护。
2. 读取页面只返回可见文字和控件名称，不读取密码框或表单当前值。生成网页步骤前会再次询问；确认后，测试目标和脱敏后的页面文字会发送到当前选定的 ChatGPT/API 模型。请勿在测试目标里写账号、密码、验证码或令牌。
3. 模型只能提出有限的点击、填写、选择、勾选和页面断言步骤。服务端校验每个控件都来自当前页面，不运行模型生成的脚本，也不允许主页面导航离开已配置域名。页面变化后需重新读取并生成计划。
4. 开始执行前会确认一次；提交、删除、保存、支付等识别为关键的操作会暂停，并在执行该步前再次单独确认。失败、取消和完成状态会记入本机项目记录，不保存页面快照或输入框值。只在可恢复数据的 QA 环境使用；关键操作识别无法替代人工判断。

## 成本与模型

默认本地规则使用关键词、数值边界和预置场景，模型调用次数为零。登录验证码、支付和订单有专项规则，其他需求会给出通用候选项，请按业务确认。Word、Excel、日志等附件在本机提取为文本，最大 6 MB，文本上限 40000 字。Excel 以表格文字导入，不还原原工作簿格式。

直接[以 ChatGPT 模式打开](http://127.0.0.1:3344/#chatgpt)，或在右下角「生成方式」选择 ChatGPT (Codex)。浏览器记住该选择，随时可切回本地规则。提交前会显示确认框，确认后才发送。模型设置可刷新当前登录状态，不会触发生成。请使用本机当前用户在 Codex 中登录 ChatGPT。无需提供 API Key，平台不读取或保存登录令牌。通过 [Codex CLI](https://developers.openai.com/codex/noninteractive/) 的临时只读会话生成，使用当前 ChatGPT 账号的 Codex 用量。失败时不会自动改用其他接口。详见 [Codex 登录说明](https://developers.openai.com/codex/auth/)。

「复制给 Codex」只整理提示词并放入剪贴板。另有独立的 API 选项，可在「模型设置」保存兼容 Chat Completions 的基础地址、模型名和必要的密钥。接口测试和模型生成可能产生费用。仅默认 OpenAI 地址可以使用 OPENAI_API_KEY 环境变量。修改地址会清除旧地址的密钥关联。自定义接口仅支持 HTTPS 或本机 HTTP。

一次联动最多调用一次模型。主任务使用当前技能和最多两段各 450 字的知识，辅助步骤使用本地规则。日志作为主任务时，超过 6000 字将截取首尾及错误附近片段。其他输入可能原文发送，复杂材料请预先精简。保留原始输入并在任务内区分生成方式。模型失败或字段不完整时不自动重试。常见密钥及手机号遮盖无法覆盖所有敏感信息，请先自行脱敏。

Prompt 测试已提供响应时只在本机核对断言，不调用模型。每行写一条断言，如「字段 result.status」「包含 success」「排除 失败」「等于 OK」。缺少响应时需主动切换模型。断言通过后仍需复核语义。

## 技能与维护

- 七个独立技能位于 [skills](./skills)。在「技能中心」编辑触发词和模型指令，可导入正文、导出 SKILL.md。触发词变更影响所有项目，指令用于模型与复制提示词。本地算法在 core/local.mjs。发布验证检查路由、输出和关键证据规则，无法代替模型效果评估。
- 模型配置和任务由本机 SQLite 保存。Windows 自填密钥通过 DPAPI 加密，原始输入和业务资料以明文保存在本机。仅供可信的本机单用户使用。停止服务后备份整个 data 目录。跨电脑恢复后需重新配置密钥。
- 源码在 src、core 和 server.mjs。修改前端后执行 `npm run build`。执行 `npm test` 运行离线测试，`npm run e2e` 在独立临时数据库和 Chrome 中执行浏览器测试。模拟模型测试不消耗 API 额度。
- 下载的设计仓库在工作区 [apple-design-skill](../apple-design-skill)，当前工作区的 Codex 技能安装在 [.agents/skills/apple-design](../.agents/skills/apple-design)。可用 `node ../apple-design-skill/scripts/contrast.mjs public/style.css` 检查两套配色。Web 端采用系统字体、Lucide 图标、按宽度切换的导航、系统深浅外观和减少动态效果支持。参照仓库中 layout.md、accessibility.md、dark-mode.md 和 buttons.md。

## 设计参考

这是独立实现的本地工作台。七类任务、五类知识和复核流程参考[微信原文](https://mp.weixin.qq.com/s/b_LzhxCKDoeceZ2MqZOtxw)及其 [TestPilot 项目](https://github.com/summerliu90/lemon-TestPilot)。技能文件参考 [Agent Skills 规范](https://agentskills.io/specification)、[Anthropic 的工程实践](https://www.anthropic.com/engineering/equipping-agents-for-the-real-world-with-agent-skills)和 [QA Skills](https://github.com/joe-qai/qa-skills)。界面检查采用 [Apple Design Skill](https://github.com/dickwu/apple-design-skill) 与 [Apple HIG](https://developer.apple.com/design/human-interface-guidelines)。

## 日志查询

左侧「日志查询」可粘贴、导入日志或选择环境加载标签值。选择服务，输入至少两个字符的 UID、订单号、Trace ID 或关键词，按区分大小写的子串匹配。首个 Loki 数据源最多返回最近 100 条，预览保留末尾 40000 字。切换环境或标签会清空预览。

Windows 服务端使用 ~/.codex/mcp/ 下 grafana-wl 和 grafana-wl-us-prod 的 start.ps1 只读连接。查询不会自动创建任务。自动遮盖仅覆盖部分敏感内容，导入和粘贴保留原文。提交任务会保存输入，分析前请检查脱敏及外发权限。
