'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const memory = new Map();
global.window = {
  localStorage: {
    getItem: (k) => memory.get(k) ?? null,
    setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k)
  }
};
require('../assets/store.js');
require('../assets/entry.js');
const { Entry, Store } = global.window;
const state = {
  config: {
    classSize: 42,
    gradeSize: 800,
    scoreMode: 'adjusted',
    subjects: [
      { id: 'a', name: '甲', full: 100, weighted: true },
      { id: 'b', name: '乙', full: 150, weighted: false }
    ]
  }
};
function form(values = {}, lines = [], absent = [], exam) {
  return Entry.validate({ values, lines, absent }, state, exam);
}

test('原始分和赋分保留零分及小数，编辑其他字段时保留隐藏赋分', () => {
  const exam = { adjusted: { a: 9, b: 8 } };
  const { record } = form({ 'subject:a': '0', 'adjusted:a': '0.25', 'subject:b': '30.02' }, [], [], exam);
  assert.deepEqual(record.adjusted, { a: 0.25, b: 8 });
  assert.equal(record.scores.a, 0);
  assert.equal(Store.examTotal(state, record), 30.27);
  assert.deepEqual(exam.adjusted, { a: 9, b: 8 });
  assert.deepEqual(form({ 'subject:a': '20' }, [], [], exam).record.adjusted, { b: 8 });
  assert.equal(form({ 'subject:a': '10', 'adjusted:a': '0' }).record.adjusted.a, 0);
});

test('原始分与赋分检查范围、精度及缺失', () => {
  assert.equal(form({ 'adjusted:a': '7' }).error.field, 'subject:a');
  for (const bad of ['-1', '100.01', '2.123', 'NaN', 'Infinity']) {
    assert.equal(form({ 'subject:a': bad }).error.field, 'subject:a');
    assert.equal(form({ 'subject:a': '50', 'adjusted:a': bad }).error.field, 'adjusted:a');
  }
});

test('缺考清除个人分数和名次，保留班级平均分', () => {
  const { record } = form({ 'subject:a': '50', 'subavg:a': '30.5', 'graderank:a': '60' }, [], ['a'], {
    adjusted: { a: 30 }
  });
  assert.deepEqual(record.scores, {});
  assert.deepEqual(record.adjusted, {});
  assert.deepEqual(record.gradeRanks, {});
  assert.deepEqual(record.subjectAverages, { a: 30.5 });
});

test('分数线数量不限，支持边界分数及特殊名称，拒绝空缺和重名', () => {
  const values = { 'subject:a': '1' };
  const lines = Array.from({ length: 30 }, (_, i) => ({ name: '参考线' + i, score: i + 0.25 }));
  lines.push({ name: '__proto__', score: 0 }, { name: '甲', score: 250 });
  assert.deepEqual(form(values, lines).record.lines, lines);
  for (const name of ['  ', ' 甲 ', '甲'.repeat(Store.LINE_NAME_MAX + 1)])
    assert.equal(form(values, [...lines, { name, score: 1 }]).error.field, 'lineName:32');
  for (const score of ['', -1, 250.1, 15.876])
    assert.equal(form(values, [{ name: '参考', score }]).error.field, 'lineScore:0');
});

test('班级和年级名次按当场人数校验，联考人数可以留空', () => {
  const values = { 'subject:a': '1', 'graderank:a': '801', fGradeSize: '801', fJoint: '8200' };
  const { record } = form(values);
  assert.equal(record.gradeRanks.a, 801);
  assert.equal(record.ranks.joint, 8200);
  assert.deepEqual(record.sizes, { grade: 801 });
  assert.equal(form({ ...values, fGradeSize: '' }).error.field, 'graderank:a');
  assert.equal(form({ ...values, fJointSize: '8199' }).error.field, 'fJoint');
  for (const field of ['fGrade', 'fClass', 'fJoint', 'fJointSize', 'subrank:a', 'graderank:a']) {
    for (const bad of ['0', '-2', '1.25']) assert.equal(form({ ...values, [field]: bad }).error.field, field);
  }
});

test('新增与不同考试的修改草稿相互独立，重新打开可恢复，清除仅影响指定草稿', () => {
  const data = {
    values: { 'subject:b': '0', fName: '试卷' },
    lines: [{ name: '', score: '0.12' }],
    absent: ['a'],
    date: '2025-01-21',
    type: '月考'
  };
  const creation = Entry.draftFor(null);
  const edit = Entry.draftFor({ id: 'first' });
  assert.equal(creation.save(data), true);
  assert.equal(edit.save({ ...data, lines: [] }), true);
  assert.equal(Entry.draftFor({ id: 'second' }).read(), null);
  assert.deepEqual(Entry.draftFor(null).read(), data);
  assert.deepEqual(Entry.draftFor({ id: 'first' }).read().lines, []);
  assert.equal(edit.save(null), true);
  assert.equal(edit.read(), null);
  assert.deepEqual(creation.read(), data);
  assert.equal(Entry.clearDrafts(), true);
  assert.equal(creation.read(), null);
});

test('草稿损坏或存储不可用时仍可打开表单并返回写入失败', () => {
  const draft = Entry.draftFor(null);
  memory.set('scorebook.drafts.v1', '{');
  assert.equal(draft.read(), null);
  const storage = global.window.localStorage;
  try {
    global.window.localStorage = null;
    assert.equal(draft.read(), null);
    assert.equal(draft.save({}), false);
    assert.equal(Entry.clearDrafts(), false);
  } finally {
    global.window.localStorage = storage;
    Entry.clearDrafts();
  }
});
