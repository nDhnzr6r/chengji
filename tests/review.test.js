'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

global.window = {};
require('../assets/store.js');
require('../assets/review.js');
const { Store: S, Review: R } = global.window;

function fixture(t) {
  const state = S.defaultState();
  state.config = structuredClone(S.DEFAULT_CONFIG);
  state.goalHistory = [];
  state.predictions = [];
  state.sample = false;
  state.exams = state.exams.slice(0, 3);
  state.exams.forEach((e, i) => {
    e.date = `2020-01-0${i + 1}`;
    state.config.subjects.forEach((s) => {
      e.scores[s.id] = 70;
    });
  });
  const clock = t.mock.method(S, 'toISO', () => '2020-01-04');
  function advance(date) {
    clock.mock.mockImplementation(() => date);
  }
  function append(id, date, change = 0) {
    const e = structuredClone(state.exams[0]);
    e.id = id;
    e.name = '考试' + id;
    e.date = date;
    e.scores.math += change;
    state.exams.push(e);
    return e;
  }
  return { state, advance, append };
}

test('已有成绩只产生下一场预测，重复打开不重复写入', (t) => {
  const { state, advance } = fixture(t);
  assert.equal(R.capture(null, state), true);
  assert.equal(state.predictions.length, 1);
  assert.equal(state.goalHistory.length, 1);
  assert.equal(R.review(state).error, null);
  assert.equal(R.review(state).range, null);
  assert.equal(R.review(state).pending.value, Math.round(S.pace(state).predict));
  advance('2020-01-05');
  assert.equal(R.capture(null, state), false);
  assert.equal(state.predictions[0].date, '2020-01-04');
  assert.equal(R.goalFor(state, state.exams[1]), null);
  assert.equal(R.capture(null, S.defaultState()), false);
});

test('目标按日期生效，保留单科和名次变化，目标总分可以来自单科合计', (t) => {
  const { state, advance, append } = fixture(t);
  state.config.targetTotal = 0;
  R.capture(null, state);
  const initial = S.targetTotal(state);
  const previous = structuredClone(state);
  advance('2020-01-06');
  const exam = append('a', '2020-01-06');
  state.config.subjects[0].target += 2;
  R.capture(previous, state);
  state.config.targetRankClass += 1;
  R.capture(structuredClone(state), state);
  assert.equal(state.goalHistory.length, 3);
  assert.equal(R.goalFor(state, exam), initial);
  assert.equal(R.goalFor(state, { date: '2020-01-07' }), initial + 2);
  assert.match(R.html(state), /1 场中有 0 场/);
});

test('批量导入只匹配预测日期之后的第一场，修改已知成绩不重算考前预测', (t) => {
  const { state, advance, append } = fixture(t);
  R.capture(null, state);
  const previous = structuredClone(state);
  advance('2020-01-10');
  append('late', '2020-01-09');
  append('same', '2020-01-04');
  append('backfill', '2020-01-02');
  const exam = append('first', '2020-01-06', 6.25);
  R.capture(previous, state);
  const first = R.review(state);
  assert.equal(first.rows.length, 1);
  assert.equal(first.rows[0].exam.id, 'first');
  assert.equal(first.error, 6.25);
  const old = structuredClone(state);
  state.exams[0].scores.math = 30;
  exam.scores.math = 65;
  R.capture(old, state);
  assert.equal(R.review(state).rows[0].value, first.rows[0].value);
  assert.equal(R.review(state).rows[0].difference, -5);
  assert.equal(R.review(state).error, 5);
});

test('实际偏差取绝对值后平均，参考区间限制在零和满分之间', (t) => {
  const { state, advance, append } = fixture(t);
  R.capture(null, state);
  let previous = structuredClone(state);
  advance('2020-01-05');
  append('a', '2020-01-05', 6);
  R.capture(previous, state);
  previous = structuredClone(state);
  advance('2020-01-07');
  append('b', '2020-01-06', R.review(state).pending.value - S.examTotal(state, state.exams[0]) - 4);
  R.capture(previous, state);
  const result = R.review(state);
  assert.equal(result.error, 5);
  assert.deepEqual(result.range, [result.pending.value - 5, result.pending.value + 5]);
  result.pending.value = 1;
  assert.equal(R.review(state).range[0], 0);
  result.pending.value = S.fullTotal(state);
  assert.equal(R.review(state).range[1], S.fullTotal(state));
  const host = {};
  R.mount(host, state);
  assert.match(host.innerHTML, /平均绝对误差/);
  assert.match(host.innerHTML, /参考区间/);
});

test('两种计分方式分别回顾，缺考或成绩未齐时不计入，删除后移除关联预测', (t) => {
  const { state, advance, append } = fixture(t);
  state.config.subjects[0].weighted = true;
  state.exams.forEach((e) => {
    e.adjusted = { chinese: 80 };
  });
  R.capture(null, state);
  const previous = structuredClone(state);
  advance('2020-01-07');
  const e = append('a', '2020-01-06');
  e.adjusted.chinese = 85;
  delete e.scores.math;
  R.capture(previous, state);
  assert.equal(R.review(state).error, null);
  e.scores.math = 70;
  e.absent = ['math'];
  assert.equal(R.review(state).error, null);
  e.absent = [];
  assert.equal(R.review(state).error, 0);
  assert.equal(R.review(S.withMode(state, 'adjusted')).error, 5);
  const old = structuredClone(state);
  state.exams.pop();
  R.capture(old, state);
  assert.equal(
    state.predictions.some((p) => p.examId === e.id),
    false
  );
});

test('备份恢复保留目标和预测，移除无效日期、重复记录和事后预测，转义考试名称', (t) => {
  const { state, advance, append } = fixture(t);
  R.capture(null, state);
  const previous = structuredClone(state);
  advance('2020-01-07');
  append('a', '2020-01-06').name = '<b>期中</b>';
  R.capture(previous, state);
  const input = structuredClone(state);
  input.goalHistory.push(null, { date: '2019-02-30', total: 500 }, { date: '2020-01-08', total: 1 });
  const p = input.predictions[0];
  input.predictions.push(null, p, { ...p, date: '2020-01-06' }, { ...p, examId: 'bad' }, { ...p, value: '<div>' });
  const out = S.normalize(input);
  assert.deepEqual(out.goalHistory, state.goalHistory);
  assert.deepEqual(out.predictions, state.predictions);
  assert.match(R.html(out), /&lt;b&gt;期中/);
  assert.equal(R.capture(null, out), false);
});
