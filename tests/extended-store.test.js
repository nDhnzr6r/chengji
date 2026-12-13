'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const XLSX = require('../vendor/xlsx.full.min.js');
global.window = {};
require('../assets/store.js');
const S = global.window.Store;

function fixture() {
  return S.normalize({
    sample: false,
    config: {
      scoreMode: 'adjusted',
      subjects: [
        { id: 'a', name: '甲', full: 100, weighted: true },
        { id: 'b', name: '乙', full: 100 }
      ]
    },
    exams: [
      {
        id: 'later',
        name: '第二次',
        date: '2025-12-12',
        scores: { a: 25, b: 30 },
        adjusted: { a: 41.25 },
        ranks: { joint: 77 },
        sizes: { joint: 120 },
        gradeRanks: { a: 16 },
        lines: [{ name: '校线,甲', score: 68.25 }]
      },
      {
        id: 'earlier',
        name: '第一次',
        date: '2025-10-12',
        scores: { a: 30 },
        adjusted: { a: 0 },
        absent: ['b'],
        lines: [{ name: 'constructor', score: 0 }]
      }
    ]
  });
}

test('旧档默认原始分，未填写的分数与零分不同', () => {
  const state = S.normalize({ exams: [{ date: '2025-01-01', scores: { math: null, chinese: ' ', english: 0 } }] });
  assert.equal(state.config.scoreMode, 'raw');
  assert.equal(S.scoreOf(state, state.exams[0], 'math'), undefined);
  assert.equal(S.scoreOf(state, state.exams[0], 'chinese'), undefined);
  assert.equal(S.scoreOf(state, state.exams[0], 'english'), 0);
  assert.deepEqual(state.exams[0].lines, []);
  assert.deepEqual(state.goalHistory, []);
  assert.deepEqual(state.predictions, []);
});

test('赋分须有原始分且科目已启用，缺考、未填和无效赋分分别处理', () => {
  const state = fixture();
  const [exam, first] = state.exams;
  assert.equal(S.scoreOf(state, first, 'a'), 0);
  exam.adjusted.b = 60;
  assert.equal(S.scoreOf(state, exam, 'b'), 30);
  for (const value of [null, '', false, 101, -1, 1.001, Infinity, NaN, undefined]) {
    exam.adjusted.a = value;
    assert.equal(S.scoreOf(state, exam, 'a'), 25);
  }
  exam.adjusted.a = 70;
  exam.absent.push('a');
  assert.equal(S.scoreOf(state, exam, 'a'), undefined);
  exam.absent = [];
  delete exam.scores.a;
  assert.equal(S.scoreOf(state, exam, 'a'), undefined);
});

test('切换计分方式时总分、单科、进退和分布使用同一组分数', () => {
  const state = fixture();
  const raw = S.withMode(state, 'raw');
  const exam = state.exams[0];
  assert.equal(raw.exams, state.exams);
  assert.equal(state.config.scoreMode, 'adjusted');
  assert.equal(S.examTotal(raw, exam), 55);
  assert.equal(S.examTotal(state, exam), 71.25);
  assert.deepEqual(
    S.subjectSeries(state, 'a').map((x) => x.score),
    [0, 41.25]
  );
  assert.equal(S.subjectRows(state, exam)[0].score, 41.25);
  assert.equal(S.changeSince(state, exam).per.a, 41.25);
  assert.equal(S.movers(state).up[0].delta, 41.25);
  assert.equal(S.smoothMovers(state).up[0].delta, 41.25);
  assert.equal(S.contribution(state, exam)[0].value, 41.25);
  assert.deepEqual(S.distribution(state).totals, [0, 71.25]);
  assert.deepEqual(S.distribution(raw).totals, [30, 55]);
});

test('JSON 完整恢复扩展字段并交由历史模块清洗', () => {
  const state = fixture();
  state.goalHistory = [{ id: 'old' }];
  state.predictions = [{ id: 'pred' }];
  let checked = false;
  global.window.Review = {
    normalize(s) {
      assert.deepEqual(s, state);
      checked = true;
    }
  };
  try {
    assert.deepEqual(S.normalize(JSON.parse(JSON.stringify(state))), state);
    assert.ok(checked);
  } finally {
    delete global.window.Review;
  }
});

function excelRows(state) {
  const rows = [S.examHeader(state.config.subjects, state.exams), ...S.examRows(state)];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet(rows), '成绩');
  const bytes = XLSX.write(book, { type: 'array', bookType: 'xlsx' });
  const restored = XLSX.read(bytes, { type: 'array' });
  return XLSX.utils.sheet_to_json(restored.Sheets['成绩'], { header: 1, raw: true, defval: '' });
}

for (const format of ['CSV', 'Excel']) {
  test(format + ' 往返保留原始分、赋分、单科年级名次、联考信息和逐场分数线', () => {
    const state = fixture();
    const rows = format === 'CSV' ? S.parseCSV(S.toCSV(state)) : excelRows(state);
    assert.ok(rows.every((row) => row.length === rows[0].length));
    const result = S.tableToExams(state, rows);
    assert.deepEqual(result.errors, []);
    const [first, later] = result.exams;
    assert.deepEqual(first.lines, state.exams[1].lines);
    assert.deepEqual(first.absent, ['b']);
    assert.deepEqual(first.adjusted, { a: 0 });
    assert.deepEqual(later.lines, state.exams[0].lines);
    assert.deepEqual(later.scores, { a: 25, b: 30 });
    assert.deepEqual(later.adjusted, { a: 41.25 });
    assert.deepEqual(later.gradeRanks, { a: 16 });
    assert.equal(later.ranks.joint, 77);
    assert.equal(later.sizes.joint, 120);
  });
}

test('覆盖导入按名称更新分数线并保留空列，缺考清除赋分和单科年级名次', () => {
  const state = fixture();
  const exam = state.exams[0];
  const rows = [
    ['日期', '名称', '甲', '甲赋分', '分数线:另一条', '分数线:校线,甲'],
    [exam.date, exam.name, 70, 0, 20, 40]
  ];
  S.mergeExams(state, S.tableToExams(state, rows).exams);
  assert.deepEqual(exam.lines, [
    { name: '校线,甲', score: 40 },
    { name: '另一条', score: 20 }
  ]);
  assert.equal(exam.adjusted.a, 0);
  assert.equal(exam.ranks.joint, 77);
  assert.equal(exam.gradeRanks.a, 16);
  rows[1] = [exam.date, exam.name, '缺考'];
  S.mergeExams(state, S.tableToExams(state, rows).exams);
  assert.deepEqual(exam.adjusted, {});
  assert.deepEqual(exam.gradeRanks, {});
  assert.equal(exam.lines.length, 2);
});

test('无效的扩展列给出定位信息，不导入错误行', () => {
  const state = fixture();
  const result = S.tableToExams(state, [
    ['日期', '甲', '甲赋分', '联考排名', '联考人数', '甲年级名次', '分数线:校线'],
    ['2025-01-01', '缺考', 90, 3, 2, 1.5, 220],
    ['2025-01-02', 5, 101],
    ['2025-01-03', 5, 10]
  ]);
  assert.equal(result.exams.length, 1);
  assert.equal(result.errors.length, 5);
  assert.match(result.errors.join(' '), /第 3 行「甲赋分」/);
  assert.match(S.tableToExams(state, [['日期', '甲', '分数线:校线', '分数线：校线']]).errors[0], /重复/);
});

test('检查数据时按本场人数和科目满分判断扩展字段', () => {
  const state = fixture();
  const exam = state.exams[0];
  exam.sizes.grade = 10;
  exam.ranks.joint = 150;
  exam.adjusted.a = -1;
  exam.lines[0].score = 201;
  const issues = S.audit(state)
    .map((x) => x.text)
    .join(' ');
  for (const pattern of [
    /联考排名 150 超过联考人数 120/,
    /甲年级名次 16 超过年级人数 10/,
    /甲赋分/,
    /分数线「校线,甲」/
  ])
    assert.match(issues, pattern);
});
