# jielong-helper 接龙助手

[![Tests](https://github.com/xyntru/jielong-helper/actions/workflows/test.yml/badge.svg)](https://github.com/xyntru/jielong-helper/actions/workflows/test.yml)

把微信群里乱掉的接龙粘贴进来，自动**合并、去重、重新编号**，再一键复制回群里。

纯前端、无依赖、不联网：所有内容只在你的浏览器里处理，不上传、不保存。

## 能处理的情况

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
| 名字里写了"候补" | "候补小林"、"小林(候补)"、"Kevin [waitlist]" 会去掉标记、只留名字，并放进候补 |
| 中英文接龙 | 两种语言的关键词都认（`#接龙` / `#Group Note`、退出 / out、候补 / Waitlist…）；复制出去的文字跟随原消息的语言 |

页面本身也有中文 / English 两种界面，右上角切换，默认中文。

## 使用

1. 在群里长按接龙消息 → 复制
2. 打开页面 → 点"从剪贴板粘贴"，或长按输入框选择"粘贴"（多个版本就粘贴多次，会自动用 `---` 隔开）。
   微信内置浏览器等不允许网页读剪贴板的环境里，"从剪贴板粘贴"按钮会自动隐藏，改用长按粘贴
3. 点"合并整理"，检查黄色的"待确认"，按需勾选、修改、增删
4. 点"复制这条接龙"，回群里粘贴。结果末尾会附一行"接龙助手：网址"，方便群友也用上；再次粘贴时这一行会被自动忽略

## 文件

- `index.html` — 页面
- `app.js` — 页面交互
- `jielong.js` — 解析与合并逻辑（纯函数，页面和测试共用）
- `tests/jielong.test.js` — 单元测试

## 开发

```bash
npm test          # 等同于 node --test，需要 Node 18+，无第三方依赖
python3 -m http.server 8000   # 本地预览：打开 http://localhost:8000
```

> 测试数据请只用虚构的名字，不要把真实群成员的接龙提交进仓库。

## 发布新版本

```bash
npm run bump -- 0.5.0   # 一次改齐 package.json、jielong.js、app.js、index.html 里的版本号
npm test                # 包括版本号一致性检查
git add . && git commit -m "…（v0.5.0）" && git push
```

页面底部会显示当前版本。如果浏览器缓存了旧脚本（新页面配旧脚本），页面顶部会提示刷新。

## 部署

GitHub Pages：Settings → Pages → Source 选 *Deploy from a branch*，Branch 选 `main` / `(root)`。

## 参与贡献 / Contributing

欢迎帮忙！不会写代码也可以：遇到整理出错的接龙，[开个 issue](https://github.com/xyntru/jielong-helper/issues/new/choose) 贴上来（**先隐去姓名、电话、邮箱**）。改代码请看 [CONTRIBUTING.md](CONTRIBUTING.md)。

Help is welcome, coding or not. If a list comes out wrong, [open an issue](https://github.com/xyntru/jielong-helper/issues/new/choose) with the list (**remove names, phone numbers and emails first**). For code changes, see [CONTRIBUTING.md](CONTRIBUTING.md).

## License

MIT
