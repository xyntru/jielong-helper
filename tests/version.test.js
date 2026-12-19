// 检查所有地方的版本号一致：不一致会导致"新页面配旧脚本"，浏览器缓存问题又会出现。
// 修复方法：npm run bump -- <新版本>
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

test('package.json、jielong.js、app.js、index.html 的版本号一致', () => {
  const pkg = JSON.parse(read('package.json')).version;
  const core = require('../jielong.js').VERSION;
  const app = (read('app.js').match(/const APP_VERSION = '([^']+)';/) || [])[1];
  const html = read('index.html');
  const scriptVersions = [...html.matchAll(/src="(?:jielong|app)\.js\?v=([^"]+)"/g)].map((m) => m[1]);
  const pageVersion = (html.match(/data-page-version="([^"]+)"/) || [])[1];
  const shownVersion = (html.match(/id="version"[^>]*>v([^<]+)</) || [])[1];

  assert.match(pkg, /^\d+\.\d+\.\d+$/);
  assert.equal(core, pkg, 'jielong.js VERSION');
  assert.equal(app, pkg, 'app.js APP_VERSION');
  assert.deepEqual(scriptVersions, [pkg, pkg], 'index.html 的 ?v=');
  assert.equal(pageVersion, pkg, 'index.html data-page-version');
  assert.equal(shownVersion, pkg, 'index.html 显示的版本');
});
