# jielong-helper 接龙助手

[![Tests](https://github.com/xyntru/jielong-helper/actions/workflows/test.yml/badge.svg)](https://github.com/xyntru/jielong-helper/actions/workflows/test.yml)

[English below](#english)

## 中文

把微信群里乱掉的接龙粘贴进来，自动**合并、去重、重新编号**，再一键复制回群里。

纯前端、无依赖、不联网：所有内容只在你的浏览器里处理，不上传、不保存。

### 能处理的情况

| 问题 | 处理方式 |
|---|---|
| 格式乱（全角数字、`1、` `1．` `①`、多项挤在一行） | 统一清洗后重新拆分 |
| 编号后用空格代替点（`2 小红`） | 接着名单编号时算名单项；说明里的 "3 号场" 之类不受影响 |
| 编号跳跃、重号 | 原编号只用来排序，输出时从 1 连续编号 |
| 名字被覆盖丢失 | 多个版本取并集，最新版本里没有的人标为**待确认**，默认保留 |
| 有人退出 | 备注或单独一行写了"退出 / 取消 / 不来 / 请假"的，默认移除 |
| 名字带表情（`阿明[Rose]`、`阿明🌹`） | 表情不算名字、放进备注保留，所以和"阿明"是同一个人。微信自带表情复制出来是 `[Rose]` / `[玫瑰]` 这样的代码，贴回微信会变回表情 |
| 同名重复 | 忽略大小写和备注差异去重。英文名后面的大写词、单字母缩写、常见中文姓氏拼音都算名字（`Tom Lee`、`jason z`、`kevin wu`），所以 `Jason` 和 `jason z` 是两个人 |
| 一个群里同时有几个接龙 | 按标题相似度分组，各自合并、各自输出 |
| 底部有候补名单 | 识别"候补 / 替补 / Waitlist / Reserves / Standby"分区，候补单独编号；句子形式的标题（"以下进入waiting list"、"候补名单如下"）也认，并原样保留 |
| 名单下隔一行文字又从 1 编号 | 第二段当候补，不会按编号插进主名单 |
| 空着的编号 `6.`（或不带点的 `6`） | 表示一共 6 个名额（说明里没写"限 N 人"时以它为准）；输出时保留空位，大家能看到还剩几个 |
| 空的候补区 | 原消息里有"候补："（哪怕下面没人或只有空位），输出时照样保留 |
| 用 `---` 隔开的候补 | `---` 下面没有标题、直接是编号名单的，算作上面那场活动的候补（名字大多和上面重复的除外，那是同一名单的另一个版本） |
| 满员后的递补 | 从说明里读出人数上限（"限 12 人"、"Max 12"、"12 players max"），也可手动填写；有人退出时候补按顺序递补，满员后新加的人排到候补末尾 |
| 帮朋友报名 `+1` | "小红+1" 是小红帮不在群里的朋友报的名，算一个独立的人、占一个名额，不会和"小红"去重；每行都算一个人 |
| 名字里写了"候补" | "候补小林"、"小林(候补)"、"Kevin [waitlist]" 会去掉标记、只留名字，并放进候补。有人数上限时按报名顺序排：名额内的仍进主名单，后面没写标记的人才是候补 |
| 中英文接龙 | 两种语言的关键词都认（`#接龙` / `#Group Note`、退出 / out、候补 / Waitlist…）；复制出去的文字跟随原消息的语言 |

页面本身也有中文 / English 两种界面，右上角切换，默认中文。

### 使用

1. 在群里长按接龙消息 → 复制
2. 打开页面 → 点"从剪贴板粘贴"，或长按输入框选择"粘贴"（多个版本就粘贴多次，会自动用 `---` 隔开）。
   微信内置浏览器等不允许网页读剪贴板的环境里，"从剪贴板粘贴"按钮会自动隐藏，改用长按粘贴
3. 点"合并整理"，检查黄色的"待确认"，按需勾选、修改、增删
4. 点"复制这条接龙"，回群里粘贴。结果末尾会附一行"接龙助手：网址"，方便群友也用上；再次粘贴时这一行会被自动忽略

### 文件

- `index.html` — 页面
- `app.js` — 页面交互
- `jielong.js` — 解析与合并逻辑（纯函数，页面和测试共用）
- `tests/jielong.test.js` — 单元测试

### 开发

```bash
npm test          # 等同于 node --test，需要 Node 18+，无第三方依赖
python3 -m http.server 8000   # 本地预览：打开 http://localhost:8000
```

> 测试数据请只用虚构的名字，不要把真实群成员的接龙提交进仓库。

### 发布新版本

```bash
npm run bump -- 0.5.0   # 一次改齐 package.json、jielong.js、app.js、index.html 里的版本号
npm test                # 包括版本号一致性检查
git add . && git commit -m "…（v0.5.0）" && git push
```

页面底部会显示当前版本。如果浏览器缓存了旧脚本（新页面配旧脚本），页面顶部会提示刷新。

### 部署

GitHub Pages：Settings → Pages → Source 选 *Deploy from a branch*，Branch 选 `main` / `(root)`。

### 参与贡献

欢迎帮忙！不会写代码也可以：遇到整理出错的接龙，[开个 issue](https://github.com/xyntru/jielong-helper/issues/new/choose) 贴上来（**先隐去姓名、电话、邮箱**）。改代码请看 [CONTRIBUTING.md](CONTRIBUTING.md)。

---

## English

A 接龙 (jiēlóng) is a WeChat group sign-up list: each person copies the message, adds their name, and sends it again. When several people do this at once, names get overwritten and numbering breaks. Paste the messy list in here and it is **merged, de-duplicated and renumbered**, ready to copy back to the group.

Front-end only, no dependencies, no network calls: everything is processed in your browser. Nothing is uploaded or saved.

### What it handles

| Problem | What happens |
|---|---|
| Messy formatting (full-width digits, `1、` `1．` `①`, several entries on one line) | Cleaned up and split into separate entries |
| A space instead of a dot after the number (`2 小红`) | Counted as an entry when it continues the list's numbering; text such as "3 号场" (court 3) in the description is left alone |
| Skipped or repeated numbers | The original numbers are used only for ordering; the output is numbered from 1 |
| Names lost when someone overwrote the list | All versions are combined; anyone missing from the latest version is marked **to confirm** and kept by default |
| Someone dropped out | Removed by default when their note, or a separate line, says so ("退出 / 取消 / 不来 / 请假", or "out", "cancel", "dropped") |
| Emoji in a name (`阿明[Rose]`, `阿明🌹`) | Emoji are not part of the name and are kept as a note, so this is the same person as "阿明". WeChat's own stickers copy out as codes such as `[Rose]` / `[玫瑰]` and turn back into stickers when pasted into WeChat |
| The same name twice | De-duplicated ignoring case and differences in notes. A capitalized word, a single-letter initial or a common Chinese surname in pinyin after an English name is part of the name (`Tom Lee`, `jason z`, `kevin wu`), so `Jason` and `jason z` are two people |
| Several sign-up lists in one group | Grouped by how similar the titles are; each list is merged and output separately |
| A waitlist at the bottom | Sections headed "候补 / 替补 / Waitlist / Reserves / Standby" are recognized and numbered separately. Sentence-style headings ("以下进入waiting list", "候补名单如下") are recognized too and kept as written |
| A line of text under the list, then numbering restarts from 1 | The second block is treated as the waitlist, not slotted into the main list by number |
| An empty number `6.` (or `6` without the dot) | Means there are 6 spots in total (used when the description doesn't state a limit). Empty slots are kept in the output so people can see how many are left |
| An empty waitlist section | If the original message has "候补：" (even with nobody, or only empty slots, under it), it is kept in the output |
| A waitlist separated by `---` | A numbered list under `---` with no title is the waitlist for the event above it (unless most names repeat the list above, which makes it another version of the same list) |
| Filling spots from the waitlist | The limit is read from the description ("限 12 人", "Max 12", "12 players max") or entered by hand. When someone drops out, the waitlist moves up in order; once full, new sign-ups go to the end of the waitlist |
| Signing up a friend with `+1` | "小红+1" is a friend 小红 signed up who isn't in the group. It counts as a separate person taking one spot and is not merged with "小红". Every line counts as one person |
| "Waitlist" written in the name | "候补小林", "小林(候补)" and "Kevin [waitlist]" lose the tag, keep the name, and go on the waitlist. With a limit, sign-up order decides: a tagged person inside the limit stays on the main list, and later sign-ups without the tag are the ones waitlisted |
| Chinese and English lists | Keywords in both languages are recognized (`#接龙` / `#Group Note`, 退出 / out, 候补 / Waitlist…). The copied text follows the language of the original message |

The page itself has a 中文 / English interface. Switch at the top right; Chinese is the default.

### How to use

1. In the group, long-press the sign-up message → Copy
2. Open the page → tap "Paste from clipboard", or long-press the input box and choose "Paste" (for several versions, paste several times; they are separated with `---` automatically).
   Where web pages aren't allowed to read the clipboard, such as WeChat's in-app browser, the "Paste from clipboard" button is hidden; long-press to paste instead
3. Tap "Merge & tidy", check the yellow "to confirm" rows, then tick, edit, add or remove entries as needed
4. Tap "Copy this list" and paste it back into the group. The result ends with a line "Sign-up List Helper: URL" so others in the group can use it too; that line is ignored when the result is pasted in again

### Files

- `index.html` — the page
- `app.js` — page behaviour
- `jielong.js` — parsing and merging rules (pure functions, shared by the page and the tests)
- `tests/jielong.test.js` — unit tests

### Development

```bash
npm test          # same as node --test; needs Node 18+, no dependencies
python3 -m http.server 8000   # local preview: open http://localhost:8000
```

> Use made-up names only in test data. Don't commit real group members' lists to the repo.

### Releasing a new version

```bash
npm run bump -- 0.5.0   # updates the version in package.json, jielong.js, app.js and index.html at once
npm test                # includes the version consistency check
git add . && git commit -m "… (v0.5.0)" && git push
```

The current version is shown at the bottom of the page. If the browser has cached old scripts (new page with old scripts), a notice at the top of the page asks you to refresh.

### Deployment

GitHub Pages: Settings → Pages → set Source to *Deploy from a branch*, and Branch to `main` / `(root)`.

### Contributing

Help is welcome, coding or not. If a list comes out wrong, [open an issue](https://github.com/xyntru/jielong-helper/issues/new/choose) with the list (**remove names, phone numbers and emails first**). For code changes, see [CONTRIBUTING.md](CONTRIBUTING.md).

---

## License

MIT
