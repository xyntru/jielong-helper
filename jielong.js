/*
 * jielong.js — 接龙解析与合并的核心逻辑
 *
 * 设计原则：
 * - 纯函数、无 DOM 依赖：页面（app.js）和 Node 单元测试共用同一份代码，
 *   保证"测过的就是上线的"。
 * - 以内容为准，不信原格式：原编号只用来切分和排序，输出时一律重新编号，
 *   这样微信接龙的跳号、重号、格式错乱都不会传到结果里。
 * - 宁可多留不可误删：新版本里"消失"的人默认保留并标为"待确认"，
 *   只有出现明确退出信号（退出/取消/请假…）才默认移除，最终由组织者确认。
 *
 * UMD 包装：浏览器里挂到 window.Jielong，Node 里用 module.exports。
 */
(function (root, factory) {
  'use strict';
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.Jielong = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // 版本号。发布新版本时用 `npm run bump <新版本>` 一次改齐所有位置
  // （这里、app.js、index.html 的 ?v=、package.json），测试会检查它们是否一致。
  const VERSION = '0.5.7';

  // 编号后允许的分隔符。(?!\d) 用来排除日期、时间、小数，
  // 例如 "12.20"、"14:00"、"1.5小时" 不会被当成第 12 / 14 / 1 项。
  const SEP = '[.、)\\]:,，．）]';
  const ITEM_RE = new RegExp('^(\\d{1,3})\\s*' + SEP + '(?!\\d)\\s*(.*)$');

  // 一行里挤了多项（"3. 王五 4. 赵六"）时，按"空格 + 编号"拆开。
  const SPLIT_SPACED_RE = new RegExp('\\s+(?=\\d{1,3}\\s*' + SEP + '(?!\\d))');

  // 无空格粘连（"3.王五4.赵六"）只认 . 和 、 两种分隔符，降低误拆风险。
  // 旧版 Safari（< 16.4）不支持后行断言：构造失败时退化为不拆，而不是让整个脚本报错。
  const SPLIT_TIGHT_RE = (function () {
    try {
      return new RegExp('(?<=[^\\d\\s+])(?=\\d{1,3}[.、](?!\\d))');
    } catch (err) {
      return null;
    }
  })();

  // ---- 中英文关键词 ----
  // 群里的接龙可能是中文、英文或混着写，所以每类关键词都同时认两种语言。
  // 英文词加 \b 边界，避免 "Scout" 里的 "out" 被当成退出。

  const WITHDRAW_WORDS =
    '(?:退出|退了|取消|不来|来不了|请假|\\bout\\b|\\bcancel(?:l?ed)?\\b|\\bdrop(?:ped)?\\b|' +
    '\\bwithdraw(?:n)?\\b|\\bcan\'?t\\s+make\\s+it\\b|\\bcannot\\s+make\\s+it\\b|\\bnot\\s+coming\\b)';
  const WITHDRAW_RE = new RegExp(WITHDRAW_WORDS, 'i');
  // 单独一行的退出声明，如 "李四退出"、"@王五 请假"、"Tom is out"。名字用非贪婪匹配，最长 20 字。
  const WITHDRAW_LINE_RE = new RegExp(
    // 名字里不能有标点，避免把 "候补规则：有人退出…" 这样的说明当成某人退出
    '^@?([^\\s@，,：:。.！!？?；;]{1,20}?)\\s*(?:已经|已|is\\s+|has\\s+|had\\s+to\\s+)?' + WITHDRAW_WORDS,
    'i'
  );

  // 候补区的标题行："候补："、"替补名单"、"Waitlist:"、"Reserves"，后面可以直接跟名单（"候补：1. 小林"）
  const WAIT_HEADER_RE =
    /^(候补|替补|排队|备选|等位|waiting\s*list|wait\s*list|waitlist|reserves?|backups?|stand-?by)\s*(?:名单|列表|list)?\s*[:：]?\s*(.*)$/i;
  // 写在名字或备注里的候补标记："候补小林"、"小林(候补)"、"Kevin [waitlist]"、"替补-阿萍"。
  // 连同周围的括号、冒号、连字符一起去掉，只留下名字，并把这个人放进候补。
  // 不包括英文 "reserve"：备注里的 "will reserve court" 不是候补的意思（"Reserves:" 标题行仍然认）。
  // 句子里提到候补的标题行："以下进入waiting list"、"以下候补"、"候补名单如下"、"Waiting list below"
  const WAIT_WORD_RE = /候补|替补|排队|备选|等位|waiting\s*list|wait\s*list|waitlist|reserves?|stand-?by/i;
  const WAIT_TAG_RE =
    /[\s(（[【]*(?:候补|替补|waiting\s*list|wait\s*list(?:ed)?|waitlist(?:ed)?|stand-?by)[\s)）\]】:：\-—]*/gi;
  // 本工具自己加在结果末尾的署名行。再次粘贴结果时要忽略，否则会越积越多。
  const SIGNATURE_RE = /^(?:接龙助手|sign-up\s+list\s+helper)\s*[:：]/i;
  // 表情：微信自带表情复制出来是文字代码 "[Rose]"、"[玫瑰]"（贴回微信会变回表情）；
  // 还有普通 emoji（🌹、👍🏻）。它们不属于名字。
  // 旧浏览器不支持 \p{Extended_Pictographic} 时退化为只认 [代码]，而不是让脚本报错。
  const DECO_RE = (function () {
    try {
      return new RegExp(
        '\\[[^\\[\\]\\s]{1,12}\\]|\\p{Extended_Pictographic}(?:[\\u{1F3FB}-\\u{1F3FF}\\uFE0F]|\\u200D\\p{Extended_Pictographic})*',
        'gu'
      );
    } catch (err) {
      return /\[[^[\]\s]{1,12}\]/g;
    }
  })();
  const SEPARATOR_LINE_RE = /^\s*(?:-{3,}|={3,}|—{2,})\s*$/;
  // 没写点的空位编号："6"（整行只有 1~3 位数字）
  const BARE_SLOT_RE = /^(\d{1,3})$/;
  // 编号后面用空格代替点："2 小红 +1"。这种写法和普通文字（"3 号场"、"2 hours"）分不开，
  // 所以只在它接着名单的编号时才算名单项，见 parseVersion。
  const SPACE_ITEM_RE = /^(\d{1,3})\s+(\S.*)$/;
  // 接龙的开头标签。中文微信是 "#接龙"；英文界面和手写的英文接龙常见下面这些写法。
  const HEADER_TAG_RE = /^#\s*(接龙|group\s*notes?|jielong|sign[\s-]?ups?)/i;
  // 微信接龙里的示例行："例 张三"、英文 "e.g. Your name" / "Example: …"
  const EXAMPLE_RE = /^(?:例|e\.?g\.?|example)(?:[\s:：.]|$)/i;
  const CJK_RE = /[\u3400-\u9fff]/;

  function assertString(value, fnName) {
    if (typeof value !== 'string') {
      throw new TypeError(fnName + ': 参数必须是字符串，实际收到 ' + typeof value);
    }
  }

  /** 统一全角/半角、空白、圈号编号等，后续正则只需处理一种写法。 */
  function normalize(text) {
    assertString(text, 'normalize');
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[\u200B-\u200D\u2060\uFEFF]/g, '') // 零宽字符（复制微信消息时常带）
      .replace(/[\u00A0\u3000\t]/g, ' ')
      .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xff10 + 48))
      .replace(/＋/g, '+')
      .replace(/[\u2460-\u2473]/g, (c) => c.charCodeAt(0) - 0x2460 + 1 + '. '); // ①..⑳
  }

  /** 去重用的键：忽略大小写、空格和常见连接符，"Tom"、"tom"、"张 三" 各自归一。 */
  function nameKey(name) {
    return String(name).toLowerCase().replace(/[\s·•.\-_]/g, '');
  }

  /**
   * 去掉写在名单项里的候补标记。返回 { text, found }：
   * "候补小林" → { text: '小林', found: true }。
   */
  function stripWaitTag(text) {
    let found = false;
    const out = String(text)
      .replace(WAIT_TAG_RE, (m) => {
        found = true;
        // 标记夹在两段文字中间时（"小林 候补 +1"）留一个空格，避免名字和备注粘在一起
        return /^\s|\s$/.test(m) ? ' ' : '';
      })
      .replace(/\s{2,}/g, ' ')
      .trim();
    return { text: out, found };
  }

  /** 文本里有没有中文字符：用来判断这条接龙用的是哪种语言。 */
  function detectLang(text) {
    return CJK_RE.test(String(text || '')) ? 'zh' : 'en';
  }

  /** "张三 晚到" → { name: '张三', note: '晚到' }；"张三+1 晚到" → { name: '张三+1', note: '晚到' }。 */
  function parseEntry(text) {
    // 先把表情拿出来："阿明[Rose]"、"阿明🌹" 的名字是 "阿明"，表情放进备注保留。
    // 否则 "阿明" 和 "阿明[Rose]" 会被当成两个人，阿明还会被误标"待确认"。
    const decos = [];
    const plain = String(text)
      .replace(DECO_RE, (m) => {
        decos.push(m);
        return ' ';
      })
      .replace(/\s{2,}/g, ' ')
      .trim();
    const base = splitNameNote(plain);
    if (!base) return null; // 空位，或只有表情（"6. [Rose]"）
    const withDecos = (e) => ({ name: e.name, note: [e.note, decos.join('')].filter(Boolean).join(' ') });
    // "小红+1"、"小红 +1"：小红帮一位不在群里的朋友报名。这是另一个人，单独占一个名额，
    // 名字就叫 "小红+1"（"小红+2" 是她带的第二位）。所以 "+N" 属于名字、不是备注，
    // 这样 "小红" 和 "小红+1" 不会在去重时被当成同一个人。
    const guest = base.note.match(/^\+\s*(\d{1,2})(?!\d)\s*(.*)$/);
    if (guest) return withDecos({ name: base.name + '+' + guest[1], note: guest[2].trim() });
    return withDecos(base);
  }

  function splitNameNote(text) {
    const t = String(text).trim();
    if (!t) return null; // 空位（如 "3. "）
    // 英文名字可能有好几个词（"Tom Lee"、"jason z"、"kevin wu"）：要整体作名字，
    // 否则 "Jason" 和 "jason z" 都会被截成 "jason"，在去重时被误并成一个人。
    // 中文名之后的空格一般是备注的开始，不走这里。
    const latin = splitLatinName(t);
    if (latin) return latin;
    const m = t.match(/^([^\s+(（,，、]+)\s*(.*)$/);
    if (!m) return { name: t, note: '' }; // 例如以 "+" 开头的异常行：原样保留，交给人看
    return { name: m[1], note: m[2].trim() };
  }

  // 常见中文姓氏的拼音和粤语拼法。英文名后面跟着小写的这些词时（"jason zhang"、"amy chan"），
  // 当作姓、属于名字；其他小写词（"Tom late"）当作备注。
  // 去掉了和常见英文备注词撞车的几个（so、long、law、fan、yes 等）。
  const SURNAMES = new Set((
    'li wang zhang liu chen yang huang zhao wu zhou xu sun ma zhu hu guo he lin luo gao zheng liang xie ' +
    'song tang han feng deng cao peng zeng xiao tian dong pan yuan cai jiang yu du ye cheng wei su lu ding ' +
    'ren shen yao jin fu zhong cui tan lv lyu qian qiu dai xia kong bai mao shi fang kang pei ni qin ou gu ' +
    'hou shao meng wan duan lei yin yan hao xiong jia mo zou xue lai bao shang qi zhan ' +
    'chan wong lee ng cheung leung ho lau yip tsang kwok lam tam chow mak tse choi fung kwan chu yeung ' +
    'poon siu yuen chiu lo tong hui ko au chung yau tsui kwong woo fok tsoi tsai lui hung'
  ).split(' '));

  /** 英文名字之后的词是否仍属于名字：大写开头、单个字母的缩写（"z"、"Z."），或常见中文姓氏拼音。 */
  function isLatinNamePart(word) {
    return /^[A-Z][A-Za-z'’-]*$/.test(word) || /^[A-Za-z]\.?$/.test(word) || SURNAMES.has(word.toLowerCase());
  }

  /**
   * 拆英文名字：第一个词是英文单词，后面连续的"名字词"都并进名字，其余是备注。
   * "+1"、括号、逗号之前的部分才参与判断（"Tom Lee+1" → 名字 "Tom Lee"，备注 "+1"）。
   * 不是多词英文名时返回 null，交给通用规则。
   */
  function splitLatinName(t) {
    const m = t.match(/^([^+(（,，、]*)(.*)$/);
    const words = m[1].trim().split(/\s+/).filter(Boolean);
    if (words.length < 2 || !/^[A-Za-z][A-Za-z'’-]*$/.test(words[0])) return null;
    let k = 1;
    while (k < words.length && isLatinNamePart(words[k])) k++;
    if (k < 2) return null;
    const note = (words.slice(k).join(' ') + ' ' + m[2]).trim();
    return { name: words.slice(0, k).join(' '), note };
  }

  function splitItemPieces(line) {
    let pieces = line.split(SPLIT_SPACED_RE);
    if (SPLIT_TIGHT_RE) {
      pieces = pieces.flatMap((p) => p.split(SPLIT_TIGHT_RE));
    }
    return pieces.map((s) => s.trim()).filter(Boolean);
  }

  /**
   * 判断一组编号行更像"活动规则"（"1、自带球拍，准时到"）而不是报名名单。
   * 用于处理说明里自带编号、名单又从 1 开始的情况。名字通常很短，规则通常是句子。
   */
  function looksLikeRules(items) {
    if (!items.length) return false;
    const texts = items.map((i) => i.raw.replace(ITEM_RE, '$2'));
    const avgLen = texts.reduce((sum, s) => sum + s.length, 0) / texts.length;
    return avgLen >= 8 || texts.some((s) => /[，。；！？]/.test(s));
  }

  /**
   * 把输入切成多个"版本"。切分点：--- 分隔线，或新的 "#接龙" 开头。
   * 不按"编号重新从 1 开始"来切：那更可能是说明里的编号规则，交给 parseVersion 处理。
   */
  function splitVersions(text) {
    const lines = normalize(text).split('\n');
    const chunks = [];
    let cur = [];
    const flush = () => {
      if (cur.some((l) => l.trim())) chunks.push(cur.join('\n'));
      cur = [];
    };
    for (const line of lines) {
      if (SEPARATOR_LINE_RE.test(line)) {
        flush();
        continue;
      }
      if (HEADER_TAG_RE.test(line.trim())) flush();
      cur.push(line);
    }
    flush();
    return attachHeaderlessWaitlists(chunks);
  }

  /** 这一段是不是"没有标题、直接从编号名单开始"。 */
  function isHeaderless(chunk) {
    const first = chunk.split('\n').map((l) => l.trim()).find(Boolean);
    return Boolean(first) && (ITEM_RE.test(first) || BARE_SLOT_RE.test(first));
  }

  /**
   * 处理接龙里用 --- 隔开的候补区：
   *   1. 阿明 … 5. 阿杰
   *   ---
   *   1. 莉莉 …
   * --- 下面那段没有自己的标题，和上面是同一场活动（同一时间、地点），所以是上面的候补。
   * 把它接回上一段，并在中间插入候补标题（按上一段的语言用 "候补：" 或 "Waitlist:"）。
   *
   * 例外：如果这段的名字大多和上一段重复，更像是只复制了名单部分的另一个版本，
   * 就保持为独立版本，交给后面的版本合并逻辑处理。
   */
  function attachHeaderlessWaitlists(chunks) {
    const out = [];
    for (const chunk of chunks) {
      const prev = out[out.length - 1];
      if (prev !== undefined && isHeaderless(chunk)) {
        const prevItems = parseVersion(prev).items;
        const keys = (items) => new Set(items.map((i) => nameKey(i.name)));
        const overlap = jaccard(keys(prevItems), keys(parseVersion(chunk).items));
        if (prevItems.length && overlap < 0.5) {
          const label = detectLang(prev) === 'zh' ? '候补：' : 'Waitlist:';
          out[out.length - 1] = prev + '\n' + label + '\n' + chunk;
          continue;
        }
      }
      out.push(chunk);
    }
    return out;
  }

  /**
   * 从说明里找人数上限："限 12 人"、"名额：12人"、"12人满"。找不到返回 null。
   * 为什么只认这几种说法：说明里常有别的数字（日期、场号、费用），宁可漏认也不误认，
   * 漏认时组织者可以在页面上手动填写。
   */
  function parseLimit(lines) {
    for (const l of lines || []) {
      const s = String(l);
      const m =
        s.match(/(?:限|共|名额|最多|上限)\s*[:：]?\s*(\d{1,3})\s*(?:人|位|名|个)/) ||
        s.match(/(\d{1,3})\s*(?:人|位|名)\s*(?:满|封顶|为止|上限)/) ||
        // 英文："Max 6"、"limit: 12"、"up to 8 players"、"cap 10"
        s.match(/\b(?:max(?:imum)?|limit|cap|up\s+to)\b\s*[:：]?\s*(\d{1,3})\b/i) ||
        // 英文："12 players max"、"8 spots only"、"16 max"
        s.match(/\b(\d{1,3})\s*(?:people|players|persons|ppl|spots|places)?\s*(?:max(?:imum)?|only|limit)\b/i);
      if (m && Number(m[1]) > 0) return Number(m[1]);
    }
    return null;
  }

  /**
   * 解析一个版本，返回 { title, header, trailer, items, withdrawals, waitLabel, limit }。
   * header：名单前的说明行（第一行作标题）；trailer：名单后的附注行。
   * items 里 wait=true 的是候补区的人。
   */
  function parseVersion(text) {
    assertString(text, 'parseVersion');
    const lines = normalize(text).split('\n');
    let header = [];
    let trailer = [];
    let items = [];
    const withdrawals = [];
    let section = 'main';
    let waitLabel = '';
    let waitHeader = ''; // 原样保留的候补标题行（如 "以下进入waiting list"），输出时照抄
    let tag = '';
    // 编号空位（"6." 后面没有名字）：组织者用它表示总名额，输出时要保留。
    // 分主名单和候补分别记：出现过的最大编号、有没有空位。
    const slots = { mainMax: 0, waitMax: 0, mainEmpty: false, waitEmpty: false };

    // 紧接着的下一行是不是第 2 项（"2. …"、"2 …" 或空位 "2"）。
    // 用于判断 "1 阿明" 是否是名单的开头：名单是连续的，中间隔了空行或不是 2，就当普通文字。
    const nextIsItem = (idx) => {
      const l = (lines[idx + 1] || '').trim();
      return /^2(?:\s*[.、)\]:,，．）](?!\d)|\s+\S|$)/.test(l);
    };

    // 后面（可以隔空行）是不是从 1 开始的名单："1. …"、"1 …" 或空位 "1"
    const nextStartsList = (idx) => {
      for (let j = idx + 1; j < lines.length; j++) {
        const l = lines[j].trim();
        if (!l) continue;
        return /^1(?:\s*[.、)\]:,，．）](?!\d)|\s+\S|$)/.test(l);
      }
      return false;
    };

    for (let li = 0; li < lines.length; li++) {
      let line = lines[li].trim();
      if (!line) continue;

      const tm = line.match(HEADER_TAG_RE);
      if (tm) {
        tag = '#' + tm[1]; // 记住原来的写法，输出时沿用（"#接龙" 或 "#Group Note"）
        const rest = line.slice(tm[0].length).trim(); // "#接龙 周六羽毛球" 同行写法
        if (rest && !items.length) header.push(rest);
        continue;
      }
      if (EXAMPLE_RE.test(line)) continue;
      if (SIGNATURE_RE.test(line)) continue; // 本工具上次加的署名行

      // 候补区标题。只有后面为空或紧跟名单时才算，避免把"候补规则：…"这类说明当成分区。
      const wm = line.match(WAIT_HEADER_RE);
      if (wm && (!wm[2].trim() || ITEM_RE.test(wm[2].trim()))) {
        section = 'wait';
        waitLabel = wm[1];
        line = wm[2].trim();
        if (!line) continue;
      } else if (
        section === 'main' &&
        (items.length || slots.mainMax) &&
        !ITEM_RE.test(line) &&
        line.length <= 30 &&
        WAIT_WORD_RE.test(line) &&
        nextStartsList(li)
      ) {
        // 句子形式的候补标题（"以下进入waiting list"）：名单之后、短句、提到候补、下面紧跟从 1 开始的名单。
        // 这几个条件一起满足才算，避免把"候补规则：…"之类的说明误当成分区。
        section = 'wait';
        waitLabel = line.match(WAIT_WORD_RE)[0];
        waitHeader = line;
        continue;
      }

      // 编号后面用空格代替点（"2 小红 +1"）：只有接着名单编号时才算名单项——
      // 前面已经编到 1 才认 "2 …"；名单从 "1 …" 开始时，下一行也得是名单项。
      // 这样说明里的 "3 号场"、名单后的 "7 点前付款" 不会被误当成报名。
      const sp = !ITEM_RE.test(line) && line.match(SPACE_ITEM_RE);
      if (sp) {
        const n = Number(sp[1]);
        const max = section === 'wait' ? slots.waitMax : slots.mainMax;
        if (max > 0 ? n === max + 1 : n === 1 && nextIsItem(li)) line = n + '. ' + sp[2];
      }

      // 只有数字、没有点的空位（"6"）：接在名单编号后面时才算空位，
      // 避免把说明里单独一行的数字误当成名额
      const bare = line.match(BARE_SLOT_RE);
      if (bare) {
        const n = Number(bare[1]);
        const max = section === 'wait' ? slots.waitMax : slots.mainMax;
        if ((section === 'wait' || max > 0) && n > max) {
          if (section === 'wait') {
            slots.waitMax = n;
            slots.waitEmpty = true;
          } else {
            slots.mainMax = n;
            slots.mainEmpty = true;
          }
          continue;
        }
      }

      if (ITEM_RE.test(line)) {
        for (const piece of splitItemPieces(line)) {
          const m = piece.match(ITEM_RE);
          if (m) {
            const num = Number(m[1]);
            // 编号重新从 1 开始：如果前面那一组更像规则，就把它们归回说明。
            // 候补区从 1 重新编号是正常的，不参与这个判断。
            if (section === 'main' && num === 1 && items.length && looksLikeRules(items)) {
              header = header.concat(items.map((i) => i.raw), trailer);
              items = [];
              trailer = [];
              slots.mainMax = 0; // 规则的编号不算名额
            } else if (section === 'main' && num === 1 && items.length && trailer.length) {
              // 名单下面隔着一行文字、编号又从 1 开始：是第二段名单，按候补处理，
              // 那行文字当作候补标题。否则这些人会按编号插进主名单前面，把主名单末尾的人挤掉。
              section = 'wait';
              waitHeader = trailer.pop();
              waitLabel = (waitHeader.match(WAIT_WORD_RE) || [''])[0];
            }
            // 先去掉写在名字或备注里的候补标记，再拆名字和备注：
            // "候补小林 晚到" → 名字 "小林"、备注 "晚到"，并放进候补
            const tagged = stripWaitTag(m[2]);
            const entry = parseEntry(tagged.text); // 空位，或只有标记没有名字时为 null
            if (section === 'wait') {
              slots.waitMax = Math.max(slots.waitMax, num);
              if (!entry) slots.waitEmpty = true;
            } else {
              slots.mainMax = Math.max(slots.mainMax, num);
              if (!entry) slots.mainEmpty = true;
            }
            if (entry) {
              const wait = section === 'wait' || tagged.found;
              // tagged：候补标记是本人写在主名单编号里的（"13. 小林 waiting list"），不是在候补区。
              // 要和候补区分开记：这个人的编号就是报名的先后，有人数上限时按这个顺序排（见 arrange），
              // 否则后面没写标记的人会抢到他前面的名额。
              items.push({ num, raw: piece, wait, tagged: section === 'main' && tagged.found, ...entry });
            }
          } else if (items.length) {
            // 拆分后不带编号的碎片，接到上一项的备注里，避免丢信息
            const last = items[items.length - 1];
            last.note = (last.note ? last.note + ' ' : '') + piece;
          }
        }
        continue;
      }

      (items.length ? trailer : header).push(line);
    }

    // 退出声明只从"名单后的附注"里找（或整段都没有名单时从全文找），
    // 避免把说明里的"下雨取消"之类误当成有人退出。
    const pool = items.length ? trailer : header;
    const kept = [];
    for (const l of pool) {
      const w = l.match(WITHDRAW_LINE_RE);
      if (w) withdrawals.push(w[1]);
      else kept.push(l);
    }
    if (items.length) trailer = kept;
    else header = kept;

    for (const item of items) {
      if (WITHDRAW_RE.test(item.note)) withdrawals.push(item.name);
    }

    // 语言跟着消息走：看说明、附注、候补标题里有没有中文；都没有时再看名字
    const describing = header.concat(trailer, waitHeader ? [waitHeader] : [], waitLabel ? [waitLabel] : [], tag ? [tag] : []).join(' ');
    const lang = detectLang(describing.trim() ? describing : items.map((i) => i.name).join(' '));

    return {
      title: header[0] || '', header, trailer, items, withdrawals,
      waitLabel, waitHeader, tag, lang,
      // 名额：说明里写明的（"限 6 人"）优先；没写时，有空位的话以最大编号为准（"6." → 6 人）
      limit: parseLimit(header) || (slots.mainEmpty ? slots.mainMax : null),
      // 输出时要补回的空位数（只有原消息里有空位才补）
      mainSlots: slots.mainEmpty ? slots.mainMax : 0,
      waitSlots: slots.waitEmpty ? slots.waitMax : 0,
    };
  }

  function titleKey(t) {
    return String(t)
      .replace(/#?接龙/g, '')
      .replace(/[\s\p{P}\p{S}]/gu, '')
      .toLowerCase();
  }

  function bigrams(s) {
    const set = new Set();
    if (s.length < 2) {
      if (s) set.add(s);
      return set;
    }
    for (let i = 0; i < s.length - 1; i++) set.add(s.slice(i, i + 2));
    return set;
  }

  function jaccard(a, b) {
    if (!a.size || !b.size) return 0;
    let inter = 0;
    for (const x of a) if (b.has(x)) inter++;
    return inter / (a.size + b.size - inter);
  }

  /** 标题相似度 0..1。一方包含另一方记为 1（"周六羽毛球" vs "周六羽毛球 已满"）。 */
  function titleSimilarity(a, b) {
    const ka = titleKey(a);
    const kb = titleKey(b);
    if (!ka || !kb) return 0;
    if (ka === kb || ka.includes(kb) || kb.includes(ka)) return 1;
    return jaccard(bigrams(ka), bigrams(kb));
  }

  /**
   * 把版本按活动分组。主要看标题相似度；只有缺标题时才看名单重合度。
   * 为什么不总用名单重合度：同一批球友周六、周日两场的名单高度重合，会被误并。
   */
  function groupVersions(versions, opts) {
    const titleThreshold = (opts && opts.titleThreshold) || 0.5;
    const nameThreshold = (opts && opts.nameThreshold) || 0.3;
    const groups = [];
    const orphanWithdrawals = [];
    let skipped = 0;

    for (const v of versions) {
      if (!v.items.length) {
        if (v.withdrawals.length) orphanWithdrawals.push(...v.withdrawals);
        else skipped++;
        continue;
      }
      const vKeys = new Set(v.items.map((i) => nameKey(i.name)));
      let best = null;
      let bestScore = 0;
      for (const g of groups) {
        const gTitles = g.versions.map((x) => x.title).filter(Boolean);
        let score;
        let threshold;
        if (v.title && gTitles.length) {
          score = Math.max(...gTitles.map((t) => titleSimilarity(v.title, t)));
          threshold = titleThreshold;
        } else {
          score = jaccard(vKeys, g.keys);
          threshold = nameThreshold;
        }
        if (score >= threshold && score > bestScore) {
          best = g;
          bestScore = score;
        }
      }
      if (best) {
        best.versions.push(v);
        vKeys.forEach((k) => best.keys.add(k));
      } else {
        groups.push({ versions: [v], keys: vKeys });
      }
    }
    return { groups, orphanWithdrawals, skipped };
  }

  /**
   * 合并同一活动的多个版本（按粘贴顺序，最后一个视为最新）。
   * 排序：按各版本中出现过的最小编号，同号按首次出现先后——尽量还原先来后到。
   * 状态：ok（最新版本里有）、missing（最新版本里没有，待确认）、left（有退出信号）。
   */
  function mergeGroup(group, extraWithdrawals) {
    const versions = group.versions;
    const last = versions.length - 1;
    const map = new Map();
    let seq = 0;
    let dupes = 0;

    versions.forEach((v, vi) => {
      const seenHere = new Set();
      for (const it of v.items) {
        const k = nameKey(it.name);
        if (!k) continue;
        if (seenHere.has(k)) {
          if (vi === last) dupes++;
          continue;
        }
        seenHere.add(k);
        let e = map.get(k);
        if (!e) {
          e = {
            key: k, name: it.name, note: it.note, firstSeen: seq++, lastSeen: vi, withdrawnAt: -1,
            wait: it.wait, tagged: it.tagged, mainMin: Infinity, waitMin: Infinity,
          };
          map.set(k, e);
        } else {
          if (it.note) e.note = it.note; // 备注以较新的非空版本为准
          e.name = it.name; // 名字写法以较新版本为准
          e.lastSeen = vi;
          e.wait = it.wait; // 在主名单还是候补，以较新版本为准（候补被递补后会出现在主名单里）
          e.tagged = it.tagged;
        }
        // 主名单和候补区各自编号，排序时分开比较，避免候补区的 "1." 插到主名单最前面。
        // 写了候补标记但编在主名单里的人（tagged）用的是主名单的编号。
        if (it.wait && !it.tagged) e.waitMin = Math.min(e.waitMin, it.num);
        else e.mainMin = Math.min(e.mainMin, it.num);
      }
      for (const w of v.withdrawals) {
        const e = map.get(nameKey(w));
        if (e) e.withdrawnAt = Math.max(e.withdrawnAt, vi);
      }
    });

    // 单独粘贴的"某某退出"消息：不知道先后，按最新信息处理
    for (const w of extraWithdrawals || []) {
      const e = map.get(nameKey(w));
      if (e) e.withdrawnAt = Infinity;
    }

    // entries 按报名的先后排：主名单编号里的人（包括自己写了候补标记的）→ 候补区的人。
    // 为什么不直接按 wait 排：写了候补标记的人编在主名单里，编号就是他报名的位置，
    // 排到后面会让比他晚报名的人占掉名额。谁最终在候补由 arrange 决定。
    const inWaitSection = (e) => e.wait && !e.tagged;
    const rank = (e) => (inWaitSection(e) ? e.waitMin : e.mainMin);
    const entries = Array.from(map.values())
      .sort(
        (a, b) =>
          Number(inWaitSection(a)) - Number(inWaitSection(b)) || rank(a) - rank(b) || a.firstSeen - b.firstSeen
      )
      .map((e) => {
        // 退出后又在更新的版本里重新报名，以报名为准
        const left = e.withdrawnAt >= e.lastSeen;
        const status = left ? 'left' : e.lastSeen === last ? 'ok' : 'missing';
        return {
          name: e.name, note: e.note, status, include: status !== 'left',
          wait: Boolean(e.wait), tagged: Boolean(e.tagged),
        };
      });

    const withHeader = versions.filter((v) => v.header.length);
    const latestHeader = withHeader.length ? withHeader[withHeader.length - 1].header : [];
    const latestTrailer = versions[last].trailer;
    const latestOf = (key) => {
      const vals = versions.map((v) => v[key]).filter(Boolean);
      return vals.length ? vals[vals.length - 1] : null;
    };
    const lang = versions[last].lang || 'zh';

    const result = {
      title: latestHeader[0] || '',
      header: latestHeader.slice(),
      trailer: latestTrailer.slice(),
      entries,
      lang,
      // 标签、候补标题都沿用原消息的写法；原消息里没有时才按语言给默认值
      tag: latestOf('tag'),
      waitLabel: latestOf('waitLabel') || (lang === 'zh' ? '候补' : 'Waitlist'),
      waitHeader: latestOf('waitHeader') || '',
      limit: versions.map((v) => v.limit).filter((n) => n > 0).pop() || null,
      // 原消息有空位（"6."）就在输出里补回到名额数；候补区原来有（哪怕是空的）就保留
      showSlots: versions[last].mainSlots > 0,
      waitSlots: versions[last].waitSlots,
      hasWaitSection: versions.some((v) => Boolean(v.waitLabel)),
    };
    const arranged = arrange(result);
    result.stats = {
      versions: versions.length,
      total: entries.length,
      heads: arranged.mainHeads + arranged.waitHeads,
      missing: entries.filter((e) => e.status === 'missing').length,
      left: entries.filter((e) => e.status === 'left').length,
      waiting: arranged.wait.length,
      dupes,
    };
    return result;
  }

  /**
   * 决定谁在主名单、谁在候补。页面和输出共用这一个函数，保证看到的就是复制出去的。
   * - ordered：显示顺序（原主名单 → 原候补 → 手动添加的人），包含未勾选的人。
   * - 有上限时：按 ordered 的顺序取前 limit 个勾选的人进主名单，其余进候补。
   *   这样有人退出（取消勾选）时候补自动递补，手动加的人在满员时排到候补末尾。
   *   自己在主名单编号里写了候补标记的人（tagged）留在原来的报名位置上：
   *   名额够就进主名单，不够也排在比他晚报名的人前面。名额说了算，标记只是他当时的判断
   *   （常见情况：组织者后来加了场地、提高了上限，标记没改）。
   * - 没有上限时：保持接龙里原来的分区，写了候补标记的人进候补——没有名额可以对照，只能信标记。
   */
  function arrange(result) {
    const entries = result.entries || [];
    const isAdded = (e) => e.status === 'added';
    const active = (e) => e.include && String(e.name || '').trim();
    const limit = Number(result.limit) > 0 ? Math.floor(Number(result.limit)) : 0;
    // 排在主名单编号后面的人：候补区的人；没有上限时还包括写了候补标记的人
    const behind = (e) => e.wait && !(limit && e.tagged);
    const ordered = [
      ...entries.filter((e) => !behind(e) && !isAdded(e)),
      ...entries.filter((e) => behind(e) && !isAdded(e)),
      ...entries.filter(isAdded),
    ];
    const chosen = ordered.filter(active);
    // 每一行就是一个人、占一个名额（"小红+1" 也是单独一行、单独一人）
    let main;
    let wait;
    if (limit) {
      main = chosen.slice(0, limit);
      wait = chosen.slice(limit);
    } else {
      main = chosen.filter((e) => !e.wait);
      wait = chosen.filter((e) => e.wait);
    }
    return { ordered, main, wait, limit, mainHeads: main.length, waitHeads: wait.length };
  }

  /** 生成可以直接发回群里的标准接龙文本。 */
  function formatJielong(result, options) {
    // 默认 "#接龙"：中文微信会把它识别成可以点"接龙"的消息
    const out = [result.tag || '#接龙'];
    (result.header || []).forEach((l) => {
      if (String(l).trim()) out.push(String(l).trim());
    });
    out.push('');
    const line = (e, i) => {
      const note = String(e.note || '').trim();
      return i + 1 + '. ' + String(e.name).trim() + (note ? ' ' + note : '');
    };
    const { main, wait, limit } = arrange(result);
    main.forEach((e, i) => out.push(line(e, i)));
    // 补回空位："6." 这样只有编号的行，告诉大家还剩几个名额
    if (result.showSlots && limit) {
      for (let n = main.length + 1; n <= limit; n++) out.push(n + '.');
    }
    // 候补区：有人在候补，或者原消息里本来就有候补区（哪怕是空的），都要输出
    if (wait.length || result.hasWaitSection) {
      out.push('');
      const zh = (result.lang || 'zh') === 'zh';
      // 原消息里是句子形式的标题（"以下进入waiting list"）就照抄，否则用 "候补：" / "Waitlist:"
      out.push(result.waitHeader || (result.waitLabel || (zh ? '候补' : 'Waitlist')) + (zh ? '：' : ':'));
      wait.forEach((e, i) => out.push(line(e, i)));
      for (let n = wait.length + 1; n <= (result.waitSlots || 0); n++) out.push(n + '.');
    }
    const trailer = (result.trailer || []).filter((l) => String(l).trim());
    if (trailer.length) {
      out.push('');
      trailer.forEach((l) => out.push(String(l).trim()));
    }
    // 署名行：让群友知道这份名单是用什么整理的，也方便他们打开同一个工具。
    // 跟随消息语言；再次粘贴时由 SIGNATURE_RE 识别并丢弃，不会重复累积。
    const url = options && options.helperUrl ? String(options.helperUrl).trim() : '';
    if (url) {
      const zh = (result.lang || 'zh') === 'zh';
      out.push('');
      out.push((zh ? '接龙助手：' : 'Sign-up List Helper: ') + url);
    }
    return out.join('\n');
  }

  /** 一站式入口：原始粘贴文本 → 按活动分组的合并结果。 */
  function process(text) {
    assertString(text, 'process');
    const versions = splitVersions(text).map(parseVersion);
    const { groups, orphanWithdrawals, skipped } = groupVersions(versions);
    return {
      groups: groups.map((g) => mergeGroup(g, orphanWithdrawals)),
      versionCount: versions.length,
      skipped,
    };
  }

  return {
    VERSION,
    normalize,
    nameKey,
    parseEntry,
    splitVersions,
    parseVersion,
    titleSimilarity,
    parseLimit,
    detectLang,
    stripWaitTag,
    groupVersions,
    mergeGroup,
    arrange,
    formatJielong,
    process,
  };
});
