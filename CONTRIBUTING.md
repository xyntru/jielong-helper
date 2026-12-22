# 参与贡献 / Contributing

谢谢你愿意帮忙！[English below](#english)

## 中文

### 不会写代码也能帮忙：报告整理出错的接龙

这个工具的大部分改进，都是从"某条接龙整理错了"开始的。如果你遇到：

- 有人被漏掉、重复，或者被错放进候补
- 编号、空位、候补区显示不对
- 页面在某个浏览器里用不了

请[开一个 issue](../../issues/new/choose)，选"接龙整理出错"，把那条接龙贴进去。

> **Issue 是公开的。** 贴之前请把真实姓名换成 A、B、C，删掉手机号、邮箱和转账信息。格式（编号、空格、候补写法、表情）保持原样就行。

### 改代码

1. Fork 本仓库，建一个分支
2. 改代码。核心规则都在 `jielong.js`（纯函数，没有界面代码）；页面交互在 `app.js`
3. 为改动加测试（`tests/jielong.test.js`）。修 bug 时，先用出错接龙的格式写一个会失败的测试，再修
4. 跑测试：`npm test`（Node 18 以上，没有第三方依赖）
5. 改了页面或脚本的话，升版本号：`npm run bump -- 0.6.0`（会一次改齐所有地方，否则测试会报错）
6. 本地预览：`python3 -m http.server 8000`，打开 http://localhost:8000
7. 提 pull request。GitHub 会自动跑测试；维护者审核后合并

**注意：** 合并到 `main` 就会自动发布到线上页面，所以每个改动都需要测试覆盖。

### 原则

- **宁可多留，不可误删**：拿不准的人标成"待确认"保留，交给组织者决定
- **不收集任何内容**：页面不上传、不保存接龙内容，不引入会发送数据的第三方脚本
- **测试数据只用虚构信息**：仓库是公开的
- **无障碍**：界面遵循 WCAG 2.2 AA（标签、对比度、键盘可用、状态不只靠颜色）

---

## English

### No coding needed: report a list that came out wrong

Most improvements started from a real sign-up list that the tool got wrong. If someone was dropped, duplicated or wrongly put on the waitlist, if numbering, empty slots or the waitlist looked wrong, or if the page didn't work in some browser, please [open an issue](../../issues/new/choose) using the "A list came out wrong" template and paste the list.

> **Issues are public.** Replace real names with A, B, C and remove phone numbers, emails and payment details first. Keep the formatting (numbering, spaces, waitlist heading, emoji) exactly as it was.

### Changing the code

1. Fork the repo and create a branch
2. Make your change. The parsing and merging rules live in `jielong.js` (pure functions, no UI); page behaviour is in `app.js`
3. Add tests in `tests/jielong.test.js`. For a bug, first write a failing test using the format of the list that broke, then fix it
4. Run `npm test` (Node 18+, no dependencies)
5. If you changed the page or scripts, bump the version: `npm run bump -- 0.6.0` (updates every place at once; the tests fail if they disagree)
6. Preview locally: `python3 -m http.server 8000`, then open http://localhost:8000
7. Open a pull request. GitHub runs the tests automatically, and the maintainer reviews and merges

**Note:** merging into `main` publishes straight to the live page, so every change needs tests.

### Principles

- **Keep rather than drop:** when unsure about someone, keep them marked "to confirm" and let the organizer decide
- **Collect nothing:** the page doesn't upload or store list content, and no third-party scripts that send data
- **Made-up test data only:** the repo is public
- **Accessible:** the UI follows WCAG 2.2 AA (labels, contrast, keyboard use, status not shown by colour alone)
