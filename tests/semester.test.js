'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
global.window = { Review: { goalFor: (_, exam) => exam.goal ?? null } };
require('../assets/store.js');
require('../assets/semester.js');
const { Store, Semester } = global.window;

function exam(id, date, score, goal) {
  return { id, date, name: id, type: '月考', scores: { a: score }, ranks: {}, goal };
}

function data(...exams) {
  const { config } = Store.defaultState();
  config.enrollYear = 2023;
  config.subjects = [{ id: 'a', name: '甲科', full: 100, weighted: true }];
  return { config, exams };
}

test('没有考试时不生成空的日历与打印按钮', () => {
  const html = Semester.html(data());
  assert.match(html, /暂无考试记录/);
  assert.doesNotMatch(html, /data-print-term/);
});

test('闰年二月同日多场保留各自的详情入口，名称和链接属性转义', () => {
  const first = exam('a"', '2024-02-29', 0, 65);
  first.name = '<数学>';
  const html = Semester.html(data(first, exam('b', '2024-02-29', 73.5, 75)));
  assert.match(html, /2024 年 2 月 · 2 场/);
  assert.equal(html.match(/data-day="2024-02-29"/g).length, 1);
  assert.equal(html.match(/data-date="2024-02-29"/g).length, 2);
  assert.match(html, /href="#\/exam\/a&quot;"/);
  assert.match(html, /href="#\/exam\/b"/);
  assert.match(html, /&lt;数学&gt;/);
  assert.doesNotMatch(html, /<数学>/);
});

test('学期按时间排列，历史目标统计只使用有目标的考试，首末变化保留零分和小数', () => {
  const state = data(
    exam('末场', '2024-04-10', 71.35, 71.35),
    exam('上学期', '2024-01-01', 65, 65),
    exam('首场', '2024-02-09', 0),
    exam('期中', '2024-03-02', 70, 71)
  );
  const html = Semester.html(state);
  assert.equal(html.match(/<option /g).length, 2);
  assert.doesNotMatch(html, /上学期/);
  assert.match(html, /<dd>\+71.35<\/dd>/);
  assert.match(html, /<dd>1 \/ 2 场<\/dd>/);
  assert.match(html, /1 场没有当时的目标/);
  assert.match(html, /甲科<\/th><td>3<\/td><td>47.12<\/td>/);
});

test('赋分与原始分分别计算，各科不统计缺考和未填，类型筛选同时影响日历与报告', () => {
  const first = exam('一', '2024-02-10', 50, 60);
  first.adjusted = { a: 65 };
  const absent = exam('二', '2024-02-11', 40);
  absent.goal = 60;
  absent.absent = ['a'];
  const other = exam('四', '2024-02-15', 70);
  other.type = '模拟';
  const state = data(first, absent, exam('三', '2024-02-12', undefined), other);
  state.filter = '月考';
  assert.match(Semester.html(state), /甲科<\/th><td>1<\/td><td>50<\/td>/);
  state.config.scoreMode = 'adjusted';
  const html = Semester.html(state);
  assert.match(html, /甲科<\/th><td>1<\/td><td>65<\/td>/);
  assert.match(html, /平均总分<\/dt><dd>65<\/dd>/);
  assert.match(html, /2 场成绩不完整/);
  assert.match(html, /<dd>1 \/ 1 场<\/dd>/);
  assert.match(html, /2024 年 2 月 · 3 场/);
  assert.doesNotMatch(html, /2024-02-15/);
});

test('跨年翻月与切换学期分别更新，单场考试不显示虚构变化', () => {
  const state = data(exam('起点', '2024-07-01', 20), exam('末场', '2024-12-31', 65));
  const nodes = {
    '[data-calendar]': {},
    '.term-report': {},
    '[data-term]': {},
    '[data-print-term]': {},
    '.term-calendar': {}
  };
  Semester.mount({ querySelector: (key) => nodes[key] }, state);
  function move(step) {
    nodes['.term-calendar'].onclick({
      target: { closest: () => ({ hasAttribute: (name) => name === 'data-month', getAttribute: () => String(step) }) }
    });
    return nodes['[data-calendar]'].innerHTML;
  }
  assert.match(move(1), /2025 年 1 月 · 0 场/);
  assert.match(move(-1), /2024 年 12 月 · 1 场/);
  nodes['[data-term]'].value = Store.groupBySemester(state)[0].key;
  nodes['[data-term]'].onchange();
  assert.match(nodes['.term-report'].innerHTML, /起点/);
  assert.match(nodes['.term-report'].innerHTML, /仅有一场记录/);
  assert.doesNotMatch(nodes['.term-report'].innerHTML, /2024-12-31/);
  assert.match(nodes['[data-calendar]'].innerHTML, /2024 年 12 月/);
});
