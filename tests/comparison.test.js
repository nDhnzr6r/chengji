'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const memory = new Map();
global.window = {
  localStorage: { getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, value) }
};
require('../assets/store.js');
require('../assets/comparison.js');
const { Comparison: C, Store: S } = global.window;
const key = 'scorebook.comparison.v1';
test.beforeEach(() => memory.clear());

function fixture() {
  const state = S.defaultState();
  state.config.subjects = [
    { id: 'x', name: '甲', full: 120, weighted: true },
    { id: 'y', name: '乙', full: 80 }
  ];
  state.exams = [
    [10, 20],
    [20.1, 30.2],
    [40, 60],
    [35.6, 24.7]
  ]
    .map(([x, y], i) => ({
      id: String(i),
      name: '场次' + i,
      date: `2025-05-0${i + 1}`,
      scores: { x, y }
    }))
    .reverse();
  return state;
}

test('默认最近三场按日期排列，合计变化等于各科贡献之和', () => {
  const html = C.html(fixture());
  assert.match(html, /已选 3 场 · 2 科/);
  assert.match(html, /<tbody>.*场次1.*场次2.*场次3.*<\/tbody>/);
  assert.doesNotMatch(html, /<tbody>.*场次0/);
  assert.match(html, /组合满分 200 分 · 3 场平均 70.2 分/);
  assert.match(html, /共增加 15.5 分，减少 5.5 分，合计变化 \+10 分/);
  assert.match(html, /<tfoot>.*>\+15.5<.*>−5.5<.*>\+10</);
  assert.match(html, />−39.7</);
});

test('恢复自选的不连续场次及科目，赋分按模式读取并保留真实零分', () => {
  const state = fixture();
  state.exams[0].adjusted = { x: 0 };
  memory.set(key, JSON.stringify({ exams: ['3', '0'], subjects: ['x'] }));
  assert.match(C.html(state), /合计变化 \+25.6 分/);
  state.config.scoreMode = 'adjusted';
  const html = C.html(state);
  assert.match(html, /已选 2 场 · 1 科/);
  assert.match(html, /组合满分 120 分 · 2 场平均 5 分/);
  assert.match(html, /<strong>0<\/strong><\/td><td>0.0%/);
  assert.match(html, /合计变化 −10 分/);
});

test('缺考和未填分别标明，保留可比科目并排除不完整合计', () => {
  const state = fixture();
  state.exams[0].absent = ['y'];
  delete state.exams[1].scores.x;
  const html = C.html(state);
  assert.match(html, />未填</);
  assert.match(html, />缺考</);
  assert.match(html, /1 场平均 50.3 分/);
  assert.match(html, /<tfoot>.*>\+15.5<.*>—<.*>—</);
  assert.doesNotMatch(html, /合计变化 [−+0-9]|NaN|undefined/);
});

test('零场、一场、清空选择、失效选择和异常存储均可渲染，名称安全转义', () => {
  const state = fixture();
  state.exams.length = 1;
  state.exams[0].name = '<a>';
  state.config.subjects[0].name = '<b>';
  for (const value of ['{', JSON.stringify({ exams: ['deleted'] })]) {
    memory.set(key, value);
    const html = C.html(state);
    assert.match(html, /已选 1 场/);
    assert.match(html, /&lt;a&gt;/);
    assert.match(html, /&lt;b&gt;/);
    assert.doesNotMatch(html, /<tfoot>|<a>|<b>/);
  }
  memory.set(key, JSON.stringify({ subjects: [] }));
  assert.match(C.html(state), /请选择至少一场考试和一个科目/);
  state.exams = [];
  assert.equal(C.html(state), '');
});

test('切换场次后保存科目组合，写入失败时仍然更新当页', () => {
  const state = fixture();
  const exams = state.exams.map((exam) => ({ value: exam.id, checked: false }));
  const status = {};
  const results = {};
  const panel = {
    querySelector(selector) {
      return selector === '.multi-results' ? results : status;
    },
    querySelectorAll(selector) {
      if (selector.includes('subjects')) return [{ value: 'y' }];
      return selector.includes(':checked') ? exams.filter((input) => input.checked) : exams;
    }
  };
  C.mount({ querySelector: () => panel }, state);
  const click = (action) => panel.onclick({ target: { getAttribute: () => action } });
  click('all');
  assert.match(C.html(state), /已选 4 场 · 1 科/);
  click('clear');
  assert.match(results.innerHTML, /请选择至少一场/);
  click('recent');
  assert.match(C.html(state), /已选 3 场 · 1 科/);
  exams[1].checked = false;
  panel.onchange();
  assert.match(C.html(state), /已选 2 场 · 1 科/);
  const write = S.writeKey;
  try {
    S.writeKey = () => false;
    click('all');
    assert.match(status.textContent, /未能保存选择/);
    assert.match(results.innerHTML, /4 场平均/);
  } finally {
    S.writeKey = write;
  }
});
