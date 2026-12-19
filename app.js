/*
 * app.js — 页面交互。核心逻辑都在 jielong.js，这里只负责读写界面。
 *
 * 安全：所有来自粘贴内容的文字都用 textContent / value 写入，从不拼接 innerHTML，
 * 避免有人在接龙里塞 HTML 或脚本。
 * 隐私：不使用 localStorage，也不发任何网络请求；关掉页面内容就没了。
 */
(function () {
  'use strict';

  if (!window.Jielong) {
    // jielong.js 没加载成功（文件缺失或浏览器太旧）时给出明确提示，而不是静默失败
    document.getElementById('status').textContent = '页面没有加载完整，请刷新重试。';
    console.error('[jielong] jielong.js 未加载');
    return;
  }

  const J = window.Jielong;
  const $ = (id) => document.getElementById(id);
  const input = $('input');
  const statusEl = $('status');
  const resultSec = $('result');
  const resultTitle = $('result-title');
  const groupsEl = $('groups');

  /** 当前合并结果：[{ header: string[], trailer: string[], entries: [...], stats }] */
  let groups = [];
  let idSeq = 0;

  const SAMPLE = [
    '#接龙',
    '周六羽毛球 12/20 下午2-4点',
    '地点：社区中心 3号场',
    '限 12 人，场地费 AA',
    '',
    '1. 阿明',
    '2. 小红 +1',
    '3. 大伟',
    '4. 阿芳',
    '6. 老周',
    '---',
    '#接龙',
    '周六羽毛球 12/20 下午2-4点',
    '地点：社区中心 3号场',
    '限 12 人，场地费 AA',
    '',
    '1. 阿明',
    '2. 小红 +1',
    '3. 大伟',
    '4. 阿杰 5. 莉莉',
    '6. 老周 取消',
    '---',
    '#接龙',
    '周日匹克球 12/21 上午10点',
    '1. 阿明',
    '2. 小林',
  ].join('\n');

  const BADGE = {
    ok: '',
    missing: '待确认：最新版本里没有',
    left: '已退出（默认不保留）',
    added: '手动添加',
  };

  function announce(msg) {
    // 先清空再写入，确保读屏软件对相同文字也会重新播报
    statusEl.textContent = '';
    window.setTimeout(() => { statusEl.textContent = msg; }, 50);
  }

  function appendVersion(text) {
    const cur = input.value.trim();
    input.value = cur ? cur + '\n---\n' + text.trim() : text.trim();
  }

  async function pasteFromClipboard() {
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
      announce('这个浏览器不支持直接读取剪贴板，请长按输入框选择"粘贴"。');
      input.focus();
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text || !text.trim()) {
        announce('剪贴板是空的，请先在群里复制接龙消息。');
        return;
      }
      appendVersion(text);
      const count = J.splitVersions(input.value).length;
      announce('已粘贴，现在共有 ' + count + ' 段内容。');
    } catch (err) {
      console.warn('[jielong] 读取剪贴板失败', err);
      announce('没能读取剪贴板（可能没有授权），请长按输入框手动粘贴。');
      input.focus();
    }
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

  function runMerge() {
    let res;
    try {
      res = J.process(input.value);
    } catch (err) {
      console.error('[jielong] 合并失败', err);
      announce('处理时出错了：' + err.message);
      return;
    }
    if (!res.groups.length) {
      resultSec.hidden = true;
      announce('没有识别到接龙名单。请确认内容里有"1. 名字"这样的编号行。');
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
      '识别到 ' + groups.length + ' 个接龙' + (missing ? '，有 ' + missing + ' 人待确认。' : '，没有需要确认的人。')
    );
  }

  function renderGroups() {
    groupsEl.replaceChildren(...groups.map(renderGroup));
  }

  function renderGroup(g, gi) {
    const gid = 'g' + gi;
    const card = el('article', { className: 'card', 'aria-labelledby': gid + '-h' });
    card.append(el('h3', { id: gid + '-h' }, '接龙 ' + (gi + 1) + '：' + (g.header[0] || '未命名')));

    const s = g.stats;
    const parts = ['合并了 ' + s.versions + ' 个版本', '共 ' + s.total + ' 人'];
    if (s.missing) parts.push(s.missing + ' 人待确认');
    if (s.left) parts.push(s.left + ' 人已退出');
    if (s.dupes) parts.push('去掉 ' + s.dupes + ' 个重复');
    card.append(el('p', { className: 'stats' }, parts.join(' · ')));

    // 活动说明（第一行是标题），可直接编辑
    card.append(el('label', { for: gid + '-desc' }, '活动说明'));
    const desc = el('textarea', { id: gid + '-desc', rows: Math.max(2, g.header.length) });
    desc.value = g.header.join('\n');
    desc.addEventListener('input', () => {
      g.header = desc.value.split('\n');
      updatePreview(g, gi);
    });
    card.append(desc);

    card.append(el('h4', { className: 'visually-hidden', id: gid + '-list' }, '报名名单'));
    const list = el('ul', { className: 'entries', id: gid + '-entries', 'aria-labelledby': gid + '-list' });
    g.entries.forEach((e) => list.append(renderEntry(g, gi, e)));
    card.append(list);

    const addBtn = el('button', { type: 'button' }, '＋ 添加一人');
    addBtn.addEventListener('click', () => {
      const e = { id: 'e' + idSeq++, name: '', note: '', status: 'added', include: true };
      g.entries.push(e);
      const li = renderEntry(g, gi, e);
      list.append(li);
      refreshNumbers(g, gi);
      li.querySelector('input.name').focus();
    });
    const row = el('div', { className: 'row' });
    row.append(addBtn);
    card.append(row);

    card.append(el('label', { for: gid + '-preview' }, '结果预览'));
    card.append(el('pre', { className: 'preview', id: gid + '-preview', tabindex: '0' }));

    const copyBtn = el('button', { type: 'button', className: 'primary' }, '复制这条接龙');
    copyBtn.addEventListener('click', async () => {
      const ok = await copyText(J.formatJielong(g));
      announce(ok ? '已复制，回到群里粘贴发送即可。' : '复制失败，请长按结果预览手动复制。');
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
    const note = el('input', { type: 'text', className: 'note', id: e.id + '-note', autocomplete: 'off', placeholder: '备注' });
    note.value = e.note;
    const del = el('button', { type: 'button', className: 'icon-btn' }, '✕');
    const badge = el('span', { className: 'badge', id: e.id + '-badge' }, BADGE[e.status] || '');
    if (!BADGE[e.status]) badge.hidden = true;

    const syncLabels = () => {
      const who = e.name.trim() || '未填写名字';
      cb.setAttribute('aria-label', '保留 ' + who);
      name.setAttribute('aria-label', '名字');
      note.setAttribute('aria-label', who + ' 的备注');
      del.setAttribute('aria-label', '删除 ' + who);
      if (BADGE[e.status]) name.setAttribute('aria-describedby', badge.id);
    };
    syncLabels();

    cb.addEventListener('change', () => {
      e.include = cb.checked;
      refreshNumbers(g, gi);
    });
    name.addEventListener('input', () => {
      e.name = name.value;
      syncLabels();
      updatePreview(g, gi);
    });
    note.addEventListener('input', () => {
      e.note = note.value;
      updatePreview(g, gi);
    });
    del.addEventListener('click', () => {
      const idx = g.entries.indexOf(e);
      g.entries.splice(idx, 1);
      // 删除后把焦点移到相邻的行，避免焦点丢失
      const nextLi = li.nextElementSibling || li.previousElementSibling;
      li.remove();
      refreshNumbers(g, gi);
      if (nextLi) nextLi.querySelector('input.name').focus();
      announce('已删除' + (e.name.trim() ? ' ' + e.name.trim() : ''));
    });

    li.append(cb, num, name, note, del, badge);
    return li;
  }

  /** 按勾选状态重新编号（不重建 DOM，避免打断正在输入的焦点），并刷新预览。 */
  function refreshNumbers(g, gi) {
    let n = 0;
    for (const e of g.entries) {
      const li = document.getElementById(e.id);
      if (!li) continue;
      li.className =
        'entry' +
        (e.status !== 'ok' ? ' is-' + e.status : '') +
        (e.include ? '' : ' is-excluded');
      li.querySelector('.num').textContent = e.include ? ++n + '.' : '–';
    }
    updatePreview(g, gi);
  }

  function updatePreview(g, gi) {
    const pre = document.getElementById('g' + gi + '-preview');
    if (pre) pre.textContent = J.formatJielong(g);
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

  $('btn-paste').addEventListener('click', pasteFromClipboard);
  $('btn-sample').addEventListener('click', () => {
    input.value = SAMPLE;
    announce('已填入示例，点"合并整理"看看效果。');
  });
  $('btn-clear').addEventListener('click', () => {
    input.value = '';
    groups = [];
    groupsEl.replaceChildren();
    resultSec.hidden = true;
    input.focus();
    announce('已清空。');
  });
  $('btn-merge').addEventListener('click', runMerge);
})();
