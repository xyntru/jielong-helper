/*
 * app.js — 页面交互。核心逻辑都在 jielong.js，这里只负责读写界面。
 *
 * 两种语言是分开的：
 * - 页面语言（本文件的 I18N）：按钮、提示等界面文字，由右上角切换，默认中文，记住上次的选择。
 * - 输出语言（jielong.js）：复制回群里的文字跟着原消息走，与页面语言无关。
 *
 * 安全：所有来自粘贴内容的文字都用 textContent / value 写入，从不拼接 innerHTML，
 * 避免有人在接龙里塞 HTML 或脚本。
 * 隐私：接龙内容不存储、不发送任何网络请求，关掉页面就没了；
 * 只用 localStorage 记住界面语言这一项偏好（读写失败时静默忽略）。
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);

  if (!window.Jielong) {
    // jielong.js 没加载成功（文件缺失或浏览器太旧）时给出明确提示，而不是静默失败
    $('status').textContent = '页面没有加载完整，请刷新重试。 / The page did not load completely. Please refresh.';
    console.error('[jielong] jielong.js 未加载');
    return;
  }

  const J = window.Jielong;
  const input = $('input');
  const statusEl = $('status');
  const resultSec = $('result');
  const resultTitle = $('result-title');
  const groupsEl = $('groups');
  const langBtn = $('btn-lang');

  // ---------------- 界面文字 ----------------

  const I18N = {
    zh: {
      docTitle: '接龙助手',
      title: '接龙助手',
      lead: '把群里乱掉的接龙粘贴进来，自动合并、去重、重新编号，再一键复制回群里。所有内容只在这台设备上处理，不会上传。',
      step1: '① 粘贴接龙',
      inputHint:
        '在群里长按接龙消息复制，再点"从剪贴板粘贴"。同一个接龙的几个版本、或几个不同的接龙，都可以连续粘贴，每次粘贴会自动用 --- 隔开。中文、英文接龙都可以。',
      inputHintManual:
        '在群里长按接龙消息复制，再长按下面的输入框，选择"粘贴"。同一个接龙的几个版本、或几个不同的接龙，可以接着粘贴，会自动用 --- 隔开。中文、英文接龙都可以。',
      pasteBlocked:
        '这个浏览器不允许网页直接读取剪贴板（微信内置浏览器通常如此）。请长按上面的输入框，选择"粘贴"。',
      inputLabel: '接龙内容',
      paste: '从剪贴板粘贴',
      sample: '试试示例',
      clear: '清空',
      merge: '② 合并整理',
      step3: '③ 检查并复制',
      resultHint:
        '黄色的"待确认"是在最新版本里消失的人：可能是被别人覆盖了，也可能是本人退出。默认保留，取消勾选就不会出现在结果里。复制出去的文字沿用原接龙的语言。',
      footer: '纯前端小工具，不收集、不保存任何内容。',
      source: '源代码',
      version: '版本 {v}',
      versionMismatch:
        '页面已经更新，但浏览器还在用旧的脚本文件（页面 {page}，脚本 {app} / {core}），部分功能可能不正常。请刷新页面；在微信里点右上角 ⋯ → 刷新。',
      switchTo: 'English',
      switchToLang: 'en',
      groupTitle: '接龙 {n}：{title}',
      untitled: '未命名',
      statVersions: '合并了 {n} 个版本',
      statTotal: '共 {n} 条',
      statMissing: '{n} 人待确认',
      statLeft: '{n} 人已退出',
      statWaiting: '{n} 人候补',
      statDupes: '去掉 {n} 个重复',
      desc: '活动说明',
      limit: '人数上限',
      limitHint:
        '留空表示不限。说明里写的"限 6 人"、或名单里空着的编号（如"6."），都会自动填到这里。每行算一个人（"小红+1" 是小红帮朋友报的名，也算一个人）。填了之后，超出的人自动排入候补；有人退出或取消勾选时，候补按顺序递补。',
      spotsLimit: '名额 {used}/{limit}',
      spotsNoLimit: '共 {heads} 人',
      spotsWait: '，候补 {n} 条',
      listLabel: '报名名单',
      addPerson: '＋ 添加一人',
      preview: '结果预览',
      copy: '复制这条接龙',
      notePh: '备注',
      ariaKeep: '保留 {who}',
      ariaName: '名字',
      ariaNote: '{who} 的备注',
      ariaDel: '删除 {who}',
      unnamed: '未填写名字',
      waitPrefix: '候',
      badgeMissing: '待确认：最新版本里没有',
      badgeLeft: '已退出（默认不保留）',
      badgeAdded: '手动添加',
      badgePromoted: '由候补递补',
      badgeTaggedIn: '自己写了候补，但在名额内',
      badgeAddedFull: '已满，排入候补',
      badgeOverflow: '超出名额，排入候补',
      sep: '；',
      msgClipboardEmpty: '剪贴板是空的，请先在群里复制接龙消息。',
      msgPasted: '已粘贴，现在共有 {n} 段内容。',
      msgError: '处理时出错了：{msg}',
      msgNoList: '没有识别到接龙名单。请确认内容里有"1. 名字"这样的编号行。',
      msgFound: '识别到 {n} 个接龙',
      msgFoundMissing: '，有 {n} 人待确认。',
      msgFoundOk: '，没有需要确认的人。',
      msgCopied: '已复制，回到群里粘贴发送即可。',
      msgCopyFailed: '复制失败，请长按结果预览手动复制。',
      msgDeleted: '已删除 {who}',
      msgSample: '已填入示例，点"合并整理"看看效果。',
      msgCleared: '已清空。',
    },
    en: {
      docTitle: 'Sign-up List Helper',
      title: 'Sign-up List Helper',
      lead: 'Paste in a messy WeChat sign-up list (接龙). It merges, de-duplicates and renumbers it, then you copy it back to the group. Everything stays on this device. Nothing is uploaded.',
      step1: '① Paste the list',
      inputHint:
        'In the group, long-press the sign-up message and copy it, then tap "Paste from clipboard". You can paste several versions of the same list, or several different lists. Each paste is separated with ---. Chinese and English lists both work.',
      inputHintManual:
        'In the group, long-press the sign-up message and copy it, then long-press the text box below and choose Paste. You can paste several versions or several lists one after another. They are separated with --- automatically. Chinese and English lists both work.',
      pasteBlocked:
        'This browser doesn\'t let web pages read the clipboard (WeChat\'s built-in browser usually doesn\'t). Long-press the text box above and choose Paste.',
      inputLabel: 'Sign-up text',
      paste: 'Paste from clipboard',
      sample: 'Try a sample',
      clear: 'Clear',
      merge: '② Merge & tidy',
      step3: '③ Review & copy',
      resultHint:
        'Yellow "to confirm" rows are people missing from the latest version: someone may have overwritten them, or they dropped out. They are kept by default. Untick to leave them out. The copied text keeps the original list\'s language.',
      footer: 'A small in-browser tool. Nothing is collected or stored.',
      source: 'Source code',
      version: 'Version {v}',
      versionMismatch:
        'This page has been updated, but your browser is still using old script files (page {page}, scripts {app} / {core}), so some features may not work. Please refresh. In WeChat, tap ⋯ at the top right → Refresh.',
      switchTo: '中文',
      switchToLang: 'zh-CN',
      groupTitle: 'List {n}: {title}',
      untitled: 'Untitled',
      statVersions: 'merged {n} versions',
      statTotal: '{n} entries',
      statMissing: '{n} to confirm',
      statLeft: '{n} dropped out',
      statWaiting: '{n} on waitlist',
      statDupes: '{n} duplicates removed',
      desc: 'Description',
      limit: 'Spot limit',
      limitHint:
        'Leave blank for no limit. It\'s filled in automatically from "Max 6" in the description, or from empty numbered lines like "6.". Each line is one person ("Mia+1" is a friend Mia signed up, and counts as one person). With a limit, extra people go to the waitlist, and when someone drops out or is unticked, the waitlist moves up in order.',
      spotsLimit: 'Spots {used}/{limit}',
      spotsNoLimit: '{heads} people',
      spotsWait: ', {n} on waitlist',
      listLabel: 'Sign-up list',
      addPerson: '＋ Add a person',
      preview: 'Preview',
      copy: 'Copy this list',
      notePh: 'Note',
      ariaKeep: 'Keep {who}',
      ariaName: 'Name',
      ariaNote: 'Note for {who}',
      ariaDel: 'Remove {who}',
      unnamed: 'unnamed',
      waitPrefix: 'W',
      badgeMissing: 'To confirm: not in the latest version',
      badgeLeft: 'Dropped out (left out by default)',
      badgeAdded: 'Added by hand',
      badgePromoted: 'Moved up from waitlist',
      badgeTaggedIn: 'Marked waitlist, but has a spot',
      badgeAddedFull: 'Full, added to waitlist',
      badgeOverflow: 'Over the limit, moved to waitlist',
      sep: '; ',
      msgClipboardEmpty: 'The clipboard is empty. Copy the sign-up message in the group first.',
      msgPasted: 'Pasted. {n} section(s) so far.',
      msgError: 'Something went wrong: {msg}',
      msgNoList: 'No sign-up list found. Check that the text has numbered lines like "1. Name".',
      msgFound: 'Found {n} list(s)',
      msgFoundMissing: ', {n} to confirm.',
      msgFoundOk: ', nothing to confirm.',
      msgCopied: 'Copied. Paste it back into the group.',
      msgCopyFailed: 'Copy failed. Long-press the preview to copy it by hand.',
      msgDeleted: 'Removed {who}',
      msgSample: 'Sample filled in. Tap "Merge & tidy" to see it work.',
      msgCleared: 'Cleared.',
    },
  };

  const SAMPLES = {
    zh: [
      '#接龙',
      '周六羽毛球 12/20 下午2-4点',
      '地点：社区中心 3号场',
      '限 6 人，场地费 AA',
      '',
      '1. 阿明',
      '2. 小红',
      '3. 小红+1',
      '4. 大伟',
      '5. 阿芳',
      '7. 老周',
      '---',
      '#接龙',
      '周六羽毛球 12/20 下午2-4点',
      '地点：社区中心 3号场',
      '限 6 人，场地费 AA',
      '',
      '1. 阿明',
      '2. 小红',
      '3. 小红+1',
      '4. 阿杰 5. 莉莉',
      '6. 老周 取消',
      '',
      '候补：',
      '1. Kevin Wu',
      '2. 阿萍',
      '---',
      '#接龙',
      '周日匹克球 12/21 上午10点',
      '1. 阿明',
      '2. 小林',
    ].join('\n'),
    en: [
      '#Group Note',
      'Sat Badminton Dec 20, 2-4pm',
      'Community Centre, Court 3',
      'Max 6 players, split court fee',
      '',
      '1. Alex',
      '2. Mia',
      '3. Mia+1',
      '4. David',
      '5. Grace',
      '7. Leo',
      '---',
      '#Group Note',
      'Sat Badminton Dec 20, 2-4pm',
      'Community Centre, Court 3',
      'Max 6 players, split court fee',
      '',
      '1. Alex',
      '2. Mia',
      '3. Mia+1',
      '4. Jack 5. Lily',
      '6. Leo out',
      '',
      'Waitlist:',
      '1. Kevin Wu',
      '2. Sam',
      '---',
      '#Group Note',
      'Sun Pickleball Dec 21, 10am',
      '1. Alex',
      '2. Lin',
    ].join('\n'),
  };

  // 本文件的版本。与 jielong.js 的 VERSION、index.html 里的版本必须一致（npm run bump 会一起改）。
  const APP_VERSION = '0.5.7';

  /**
   * 三处版本：页面（index.html 写死）、app.js、jielong.js。
   * 不一致说明浏览器把新旧文件混着用了（缓存），这时在页面顶部提示刷新。
   */
  function versionInfo() {
    const node = $('version');
    const page = (node && node.getAttribute('data-page-version')) || '?';
    const core = J.VERSION || '?'; // 很旧的 jielong.js 没有 VERSION
    return { page, app: APP_VERSION, core, consistent: page === APP_VERSION && core === APP_VERSION };
  }

  function renderVersion() {
    const v = versionInfo();
    $('version').textContent = t('version', { v: 'v' + v.page });
    const warn = $('version-warning');
    if (v.consistent) {
      warn.hidden = true;
      return;
    }
    warn.textContent = t('versionMismatch', { page: v.page, app: v.app, core: v.core });
    warn.hidden = false;
    console.warn('[jielong] 版本不一致', v);
  }

  const STORAGE_KEY = 'jielong-helper.lang';

  /** 界面默认中文；用户切换过的话，以记住的选择为准。 */
  function initialLang() {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved === 'zh' || saved === 'en') return saved;
    } catch (err) {
      // 隐私模式等情况下 localStorage 不可用：忽略，用默认中文
    }
    return 'zh';
  }

  // 本页面的地址，加在复制结果的末尾（"接龙助手：…"）。
  // 去掉 index.html、查询参数和 #，得到干净的链接；本地文件打开时没有可分享的地址，就不加。
  const HELPER_URL = /^https?:$/.test(location.protocol)
    ? location.origin + location.pathname.replace(/index\.html$/, '')
    : '';
  const formatOpts = { helperUrl: HELPER_URL };

  let uiLang = initialLang();

  /** 取界面文字并填入参数：t('msgPasted', { n: 2 }) */
  function t(key, params) {
    const dict = I18N[uiLang] || I18N.zh;
    let s = dict[key] != null ? dict[key] : I18N.zh[key] != null ? I18N.zh[key] : key;
    for (const [k, v] of Object.entries(params || {})) {
      s = s.split('{' + k + '}').join(String(v));
    }
    return s;
  }

  function applyStaticText() {
    document.documentElement.lang = uiLang === 'zh' ? 'zh-CN' : 'en';
    document.title = t('docTitle');
    document.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = t(node.getAttribute('data-i18n'));
    });
    // 切换按钮用目标语言显示，并标注 lang，读屏软件会用对应语言朗读
    const help = $('paste-help');
    if (help && !help.hidden) help.textContent = t('pasteBlocked');
    langBtn.textContent = t('switchTo');
    langBtn.setAttribute('lang', t('switchToLang'));
    renderVersion();
  }

  function setLang(lang) {
    uiLang = lang;
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch (err) {
      // 存不了就只在本次有效
    }
    applyStaticText();
    if (groups.length) renderGroups(); // 已有结果时，用新语言重画（编辑内容保留在 groups 里）
  }

  // ---------------- 状态 ----------------

  /** 当前合并结果：[{ header: string[], trailer: string[], entries: [...], limit, lang, stats }] */
  let groups = [];
  let idSeq = 0;

  const BADGE_KEY = { missing: 'badgeMissing', left: 'badgeLeft', added: 'badgeAdded' };

  function announce(msg) {
    // 先清空再写入，确保读屏软件对相同文字也会重新播报
    statusEl.textContent = '';
    window.setTimeout(() => {
      statusEl.textContent = msg;
    }, 50);
  }

  function appendVersion(text) {
    const cur = input.value.trim();
    input.value = cur ? cur + '\n---\n' + text.trim() : text.trim();
  }

  /** 浏览器是否提供读剪贴板的接口。微信内置浏览器、非 https 页面通常没有。 */
  function canReadClipboard() {
    return Boolean(window.isSecureContext && navigator.clipboard && typeof navigator.clipboard.readText === 'function');
  }

  /**
   * 读不了剪贴板时：藏起按钮（点了也没用），提示改成"长按粘贴"，
   * 并在按钮下方直接说明，把焦点放到输入框，用户长按就能粘贴。
   */
  function switchToManualPaste(showHelp) {
    $('btn-paste').hidden = true;
    $('input-hint').setAttribute('data-i18n', 'inputHintManual');
    $('input-hint').textContent = t('inputHintManual');
    if (showHelp) {
      const help = $('paste-help');
      help.textContent = t('pasteBlocked');
      help.hidden = false;
      input.focus();
    }
  }

  async function pasteFromClipboard() {
    if (!canReadClipboard()) {
      switchToManualPaste(true);
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        announce(t('msgClipboardEmpty'));
        return;
      }
      appendVersion(text);
      announce(t('msgPasted', { n: J.splitVersions(input.value).length }));
    } catch (err) {
      // 用户拒绝了授权，或浏览器（如微信）直接不允许：以后都改用手动粘贴
      console.warn('[jielong] 读取剪贴板失败', err);
      switchToManualPaste(true);
    }
  }

  /**
   * 手动粘贴（长按 → 粘贴、Ctrl/Cmd+V）也自动用 --- 隔开前后两段，和按钮的效果一样。
   * 只在光标位于末尾、而且框里已有内容时接管；在中间编辑时保持浏览器默认行为。
   */
  function onManualPaste(event) {
    const text = event.clipboardData && event.clipboardData.getData('text');
    if (!text || !input.value.trim()) return; // 空框：让浏览器正常粘贴
    const atEnd = input.selectionStart === input.value.length && input.selectionEnd === input.value.length;
    if (!atEnd) return;
    event.preventDefault();
    appendVersion(text);
    input.scrollTop = input.scrollHeight;
    announce(t('msgPasted', { n: J.splitVersions(input.value).length }));
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (err) {
      // 旧浏览器或非 https 环境下退回 execCommand
      console.warn('[jielong] clipboard.writeText 失败，改用 execCommand', err);
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      let ok = false;
      try {
        ok = document.execCommand('copy');
      } catch (err2) {
        console.error('[jielong] execCommand 复制失败', err2);
      }
      ta.remove();
      return ok;
    }
  }

  function el(tag, attrs, text) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === false || v == null) continue;
      if (k === 'className') node.className = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    if (text != null) node.textContent = text;
    return node;
  }

  // ---------------- 合并与渲染 ----------------

  function runMerge() {
    let res;
    try {
      res = J.process(input.value);
    } catch (err) {
      console.error('[jielong] 合并失败', err);
      announce(t('msgError', { msg: err.message }));
      return;
    }
    if (!res.groups.length) {
      resultSec.hidden = true;
      announce(t('msgNoList'));
      return;
    }
    groups = res.groups.map((g) => ({
      ...g,
      entries: g.entries.map((e) => ({ ...e, id: 'e' + idSeq++ })),
    }));
    renderGroups();
    resultSec.hidden = false;
    resultTitle.focus();
    const missing = groups.reduce((n, g) => n + g.stats.missing, 0);
    announce(
      t('msgFound', { n: groups.length }) + (missing ? t('msgFoundMissing', { n: missing }) : t('msgFoundOk'))
    );
  }

  function renderGroups() {
    groupsEl.replaceChildren(...groups.map(renderGroup));
  }

  function renderGroup(g, gi) {
    const gid = 'g' + gi;
    const card = el('article', { className: 'card', 'aria-labelledby': gid + '-h' });
    // 标题来自原消息，用原消息的语言标注，读屏软件会正确朗读
    const h = el('h3', { id: gid + '-h' });
    h.textContent = t('groupTitle', { n: gi + 1, title: g.header[0] || t('untitled') });
    card.append(h);

    const s = g.stats;
    const parts = [t('statVersions', { n: s.versions }), t('statTotal', { n: s.total })];
    if (s.missing) parts.push(t('statMissing', { n: s.missing }));
    if (s.left) parts.push(t('statLeft', { n: s.left }));
    if (s.waiting) parts.push(t('statWaiting', { n: s.waiting }));
    if (s.dupes) parts.push(t('statDupes', { n: s.dupes }));
    card.append(el('p', { className: 'stats' }, parts.join(' · ')));

    // 活动说明（第一行是标题），可直接编辑
    card.append(el('label', { for: gid + '-desc' }, t('desc')));
    const desc = el('textarea', {
      id: gid + '-desc', rows: Math.max(2, g.header.length), lang: g.lang === 'zh' ? 'zh-CN' : 'en',
    });
    desc.value = g.header.join('\n');
    desc.addEventListener('input', () => {
      g.header = desc.value.split('\n');
      updatePreview(g, gi);
    });
    card.append(desc);

    // 人数上限：决定候补递补。从说明里自动读出，读不到时可以手动填。
    card.append(el('label', { for: gid + '-limit' }, t('limit')));
    card.append(el('p', { className: 'hint', id: gid + '-limit-hint' }, t('limitHint')));
    const lim = el('input', {
      type: 'number', id: gid + '-limit', className: 'limit', inputmode: 'numeric',
      min: '1', step: '1', 'aria-describedby': gid + '-limit-hint',
    });
    lim.value = g.limit || '';
    lim.addEventListener('input', () => {
      const n = parseInt(lim.value, 10);
      g.limit = n > 0 ? n : null;
      refreshNumbers(g, gi);
    });
    card.append(lim);
    // 名额汇总，变化时读屏软件会播报
    card.append(el('p', { className: 'spots', id: gid + '-spots', 'aria-live': 'polite' }));

    card.append(el('h4', { className: 'visually-hidden', id: gid + '-list' }, t('listLabel')));
    const list = el('ul', { className: 'entries', id: gid + '-entries', 'aria-labelledby': gid + '-list' });
    // 按"主名单 → 候补 → 手动添加"的顺序显示，和输出一致
    J.arrange(g).ordered.forEach((e) => list.append(renderEntry(g, gi, e)));
    card.append(list);

    const addBtn = el('button', { type: 'button' }, t('addPerson'));
    addBtn.addEventListener('click', () => {
      const e = { id: 'e' + idSeq++, name: '', note: '', status: 'added', include: true, wait: false };
      g.entries.push(e);
      const li = renderEntry(g, gi, e);
      list.append(li);
      refreshNumbers(g, gi);
      li.querySelector('input.name').focus();
    });
    const row = el('div', { className: 'row' });
    row.append(addBtn);
    card.append(row);

    card.append(el('label', { for: gid + '-preview' }, t('preview')));
    card.append(
      el('pre', { className: 'preview', id: gid + '-preview', tabindex: '0', lang: g.lang === 'zh' ? 'zh-CN' : 'en' })
    );

    const copyBtn = el('button', { type: 'button', className: 'primary' }, t('copy'));
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(J.formatJielong(g, formatOpts));
      announce(ok ? t('msgCopied') : t('msgCopyFailed'));
    });
    card.append(copyBtn);

    // 预览与编号要等元素挂到文档后再算
    queueMicrotask(() => {
      refreshNumbers(g, gi);
    });
    return card;
  }

  function renderEntry(g, gi, e) {
    const li = el('li', { className: 'entry', id: e.id });
    const cb = el('input', { type: 'checkbox', id: e.id + '-keep' });
    cb.checked = e.include;
    const num = el('span', { className: 'num', 'aria-hidden': 'true' });
    const name = el('input', { type: 'text', className: 'name', id: e.id + '-name', autocomplete: 'off' });
    name.value = e.name;
    const note = el('input', {
      type: 'text', className: 'note', id: e.id + '-note', autocomplete: 'off', placeholder: t('notePh'),
    });
    note.value = e.note;
    const del = el('button', { type: 'button', className: 'icon-btn' }, '✕');
    // 徽标文字由 refreshNumbers 根据状态和是否递补统一填写
    const badge = el('span', { className: 'badge', id: e.id + '-badge' });
    badge.hidden = true;

    const syncLabels = () => {
      const who = e.name.trim() || t('unnamed');
      cb.setAttribute('aria-label', t('ariaKeep', { who }));
      name.setAttribute('aria-label', t('ariaName'));
      note.setAttribute('aria-label', t('ariaNote', { who }));
      del.setAttribute('aria-label', t('ariaDel', { who }));
      name.setAttribute('aria-describedby', badge.id);
    };
    syncLabels();

    cb.addEventListener('change', () => {
      e.include = cb.checked;
      refreshNumbers(g, gi);
    });
    name.addEventListener('input', () => {
      e.name = name.value;
      syncLabels();
      // 名字从空变成有内容（或反过来）会影响谁算在名单里，所以重算编号而不只是预览
      refreshNumbers(g, gi);
    });
    note.addEventListener('input', () => {
      e.note = note.value;
      // 备注改动（比如写了「取消」）后重算编号和预览
      refreshNumbers(g, gi);
    });
    del.addEventListener('click', () => {
      const idx = g.entries.indexOf(e);
      g.entries.splice(idx, 1);
      // 删除后把焦点移到相邻的行，避免焦点丢失
      const nextLi = li.nextElementSibling || li.previousElementSibling;
      li.remove();
      refreshNumbers(g, gi);
      if (nextLi) nextLi.querySelector('input.name').focus();
      announce(t('msgDeleted', { who: e.name.trim() }).trim());
    });

    li.append(cb, num, name, note, del, badge);
    return li;
  }

  /** 每一行的提示文字：原有状态 + 递补 / 转入候补说明。状态都用文字表达，不只靠颜色。 */
  function badgeText(e, inMain, inWait) {
    const parts = [];
    if (BADGE_KEY[e.status]) parts.push(t(BADGE_KEY[e.status]));
    if (e.include) {
      // 自己写了候补标记、按报名顺序却在名额内的人：说明原因，免得组织者以为是工具弄错了
      if (e.tagged && inMain) parts.push(t('badgeTaggedIn'));
      else if (e.wait && inMain) parts.push(t('badgePromoted'));
      else if (inWait && e.status === 'added') parts.push(t('badgeAddedFull'));
      else if (inWait && !e.wait) parts.push(t('badgeOverflow'));
    }
    return parts.join(t('sep'));
  }

  /**
   * 重新编号（不重建 DOM，避免打断正在输入的焦点），并刷新名额汇总和预览。
   * 谁在主名单、谁在候补由 Jielong.arrange 决定，和复制出去的结果一致。
   */
  function refreshNumbers(g, gi) {
    const arranged = J.arrange(g);
    // 上限从无到有（或清空）时，写了候补标记的人的显示位置会变，把行挪到新位置。
    // 只在顺序真的变了才挪：平时不动 DOM，避免打断正在输入的焦点（改上限时焦点在上限框里，不受影响）。
    const list = document.getElementById('g' + gi + '-entries');
    if (list) {
      const want = arranged.ordered.map((e) => e.id);
      const have = Array.from(list.children, (li) => li.id);
      if (want.join() !== have.join()) {
        arranged.ordered.forEach((e) => {
          const li = document.getElementById(e.id);
          if (li) list.append(li);
        });
      }
    }
    const mainPos = new Map(arranged.main.map((e, i) => [e, i + 1]));
    const waitPos = new Map(arranged.wait.map((e, i) => [e, i + 1]));
    for (const e of g.entries) {
      const li = document.getElementById(e.id);
      if (!li) continue;
      const inMain = mainPos.has(e);
      const inWait = waitPos.has(e);
      li.className =
        'entry' +
        (e.status !== 'ok' ? ' is-' + e.status : '') +
        (inWait ? ' is-wait' : '') +
        (e.include ? '' : ' is-excluded');
      li.querySelector('.num').textContent = inMain
        ? mainPos.get(e) + '.'
        : inWait
          ? t('waitPrefix') + waitPos.get(e)
          : '–';
      const badge = li.querySelector('.badge');
      const text = badgeText(e, inMain, inWait);
      badge.textContent = text;
      badge.hidden = !text;
    }

    const spots = document.getElementById('g' + gi + '-spots');
    if (spots) {
      const waitPart = arranged.wait.length ? t('spotsWait', { n: arranged.wait.length }) : '';
      spots.textContent = arranged.limit
        ? t('spotsLimit', { used: arranged.mainHeads, limit: arranged.limit }) + waitPart
        : t('spotsNoLimit', { heads: arranged.mainHeads }) + waitPart;
      spots.classList.toggle('is-full', Boolean(arranged.limit) && arranged.mainHeads >= arranged.limit);
    }
    updatePreview(g, gi);
  }

  function updatePreview(g, gi) {
    const pre = document.getElementById('g' + gi + '-preview');
    if (pre) pre.textContent = J.formatJielong(g, formatOpts);
  }

  // GitHub Pages 上自动把"源代码"链接指向仓库
  (function setSourceLink() {
    const m = location.hostname.match(/^([^.]+)\.github\.io$/);
    if (!m) return;
    const repo = location.pathname.split('/').filter(Boolean)[0];
    const link = $('source-link');
    link.href = 'https://github.com/' + m[1] + (repo ? '/' + repo : '');
    link.hidden = false;
  })();

  applyStaticText();

  langBtn.addEventListener('click', () => setLang(uiLang === 'zh' ? 'en' : 'zh'));
  $('btn-paste').addEventListener('click', pasteFromClipboard);
  input.addEventListener('paste', onManualPaste);
  if (!canReadClipboard()) switchToManualPaste(false); // 一开始就知道不行：直接显示手动粘贴的说明
  $('btn-sample').addEventListener('click', () => {
    input.value = SAMPLES[uiLang] || SAMPLES.zh;
    announce(t('msgSample'));
  });
  $('btn-clear').addEventListener('click', () => {
    input.value = '';
    $('paste-help').hidden = true;
    groups = [];
    groupsEl.replaceChildren();
    resultSec.hidden = true;
    input.focus();
    announce(t('msgCleared'));
  });
  $('btn-merge').addEventListener('click', runMerge);
})();
