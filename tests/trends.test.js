'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
global.window = { UI: { mountAll() {} } };
require('../assets/store.js');
require('../assets/charts.js');
require('../assets/trends.js');
const { Trends } = global.window;

function makeState() {
  return {
    config: {
      subjects: [
        { id: 'x', name: '甲', weighted: true, full: 100 },
        { id: 'y', name: '乙', full: 100 }
      ],
      classSize: 40,
      gradeSize: 500
    },
    exams: [0, 12, 18, 26, 34].map((x, i) => ({
      id: String(i),
      date: '2024-03-0' + (i + 1),
      name: '考试' + i,
      scores: { x, y: 10 },
      ranks: { grade: 10, class: 4 },
      averages: { grade: 20, class: 18 }
    }))
  };
}

function display(state, kind, options = {}) {
  const body = { querySelector: () => ({ focus() {} }) };
  const card = { querySelector: (selector) => (selector === '.tr-body' ? body : { setAttribute() {} }) };
  Trends.mount({ querySelector: () => card }, state);
  card.onclick({
    target: {
      closest: () => ({
        dataset: { trKind: kind },
        getAttribute() {
          return 'false';
        },
        setAttribute() {}
      })
    }
  });
  for (const [key, value] of Object.entries(options)) card.onchange({ target: { dataset: { trSelect: key }, value } });
  return body.innerHTML;
}

test('滚动平均按照时间顺序计算，仅显示完整窗口', () => {
  const state = makeState();
  state.exams.reverse();
  const html = Trends.html(state);
  assert.match(html, /<td>44分<\/td><td>36分<\/td><td>28分<\/td>/);
  assert.match(html, /<td>28分<\/td><td>20分<\/td><td>—<\/td>/);
  state.exams[2].scores = {};
  assert.doesNotMatch(Trends.html(state), /<td>36分<\/td><td>28分/);
  state.exams.length = 1;
  assert.match(Trends.html(state), /cx="50%"/);
  state.exams.length = 0;
  assert.doesNotMatch(Trends.html(state), /<svg/);
});

test('缺考或漏填不能按部分总分计算达线、滚动平均、赋分总分及平均分差', () => {
  const state = makeState();
  for (const exam of state.exams) {
    exam.lines = [{ name: '甲', score: 10 }];
    exam.adjusted = { x: 5 };
  }
  delete state.exams[1].scores.y;
  state.exams[3].absent = ['y'];
  assert.match(display(state, 'lines'), /甲<\/th><td>3<\/td><td>3<\/td><td>100.0%/);
  assert.match(Trends.html(state), /<td>44分<\/td><td>—<\/td><td>—<\/td>/);
  for (const kind of ['peers', 'adjusted']) {
    const html = display(state, kind);
    assert.match(html, /考试1<\/th><td>—<\/td><td>—/);
    assert.match(html, /考试3<\/th><td>—<\/td><td>—/);
  }
  assert.match(display(state, 'adjusted', { index: 1 }), /考试1<\/th><td>12分<\/td><td>5分/);
});

test('同名分数线逐场比较，等于分数线视为达线，缺失场次不计入分母', () => {
  const state = makeState();
  state.exams[0].lines = [{ name: '<甲>', score: 10 }];
  state.exams[2].lines = [
    { name: '<甲>', score: 31 },
    { name: '乙', score: 25 }
  ];
  state.exams[3].lines = [{ name: '<甲>', score: 20 }];
  state.exams[3].scores = {};
  const html = display(state, 'lines', { gap: 1 });
  assert.match(html, /&lt;甲&gt;<\/th><td>2<\/td><td>1<\/td><td>50.0%/);
  assert.match(html, /−3分/);
  assert.doesNotMatch(html, /<甲>/);
  assert.match(display(state, 'lines', { index: 1, gap: 1 }), /\+3分/);
});

test('赋分同时支持总分和单科，不将未填赋分计成零分差', () => {
  const state = makeState();
  state.config.scoreMode = 'adjusted';
  state.exams[0].adjusted = { x: 5 };
  state.exams[2].adjusted = { x: 17.9 };
  state.exams[2].absent = ['x'];
  assert.match(display(state, 'adjusted'), /<td>10分<\/td><td>15分/);
  assert.match(display(state, 'adjusted', { index: 1 }), /<td>0分<\/td><td>5分/);
  const html = display(state, 'adjusted', { index: 1, gap: 1 });
  assert.match(html, /\+5分/);
  assert.equal((html.match(/<circle/g) || []).length, 1);
  assert.equal(state.config.scoreMode, 'adjusted');
});

test('排名按当场人数计算，联考无人数时仍可查看名次和单科年级名次', () => {
  const state = makeState();
  state.exams[0].sizes = { grade: 100, class: 20, joint: 300 };
  state.exams[0].ranks.joint = 9;
  state.exams[1].ranks.joint = 12;
  state.exams[1].gradeRanks = { x: 15 };
  const html = display(state, 'ratio');
  assert.match(html, /<td>10%<\/td><td>20%<\/td><td>3%/);
  assert.match(html, /<td>2%<\/td><td>10%<\/td><td>—/);
  assert.match(display(state, 'rank'), /<td>12名/);
  assert.match(display(state, 'rank', { index: 1 }), /<td>15名/);
});

test('平均分差保留正负方向，缺少平均分时断开折线', () => {
  const state = makeState();
  state.exams[1].averages = {};
  const html = display(state, 'peers');
  assert.match(html, /<td>−8分<\/td><td>−10分/);
  assert.match(html, /d="M0 [\d.]+M50 /);
  assert.match(html, /\+26分/);
});
