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
    [2, '小红+1', ''],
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

test('"+N" 属于名字（是另一个人），后面的才是备注', () => {
  assert.deepEqual(J.parseEntry('小红+1'), { name: '小红+1', note: '' });
  assert.deepEqual(J.parseEntry('小红 +1'), { name: '小红+1', note: '' });
  assert.deepEqual(J.parseEntry('小红+2 晚到'), { name: '小红+2', note: '晚到' });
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
  const r = J.process('#接龙\n活动\n1. Tom\n2. 张三\n3. tom\n4. 张三 晚到');
  const g = r.groups[0];
  assert.deepEqual(names(g), ['Tom', '张三']);
  assert.equal(g.stats.dupes, 2);
});

test('"张三" 和 "张三+1" 是两个人，不会被去重', () => {
  const r = J.process('#接龙\n活动\n1. 张三\n2. 张三+1\n3. 张三 +1');
  const g = r.groups[0];
  assert.deepEqual(names(g), ['张三', '张三+1']); // "张三+1" 和 "张三 +1" 是同一位朋友
  assert.equal(g.stats.dupes, 1);
});

test('"Jason" 和 "jason z" 是两个人（小写的姓、单字母缩写也算名字）', () => {
  assert.deepEqual(J.parseEntry('jason z'), { name: 'jason z', note: '' });
  assert.deepEqual(J.parseEntry('Jason Z.'), { name: 'Jason Z.', note: '' });
  assert.deepEqual(J.parseEntry('jason zhang'), { name: 'jason zhang', note: '' });
  assert.deepEqual(J.parseEntry('amy chan +1 late'), { name: 'amy chan+1', note: 'late' });
  const g = J.process('#Group Note\nGame\n1. Jason\n2. jason z\n3. jason zhang\n4. kevin wu').groups[0];
  assert.deepEqual(names(g), ['Jason', 'jason z', 'jason zhang', 'kevin wu']);
  assert.equal(g.stats.dupes, 0);
});

test('只是大小写不同的仍算同一人："jason z" 和 "Jason Z"', () => {
  const g = J.process('#Group Note\nGame\n1. jason z\n2. Jason Z').groups[0];
  assert.equal(g.entries.length, 1);
  assert.equal(g.stats.dupes, 1);
});

test('英文名后面的普通小写词仍是备注', () => {
  assert.deepEqual(J.parseEntry('Tom late'), { name: 'Tom', note: 'late' });
  assert.deepEqual(J.parseEntry('Tom maybe'), { name: 'Tom', note: 'maybe' });
  assert.deepEqual(J.parseEntry('Leo out'), { name: 'Leo', note: 'out' });
});

test('微信表情代码和 emoji 不算名字，放进备注保留', () => {
  assert.deepEqual(J.parseEntry('阿明[Rose]'), { name: '阿明', note: '[Rose]' });
  assert.deepEqual(J.parseEntry('阿明[玫瑰][玫瑰]'), { name: '阿明', note: '[玫瑰][玫瑰]' });
  assert.deepEqual(J.parseEntry('[Rose]阿明'), { name: '阿明', note: '[Rose]' });
  assert.deepEqual(J.parseEntry('阿明🌹'), { name: '阿明', note: '🌹' });
  assert.deepEqual(J.parseEntry('阿明👍🏻 晚到'), { name: '阿明', note: '晚到 👍🏻' });
  assert.deepEqual(J.parseEntry('小红[Rose]+1'), { name: '小红+1', note: '[Rose]' });
  assert.deepEqual(J.parseEntry('jason z🌹'), { name: 'jason z', note: '🌹' });
});

test('"阿明" 和 "阿明[Rose]" 是同一个人：不重复、不误标待确认', () => {
  const g = J.process('#接龙\n活动\n1. 阿明\n2. 小红\n---\n#接龙\n活动\n1. 阿明[Rose]\n2. 小红').groups[0];
  assert.deepEqual(g.entries.map((e) => [e.name, e.status]), [['阿明', 'ok'], ['小红', 'ok']]);
  assert.match(J.formatJielong(g), /\n1\. 阿明 \[Rose\]\n2\. 小红$/);
});

test('英文全名整体作名字，同名不同姓不会被误并', () => {
  assert.deepEqual(J.parseEntry('Tom Lee +1'), { name: 'Tom Lee+1', note: '' });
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
      { name: '小红+1', note: '', include: true },
      { name: '  ', note: '', include: true },
    ],
    trailer: ['场地费 AA'],
  });
  assert.equal(out, '#接龙\n周六羽毛球\n地点：社区中心\n\n1. 阿明\n2. 小红+1\n\n场地费 AA');
});

// ---------- 候补 ----------

const waitNames = (g) => J.arrange(g).wait.map((e) => e.name);
const mainNames = (g) => J.arrange(g).main.map((e) => e.name);

test('识别候补区：编号从 1 重新开始，不会混进主名单', () => {
  const v = J.parseVersion('活动\n1. 阿明\n2. 小红\n候补：\n1. 小林\n2. Kevin Wu');
  assert.deepEqual(v.items.filter((i) => !i.wait).map((i) => i.name), ['阿明', '小红']);
  assert.deepEqual(v.items.filter((i) => i.wait).map((i) => i.name), ['小林', 'Kevin Wu']);
  assert.equal(v.waitLabel, '候补');
});

test('候补写在同一行、英文 Waitlist 标题都能识别', () => {
  const a = J.parseVersion('活动\n1. 阿明\n候补：1. 小林 2. 阿芳');
  assert.deepEqual(a.items.filter((i) => i.wait).map((i) => i.name), ['小林', '阿芳']);
  const b = J.parseVersion('活动\n1. 阿明\nWaitlist:\n1. Kevin');
  assert.deepEqual(b.items.filter((i) => i.wait).map((i) => i.name), ['Kevin']);
});

test('"候补规则：…"这类说明不会被当成候补区', () => {
  const v = J.parseVersion('活动\n候补规则：有人退出按顺序递补\n1. 阿明');
  assert.ok(v.header.includes('候补规则：有人退出按顺序递补'));
  assert.equal(v.items[0].wait, false);
});

test('从说明里读出人数上限', () => {
  assert.equal(J.parseLimit(['周六羽毛球', '限 12 人，AA']), 12);
  assert.equal(J.parseLimit(['名额：8人']), 8);
  assert.equal(J.parseLimit(['16人满即止']), 16);
  assert.equal(J.parseLimit(['12/20 下午2点 3号场']), null);
});

test('没有上限时保持原来的候补分区', () => {
  const r = J.process('#接龙\n活动\n1. A\n2. B\n候补\n1. C');
  const g = r.groups[0];
  assert.equal(g.limit, null);
  assert.deepEqual(mainNames(g), ['A', 'B']);
  assert.deepEqual(waitNames(g), ['C']);
});

test('有人退出时候补按顺序递补', () => {
  const r = J.process('#接龙\n活动 限3人\n1. A\n2. B\n3. C 取消\n候补：\n1. D\n2. E');
  const g = r.groups[0];
  assert.equal(g.limit, 3);
  assert.deepEqual(mainNames(g), ['A', 'B', 'D']);
  assert.deepEqual(waitNames(g), ['E']);
});

test('取消勾选也会触发递补', () => {
  const r = J.process('#接龙\n活动 限2人\n1. A\n2. B\n候补：\n1. C');
  const g = r.groups[0];
  g.entries.find((e) => e.name === 'A').include = false;
  assert.deepEqual(mainNames(g), ['B', 'C']);
  assert.deepEqual(waitNames(g), []);
});

test('满员时手动添加的人排到候补末尾，不插队', () => {
  const r = J.process('#接龙\n活动 限2人\n1. A\n2. B\n候补：\n1. C');
  const g = r.groups[0];
  g.entries.push({ name: '新人', note: '', status: 'added', include: true, wait: false });
  assert.deepEqual(mainNames(g), ['A', 'B']);
  assert.deepEqual(waitNames(g), ['C', '新人']);
});

test('主名单超过上限：多出来的人排入候补', () => {
  const r = J.process('#接龙\n活动 限2人\n1. A\n2. B\n3. C');
  assert.deepEqual(waitNames(r.groups[0]), ['C']);
});

test('跨版本：候补被递补进主名单后，排在主名单里', () => {
  const r = J.process(
    '#接龙\n活动\n1. A\n2. B\n候补：\n1. C\n---\n#接龙\n活动\n1. A\n2. C\n候补：\n1. D'
  );
  const g = r.groups[0];
  // B 在新版本里消失（待确认，默认保留）；C 已在主名单；D 在候补
  assert.deepEqual(mainNames(g), ['A', 'B', 'C']);
  assert.deepEqual(waitNames(g), ['D']);
});

test('输出带候补区，沿用原来的候补标题', () => {
  const r = J.process('#接龙\n周六羽毛球 限2人\n1. 阿明\n2. 小红\n替补名单：\n1. 小林');
  assert.equal(
    J.formatJielong(r.groups[0]),
    '#接龙\n周六羽毛球 限2人\n\n1. 阿明\n2. 小红\n\n替补：\n1. 小林'
  );
});

// ---------- 每行一人（"+1" 是帮朋友报的名） ----------

test('每行算一个人："小红+1" 也只占一个名额', () => {
  const r = J.process('#接龙\n活动 限3人\n1. A\n2. 小红\n3. 小红+1\n4. D');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['A', '小红', '小红+1']);
  assert.deepEqual(waitNames(g), ['D']);
});

test('用户的例子：5 行 + 限 6 人 → 候补第 1 位（莉莉）递补进主名单', () => {
  const text = [
    '#接龙', '周六羽毛球 12/20 下午2-4点', '地点：社区中心 3号场', '限 6 人，场地费 AA', '',
    '1. 阿明', '2. 小红 +1', '3. 大伟', '4. 阿芳 5. 阿杰', '',
    '候补：', '1. 莉莉', '2. Kevin Wu', '3. 阿萍', '',
    '接龙助手：https://xyntru.github.io/jielong-helper/',
  ].join('\n');
  const g = J.process(text).groups[0];
  assert.equal(g.limit, 6);
  assert.deepEqual(mainNames(g), ['阿明', '小红+1', '大伟', '阿芳', '阿杰', '莉莉']);
  assert.deepEqual(waitNames(g), ['Kevin Wu', '阿萍']);
  const out = J.formatJielong(g, { helperUrl: 'https://xyntru.github.io/jielong-helper/' });
  assert.match(out, /\n6\. 莉莉\n\n候补：\n1\. Kevin Wu\n2\. 阿萍\n\n接龙助手：/);
});

test('候补里的 "某某+1" 递补时也只占一个名额', () => {
  const r = J.process('#接龙\n活动 限3人\n1. A\n2. B\n3. C 取消\n候补：\n1. D+1\n2. E');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B', 'D+1']);
  assert.deepEqual(waitNames(g), ['E']);
});

// ---------- 用 --- 隔开的候补区 ----------

test('用户的例子：--- 下面没有标题的名单是上面活动的候补', () => {
  const text = [
    '#接龙', '周六羽毛球 12/20 下午2-4点', '地点：社区中心 3号场', '限 6 人，场地费 AA', '',
    '1. 阿明', '2. 小红 +1', '3. 大伟', '4. 阿芳 5. 阿杰',
    '---',
    '1. 莉莉', '2. Kevin Wu', '3. 阿萍', '',
  ].join('\n');
  const r = J.process(text);
  assert.equal(r.groups.length, 1); // 不再多出一个"未命名"接龙
  const g = r.groups[0];
  assert.equal(g.stats.versions, 1);
  // 主名单 5 人、限 6 人 → 候补第 1 位莉莉递补
  assert.deepEqual(mainNames(g), ['阿明', '小红+1', '大伟', '阿芳', '阿杰', '莉莉']);
  assert.deepEqual(waitNames(g), ['Kevin Wu', '阿萍']);
  assert.match(J.formatJielong(g), /\n6\. 莉莉\n\n候补：\n1\. Kevin Wu\n2\. 阿萍$/);
});

test('没有人数上限时，--- 下面的名单原样作为候补', () => {
  const g = J.process('#接龙\n周六羽毛球\n1. A\n2. B\n---\n1. C\n2. D').groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B']);
  assert.deepEqual(waitNames(g), ['C', 'D']);
});

test('英文接龙用 --- 隔开的候补，输出 Waitlist:', () => {
  const g = J.process('#Group Note\nSat Badminton\n1. Alex\n2. Mia\n---\n1. Leo').groups[0];
  assert.deepEqual(waitNames(g), ['Leo']);
  assert.match(J.formatJielong(g), /\n\nWaitlist:\n1\. Leo$/);
});

test('--- 下面的名单大多和上面重复：是另一个版本，不当候补', () => {
  const r = J.process('#接龙\n周六羽毛球\n1. A\n2. B\n3. C\n---\n1. A\n2. B\n3. D');
  const g = r.groups[0];
  assert.equal(r.groups.length, 1);
  assert.equal(g.stats.versions, 2);
  assert.deepEqual(waitNames(g), []);
  assert.deepEqual(names(g), ['A', 'B', 'C', 'D']);
});

test('--- 下面是带标题的完整接龙（不同版本或不同活动），照旧分开处理', () => {
  const r = J.process('#接龙\n周六羽毛球\n1. A\n---\n#接龙\n周日匹克球\n1. B');
  assert.equal(r.groups.length, 2);
  assert.ok(r.groups.every((g) => waitNames(g).length === 0));
});

// ---------- 编号空位表示名额，空的候补区也保留 ----------

test('用户的例子：空着的 "6." 表示一共 6 个名额，输出时保留', () => {
  const text = [
    '#接龙', '周六羽毛球 12/20 下午2-4点', '地点：社区中心 3号场', '场地费 AA', '',
    '1. 阿明', '2. 小红 +1', '3. 大伟', '4. 阿芳 5. 阿杰', '6.',
  ].join('\n');
  const g = J.process(text).groups[0];
  assert.equal(g.limit, 6); // 说明里没写"限 6 人"，由空位推出来
  assert.equal(
    J.formatJielong(g),
    '#接龙\n周六羽毛球 12/20 下午2-4点\n地点：社区中心 3号场\n场地费 AA\n\n1. 阿明\n2. 小红+1\n3. 大伟\n4. 阿芳\n5. 阿杰\n6.'
  );
});

test('多个空位都保留，有人加入后空位相应减少', () => {
  const g = J.process('#接龙\n活动\n1. A\n2.\n3.\n4.').groups[0];
  assert.equal(g.limit, 4);
  assert.match(J.formatJielong(g), /\n1\. A\n2\.\n3\.\n4\.$/);
  g.entries.push({ name: 'B', note: '', status: 'added', include: true, wait: false });
  assert.match(J.formatJielong(g), /\n1\. A\n2\. B\n3\.\n4\.$/);
});

test('说明里写明的上限优先于空位编号', () => {
  const g = J.process('#接龙\n活动 限 3 人\n1. A\n2.\n3.\n4.\n5.').groups[0];
  assert.equal(g.limit, 3);
  assert.match(J.formatJielong(g), /\n1\. A\n2\.\n3\.$/);
});

test('原消息没有空位时，不额外补空位', () => {
  const g = J.process('#接龙\n活动 限 4 人\n1. A\n2. B').groups[0];
  assert.match(J.formatJielong(g), /\n1\. A\n2\. B$/);
});

test('空的候补区（只有"候补："）也保留', () => {
  const g = J.process('#接龙\n活动\n1. A\n2. B\n3.\n\n候补：').groups[0];
  assert.match(J.formatJielong(g), /\n1\. A\n2\. B\n3\.\n\n候补：$/);
});

test('候补区的空位也保留；有人递补后候补区仍按原来的空位数显示', () => {
  const g = J.process('#接龙\n活动\n1. A\n2. B\n3.\n\n候补：\n1. C\n2.').groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B', 'C']); // 3 个名额，C 递补
  assert.match(J.formatJielong(g), /\n1\. A\n2\. B\n3\. C\n\n候补：\n1\.\n2\.$/);
});

test('满员时多出来的人进候补，候补区空位接在后面', () => {
  const g = J.process('#接龙\n活动\n1. A\n2.\n\n候补：\n1. C\n2.\n3.').groups[0];
  g.entries.push({ name: 'B', note: '', status: 'added', include: true, wait: false });
  // 2 个名额：A、C 在主名单；手动加的 B 排到候补
  assert.match(J.formatJielong(g), /\n1\. A\n2\. C\n\n候补：\n1\. B\n2\.\n3\.$/);
});

test('英文接龙：空位和空的 Waitlist 区也保留', () => {
  const g = J.process('#Group Note\nSat Badminton\n1. Alex\n2.\n\nWaitlist:\n1.').groups[0];
  assert.match(J.formatJielong(g), /\n1\. Alex\n2\.\n\nWaitlist:\n1\.$/);
});

test('用户的例子：没写点的 "6" 也是空位；--- 下面的空位是候补区', () => {
  const text = [
    '#接龙', '周六羽毛球 12/20 下午2-4点', '地点：社区中心 3号场', '场地费 AA', '',
    '1. 阿明', '2. 小红 +1', '3. 大伟', '4. 阿芳 5. 阿杰', '6',
    '---', '1. ', '2. ', '3. ', '',
  ].join('\n');
  const r = J.process(text);
  assert.equal(r.groups.length, 1);
  const g = r.groups[0];
  assert.equal(g.limit, 6);
  assert.deepEqual(g.trailer, []); // "6" 不再被当成附注，跑到最后
  assert.equal(
    J.formatJielong(g),
    '#接龙\n周六羽毛球 12/20 下午2-4点\n地点：社区中心 3号场\n场地费 AA\n\n' +
      '1. 阿明\n2. 小红+1\n3. 大伟\n4. 阿芳\n5. 阿杰\n6.\n\n候补：\n1.\n2.\n3.'
  );
});

test('候补区里没写点的空位也认', () => {
  const g = J.process('#接龙\n活动\n1. A\n2\n\n候补：\n1\n2').groups[0];
  assert.match(J.formatJielong(g), /\n1\. A\n2\.\n\n候补：\n1\.\n2\.$/);
});

test('--- 下面全是没写点的空位，也接成候补区', () => {
  const r = J.process('#接龙\n活动\n1. A\n2.\n---\n1\n2');
  assert.equal(r.groups.length, 1);
  assert.match(J.formatJielong(r.groups[0]), /\n\n候补：\n1\.\n2\.$/);
});

test('说明里单独一行的数字、或不接着编号的数字，不当空位', () => {
  const v = J.parseVersion('周六羽毛球\n3\n\n1. A\n2. B\n1');
  assert.ok(v.header.includes('3')); // 名单之前：说明
  assert.ok(v.trailer.includes('1')); // 编号已到 2，"1" 不是接下去的编号：附注
  assert.equal(v.limit, null);
});

// ---------- 编号后面用空格代替点 ----------

test('用户的例子：混着 "2 小红 +1" 这种空格编号', () => {
  const text = [
    '#接龙', '周六羽毛球 12/20 下午2-4点', '地点：社区中心 3号场', '场地费 AA', '',
    '1. 阿明', '2 小红 +1', '3. 大伟', '4. 阿芳 5. 阿杰', '6',
    '---', '1. ', '2. ', '3.',
  ].join('\n');
  const g = J.process(text).groups[0];
  assert.equal(g.limit, 6);
  assert.deepEqual(g.trailer, []);
  assert.equal(
    J.formatJielong(g),
    '#接龙\n周六羽毛球 12/20 下午2-4点\n地点：社区中心 3号场\n场地费 AA\n\n' +
      '1. 阿明\n2. 小红+1\n3. 大伟\n4. 阿芳\n5. 阿杰\n6.\n\n候补：\n1.\n2.\n3.'
  );
});

test('整个名单都用空格编号，主名单和候补都能认', () => {
  const g = J.process('#接龙\n活动\n1 阿明\n2 小红\n3 大伟\n\n候补：\n1 莉莉\n2 Kevin Wu').groups[0];
  assert.deepEqual(mainNames(g), ['阿明', '小红', '大伟']);
  assert.deepEqual(waitNames(g), ['莉莉', 'Kevin Wu']);
});

test('英文名单用空格编号', () => {
  const g = J.process('#Group Note\nSat Badminton\n1 Alex\n2 Mia Chen\n3 Leo').groups[0];
  assert.deepEqual(names(g), ['Alex', 'Mia Chen', 'Leo']);
});

test('说明里的 "3 号场"、"1 小时"，和不接着编号的 "7 点前付款"，都不当名单项', () => {
  const v = J.parseVersion('周六羽毛球\n3 号场\n1 小时\n\n1. 阿明\n2. 小红\n7 点前付款');
  assert.deepEqual(v.items.map((i) => i.name), ['阿明', '小红']);
  assert.ok(v.header.includes('3 号场'));
  assert.ok(v.header.includes('1 小时')); // 下一行不是名单项，所以 "1 小时" 不是名单开头
  assert.ok(v.trailer.includes('7 点前付款'));
});

test('带空位的结果再次粘贴，结果不变', () => {
  const opts = { helperUrl: 'https://example.github.io/jielong-helper/' };
  const first = J.formatJielong(J.process('#接龙\n活动\n1. A\n2.\n3.\n\n候补：\n1.').groups[0], opts);
  assert.equal(J.formatJielong(J.process(first).groups[0], opts), first);
});

// ---------- 句子形式的候补标题 ----------

// 结构仿照真实群消息，名字和邮箱都是虚构的
const REAL_SHAPE = [
  '12 月 23 号 周三  7-9  四个场地，转账邮箱 pay@example.com，转账请备注接龙名字，$15',
  '包场',
  ...Array.from({ length: 15 }, (_, i) => `${i + 1}. P${i + 1}`),
  '16.P16', // 点后面没空格
  '17. P17', '18. P18', '19.  P19', '20. P20',
  '21.  P2+1', // 帮朋友报名
  '22.  P22', '23. P23',
  '24 P24', // 空格代替点
  '',
  '以下进入waiting list',
  '1. W1',
  '2. W2 ',
  '3.',
].join('\n');

test('真实消息结构："以下进入waiting list" 下面是候补，主名单 24 人不被挤掉', () => {
  const g = J.process(REAL_SHAPE).groups[0];
  const main = mainNames(g);
  assert.equal(main.length, 24);
  assert.deepEqual(main.slice(0, 3), ['P1', 'P2', 'P3']); // 候补的人没有插到前面
  assert.deepEqual(main.slice(-4), ['P2+1', 'P22', 'P23', 'P24']);
  assert.deepEqual(waitNames(g), ['W1', 'W2']);
  assert.deepEqual(g.trailer, []);
  assert.equal(g.limit, null); // 空位在候补区里，不代表主名单的名额
  assert.match(J.formatJielong(g), /\n24\. P24\n\n以下进入waiting list\n1\. W1\n2\. W2\n3\.$/);
});

test('真实消息结构：再次粘贴结果不变', () => {
  const first = J.formatJielong(J.process(REAL_SHAPE).groups[0]);
  assert.equal(J.formatJielong(J.process(first).groups[0]), first);
});

test('其他句子形式的候补标题', () => {
  for (const hdr of ['以下候补', '候补名单如下：', '以下为替补', 'Waiting list below:', 'Below is the waitlist']) {
    const g = J.process('#接龙\n活动\n1. A\n2. B\n' + hdr + '\n1. C').groups[0];
    assert.deepEqual(mainNames(g), ['A', 'B'], hdr);
    assert.deepEqual(waitNames(g), ['C'], hdr);
    assert.ok(J.formatJielong(g).includes('\n' + hdr + '\n1. C'), hdr); // 标题原样保留
  }
});

test('名单后提到候补但下面没有名单的句子，仍是附注', () => {
  const v = J.parseVersion('活动\n1. A\n2. B\n候补规则：有人退出按顺序递补');
  assert.ok(v.trailer.includes('候补规则：有人退出按顺序递补'));
  assert.ok(v.items.every((i) => !i.wait));
});

test('名单下面隔一行文字、编号又从 1 开始：第二段当候补，不插进主名单', () => {
  const g = J.process('#接龙\n活动\n1. A\n2. B\n3. C\n下面的请等通知\n1. D\n2. E').groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B', 'C']);
  assert.deepEqual(waitNames(g), ['D', 'E']);
  assert.match(J.formatJielong(g), /\n3\. C\n\n下面的请等通知\n1\. D\n2\. E$/);
});

// ---------- 英文关键词，输出跟随消息语言 ----------

test('识别英文接龙：#Group Note 标签、e.g. 示例行、Max 上限', () => {
  const v = J.parseVersion('#Group Note\nSat Badminton 2-4pm\nMax 6 players\ne.g. Your name\n1. Alex\n2. Mia +1');
  assert.equal(v.tag, '#Group Note');
  assert.equal(v.lang, 'en');
  assert.equal(v.limit, 6);
  assert.deepEqual(v.header, ['Sat Badminton 2-4pm', 'Max 6 players']);
  assert.deepEqual(v.items.map((i) => i.name), ['Alex', 'Mia+1']);
});

test('英文上限的各种写法', () => {
  assert.equal(J.parseLimit(['limit: 12']), 12);
  assert.equal(J.parseLimit(['up to 8 players']), 8);
  assert.equal(J.parseLimit(['16 players max']), 16);
  assert.equal(J.parseLimit(['10 spots only']), 10);
  assert.equal(J.parseLimit(['Court 3, Dec 20, 2-4pm']), null);
});

test('英文退出：备注 out / cancelled，单独一行 "Tom is out" / "Sam can\'t make it"', () => {
  const r = J.process('#Group Note\nGame night\n1. Leo out\n2. Tom\n3. Sam\n4. Amy cancelled\nTom is out\nSam can\'t make it');
  const st = Object.fromEntries(r.groups[0].entries.map((e) => [e.name, e.status]));
  assert.deepEqual(st, { Leo: 'left', Tom: 'left', Sam: 'left', Amy: 'left' });
});

test('英文单词边界：名字或备注里包含 out 的不算退出', () => {
  const r = J.process('#Group Note\nGame night\n1. Scout\n2. Mia outdoor court ok');
  assert.ok(r.groups[0].entries.every((e) => e.status === 'ok'));
});

test('英文候补：Waitlist / Reserves / Standby', () => {
  for (const label of ['Waitlist:', 'Waiting list', 'Reserves:', 'Standby']) {
    const v = J.parseVersion('Game\n1. Alex\n' + label + '\n1. Kevin');
    assert.equal(v.items.find((i) => i.name === 'Kevin').wait, true, label);
  }
});

test('"Reserve the court by Friday" 这类说明不会被当成候补区', () => {
  const v = J.parseVersion('Game\nReserve the court by Friday\n1. Alex');
  assert.ok(v.header.includes('Reserve the court by Friday'));
});

test('输出跟随英文消息：沿用 #Group Note，候补用英文冒号', () => {
  const r = J.process('#Group Note\nSat Badminton\nMax 2\n1. Alex\n2. Mia\n3. Leo');
  const g = r.groups[0];
  assert.equal(g.lang, 'en');
  assert.equal(J.formatJielong(g), '#Group Note\nSat Badminton\nMax 2\n\n1. Alex\n2. Mia\n\nWaitlist:\n1. Leo');
});

test('中文消息里写英文名，仍按中文输出', () => {
  const r = J.process('#接龙\n周六羽毛球 限1人\n1. Alex\n2. Mia');
  const g = r.groups[0];
  assert.equal(g.lang, 'zh');
  assert.match(J.formatJielong(g), /\n候补：\n1\. Mia$/);
});

test('中英混合的多个接龙各自按自己的语言输出', () => {
  const r = J.process('#接龙\n周六羽毛球\n1. 阿明\n---\n#Group Note\nSunday Pickleball\n1. Alex');
  const zh = r.groups.find((g) => g.lang === 'zh');
  const en = r.groups.find((g) => g.lang === 'en');
  assert.ok(J.formatJielong(zh).startsWith('#接龙\n周六羽毛球'));
  assert.ok(J.formatJielong(en).startsWith('#Group Note\nSunday Pickleball'));
});

// ---------- 名字里的候补标记 ----------

test('去掉名字里的候补标记：前缀、后缀、括号、英文', () => {
  const cases = {
    '候补小林': ['小林', ''],
    '候补：小林 +1': ['小林+1', ''],
    '小林候补': ['小林', ''],
    '小林(候补)': ['小林', ''],
    '小林（候补） 晚到': ['小林', '晚到'],
    '【替补】阿萍': ['阿萍', ''],
    '小林 候补 晚到': ['小林', '晚到'],
    'Kevin [waitlist]': ['Kevin', ''],
    'Waitlist - Sam Lee +1': ['Sam Lee+1', ''],
  };
  for (const [raw, [name, note]] of Object.entries(cases)) {
    const v = J.parseVersion('活动\n1. ' + raw);
    assert.equal(v.items.length, 1, raw);
    assert.equal(v.items[0].name, name, raw);
    assert.equal(v.items[0].note, note, raw);
    assert.equal(v.items[0].wait, true, raw);
  }
});

test('带候补标记的人进候补，不占主名单', () => {
  const r = J.process('#接龙\n周六羽毛球\n1. 阿明\n2. 小红\n3. 候补小林\n4. 阿萍(候补)');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['阿明', '小红']);
  assert.deepEqual(waitNames(g), ['小林', '阿萍']);
  assert.match(J.formatJielong(g), /候补：\n1\. 小林\n2\. 阿萍$/);
});

test('有上限时，写了候补标记的人按报名顺序排：名额内的进主名单，后面没写标记的人进候补', () => {
  // 上限 4 人：第 3、4 位自己写了 waiting list，第 5、6 位没写。
  // 先来后到：第 3、4 位在名额内，第 5、6 位才是候补。
  const r = J.process(
    '#接龙\n周四上午\n两块场地上限4人。\n\n1. Amy\n2. Ben\n3. Cara Lin waiting list\n4. Dana Z(waiting list)\n5. Eli\n6. Finn C'
  );
  const g = r.groups[0];
  assert.equal(g.limit, 4);
  assert.deepEqual(mainNames(g), ['Amy', 'Ben', 'Cara Lin', 'Dana Z']);
  assert.deepEqual(waitNames(g), ['Eli', 'Finn C']);
  assert.match(J.formatJielong(g), /3\. Cara Lin\n4\. Dana Z\n\n候补：\n1\. Eli\n2\. Finn C$/);
});

test('有上限时，名额外写了候补标记的人仍排在后来没写标记的人前面', () => {
  const r = J.process('#接龙\n活动 限2人\n1. A\n2. B\n3. 候补C\n4. D');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B']);
  assert.deepEqual(waitNames(g), ['C', 'D']);
});

test('有上限时，候补区的人排在主名单编号里所有人（含写了候补标记的）后面', () => {
  const r = J.process('#接龙\n活动 限3人\n1. A\n2. B(候补)\n3. C\n4. D\n候补：\n1. E');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B', 'C']);
  assert.deepEqual(waitNames(g), ['D', 'E']);
});

test('去掉上限后，写了候补标记的人回到候补', () => {
  const r = J.process('#接龙\n活动 限3人\n1. A\n2. B(候补)\n3. C');
  const g = r.groups[0];
  assert.deepEqual(mainNames(g), ['A', 'B', 'C']);
  g.limit = null; // 页面上把上限清空
  assert.deepEqual(mainNames(g), ['A', 'C']);
  assert.deepEqual(waitNames(g), ['B']);
  assert.deepEqual(J.arrange(g).ordered.map((e) => e.name), ['A', 'C', 'B']);
});

test('同一个人前一版写 "候补小林"、后一版写 "小林"，视为同一人', () => {
  const r = J.process('#接龙\n活动\n1. 阿明\n2. 候补小林\n---\n#接龙\n活动\n1. 阿明\n2. 小林');
  const g = r.groups[0];
  assert.deepEqual(g.entries.map((e) => e.name), ['阿明', '小林']);
  assert.equal(g.entries[1].wait, false); // 最新版本里已经在主名单
});

test('只有"候补"两个字、没有名字的空位被跳过', () => {
  const v = J.parseVersion('活动\n1. 阿明\n2. 候补');
  assert.deepEqual(v.items.map((i) => i.name), ['阿明']);
});

test('英文备注里的 reserve 不是候补标记', () => {
  const v = J.parseVersion('Game\n1. Alex will reserve court');
  assert.equal(v.items[0].wait, false);
  assert.equal(v.items[0].note, 'will reserve court');
});

// ---------- 署名行 ----------

test('结果末尾加"接龙助手：网址"，跟随消息语言', () => {
  const opts = { helperUrl: 'https://example.github.io/jielong-helper/' };
  const zh = J.process('#接龙\n周六羽毛球\n1. 阿明').groups[0];
  assert.ok(J.formatJielong(zh, opts).endsWith('\n\n接龙助手：https://example.github.io/jielong-helper/'));
  const en = J.process('#Group Note\nSat Badminton\n1. Alex').groups[0];
  assert.ok(J.formatJielong(en, opts).endsWith('\n\nSign-up List Helper: https://example.github.io/jielong-helper/'));
  assert.ok(!J.formatJielong(zh).includes('接龙助手')); // 没给网址就不加
});

test('再次粘贴带署名行的结果：署名行被忽略，不会重复累积', () => {
  const opts = { helperUrl: 'https://example.github.io/jielong-helper/' };
  const first = J.formatJielong(J.process('#接龙\n周六羽毛球\n1. 阿明\n\n场地费 AA').groups[0], opts);
  const again = J.formatJielong(J.process(first).groups[0], opts);
  assert.equal(again, first);
  assert.equal((again.match(/接龙助手：/g) || []).length, 1);
});

test('没有名单的输入返回空分组', () => {
  const r = J.process('今天天气不错');
  assert.equal(r.groups.length, 0);
  assert.equal(r.skipped, 1);
});

test('非字符串输入抛出 TypeError', () => {
  assert.throws(() => J.process(null), TypeError);
});
