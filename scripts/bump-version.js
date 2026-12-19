#!/usr/bin/env node
/*
 * 一次改齐所有版本号：npm run bump -- 0.5.0
 *
 * 为什么需要它：版本号出现在 4 个地方（package.json、jielong.js、app.js、index.html），
 * index.html 里的 ?v= 还决定浏览器会不会重新下载脚本。手工改容易漏，
 * 漏了就会出现"新页面配旧脚本"的问题。tests/version.test.js 会检查它们是否一致。
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SEMVER_RE = /^\d+\.\d+\.\d+$/;

function fail(msg) {
  console.error('bump-version: ' + msg);
  process.exit(1);
}

function readFile(rel) {
  try {
    return fs.readFileSync(path.join(ROOT, rel), 'utf8');
  } catch (err) {
    fail('读不到 ' + rel + '：' + err.message);
  }
}

/** 按规则替换，并确认确实替换到了，避免文件格式变了却"静默成功"。 */
function replaceOrFail(rel, text, pattern, replacement, expectedMin) {
  let count = 0;
  const out = text.replace(pattern, (...args) => {
    count++;
    return typeof replacement === 'function' ? replacement(...args) : replacement;
  });
  if (count < expectedMin) {
    fail(rel + ' 里只找到 ' + count + ' 处版本号，至少应有 ' + expectedMin + ' 处，请检查文件格式。');
  }
  return out;
}

function main() {
  const next = process.argv[2];
  if (!next || !SEMVER_RE.test(next)) {
    fail('用法：npm run bump -- <新版本>，例如 npm run bump -- 0.5.0');
  }

  const pkg = JSON.parse(readFile('package.json'));
  const current = pkg.version;
  if (current === next) fail('版本已经是 ' + next + '，不用改。');

  const esc = current.replace(/\./g, '\\.');
  const edits = {
    'package.json': (s) => replaceOrFail('package.json', s, /"version":\s*"[^"]+"/, '"version": "' + next + '"', 1),
    'jielong.js': (s) => replaceOrFail('jielong.js', s, /const VERSION = '[^']+';/, "const VERSION = '" + next + "';", 1),
    'app.js': (s) => replaceOrFail('app.js', s, /const APP_VERSION = '[^']+';/, "const APP_VERSION = '" + next + "';", 1),
    // index.html：两个 ?v=、data-page-version、显示文字 v0.x.y，共 4 处
    // 用函数而不是 '$1' 字符串：replaceOrFail 为了计数用的是回调，'$1' 不会被展开
    'index.html': (s) =>
      replaceOrFail('index.html', s, new RegExp('(\\?v=|data-page-version="|>v)' + esc, 'g'), (m, prefix) => prefix + next, 4),
  };

  // 先全部算好再写，任何一个文件出错都不会留下改了一半的状态
  const results = Object.entries(edits).map(([rel, fn]) => [rel, fn(readFile(rel))]);
  for (const [rel, content] of results) {
    fs.writeFileSync(path.join(ROOT, rel), content, 'utf8');
  }
  console.log('版本 ' + current + ' → ' + next + '，已更新：' + results.map(([rel]) => rel).join('、'));
}

main();
