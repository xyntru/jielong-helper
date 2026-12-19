// 运行：node --test   （需要 Node 18+，无第三方依赖）
// 测试数据全部是虚构名字，不要把真实群成员的接龙提交进仓库。
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const J = require('../jielong.js');

const names = (group) => group.entries.filter((e) => e.include).map((e) => e.name);

test('解析标准微信接龙：标题、说明、名单', () => {
  const v = J.parseVersion('#接龙\n周六羽毛球\n地点：社区中心\n例 张三\n\n1. 阿明\n2. 小红 +1\n3. ');
  assert.equal(v.title, '周六羽毛球');
  assert.deepEqual(v.header, ['周六羽毛球', '地点：社区中心']);
  assert.deepEqual(v.items.map((i) => [i.num, i.name, i.note]), [
    [1, '阿明', ''],
    [2, '小红', '+1'],
  ]); // 例 行和空位 "3. " 被忽略
});

test('统一各种编号写法：全角数字、顿号、全角点、圈号', () => {
  const v = J.parseVersion('活动\n１、阿明\n2．小红\n③大伟\n4) 阿杰');
  assert.deepEqual(v.items.map((i) => [i.num, i.name]), [
    [1, '阿明'],
    [2, '小红'],
    [3, '大伟'],
    [4, '阿杰'],
  ]);
});

test('日期、时间、小数不会被误判为名单项', () => {
  const v = J.parseVersion('周六羽毛球\n12.20 14:00-16:00\n1.5小时\n\n1. 阿明');
  assert.deepEqual(v.header, ['周六羽毛球', '12.20 14:00-16:00', '1.5小时']);
  assert.equal(v.items.length, 1);
});

test('一行挤了多项（有空格 / 无空格）都能拆开', () => {
  const a = J.parseVersion('活动\n3. 王五 4. 赵六');
  assert.deepEqual(a.items.map((i) => i.name), ['王五', '赵六']);
  const b = J.parseVersion('活动\n3.王五4.赵六');
  assert.deepEqual(b.items.map((i) => i.name), ['王五', '赵六']);
});

test('名字后直接跟 +1 也能分出备注', () => {
  assert.deepEqual(J.parseEntry('小红+1'), { name: '小红', note: '+1' });
  assert.deepEqual(J.parseEntry('小红（带朋友）'), { name: '小红', note: '（带朋友）' });
  assert.equal(J.parseEntry('   '), null);
});

test('编号跳跃时重新连续编号', () => {
  const r = J.process('#接龙\n活动\n1. 阿明\n2. 小红\n5. 大伟\n9. 阿杰');
  const out = J.formatJielong(r.groups[0]);
  assert.match(out, /1\. 阿明\n2\. 小红\n3\. 大伟\n4\. 阿杰/);
});

test('名字被覆盖丢失：并集保留，标为待确认，顺序按先来后到', () => {
  const r = J.process('#接龙\n活动\n1. 阿明\n2. 小红\n3. 大伟\n---\n#接龙\n活动\n1. 阿明\n2. 小红\n3. 阿杰');
  assert.equal(r.groups.length, 1);
  const g = r.groups[0];
  assert.deepEqual(names(g), ['阿明', '小红', '大伟', '阿杰']);
  assert.equal(g.entries.find((e) => e.name === '大伟').status, 'missing');
  assert.equal(g.entries.find((e) => e.name === '阿杰').status, 'ok');
  assert.equal(g.stats.missing, 1);
});

test('中间有人退出导致后面的人编号前移，顺序仍正确', () => {
  const r = J.process('#接龙\n活动\n1. A\n2. B\n3. C\n4. D\n---\n#接龙\n活动\n1. A\n2. C\n3. D\n4. E');
  assert.deepEqual(names(r.groups[0]), ['A', 'B', 'C', 'D', 'E']);
});

test('备注里的退出信号：默认移除', () => {
  const r = J.process('#接龙\n活动\n1. 阿明\n2. 老周 取消');
  const zhou = r.groups[0].entries.find((e) => e.name === '老周');
  assert.equal(zhou.status, 'left');
  assert.equal(zhou.include, false);
});

test('名单后的退出声明、单独粘贴的退出消息都生效', () => {
  const r1 = J.process('#接龙\n活动\n1. 阿明\n2. 小红\n小红退出');
  assert.equal(r1.groups[0].entries.find((e) => e.name === '小红').status, 'left');
  const r2 = J.process('#接龙\n活动\n1. 阿明\n2. 小红\n---\n@阿明 请假');
  assert.equal(r2.groups[0].entries.find((e) => e.name === '阿明').status, 'left');
});

test('说明里的"下雨取消"不会被当成有人退出', () => {
  const r = J.process('#接龙\n周六羽毛球\n下雨取消\n1. 下雨');
  assert.equal(r.groups[0].entries[0].status, 'ok');
  assert.ok(r.groups[0].header.includes('下雨取消'));
});

test('退出后又在更新的版本里报名，以报名为准', () => {
  const r = J.process('#接龙\n活动\n1. 阿明 取消\n---\n#接龙\n活动\n1. 阿明');
  assert.equal(r.groups[0].entries[0].status, 'ok');
});

test('去重忽略大小写和备注差异', () => {
  const r = J.process('#接龙\n活动\n1. Tom\n2. 张三\n3. tom\n4. 张三 +1');
  const g = r.groups[0];
  assert.deepEqual(names(g), ['Tom', '张三']);
  assert.equal(g.stats.dupes, 2);
});

test('英文全名整体作名字，同名不同姓不会被误并', () => {
  assert.deepEqual(J.parseEntry('Tom Lee +1'), { name: 'Tom Lee', note: '+1' });
  assert.deepEqual(J.parseEntry('Tom 带朋友'), { name: 'Tom', note: '带朋友' });
  assert.deepEqual(J.parseEntry('Tom late'), { name: 'Tom', note: 'late' });
  const r = J.process('#接龙\n活动\n1. Tom Lee\n2. Tom Wang');
  assert.deepEqual(names(r.groups[0]), ['Tom Lee', 'Tom Wang']);
});

test('多个接龙混在一起：按标题分组', () => {
  const r = J.process(
    '#接龙\n周六羽毛球 下午2点\n1. 阿明\n2. 小红\n' +
      '#接龙\n周日匹克球 上午10点\n1. 阿明\n2. 小林\n' +
      '#接龙\n周六羽毛球 下午2点 已满\n1. 阿明\n2. 小红\n3. 大伟'
  );
  assert.equal(r.groups.length, 2);
  const sat = r.groups.find((g) => g.title.includes('羽毛球'));
  const sun = r.groups.find((g) => g.title.includes('匹克球'));
  assert.equal(sat.stats.versions, 2);
  assert.deepEqual(names(sat), ['阿明', '小红', '大伟']);
  assert.deepEqual(names(sun), ['阿明', '小林']);
});

test('相同球友、不同日期的两场不会被误并', () => {
  const r = J.process('#接龙\n周六羽毛球\n1. A\n2. B\n---\n#接龙\n周日羽毛球\n1. A\n2. B');
  assert.equal(r.groups.length, 2);
});

test('说明里自带编号规则，名单从 1 重新开始：规则归回说明', () => {
  const v = J.parseVersion('周六羽毛球\n1、请自带球拍，准时到场\n2、费用现场AA结算\n\n1. 阿明\n2. 小红');
  assert.deepEqual(v.items.map((i) => i.name), ['阿明', '小红']);
  assert.ok(v.header.some((l) => l.includes('自带球拍')));
});

test('名单编号重新从 1 开始（不像规则）：两段都当名单', () => {
  const v = J.parseVersion('活动\n1. 阿明\n2. 小红\n1. 大伟');
  assert.deepEqual(v.items.map((i) => i.name), ['阿明', '小红', '大伟']);
});

test('输出格式：标题、说明、名单、附注', () => {
  const out = J.formatJielong({
    header: ['周六羽毛球', '地点：社区中心'],
    entries: [
      { name: '阿明', note: '', include: true },
      { name: '老周', note: '取消', include: false },
      { name: '小红', note: '+1', include: true },
      { name: '  ', note: '', include: true },
    ],
    trailer: ['场地费 AA'],
  });
  assert.equal(out, '#接龙\n周六羽毛球\n地点：社区中心\n\n1. 阿明\n2. 小红 +1\n\n场地费 AA');
});

test('没有名单的输入返回空分组', () => {
  const r = J.process('今天天气不错');
  assert.equal(r.groups.length, 0);
  assert.equal(r.skipped, 1);
});

test('非字符串输入抛出 TypeError', () => {
  assert.throws(() => J.process(null), TypeError);
});
