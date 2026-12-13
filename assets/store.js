/* 数据层：成绩模型、本地存储、导入导出 */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'scorebook.v2';
  var BROKEN_KEY = STORAGE_KEY + '.broken';
  var ACK_KEY = STORAGE_KEY + '.ack';
  var THEME_KEY = 'scorebook.theme';
  var PALETTE_KEY = 'scorebook.palette';
  var THEME_TOGGLE_KEY = 'scorebook.theme.toggle';

  var DEFAULT_TYPE = '月考';
  var TYPE_NAME_MAX = 8;
  var LINE_NAME_MAX = 64;
  var SUBJECT_FULL_MAX = 300;
  var PASS_RATE_DEFAULT = 60;
  var GOOD_RATE_DEFAULT = 85;
  var ABSENT_TEXT = '缺考';
  var ACK_MAX = 200;

  /* 分数和名次对不上时用的两条界线：过了一半算靠后，进了前十分之一算靠前 */
  var BACK_SHARE = 50;
  var TOP_SHARE = 10;

  var DEFAULT_CONFIG = {
    scoreMode: 'raw',
    className: '高二（7）班',
    classSize: 45,
    gradeSize: 620,
    enrollYear: 2025,
    targetTotal: 640,
    targetRankClass: 5,
    targetRankGrade: 100,
    remainingExams: 3,
    passRate: PASS_RATE_DEFAULT,
    goodRate: GOOD_RATE_DEFAULT,
    types: ['月考', '期中', '期末', '联考', '模拟'],
    subjects: [
      { id: 'chinese', name: '语文', full: 150, target: 122 },
      { id: 'math', name: '数学', full: 150, target: 132 },
      { id: 'english', name: '英语', full: 150, target: 130 },
      { id: 'physics', name: '物理', full: 100, target: 80 },
      { id: 'chemistry', name: '化学', full: 100, target: 84 },
      { id: 'biology', name: '生物', full: 100, target: 92 }
    ]
  };

  var SAMPLE = {
    sample: true,
    goalHistory: [
      {
        date: '2025-09-20',
        total: 540,
        classRank: 15,
        gradeRank: 200,
        targets: { chinese: 110, math: 115, english: 115, physics: 70, chemistry: 75, biology: 75 }
      },
      {
        date: '2026-02-28',
        total: 590,
        classRank: 10,
        gradeRank: 150,
        targets: { chinese: 115, math: 120, english: 120, physics: 72, chemistry: 80, biology: 80 }
      },
      {
        date: '2026-09-05',
        total: 620,
        classRank: 6,
        gradeRank: 110,
        targets: { chinese: 120, math: 128, english: 126, physics: 74, chemistry: 84, biology: 90 }
      },
      {
        date: '2026-12-14',
        total: 640,
        classRank: 5,
        gradeRank: 100,
        targets: { chinese: 122, math: 132, english: 130, physics: 80, chemistry: 84, biology: 92 }
      }
    ],
    predictions: [
      { date: '2026-04-20', mode: 'raw', value: 565, examId: 'f07', weighted: [] },
      { date: '2026-05-18', mode: 'raw', value: 578, examId: 'f08', weighted: [] },
      { date: '2026-07-02', mode: 'adjusted', value: 600, examId: 'f10', weighted: ['chemistry', 'biology'] },
      { date: '2026-11-02', mode: 'adjusted', value: 618, examId: 'f14', weighted: ['chemistry', 'biology'] },
      { date: '2026-12-06', mode: 'adjusted', value: 624, examId: 'f16', weighted: ['chemistry', 'biology'] },
      { date: '2026-12-14', mode: 'raw', value: 607, examId: null, weighted: [] },
      { date: '2026-12-14', mode: 'adjusted', value: 629, examId: null, weighted: ['chemistry', 'biology'] }
    ],
    config: {
      scoreMode: 'raw',
      className: '高二（7）班',
      classSize: 45,
      gradeSize: 620,
      enrollYear: 2025,
      targetTotal: 640,
      targetRankClass: 5,
      targetRankGrade: 100,
      remainingExams: 3,
      passRate: 60,
      goodRate: 85,
      types: ['月考', '期中', '期末', '联考', '模拟', '周测'],
      subjects: [
        { id: 'chinese', name: '语文', full: 150, target: 122 },
        { id: 'math', name: '数学', full: 150, target: 132 },
        { id: 'english', name: '英语', full: 150, target: 130 },
        { id: 'physics', name: '物理', full: 100, target: 80 },
        { id: 'chemistry', name: '化学', full: 100, target: 84, weighted: true },
        { id: 'biology', name: '生物', full: 100, target: 92, weighted: true }
      ]
    },
    exams: [
      {
        id: 'f01',
        name: '高一上 · 第一次月考',
        date: '2025-09-26',
        type: '月考',
        scores: { chinese: 104, math: 98, english: 110, physics: 60, chemistry: 63, biology: 65 },
        adjusted: { chemistry: 74, biology: 76 },
        ranks: { class: 20, grade: 280 },
        averages: { class: 500, grade: 495, top: 706 },
        subjectRanks: { chinese: 17, math: 20, english: 15, physics: 23, chemistry: 21, biology: 20 },
        subjectAverages: { chinese: 94, math: 93, english: 94, physics: 62, chemistry: 73, biology: 75 }
      },
      {
        id: 'f02',
        name: '高一上 · 第二次月考',
        date: '2025-10-17',
        type: '月考',
        scores: { chinese: 106, math: 102, english: 112, physics: 61, chemistry: 65, biology: 66 },
        adjusted: { chemistry: 76, biology: 77 },
        ranks: { class: 18, grade: 256 },
        averages: { class: 505, grade: 500, top: 708 },
        subjectRanks: { chinese: 17, math: 18, english: 14, physics: 22, chemistry: 20, biology: 19 },
        subjectAverages: { chinese: 95, math: 94, english: 95, physics: 62, chemistry: 75, biology: 76 }
      },
      {
        id: 'f03',
        name: '高一上 · 期中考试',
        date: '2025-11-14',
        type: '期中',
        scores: { chinese: 110, math: 105, english: 114, physics: 64, chemistry: 67, biology: 68 },
        adjusted: { chemistry: 78, biology: 79 },
        ranks: { class: 15, grade: 231 },
        averages: { class: 512, grade: 507, top: 710 },
        subjectRanks: { chinese: 15, math: 17, english: 13, physics: 20, chemistry: 19, biology: 18 },
        subjectAverages: { chinese: 93, math: 93, english: 94, physics: 61, chemistry: 77, biology: 78 }
      },
      {
        id: 'f04',
        name: '高一上 · 第三次月考',
        date: '2025-12-12',
        type: '月考',
        scores: { chinese: 107, math: 100, english: 113, physics: 63, chemistry: 68, biology: 70 },
        adjusted: { chemistry: 79, biology: 81 },
        ranks: { class: 17, grade: 248 },
        averages: { class: 518, grade: 513, top: 709 },
        subjectRanks: { chinese: 16, math: 19, english: 14, physics: 21, chemistry: 18, biology: 17 },
        subjectAverages: { chinese: 96, math: 95, english: 96, physics: 63, chemistry: 78, biology: 80 }
      },
      {
        id: 'f05',
        name: '高一上 · 期末考试',
        date: '2026-01-21',
        type: '期末',
        scores: { chinese: 112, math: 110, english: 116, physics: 66, chemistry: 70, biology: 71 },
        adjusted: { chemistry: 81, biology: 82 },
        ranks: { class: 12, grade: 198 },
        averages: { class: 520, grade: 515, top: 712 },
        subjectRanks: { chinese: 14, math: 15, english: 13, physics: 19, chemistry: 17, biology: 16 },
        subjectAverages: { chinese: 95, math: 95, english: 95, physics: 62, chemistry: 80, biology: 81 },
        lines: [
          { name: '本科线', score: 520 },
          { name: '特控线', score: 590 }
        ]
      },
      {
        id: 'f06',
        name: '高一下 · 第一次月考',
        date: '2026-03-06',
        type: '月考',
        scores: { chinese: 109, math: 104, english: 115, physics: 63, chemistry: 69, biology: 73 },
        adjusted: { chemistry: 80, biology: 84 },
        ranks: { class: 14, grade: 226 },
        averages: { class: 509, grade: 504, top: 707 },
        subjectRanks: { chinese: 15, math: 17, english: 13, physics: 21, chemistry: 17, biology: 15 },
        subjectAverages: { chinese: 92, math: 91, english: 92, physics: 60, chemistry: 79, biology: 83 }
      },
      {
        id: 'f07',
        name: '高一下 · 期中考试',
        date: '2026-04-24',
        type: '期中',
        scores: { chinese: 114, math: 116, english: 118, physics: 68, chemistry: 72, biology: 73 },
        adjusted: { chemistry: 83, biology: 84 },
        ranks: { class: 9, grade: 156 },
        averages: { class: 522, grade: 517, top: 714 },
        subjectRanks: { chinese: 13, math: 13, english: 12, physics: 18, chemistry: 16, biology: 15 },
        subjectAverages: { chinese: 96, math: 96, english: 96, physics: 63, chemistry: 82, biology: 83 }
      },
      {
        id: 'f08',
        name: '高一下 · 六校联考',
        date: '2026-05-22',
        type: '联考',
        scores: { chinese: 113, math: 121, english: 120, physics: 70, chemistry: 74, biology: 74 },
        adjusted: { chemistry: 85, biology: 85 },
        ranks: { class: 8, grade: 140, joint: 12 },
        sizes: { joint: 1800 },
        averages: { class: 528, grade: 523, top: 716 },
        subjectRanks: { chinese: 14, math: 11, english: 11, physics: 17, chemistry: 15, biology: 15 },
        subjectAverages: { chinese: 97, math: 98, english: 98, physics: 64, chemistry: 84, biology: 84 },
        gradeRanks: { chinese: 160, math: 120, english: 130, physics: 150, chemistry: 170, biology: 175 },
        lines: [
          { name: '本科线', score: 530 },
          { name: '特控线', score: 600 },
          { name: '六校前 10%', score: 640 }
        ]
      },
      {
        id: 'f09',
        name: '高一下 · 周测',
        date: '2026-06-05',
        type: '周测',
        scores: { chinese: 108.5, math: 112.5, english: 117.5, physics: 66, chemistry: 70.5, biology: 72.5 },
        adjusted: { chemistry: 81.5, biology: 83.5 },
        ranks: { class: 13, grade: 208 },
        sizes: { class: 44, grade: 615 },
        averages: { class: 505, grade: 500, top: 700 },
        subjectRanks: { chinese: 15, math: 12, english: 12, physics: 19, chemistry: 15, biology: 14 },
        subjectAverages: { chinese: 93, math: 95, english: 97, physics: 62, chemistry: 80.5, biology: 82.5 }
      },
      {
        id: 'f10',
        name: '高一下 · 期末考试',
        date: '2026-07-08',
        type: '期末',
        scores: { chinese: 117, math: 122, english: 122, physics: 73, chemistry: 76, biology: 75 },
        adjusted: { chemistry: 87, biology: 86 },
        ranks: { class: 6, grade: 121 },
        averages: { class: 526, grade: 521, top: 718 },
        subjectRanks: { chinese: 12, math: 10, english: 10, physics: 15, chemistry: 13, biology: 14 },
        subjectAverages: { chinese: 96, math: 97, english: 97, physics: 64, chemistry: 86, biology: 85 },
        lines: [
          { name: '本科线', score: 535 },
          { name: '特控线', score: 605 }
        ]
      },
      {
        id: 'f11',
        name: '高二上 · 第一次月考',
        date: '2026-09-11',
        type: '月考',
        scores: { chinese: 114, math: 113, english: 121, physics: 66, chemistry: 72, biology: 80 },
        adjusted: { chemistry: 83, biology: 91 },
        ranks: { class: 10, grade: 160 },
        sizes: { class: 48, grade: 640 },
        averages: { class: 512, grade: 507, top: 710 },
        subjectRanks: { chinese: 13, math: 14, english: 11, physics: 19, chemistry: 16, biology: 11 },
        subjectAverages: { chinese: 91, math: 91, english: 92, physics: 60, chemistry: 82, biology: 89 },
        gradeRanks: { chinese: 190, math: 210, english: 150, physics: 220, chemistry: 230, biology: 130 }
      },
      {
        id: 'f12',
        name: '高二上 · 模拟考试',
        date: '2026-09-30',
        type: '模拟',
        scores: { chinese: 112, math: 108, english: 119, physics: 66, chemistry: 70, biology: 79 },
        adjusted: { chemistry: 81, biology: 90 },
        ranks: { class: 12, grade: 188 },
        sizes: { class: 48, grade: 640 },
        averages: { class: 496, grade: 491, top: 700 },
        subjectRanks: { chinese: 14, math: 16, english: 12, physics: 20, chemistry: 17, biology: 15 },
        subjectAverages: { chinese: 90, math: 89, english: 91, physics: 58, chemistry: 80, biology: 88 }
      },
      {
        id: 'f13',
        name: '高二上 · 期中考试',
        date: '2026-10-23',
        type: '期中',
        scores: { chinese: 118, math: 125, english: 124, physics: 70, chemistry: 76, biology: 81 },
        adjusted: { chemistry: 87, biology: 92 },
        ranks: { class: 7, grade: 118 },
        averages: { class: 538, grade: 533, top: 722 },
        subjectRanks: { chinese: 12, math: 9, english: 10, physics: 17, chemistry: 13, biology: 11 },
        subjectAverages: { chinese: 95, math: 95, english: 95, physics: 62, chemistry: 86, biology: 90 },
        gradeRanks: { chinese: 105, math: 70, english: 85, physics: 130, chemistry: 110, biology: 95 }
      },
      {
        id: 'f14',
        name: '高二上 · 六校联考',
        date: '2026-11-07',
        type: '联考',
        scores: { chinese: 119, math: 127, english: 125, physics: 71, chemistry: 78, biology: 81 },
        adjusted: { chemistry: 89, biology: 92 },
        ranks: { class: 6, grade: 108, joint: 9 },
        sizes: { joint: 2100 },
        averages: { class: 540, grade: 535, top: 724 },
        subjectRanks: { chinese: 12, math: 9, english: 9, physics: 16, chemistry: 12, biology: 11 },
        subjectAverages: { chinese: 96, math: 97, english: 96, physics: 63, chemistry: 88, biology: 90 },
        gradeRanks: { chinese: 98, math: 58, english: 72, physics: 95, chemistry: 88, biology: 90 },
        lines: [
          { name: '本科线', score: 540 },
          { name: '特控线', score: 610 },
          { name: '六校前 10%', score: 650 }
        ]
      },
      {
        id: 'f15',
        name: '高二上 · 第二次月考',
        date: '2026-11-27',
        type: '月考',
        scores: { chinese: 116, math: 124, english: 123, physics: 69, chemistry: 75, biology: 79 },
        adjusted: { chemistry: 86, biology: 90 },
        ranks: { class: 8, grade: 132 },
        sizes: { class: 46, grade: 628 },
        averages: { class: 528, grade: 523, top: 720 },
        subjectRanks: { chinese: 13, math: 10, english: 11, physics: 17, chemistry: 14, biology: 13 },
        subjectAverages: { chinese: 94, math: 96, english: 95, physics: 62, chemistry: 85, biology: 89 },
        gradeRanks: { chinese: 125, math: 82, english: 95, physics: 145, chemistry: 125, biology: 105 }
      },
      {
        id: 'f16',
        name: '高二上 · 第三次月考',
        date: '2026-12-11',
        type: '月考',
        scores: { chinese: 119, math: 126, english: 125, physics: 72, chemistry: 77, biology: 80 },
        adjusted: { chemistry: 88, biology: 91 },
        ranks: { class: 6, grade: 112 },
        sizes: { class: 46, grade: 628 },
        averages: { class: 534, grade: 529, top: 722 },
        subjectRanks: { chinese: 12, math: 9, english: 10, physics: 16, chemistry: 13, biology: 12 },
        subjectAverages: { chinese: 95, math: 97, english: 96, physics: 63, chemistry: 87, biology: 90 },
        gradeRanks: { chinese: 100, math: 62, english: 74, physics: 90, chemistry: 100, biology: 98 },
        lines: [
          { name: '本科线', score: 545 },
          { name: '特控线', score: 615 }
        ]
      }
    ]
  };
  var SEED_COUNT = SAMPLE.exams.length;

  /* ---------- 通用工具 ---------- */

  function pad2(n) {
    return ('0' + n).slice(-2);
  }

  function toISO(d) {
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function parseISO(s) {
    if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
    var p = s.split('-');
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    /* 2 月 30 日这种会被 Date 顺延，回读比对挡掉 */
    if (d.getFullYear() !== Number(p[0]) || d.getMonth() !== Number(p[1]) - 1 || d.getDate() !== Number(p[2]))
      return null;
    return d;
  }

  /* 日期写成中文；读不出来时给调用方自己的兜底文字 */
  function cnDate(iso, fallback) {
    var p = iso ? String(iso).split('-') : null;
    if (!p || p.length < 3) return fallback === undefined ? '—' : fallback;
    return p[0] + ' 年 ' + Number(p[1]) + ' 月 ' + Number(p[2]) + ' 日';
  }

  function monthOf(date) {
    return Number(String(date).slice(5, 7));
  }

  function dateTs(iso) {
    return new Date(iso + 'T00:00:00').getTime();
  }

  function esc(value) {
    return String(value === null || value === undefined ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function signed(n, digits) {
    if (n === null || n === undefined || isNaN(n)) return '—';
    var v = Number(n);
    if (Math.abs(v) < 0.005) return '0';
    var body = digits === undefined ? String(round2(Math.abs(v))) : Math.abs(v).toFixed(digits);
    return (v > 0 ? '+' : '−') + body;
  }

  /* 分数最多两位小数，减出来的尾数抹掉 */
  function round2(n) {
    var v = Number(n);
    return isFinite(v) ? Math.round(v * 100) / 100 : 0;
  }

  function pctText(rate, digits) {
    return ((Number(rate) || 0) * 100).toFixed(digits === undefined ? 1 : digits) + '%';
  }

  /* 等间隔序列的斜率：每场平均变化多少 */
  function indexSlope(values) {
    var n = values ? values.length : 0;
    if (n < 2) return 0;
    var xs = [];
    for (var i = 0; i < n; i++) xs.push(i);
    return slopeOf(xs, values);
  }

  /* 两列数之间的最小二乘斜率 */
  function slopeOf(xs, ys) {
    var n = Math.min(xs.length, ys.length);
    if (n < 2) return 0;
    var mx = mean(xs.slice(0, n));
    var my = mean(ys.slice(0, n));
    var num = 0;
    var den = 0;
    for (var i = 0; i < n; i++) {
      var dx = xs[i] - mx;
      num += dx * (ys[i] - my);
      den += dx * dx;
    }
    return den ? num / den : 0;
  }

  /* 一条记录的前一场；找不到就是空 */
  function prevExamOf(list, exam) {
    var i = list.findIndex(function (e) {
      return e.id === exam.id;
    });
    return i > 0 ? list[i - 1] : null;
  }

  function uid() {
    return 'e' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function clone(value) {
    return structuredClone(value);
  }

  function emptyState() {
    return { sample: false, goalHistory: [], predictions: [], config: clone(DEFAULT_CONFIG), exams: [] };
  }

  function defaultState() {
    return clone(SAMPLE);
  }

  /* ---------- 读取与计算 ---------- */

  function byDate(a, b) {
    return a.date < b.date ? -1 : a.date > b.date ? 1 : 0;
  }

  function allSorted(state) {
    return state.exams.toSorted(byDate);
  }

  /* 已经被类型筛选过一次的列表；没设筛选就是全部 */
  function sorted(state) {
    var list = allSorted(state);
    var f = state.filter || 'all';
    if (f === 'all') return list;
    return list.filter(function (e) {
      return (e.type || DEFAULT_TYPE) === f;
    });
  }

  function withMode(state, mode) {
    return Object.assign({}, state, {
      config: Object.assign({}, state.config, { scoreMode: mode === 'adjusted' ? 'adjusted' : 'raw' })
    });
  }

  function numeric(value) {
    return (typeof value === 'number' || (typeof value === 'string' && value.trim() !== '')) && isFinite(value);
  }

  function validScore(value, full) {
    return numeric(value) && value >= 0 && value <= full && round2(Number(value)) === Number(value);
  }

  function scoreOf(state, exam, id) {
    var raw = (exam.scores || {})[id];
    if (isAbsent(exam, id) || !numeric(raw)) return undefined;
    if (state.config.scoreMode === 'adjusted' && exam.adjusted) {
      var subject = state.config.subjects.find(function (s) {
        return s.id === id;
      });
      if (subject && subject.weighted === true && validScore(exam.adjusted[id], subject.full))
        return Number(exam.adjusted[id]);
    }
    return Number(raw);
  }

  function hasAllScores(state, exam) {
    return state.config.subjects.every(function (s) {
      return scoreOf(state, exam, s.id) !== undefined;
    });
  }

  function examTotal(state, exam) {
    var sum = 0;
    state.config.subjects.forEach(function (s) {
      sum += scoreOf(state, exam, s.id) || 0;
    });
    return round2(sum);
  }

  /* 这一场的人数：自己填了就用自己填的，没填就用设置里的 */
  function examSize(state, exam, kind) {
    var own = Number(exam && exam.sizes && exam.sizes[kind]) || 0;
    if (own > 0) return own;
    return Number(state.config[kind + 'Size']) || 0;
  }

  /* 这一科是记下的缺考，还是单纯没填 */
  function isAbsent(exam, subjectId) {
    return !!(exam && Array.isArray(exam.absent) && exam.absent.indexOf(subjectId) >= 0);
  }

  function fullTotal(state) {
    return state.config.subjects.reduce(function (acc, s) {
      return acc + Number(s.full || 0);
    }, 0);
  }

  function targetTotal(state) {
    var explicit = Number(state.config.targetTotal) || 0;
    if (explicit > 0) return explicit;
    return state.config.subjects.reduce(function (acc, s) {
      return acc + (Number(s.target) || 0);
    }, 0);
  }

  function rate(score, full) {
    if (!full) return 0;
    return (Number(score) || 0) / Number(full);
  }

  function mean(list) {
    if (!list.length) return 0;
    return (
      list.reduce(function (a, b) {
        return a + b;
      }, 0) / list.length
    );
  }

  function stdev(list) {
    if (list.length < 2) return 0;
    var m = mean(list);
    var v =
      list.reduce(function (acc, x) {
        return acc + (x - m) * (x - m);
      }, 0) /
      (list.length - 1);
    return Math.sqrt(v);
  }

  /* ---------- 考试类型 ---------- */

  function typeFacets(state) {
    var map = {};
    allSorted(state).forEach(function (e) {
      var t = e.type || DEFAULT_TYPE;
      map[t] = (map[t] || 0) + 1;
    });
    return Object.keys(map)
      .map(function (t) {
        return { type: t, count: map[t] };
      })
      .sort(function (a, b) {
        return b.count - a.count || a.type.localeCompare(b.type);
      });
  }

  /* ---------- 参照与诊断 ---------- */

  /* 自己和班级平均、年级平均、最高分的关系，以及这次变化该算题难还是状态 */
  function examVsPeers(state, exam) {
    var list = sorted(state);
    var prev = prevExamOf(list, exam);
    var avg = exam.averages || {};
    var total = examTotal(state, exam);
    var classAvg = Number(avg.class) || null;
    var gradeAvg = Number(avg.grade) || null;
    var top = Number(avg.top) || null;

    var result = {
      total: total,
      classAvg: classAvg,
      gradeAvg: gradeAvg,
      top: top,
      vsClass: classAvg === null ? null : total - classAvg,
      vsGrade: gradeAvg === null ? null : total - gradeAvg,
      toTop: top === null ? null : top - total,
      diagnosis: null
    };

    if (prev && classAvg !== null && Number(prev.averages && prev.averages.class)) {
      var prevTotal = examTotal(state, prev);
      var prevClass = Number(prev.averages.class);
      var dSelf = total - prevTotal;
      var dAvg = classAvg - prevClass;
      var dGap = total - classAvg - (prevTotal - prevClass);

      if (dSelf < 0 && dGap > 0) {
        result.diagnosis = { tone: 'flat', text: '平均分也降了，题目偏难，位次其实在往前' };
      } else if (dSelf < 0 && dGap <= 0) {
        result.diagnosis = { tone: 'bad', text: '平均分没怎么动，是这次状态掉了' };
      } else if (dSelf > 0 && dGap < 0) {
        result.diagnosis = { tone: 'warn', text: '分数涨了，但别人涨得更多，位次在往后退' };
      } else if (dSelf > 0 && dAvg < 0) {
        result.diagnosis = { tone: 'good', text: '平均分在降，你还在涨，明显拉开了' };
      } else if (dSelf > 0 && dGap > 0) {
        result.diagnosis = { tone: 'good', text: '比平均分涨得多，位次在往前' };
      } else if (dSelf > 0) {
        result.diagnosis = { tone: 'flat', text: '跟着平均分一起涨，题目偏容易' };
      }
    }

    return result;
  }

  /* 单科在班级里的位置 */
  function subjectRankOf(state, exam, subjectId) {
    var r = Number((exam.subjectRanks || {})[subjectId]) || null;
    if (!r) return null;
    var size = examSize(state, exam, 'class');
    var topPct = size ? (r / size) * 100 : null;
    return {
      rank: r,
      size: size,
      topPct: topPct,
      label: topPct === null ? '第 ' + r + ' 名' : '班级第 ' + r + ' 名 · 前 ' + topPct.toFixed(0) + '%'
    };
  }

  /* ---------- 偏科 ---------- */

  function subjectSpread(state, exam) {
    var items = [];
    state.config.subjects.forEach(function (s) {
      var v = Number(scoreOf(state, exam, s.id));
      var full = Number(s.full) || 0;
      if (isNaN(v) || !full) return;
      items.push({ id: s.id, name: s.name, value: v, full: full, rate: (v / full) * 100 });
    });
    if (items.length < 2) return null;

    var rates = items.map(function (i) {
      return i.rate;
    });
    var avg = mean(rates);
    var sd = Math.sqrt(
      mean(
        rates.map(function (r) {
          return (r - avg) * (r - avg);
        })
      )
    );
    var ordered = items.toSorted(function (a, b) {
      return a.rate - b.rate;
    });
    var pass = Number(state.config.passRate) || PASS_RATE_DEFAULT;
    var good = Number(state.config.goodRate) || GOOD_RATE_DEFAULT;

    var level;
    if (sd < 6) level = { text: '均衡', tone: 'good' };
    else if (sd < 12) level = { text: '略有偏科', tone: 'flat' };
    else level = { text: '偏科明显', tone: 'warn' };

    return {
      items: ordered,
      avg: avg,
      sd: sd,
      spread: ordered[ordered.length - 1].rate - ordered[0].rate,
      weakest: ordered[0],
      strongest: ordered[ordered.length - 1],
      pass: items.filter(function (i) {
        return i.rate >= pass;
      }).length,
      good: items.filter(function (i) {
        return i.rate >= good;
      }).length,
      count: items.length,
      level: level
    };
  }

  /* ---------- 目标倒推与预测 ---------- */

  function pace(state) {
    var list = sorted(state);
    var goal = targetTotal(state);
    if (!list.length) return null;

    var totals = list.map(function (e) {
      return examTotal(state, e);
    });
    var current = totals[totals.length - 1];
    var goalGap = round2(goal - current);
    var remaining = Number(state.config.remainingExams) || 0;

    var result = {
      current: current,
      goal: goal,
      gap: goalGap,
      remaining: remaining,
      needPerExam: remaining > 0 ? goalGap / remaining : null,
      slope: 0,
      predict: null,
      onTrack: null
    };

    if (totals.length < 3) return result;

    /* 最近六次做线性拟合，斜率就是每场平均推进的分数 */
    var recent = totals.slice(-6);
    var slope = indexSlope(recent);
    var fullCap = fullTotal(state) || 0;

    /* 拟合残差，拿来做预测区间的宽度 */
    var mx = (recent.length - 1) / 2;
    var my = mean(recent);
    var resid = 0;
    recent.forEach(function (y, i) {
      var fit = my + slope * (i - mx);
      resid += (y - fit) * (y - fit);
    });
    var band = Math.sqrt(resid / Math.max(1, recent.length - 2)) || 0;

    result.slope = slope;
    result.predict = Math.max(0, Math.min(fullCap || Infinity, current + slope));
    result.low = Math.max(0, Math.min(fullCap || Infinity, current + slope - band));
    result.high = Math.max(0, Math.min(fullCap || Infinity, current + slope + band));
    result.band = band;
    result.predictDiff = slope;
    result.onTrack = remaining > 0 ? slope >= result.needPerExam : null;

    return result;
  }

  /* ---------- 学期 ---------- */

  var GRADE_NAMES = ['一', '二', '三', '四', '五', '六'];

  /* 年级名；超出高中的范围时退成学年数，不硬拼学制名 */
  function gradeLabel(grade) {
    var name = GRADE_NAMES[grade - 1];
    return name ? '高' + name : '第 ' + grade + ' 学年';
  }

  /* 9 月是新学年的开始 */
  function schoolYearStart(date) {
    var y = Number(String(date).slice(0, 4));
    return monthOf(date) >= 9 ? y : y - 1;
  }

  function enrollYear(state) {
    var configured = Number(state.config.enrollYear) || 0;
    if (configured) return configured;
    var list = sorted(state);
    if (!list.length) return new Date().getFullYear();
    return schoolYearStart(list[0].date);
  }

  /* 一场考试属于哪个学期 */
  function semesterOf(state, date) {
    var m = monthOf(date);
    var start = schoolYearStart(date);
    var grade = start - enrollYear(state) + 1;
    if (grade < 1) grade = 1;
    /* 9 月到次年 1 月是上学期，2 月到 7 月是下学期 */
    var half = m >= 9 || m <= 1 ? '上' : '下';
    return {
      key: start + '-' + half,
      grade: grade,
      half: half,
      start: start,
      label: gradeLabel(grade) + half
    };
  }

  /* 按学期归组，返回顺序与时间一致 */
  function groupBySemester(state) {
    var groups = [];
    var map = {};
    sorted(state).forEach(function (exam) {
      var s = semesterOf(state, exam.date);
      if (!map[s.key]) {
        map[s.key] = { key: s.key, label: s.label, start: s.start, grade: s.grade, exams: [] };
        groups.push(map[s.key]);
      }
      map[s.key].exams.push(exam);
    });
    return groups.map(function (g) {
      var totals = g.exams.map(function (e) {
        return examTotal(state, e);
      });
      var ranks = g.exams
        .map(function (e) {
          return Number(e.ranks.grade) || null;
        })
        .filter(function (v) {
          return v !== null;
        });
      return {
        key: g.key,
        label: g.label,
        grade: g.grade,
        exams: g.exams,
        count: g.exams.length,
        first: g.exams[0],
        last: g.exams[g.exams.length - 1],
        avgTotal: mean(totals),
        best: Math.max.apply(null, totals),
        worst: Math.min.apply(null, totals),
        avgRank: ranks.length ? mean(ranks) : null
      };
    });
  }

  /* 走势图上用到的学期分段 */
  function semesterBands(state) {
    var groups = groupBySemester(state);
    return groups.map(function (g, i) {
      return {
        label: g.label,
        startTs: dateTs(g.first.date),
        endTs: dateTs(g.last.date),
        dividerTs: i > 0 ? dateTs(g.first.date) : null
      };
    });
  }

  /* ---------- 名称建议 ---------- */

  /* 带序号的类型按第几次排，期中期末只写名字，自定义类型原样 */
  var TYPE_NAMING = {
    月考: { count: true, word: '月考' },
    联考: { count: true, word: '联考' },
    模拟: { count: true, word: '模拟' },
    期中: { count: false, word: '期中考试' },
    期末: { count: false, word: '期末考试' }
  };

  var CN_DIGITS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];

  /* 1 到 99 说成中文，再往上直接用数字 */
  function cnNumber(n) {
    var v = Math.floor(Math.abs(Number(n) || 0));
    if (v < 10) return CN_DIGITS[v];
    if (v < 20) return '十' + (v % 10 ? CN_DIGITS[v % 10] : '');
    if (v < 100) return CN_DIGITS[Math.floor(v / 10)] + '十' + (v % 10 ? CN_DIGITS[v % 10] : '');
    return String(v);
  }

  /* 新一场考试该叫什么：学期 + 类型，月考、联考、模拟排这个学期的第几次 */
  function suggestName(state, date, type, excludeId) {
    var t = String(type || DEFAULT_TYPE).trim() || DEFAULT_TYPE;
    var day = parseISO(date) ? date : toISO(new Date());
    var sem = semesterOf(state, day);
    var rule = TYPE_NAMING[t];
    var tail = t;
    if (rule && !rule.count) {
      tail = rule.word;
    } else if (rule) {
      var nth = 1;
      allSorted(state).forEach(function (e) {
        if (excludeId && e.id === excludeId) return;
        if ((e.type || DEFAULT_TYPE) !== t) return;
        if (semesterOf(state, e.date).key === sem.key) nth++;
      });
      tail = '第' + cnNumber(nth) + '次' + rule.word;
    }
    return sem.label + ' · ' + tail;
  }

  /* 每科的完整序列，按时间升序 */
  function subjectSeries(state, subjectId) {
    var subject = state.config.subjects.find(function (s) {
      return s.id === subjectId;
    });
    if (!subject) return [];
    return sorted(state).map(function (exam) {
      var score = Number(scoreOf(state, exam, subjectId));
      return {
        exam: exam,
        score: isNaN(score) ? null : score,
        full: Number(subject.full) || 0,
        rate: isNaN(score) ? null : rate(score, subject.full)
      };
    });
  }

  /* 各科最近一次的得分率、目标、差距 */
  function subjectRows(state, exam) {
    return state.config.subjects.map(function (subject) {
      var score = Number(scoreOf(state, exam, subject.id));
      var has = !isNaN(score);
      var full = Number(subject.full) || 0;
      var target = Number(subject.target) || 0;
      return {
        subject: subject,
        score: has ? score : null,
        absent: isAbsent(exam, subject.id),
        full: full,
        target: target,
        rate: has ? rate(score, full) : null,
        targetRate: full ? rate(target, full) : 0,
        gap: has && target ? round2(score - target) : null
      };
    });
  }

  /* 与上一场比较：总分、各科、排名 */
  function changeSince(state, exam) {
    var list = sorted(state);
    var prev = prevExamOf(list, exam);
    if (!prev) return null;
    var per = {};
    state.config.subjects.forEach(function (s) {
      var a = Number(scoreOf(state, exam, s.id));
      var b = Number(scoreOf(state, prev, s.id));
      per[s.id] = isNaN(a) || isNaN(b) ? null : a - b;
    });
    /* 上一场没填名次就没有可比性，返回 null，不要当成 0 算 */
    var rankDiff = function (a, b) {
      var x = Number(a) || 0;
      var y = Number(b) || 0;
      return x && y ? x - y : null;
    };
    return {
      exam: prev,
      total: examTotal(state, exam) - examTotal(state, prev),
      per: per,
      classRank: rankDiff(exam.ranks.class, prev.ranks.class),
      gradeRank: rankDiff(exam.ranks.grade, prev.ranks.grade),
      jointRank: rankDiff(exam.ranks.joint, prev.ranks.joint)
    };
  }

  /* 单科统计：均值、波动、最高、最低、趋势斜率 */
  function subjectStats(state, subjectId) {
    var series = subjectSeries(state, subjectId).filter(function (p) {
      return p.score !== null;
    });
    var scores = series.map(function (p) {
      return p.score;
    });
    var rates = series.map(function (p) {
      return p.rate;
    });
    var best = series.reduce(function (a, b) {
      return !a || b.score > a.score ? b : a;
    }, null);
    var worst = series.reduce(function (a, b) {
      return !a || b.score < a.score ? b : a;
    }, null);
    var slope = indexSlope(rates) * 100;
    /* 方向翻转了几次：标准差一样的两种曲线，来回跳的那种翻转更多 */
    var flips = 0;
    for (var k = 2; k < scores.length; k++) {
      var a = scores[k - 1] - scores[k - 2];
      var b = scores[k] - scores[k - 1];
      if (a === 0 || b === 0) continue;
      if (a > 0 !== b > 0) flips++;
    }

    return {
      series: series,
      count: series.length,
      mean: mean(scores),
      meanRate: mean(rates),
      sd: stdev(scores),
      sdRate: stdev(rates),
      best: best,
      worst: worst,
      last: series[series.length - 1] || null,
      slope: slope,
      flips: flips
    };
  }

  /* ---------- 结论 ---------- */

  /* 把最近的走势翻成一句话和几个状态词，省得每次自己看数字 */
  function insight(state) {
    var list = sorted(state);
    if (!list.length) return null;

    var last = list[list.length - 1];
    var prev = list.length > 1 ? list[list.length - 2] : null;
    var total = examTotal(state, last);
    var prevTotal = prev ? examTotal(state, prev) : null;
    var goal = targetTotal(state);
    var gap = round2(goal - total);
    var rankGrade = Number(last.ranks.grade) || null;
    var goalGrade = Number(state.config.targetRankGrade) || null;
    var rankClass = Number(last.ranks.class) || null;
    var goalClass = Number(state.config.targetRankClass) || null;
    var full = fullTotal(state);

    /* 连续上涨和连续下跌的次数，用得分率比，满分变了也不会误判 */
    var rateOf = function (e) {
      var f = fullTotal(state);
      return f ? examTotal(state, e) / f : 0;
    };
    var up = 0;
    for (var i = list.length - 1; i > 0; i--) {
      if (rateOf(list[i]) > rateOf(list[i - 1]) + 0.0005) up++;
      else break;
    }
    var down = 0;
    for (var j = list.length - 1; j > 0; j--) {
      if (rateOf(list[j]) < rateOf(list[j - 1]) - 0.0005) down++;
      else break;
    }

    var gradeDelta =
      prevTotal !== null && rankGrade && Number(prev.ranks.grade) ? Number(prev.ranks.grade) - rankGrade : null;
    var classDelta =
      prevTotal !== null && rankClass && Number(prev.ranks.class) ? Number(prev.ranks.class) - rankClass : null;

    /* 每个数字配一句判断 */
    var totalState;
    if (prevTotal === null) totalState = null;
    else if (up >= 3) totalState = { text: '连涨 ' + up + ' 次', tone: 'good' };
    else if (up === 2) totalState = { text: '连涨 2 次', tone: 'good' };
    else if (up === 1)
      totalState = { text: '较上次 ' + signed(prevTotal === null ? 0 : total - prevTotal), tone: 'good' };
    else if (down >= 2) totalState = { text: '连跌 ' + down + ' 次', tone: 'bad' };
    else if (down === 1) totalState = { text: '较上次 ' + signed(total - prevTotal), tone: 'bad' };
    else totalState = { text: '与上次持平', tone: 'flat' };

    var gradeState = null;
    if (rankGrade && goalGrade) {
      gradeState =
        rankGrade <= goalGrade
          ? { text: '已进前 ' + goalGrade, tone: 'good' }
          : { text: '距前 ' + goalGrade + ' 还差 ' + (rankGrade - goalGrade) + ' 名', tone: 'warn' };
    } else if (rankGrade) {
      gradeState = { text: '第 ' + rankGrade + ' 名', tone: 'flat' };
    }

    var classState = null;
    if (rankClass && goalClass) {
      classState =
        rankClass <= goalClass
          ? { text: '已进前 ' + goalClass, tone: 'good' }
          : { text: '距前 ' + goalClass + ' 还差 ' + (rankClass - goalClass) + ' 名', tone: 'warn' };
    }

    var gapState =
      gap > 0 ? { text: '还差 ' + gap + ' 分', tone: 'warn' } : { text: '已超 ' + Math.abs(gap) + ' 分', tone: 'good' };

    /* 各科达标情况 */
    var hit = 0,
      miss = 0;
    state.config.subjects.forEach(function (s) {
      var v = Number(scoreOf(state, last, s.id));
      var t = Number(s.target) || 0;
      if (isNaN(v) || !t) return;
      if (v >= t) hit++;
      else miss++;
    });

    var subjectState =
      miss === 0 && hit > 0
        ? { text: hit + ' 科全部达标', tone: 'good' }
        : { text: hit + ' 科达标 · ' + miss + ' 科没到', tone: miss >= 3 ? 'bad' : 'warn' };

    /* 一句话结论：先说往哪走，再说差多远 */
    var parts = [];
    if (up >= 2) parts.push('总分连涨 ' + up + ' 次');
    else if (down >= 2) parts.push('总分连跌 ' + down + ' 次');
    else if (prevTotal !== null)
      parts.push(
        '总分较上次' +
          (total > prevTotal ? '涨' : total < prevTotal ? '跌' : '持平') +
          ' ' +
          Math.abs(round2(total - prevTotal)) +
          ' 分'
      );

    if (gradeDelta !== null && gradeDelta > 0) parts.push('年级前进 ' + gradeDelta + ' 名');
    else if (gradeDelta !== null && gradeDelta < 0) parts.push('年级后退 ' + Math.abs(gradeDelta) + ' 名');
    else if (classDelta !== null && classDelta > 0) parts.push('班级前进 ' + classDelta + ' 名');

    parts.push(gap > 0 ? '离目标还差 ' + gap + ' 分' : '已超目标 ' + Math.abs(gap) + ' 分');

    return {
      total: total,
      full: full,
      gap: gap,
      goal: goal,
      headlines: parts,
      totalState: totalState,
      gradeState: gradeState,
      classState: classState,
      gapState: gapState,
      subjectState: subjectState,
      up: up,
      down: down
    };
  }

  /* 得分率和班内位次明显反着：分数不低却排到后面，或者分数不高却排在最前 */
  function pushIssue(issues, text) {
    if (text) issues.push({ text: text });
  }

  function clashText(label, date, score, ratePct, rank, size, pass, good) {
    if (ratePct === null || !size || !rank || rank < 1) return null;
    var pos = (rank / size) * 100;
    var tone;
    if (ratePct >= good && pos > BACK_SHARE) tone = '分数不低，名次却靠后';
    else if (ratePct < pass && pos <= TOP_SHARE) tone = '分数不高，名次却靠前';
    else return null;
    return (
      date +
      ' 的' +
      label +
      ' ' +
      score +
      ' 分（' +
      ratePct.toFixed(0) +
      '%），班级名次第 ' +
      rank +
      ' / ' +
      size +
      '，' +
      tone
    );
  }

  /* 把明显不对的数据挑出来，让人能去改 */
  function audit(state) {
    var issues = [];
    var full = fullTotal(state);
    var pass = Number(state.config.passRate) || PASS_RATE_DEFAULT;
    var good = Number(state.config.goodRate) || GOOD_RATE_DEFAULT;
    var today = toISO(new Date());
    var seen = {};

    /* 数据检查要看全部记录，不受类型筛选影响 */
    allSorted(state).forEach(function (e) {
      var key = e.date + '|' + e.name;
      if (seen[key]) issues.push({ text: e.date + ' 有两场都叫「' + e.name + '」，走势上会重复算一次' });
      seen[key] = true;

      if (e.date > today) issues.push({ text: e.date + ' 还没到，日期填成以后了' });

      var absent = e.absent || [];
      var t = examTotal(state, e);
      if (t > full) issues.push({ text: e.date + ' 的总分 ' + t + ' 超过满分合计 ' + full });

      var rc = Number(e.ranks.class) || 0;
      var rg = Number(e.ranks.grade) || 0;
      var classSize = examSize(state, e, 'class');
      var gradeSize = examSize(state, e, 'grade');
      var jointSize = examSize(state, e, 'joint');
      var jointRank = e.ranks.joint;
      if (jointSize && (!Number.isSafeInteger(jointSize) || jointSize < 1))
        issues.push({ text: e.date + ' 的联考人数必须是正整数' });
      if (jointRank !== undefined && jointRank !== null) {
        if (!Number.isSafeInteger(jointRank) || jointRank < 1)
          issues.push({ text: e.date + ' 的联考排名必须是正整数' });
        else if (jointSize && jointRank > jointSize)
          issues.push({ text: e.date + ' 的联考排名 ' + jointRank + ' 超过联考人数 ' + jointSize });
      }
      (e.lines || []).forEach(function (line) {
        if (!validScore(line.score, full))
          issues.push({ text: e.date + ' 的分数线「' + line.name + '」应在 0 至 ' + full + ' 分之间，最多两位小数' });
      });
      if (rc < 0) issues.push({ text: e.date + ' 的班级排名是负数' });
      if (rg < 0) issues.push({ text: e.date + ' 的年级排名是负数' });
      if (rc && classSize && rc > classSize)
        issues.push({ text: e.date + ' 的班级排名 ' + rc + ' 超过班级人数 ' + classSize });
      if (rg && gradeSize && rg > gradeSize)
        issues.push({ text: e.date + ' 的年级排名 ' + rg + ' 超过年级人数 ' + gradeSize });
      if (classSize && gradeSize && classSize > gradeSize)
        issues.push({ text: e.date + ' 的班级人数 ' + classSize + ' 比年级人数 ' + gradeSize + ' 还多' });

      /* 有科目缺考时总分本来就不全，只拿单科比，不比总分 */
      if (!absent.length) {
        pushIssue(issues, clashText('总分', e.date, t, full ? rate(t, full) * 100 : null, rc, classSize, pass, good));
      }

      state.config.subjects.forEach(function (sub) {
        var subFull = Number(sub.full) || 0;
        var v = Number(e.scores[sub.id]);
        var adjusted = (e.adjusted || {})[sub.id];
        if (adjusted !== undefined) {
          if (isAbsent(e, sub.id) || !numeric(e.scores[sub.id]))
            issues.push({ text: e.date + ' 的' + sub.name + '有赋分但缺少原始分' });
          else if (!validScore(adjusted, subFull))
            issues.push({ text: e.date + ' 的' + sub.name + '赋分应在 0 至 ' + subFull + ' 分之间，最多两位小数' });
        }
        var gradeRank = (e.gradeRanks || {})[sub.id];
        if (gradeRank !== undefined) {
          if (!Number.isSafeInteger(gradeRank) || gradeRank < 1)
            issues.push({ text: e.date + ' 的' + sub.name + '年级名次必须是正整数' });
          else if (gradeSize && gradeRank > gradeSize)
            issues.push({ text: e.date + ' 的' + sub.name + '年级名次 ' + gradeRank + ' 超过年级人数 ' + gradeSize });
        }
        if (!isNaN(v)) {
          if (v < 0) issues.push({ text: e.date + ' 的' + sub.name + '是负分' });
          else if (v > subFull) issues.push({ text: e.date + ' 的' + sub.name + ' ' + v + ' 分超过满分 ' + sub.full });
          else {
            var srk = Number((e.subjectRanks || {})[sub.id]) || 0;
            var selected = scoreOf(state, e, sub.id);
            if (selected !== undefined)
              pushIssue(
                issues,
                clashText(
                  sub.name,
                  e.date,
                  selected,
                  subFull ? rate(selected, subFull) * 100 : null,
                  srk,
                  classSize,
                  pass,
                  good
                )
              );
          }
        }

        var sr = Number((e.subjectRanks || {})[sub.id]) || 0;
        if (sr < 0) issues.push({ text: e.date + ' 的' + sub.name + '班级名次是负数' });
        else if (sr && classSize && sr > classSize)
          issues.push({ text: e.date + ' 的' + sub.name + '班级名次 ' + sr + ' 超过班级人数 ' + classSize });

        var sa = Number((e.subjectAverages || {})[sub.id]) || 0;
        if (sa < 0) issues.push({ text: e.date + ' 的' + sub.name + '班级平均是负数' });
        else if (sa && subFull && sa > subFull)
          issues.push({ text: e.date + ' 的' + sub.name + '班级平均 ' + sa + ' 超过该科满分 ' + sub.full });
      });

      var avg = e.averages || {};
      if (Number(avg.class) > full) issues.push({ text: e.date + ' 的班级平均 ' + avg.class + ' 超过满分 ' + full });
      if (Number(avg.grade) > full) issues.push({ text: e.date + ' 的年级平均 ' + avg.grade + ' 超过满分 ' + full });
      if (Number(avg.top) > full) issues.push({ text: e.date + ' 的年级最高 ' + avg.top + ' 超过满分 ' + full });
    });

    state.config.subjects.forEach(function (sub) {
      if (Number(sub.target) > Number(sub.full)) {
        issues.push({ text: sub.name + ' 的目标分 ' + sub.target + ' 高于满分 ' + sub.full });
      }
    });

    var goal = targetTotal(state);
    if (goal > full) issues.push({ text: '目标总分 ' + goal + ' 高于满分合计 ' + full });

    return issues;
  }

  /* 数据检查里点过「都看过了」的提示：只记文本，不碰存档 */
  function ackList() {
    var raw = readKey(ACK_KEY, '');
    if (!raw) return [];
    var list;
    try {
      list = JSON.parse(raw);
    } catch (err) {
      return [];
    }
    if (!Array.isArray(list)) return [];
    return list.filter(function (text) {
      return typeof text === 'string' && text;
    });
  }

  /* 把当前这些问题一起记成已确认，下一次确认整体覆盖 */
  function ackAll(state) {
    var texts = [];
    audit(state).forEach(function (issue) {
      if (texts.length < ACK_MAX) texts.push(issue.text);
    });
    return writeKey(ACK_KEY, JSON.stringify(texts));
  }

  function ackClear() {
    try {
      global.localStorage.removeItem(ACK_KEY);
      return true;
    } catch (err) {
      return false;
    }
  }

  /* 还没确认的照原样列出来，确认过的只留条数 */
  function auditOpen(state) {
    var acked = ackList();
    var open = [];
    var done = 0;
    audit(state).forEach(function (issue) {
      if (acked.indexOf(issue.text) < 0) open.push(issue);
      else done++;
    });
    return { open: open, done: done };
  }

  /* ---------- 平滑进退、分布、贡献、投入排序 ---------- */

  /* 最近三次的平均变化，避免一次波动就上榜 */
  function smoothMovers(state, span) {
    span = span || 3;
    var list = sorted(state);
    if (list.length < 2) return { up: [], down: [] };
    var out = [];
    state.config.subjects.forEach(function (sub) {
      var series = list
        .map(function (e) {
          return Number(scoreOf(state, e, sub.id));
        })
        .filter(function (v) {
          return !isNaN(v);
        });
      if (series.length < 2) return;
      var tail = series.slice(-span - 1);
      var first = tail[0];
      var last = tail[tail.length - 1];
      var per = (last - first) / Math.max(1, tail.length - 1);
      out.push({ subject: sub, first: first, last: last, delta: last - first, per: per });
    });
    out.sort(function (a, b) {
      return b.per - a.per;
    });
    return {
      up: out
        .filter(function (x) {
          return x.per > 0.4;
        })
        .slice(0, 3),
      down: out
        .filter(function (x) {
          return x.per < -0.4;
        })
        .slice(-3)
        .reverse()
    };
  }

  /* 各科在总分里的份量，以及这份量是在变大还是变小 */
  function contribution(state, exam) {
    var rows = [];
    var total = examTotal(state, exam);
    if (!total) return rows;
    state.config.subjects.forEach(function (sub) {
      var v = Number(scoreOf(state, exam, sub.id));
      if (isNaN(v)) return;
      rows.push({ subject: sub, value: v, share: v / total });
    });
    return rows.sort(function (a, b) {
      return b.share - a.share;
    });
  }

  /* 总分的分布：分成若干段，看每次落在哪 */
  function distribution(state, buckets) {
    buckets = buckets || 6;
    var list = sorted(state);
    if (!list.length) return null;
    var totals = list.map(function (e) {
      return examTotal(state, e);
    });
    var lo = Math.min.apply(null, totals);
    var hi = Math.max.apply(null, totals);
    if (hi - lo < 1) hi = lo + 1;
    var step = (hi - lo) / buckets;
    var bins = [];
    for (var i = 0; i < buckets; i++) {
      bins.push({ from: lo + step * i, to: lo + step * (i + 1), count: 0, exams: [] });
    }
    totals.forEach(function (v, idx) {
      var k = Math.min(buckets - 1, Math.floor((v - lo) / step));
      bins[k].count++;
      bins[k].exams.push(list[idx]);
    });
    return { bins: bins, list: list, totals: totals, lo: lo, hi: hi };
  }

  /* 最值得投入的科目：缺口占满分的比例越大越先补 */
  function priority(state, exam) {
    var rows = [];
    state.config.subjects.forEach(function (sub) {
      var v = Number(scoreOf(state, exam, sub.id));
      var f = Number(sub.full) || 0;
      if (isNaN(v) || !f) return;
      var gap = f - v;
      rows.push({
        subject: sub,
        value: v,
        full: f,
        gap: gap,
        gapRate: gap / f
      });
    });
    return rows.sort(function (a, b) {
      return b.gapRate - a.gapRate || b.gap - a.gap;
    });
  }

  /* 一科多考几分，总分和名次会怎么动 */
  function sensitivity(state, subjectId, delta) {
    delta = delta === undefined ? 10 : delta;
    var list = sorted(state);
    if (!list.length) return null;
    var last = list[list.length - 1];
    var subject = state.config.subjects.find(function (s) {
      return s.id === subjectId;
    });
    if (!subject) return null;

    var base = examTotal(state, last);
    var after = base + delta;
    var result = {
      subject: subject,
      delta: delta,
      before: base,
      after: after,
      rankBefore: Number(last.ranks.grade) || null,
      rankAfter: null
    };

    /* 有名次也有均分时，按历史拟合一条「分差 → 名次」的线 */
    var pts = [];
    list.forEach(function (e) {
      var t = examTotal(state, e);
      var avg = Number(e.averages && e.averages.class) || null;
      var r = Number(e.ranks.grade) || null;
      if (avg && r) pts.push({ d: t - avg, r: r });
    });
    /* 只取最近四次，早期的关系放到现在已经不准了 */
    pts = pts.slice(-4);
    if (pts.length >= 2) {
      var md = mean(
        pts.map(function (x) {
          return x.d;
        })
      );
      var mr = mean(
        pts.map(function (x) {
          return x.r;
        })
      );
      var slope = slopeOf(
        pts.map(function (x) {
          return x.d;
        }),
        pts.map(function (x) {
          return x.r;
        })
      );
      var curAvg = Number(last.averages && last.averages.class) || null;
      var curD = curAvg === null ? null : base - curAvg;
      /* 分差要减去拟合用的均值再外推，缺班平就算不出来 */
      if (slope !== 0 && curD !== null && result.rankBefore) {
        var est = mr + slope * (curD + delta - md);
        /* 外推太远就不靠谱，限制在这几次名次的上下界附近 */
        var bounds = pts.map(function (x) {
          return x.r;
        });
        var loR = Math.min.apply(null, bounds);
        var hiR = Math.max.apply(null, bounds);
        est = Math.min(hiR + (hiR - loR) * 0.2, Math.max(loR - (hiR - loR) * 0.2, est));
        result.rankAfter = Math.max(1, Math.round(est));
        result.rankDelta = result.rankBefore - result.rankAfter;
      }
    }
    return result;
  }

  /* 按本学期已有的速度，估下一次和学期末 */
  function termForecast(state) {
    var list = sorted(state);
    if (list.length < 3) return null;
    var p = pace(state);
    if (!p || !p.slope) return null;

    var bands = semesterBands(state);
    var lastBand = bands.length ? bands[bands.length - 1] : null;
    var inTerm = lastBand
      ? list.filter(function (e) {
          return dateTs(e.date) >= lastBand.startTs;
        })
      : list;
    if (inTerm.length < 2) return null;

    var totals = inTerm.map(function (e) {
      return examTotal(state, e);
    });
    var n = totals.length;
    var slope = indexSlope(totals);
    var now = totals[n - 1];
    var cap = fullTotal(state) || Infinity;

    return {
      term: lastBand ? lastBand.label : '本学期',
      count: n,
      slope: slope,
      next: Math.max(0, Math.min(cap, now + slope)),
      end: Math.max(0, Math.min(cap, now + slope * Math.max(1, 6 - n))),
      now: now
    };
  }

  /* 偏科程度的历史，用来判断在收敛还是扩大 */
  function spreadHistory(state) {
    var list = sorted(state);
    var out = [];
    list.forEach(function (e) {
      var sp = subjectSpread(state, e);
      if (sp) out.push({ date: e.date, name: e.name, sd: sp.sd, spread: sp.spread });
    });
    return out;
  }

  /* 各科目标加起来和目标总分对不对得上 */
  function goalCheck(state) {
    var sum = state.config.subjects.reduce(function (acc, s) {
      return acc + (Number(s.target) || 0);
    }, 0);
    var goal = targetTotal(state);
    var explicit = Number(state.config.targetTotal) || 0;
    return {
      subjectSum: sum,
      goal: goal,
      explicit: explicit,
      mismatch: explicit > 0 && Math.abs(sum - explicit) > 1 ? sum - explicit : 0
    };
  }

  /* 按考试类型看平均分，能分清自己在大考和小考上的差别 */
  function typeStats(state) {
    var map = {};
    allSorted(state).forEach(function (e) {
      var t = e.type || DEFAULT_TYPE;
      if (!map[t]) map[t] = { type: t, count: 0, sum: 0, best: -1, worst: Infinity };
      var v = examTotal(state, e);
      map[t].count++;
      map[t].sum += v;
      map[t].best = Math.max(map[t].best, v);
      map[t].worst = Math.min(map[t].worst, v);
    });
    return Object.keys(map)
      .map(function (t) {
        var g = map[t];
        return { type: t, count: g.count, avg: g.sum / g.count, best: g.best, worst: g.worst };
      })
      .sort(function (a, b) {
        return b.avg - a.avg;
      });
  }

  function movers(state) {
    var list = sorted(state);
    if (list.length < 2) return { up: [], down: [] };
    var last = list[list.length - 1];
    var prev = list[list.length - 2];
    var rows = state.config.subjects
      .map(function (s) {
        var a = Number(scoreOf(state, last, s.id));
        var b = Number(scoreOf(state, prev, s.id));
        var full = Number(s.full) || 0;
        return {
          subject: s,
          delta: isNaN(a) || isNaN(b) ? null : a - b,
          deltaRate: isNaN(a) || isNaN(b) || !full ? null : (a - b) / full,
          score: isNaN(a) ? null : a
        };
      })
      .filter(function (r) {
        return r.delta !== null;
      });
    rows.sort(function (a, b) {
      return b.deltaRate - a.deltaRate;
    });
    return { up: rows.slice(0, 2), down: rows.slice(-2).reverse() };
  }

  /* ---------- 持久化 ---------- */

  /* 版本号只写在 index.html 的资源引用上，脚本从那里取，不再各写一份 */
  function scriptVersion() {
    try {
      var node = global.document.querySelector('script[src*="assets/store.js"]');
      var src = node && node.getAttribute('src');
      var m = src && src.match(/[?&]v=([^&]+)/);
      return m ? decodeURIComponent(m[1]) : '';
    } catch (err) {
      return '';
    }
  }

  var VERSION = scriptVersion();

  /* 存储层的真实状况，界面据此提示，不再靠猜 */
  var storage = {
    available: true,
    reason: null,
    broken: null,
    persisted: null,
    savedAt: 0
  };

  function describeError(err) {
    if (!err) return '未知原因';
    if (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED') {
      return '浏览器给这个页面的存储空间满了';
    }
    if (err.name === 'SecurityError') return '浏览器禁止了这个页面保存数据';
    return '写入失败（' + (err.name || '未知错误') + '）';
  }

  /* 读不出来的原文先原样存一份，别让它被下一次保存冲掉 */
  function rescue(raw) {
    try {
      global.localStorage.setItem(BROKEN_KEY, raw);
      return BROKEN_KEY;
    } catch (err) {
      return null;
    }
  }

  function load() {
    storage.available = true;
    storage.reason = null;
    storage.broken = null;

    var raw;
    try {
      raw = global.localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      storage.available = false;
      storage.reason = '浏览器不让这个页面读取本地存储';
      return defaultState();
    }

    if (raw === null || raw === '') {
      /* 第一次打开：把初始数据存下来，之后就以本地为准 */
      var fresh = defaultState();
      save(fresh);
      return fresh;
    }

    try {
      var stored = JSON.parse(raw);
      if (
        stored &&
        stored.sample === true &&
        Array.isArray(stored.exams) &&
        stored.exams.length === 13 &&
        stored.exams.every(function (exam, i) {
          return exam && exam.id === 'f' + pad2(i + 1) && !exam.adjusted && !exam.lines;
        })
      )
        return loadSample();
      return normalize(stored);
    } catch (err) {
      storage.broken = {
        raw: raw,
        rescued: rescue(raw),
        reason: '存档内容不是一个完整的 JSON'
      };
      return defaultState();
    }
  }

  /* ---------- 输入收敛 ---------- */

  var CONFIG_NUMERIC = [
    'classSize',
    'gradeSize',
    'enrollYear',
    'targetTotal',
    'targetRankClass',
    'targetRankGrade',
    'remainingExams',
    'passRate',
    'goodRate'
  ];

  /* 这些 id 会拼进 HTML 属性，带引号尖括号空格的一律重生成 */
  function safeId(value, prefix) {
    var text = String(value === null || value === undefined ? '' : value).trim();
    if (text && text.length <= 64 && !/["'<>\s`/=&]/.test(text)) return text;
    return (prefix || 'x') + '_' + Math.random().toString(36).slice(2, 10);
  }

  function toNumber(value, fallback) {
    var n = Number(value);
    return isFinite(n) ? n : fallback;
  }

  /* 只收数字，键也挡掉不能进 HTML 的字符 */
  function numberMap(src) {
    var out = {};
    if (!src || typeof src !== 'object' || Array.isArray(src)) return out;
    Object.keys(src).forEach(function (key) {
      if (!key || key.length > 64 || /["'<>\s`/=&]/.test(key)) return;
      var n = Number(src[key]);
      if (numeric(src[key])) out[key] = n;
    });
    return out;
  }

  /* 只留正整数，人数这类字段用得上 */
  function positiveMap(src) {
    var out = numberMap(src);
    Object.keys(out).forEach(function (key) {
      out[key] = Math.round(out[key]);
      if (!(out[key] > 0)) delete out[key];
    });
    return out;
  }

  function plainText(value, fallback, max) {
    var text = String(value === null || value === undefined ? '' : value)
      .slice(0, max || 64)
      .trim();
    return text || fallback;
  }

  /* 只留配置里还在的科目，重复的去掉 */
  function idList(src, subjects) {
    var out = [];
    if (!Array.isArray(src)) return out;
    src.forEach(function (id) {
      var key = String(id === null || id === undefined ? '' : id);
      if (!key || out.indexOf(key) >= 0) return;
      if (
        !subjects.some(function (s) {
          return s.id === key;
        })
      )
        return;
      out.push(key);
    });
    return out;
  }

  function normalizeLines(lines) {
    var unique = new Map();
    if (Array.isArray(lines))
      lines.forEach(function (line) {
        if (!line || typeof line.name !== 'string' || !numeric(line.score)) return;
        var name = plainText(line.name, '', LINE_NAME_MAX);
        if (name) unique.set(name, { name: name, score: Number(line.score) });
      });
    return Array.from(unique.values());
  }

  function normalize(input) {
    if (!input || typeof input !== 'object') return defaultState();
    var state = emptyState();
    state.sample = input.sample === true;

    var src = input.config && typeof input.config === 'object' ? input.config : null;
    if (src) {
      /* 只认已知的键，数值键强制成数字，不做整块合并 */
      CONFIG_NUMERIC.forEach(function (key) {
        if (src[key] === undefined) return;
        state.config[key] = toNumber(src[key], state.config[key]);
      });
      state.config.className = plainText(src.className, state.config.className, 40);
      state.config.scoreMode = src.scoreMode === 'adjusted' ? 'adjusted' : 'raw';

      if (Array.isArray(src.subjects) && src.subjects.length) {
        var subjects = [];
        src.subjects.slice(0, 20).forEach(function (s) {
          if (!s || typeof s !== 'object') return;
          subjects.push({
            id: safeId(s.id, 'sub'),
            name: plainText(s.name, '科目', 16),
            weighted: s.weighted === true,
            full: Math.min(SUBJECT_FULL_MAX, Math.max(1, toNumber(s.full, 100))),
            target: Math.max(0, toNumber(s.target, 0))
          });
        });
        if (subjects.length) state.config.subjects = subjects;
      }

      if (Array.isArray(src.types)) {
        var types = [];
        src.types.forEach(function (t) {
          if (t === null || t === undefined) return;
          var name = String(t).trim().slice(0, TYPE_NAME_MAX);
          if (name && types.indexOf(name) < 0) types.push(name);
        });
        if (types.length) state.config.types = types;
      }
    }

    if (Array.isArray(input.exams)) {
      state.exams = [];
      input.exams.slice(0, 5000).forEach(function (e) {
        if (!e || typeof e !== 'object') return;
        var date = normalizeDate(e.date);
        if (!date) return;
        state.exams.push({
          id: safeId(e.id, 'e'),
          name: plainText(e.name, '未命名考试', 64),
          date: date,
          type: plainText(e.type, DEFAULT_TYPE, TYPE_NAME_MAX),
          scores: numberMap(e.scores),
          adjusted: numberMap(e.adjusted),
          gradeRanks: numberMap(e.gradeRanks),
          lines: normalizeLines(e.lines),
          ranks: numberMap(e.ranks),
          sizes: positiveMap(e.sizes),
          averages: numberMap(e.averages),
          absent: idList(e.absent, state.config.subjects),
          subjectAverages: numberMap(e.subjectAverages),
          subjectRanks: numberMap(e.subjectRanks)
        });
      });
      /* id 撞了就换一个，别让两条记录共用一个 */
      var used = {};
      state.exams.forEach(function (e) {
        while (used[e.id]) e.id = safeId('', 'e');
        used[e.id] = true;
      });
    }

    state.exams.forEach(function (e) {
      if (state.config.types.indexOf(e.type) < 0) state.config.types.push(e.type);
    });
    if (Array.isArray(input.goalHistory)) state.goalHistory = input.goalHistory;
    if (Array.isArray(input.predictions)) state.predictions = input.predictions;
    if (global.Review) global.Review.normalize(state);
    return state;
  }

  function save(state) {
    if (!storage.available) {
      storage.reason = '浏览器不让这个页面保存数据';
      return false;
    }
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      storage.reason = null;
      storage.savedAt = Date.now();
      return true;
    } catch (err) {
      storage.reason = describeError(err);
      return false;
    }
  }

  /* ---------- 外观偏好 ---------- */

  function readKey(key, fallback) {
    try {
      var value = global.localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (err) {
      return fallback;
    }
  }

  function writeKey(key, value) {
    try {
      global.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }

  function themeMode() {
    var mode = readKey(THEME_KEY, 'auto');
    return mode === 'light' || mode === 'dark' ? mode : 'auto';
  }

  function paletteName() {
    return readKey(PALETTE_KEY, '') === 'ink' ? 'ink' : 'classic';
  }

  function themeToggleOn() {
    return readKey(THEME_TOGGLE_KEY, '') !== 'off';
  }

  /* 当前占用的字节数，按 UTF-16 粗估，只用于显示 */
  function footprint() {
    try {
      var main = global.localStorage.getItem(STORAGE_KEY) || '';
      var spare = global.localStorage.getItem(BROKEN_KEY) || '';
      return (main.length + spare.length) * 2;
    } catch (err) {
      return 0;
    }
  }

  function brokenExists() {
    try {
      return !!global.localStorage.getItem(BROKEN_KEY);
    } catch (err) {
      return false;
    }
  }

  function readBroken() {
    try {
      return global.localStorage.getItem(BROKEN_KEY) || '';
    } catch (err) {
      return '';
    }
  }

  function discardBroken() {
    try {
      global.localStorage.removeItem(BROKEN_KEY);
      storage.broken = null;
      return true;
    } catch (err) {
      return false;
    }
  }

  /* 向浏览器申请持久化，避免磁盘紧张时被整体清掉 */
  function requestPersist() {
    var api = global.navigator && global.navigator.storage;
    if (!api || typeof api.persist !== 'function') {
      storage.persisted = 'unsupported';
      return Promise.resolve('unsupported');
    }
    return Promise.resolve()
      .then(function () {
        return api.persisted();
      })
      .then(function (already) {
        if (already) {
          storage.persisted = true;
          return true;
        }
        return api.persist().then(function (granted) {
          storage.persisted = !!granted;
          return !!granted;
        });
      })
      .catch(function () {
        storage.persisted = 'unsupported';
        return 'unsupported';
      });
  }

  /* 连目标、科目、人数一起恢复出厂 */
  function resetAll() {
    var fresh = emptyState();
    save(fresh);
    return fresh;
  }

  function loadSample() {
    var fresh = defaultState();
    save(fresh);
    return fresh;
  }

  function clearExams() {
    var state = load();
    if (state.sample) state.goalHistory = [];
    state.exams = [];
    state.predictions = [];
    state.sample = false;
    save(state);
    return state;
  }

  /* ---------- 导入导出 ---------- */

  function csvEscape(value) {
    var text = value === null || value === undefined ? '' : String(value);
    /* 以这几个字符开头的内容，Excel 打开会当公式算，先标成文本 */
    if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
    return /[",\n]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
  }

  function lineNames(exams) {
    var names = new Set();
    exams.forEach(function (exam) {
      (exam.lines || []).forEach(function (line) {
        names.add(line.name);
      });
    });
    return Array.from(names);
  }

  /* 表格的表头：导出 CSV、Excel 和模板都从这里取 */
  function examHeader(subjects, exams) {
    var head = ['考试名称', '日期', '类型']
      .concat(
        subjects.map(function (s) {
          return s.name;
        })
      )
      .concat(
        subjects.map(function (s) {
          return s.name + '名次';
        })
      )
      .concat(
        subjects.map(function (s) {
          return s.name + '平均';
        })
      )
      .concat(['班级排名', '年级排名', '班级人数', '年级人数', '班级平均', '年级平均', '年级最高']);
    if (!exams) return head;
    return head.concat(
      subjects.map(function (s) {
        return s.name + '赋分';
      }),
      subjects.map(function (s) {
        return s.name + '年级名次';
      }),
      ['联考排名', '联考人数'],
      lineNames(exams).map(function (name) {
        return '分数线:' + name;
      })
    );
  }

  /* 表格的数据行：导出 CSV 和 Excel 都从这里取 */
  function examRows(state) {
    var subjects = state.config.subjects;
    var names = lineNames(state.exams);
    return allSorted(state).map(function (e) {
      var avg = e.averages || {};
      var sr = e.subjectRanks || {};
      var sa = e.subjectAverages || {};
      var lines = new Map();
      (e.lines || []).forEach(function (line) {
        lines.set(line.name, line.score);
      });
      return [e.name, e.date, e.type || '']
        .concat(
          subjects.map(function (s) {
            if (isAbsent(e, s.id)) return ABSENT_TEXT;
            return numeric(e.scores[s.id]) ? e.scores[s.id] : '';
          })
        )
        .concat(
          subjects.map(function (s) {
            return sr[s.id] || '';
          })
        )
        .concat(
          subjects.map(function (s) {
            return sa[s.id] || '';
          })
        )
        .concat([
          e.ranks.class || '',
          e.ranks.grade || '',
          examSize(state, e, 'class') || '',
          examSize(state, e, 'grade') || '',
          avg.class || '',
          avg.grade || '',
          avg.top || ''
        ])
        .concat(
          subjects.map(function (s) {
            var value = (e.adjusted || {})[s.id];
            return numeric(value) && numeric(e.scores[s.id]) && !isAbsent(e, s.id) ? value : '';
          }),
          subjects.map(function (s) {
            return (e.gradeRanks || {})[s.id] || '';
          }),
          [e.ranks.joint || '', examSize(state, e, 'joint') || ''],
          names.map(function (name) {
            return lines.has(name) ? lines.get(name) : '';
          })
        );
    });
  }

  function toCSV(state) {
    var head = examHeader(state.config.subjects, state.exams);
    var rows = examRows(state);
    return [head]
      .concat(rows)
      .map(function (row) {
        return row.map(csvEscape).join(',');
      })
      .join('\r\n');
  }

  function parseCSV(text) {
    var rows = [];
    var row = [];
    var field = '';
    var quoted = false;
    text = String(text).replace(/^\uFEFF/, '');
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (quoted) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i++;
          } else quoted = false;
        } else field += ch;
      } else if (ch === '"') {
        quoted = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        field = '';
        rows.push(row);
        row = [];
      } else if (ch === '\r') {
        /* 跳过 */
      } else {
        field += ch;
      }
    }
    if (field !== '' || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter(function (r) {
      return r.some(function (c) {
        return String(c).trim() !== '';
      });
    });
  }

  /* 把表格行转成考试记录；按科目名匹配，允许列顺序不同 */
  function tableToExams(state, rows) {
    if (!rows.length) return { exams: [], errors: ['文件里没有可用的行'] };
    var head = rows[0].map(function (h) {
      return String(h).trim();
    });
    var find = function (names) {
      for (var i = 0; i < names.length; i++) {
        var idx = head.indexOf(names[i]);
        if (idx >= 0) return idx;
      }
      return -1;
    };
    var iName = find(['考试名称', '名称', '考试', 'name']);
    var iDate = find(['日期', 'date', '考试日期']);
    var iType = find(['类型', 'type']);
    var iClass = find(['班级排名', '班排名', 'class']);
    var iGrade = find(['年级排名', '校排名', '年级名次', 'grade']);
    var iClassSize = find(['班级人数', '班人数', 'classSize']);
    var iGradeSize = find(['年级人数', '年人数', 'gradeSize']);
    var iJoint = find(['联考排名', '联考名次', 'joint']);
    var iJointSize = find(['联考人数', 'jointSize']);
    var lineCols = [];
    var names = new Set();
    for (var k = 0; k < head.length; k++) {
      if (!/^分数线[:：]/.test(head[k])) continue;
      var name = head[k].slice(4).trim();
      if (!name || name.length > LINE_NAME_MAX || names.has(name))
        return { exams: [], errors: ['第 ' + (k + 1) + ' 列分数线名称为空、重复或超过 ' + LINE_NAME_MAX + ' 个字符'] };
      names.add(name);
      lineCols.push({ idx: k, name: name });
    }
    var iAvgClass = find(['班级平均', '班平均', '班平']);
    var iAvgGrade = find(['年级平均', '年平均', '年平']);
    var iAvgTop = find(['年级最高', '最高分', '年最高']);
    if (iDate < 0) return { exams: [], errors: ['缺少「日期」列'] };

    var subjectCols = [];
    var subjectRankCols = [];
    var subjectAvgCols = [];
    state.config.subjects.forEach(function (s) {
      var idx = head.indexOf(s.name);
      if (idx < 0)
        idx = head.findIndex(function (h) {
          return h.replace(/\s/g, '') === s.name;
        });
      subjectCols.push({
        id: s.id,
        idx: idx,
        subject: s,
        adjusted: find([s.name + '赋分']),
        grade: find([s.name + '年级名次', s.name + '年级排名'])
      });
      var rIdx = find([s.name + '名次', s.name + '排名', s.name + '班名次']);
      subjectRankCols.push({ id: s.id, idx: rIdx });
      var aIdx = find([s.name + '平均', s.name + '班平均']);
      subjectAvgCols.push({ id: s.id, idx: aIdx });
    });
    if (
      subjectCols.every(function (c) {
        return c.idx < 0;
      })
    ) {
      return {
        exams: [],
        errors: [
          '没有找到任何科目列（' +
            state.config.subjects
              .map(function (s) {
                return s.name;
              })
              .join('、') +
            '）'
        ]
      };
    }

    var errors = [];
    var exams = [];
    for (var r = 1; r < rows.length; r++) {
      var line = rows[r];
      var date = normalizeDate(line[iDate]);
      if (!date) {
        errors.push('第 ' + (r + 1) + ' 行日期无法识别');
        continue;
      }
      var scores = {};
      var absent = [];
      subjectCols.forEach(function (c) {
        if (c.idx < 0) return;
        var raw = String(line[c.idx] === undefined ? '' : line[c.idx]).trim();
        if (raw === '') return;
        /* 「缺考」是记下来的缺考，和空着没填不是一回事 */
        if (ABSENT_WORDS.test(raw.replace(/\s/g, ''))) {
          absent.push(c.id);
          return;
        }
        /* 「—」这类符号剥完是空串，同样不当成 0 分 */
        var cleaned = raw.replace(/[^\d.-]/g, '');
        if (!/\d/.test(cleaned)) return;
        var num = Number(cleaned);
        if (!isNaN(num)) scores[c.id] = num;
      });
      var saOut = {};
      subjectAvgCols.forEach(function (c) {
        if (c.idx < 0) return;
        var raw = String(line[c.idx] === undefined ? '' : line[c.idx]).trim();
        if (raw === '') return;
        var n = Number(raw.replace(/[^\d.]/g, ''));
        if (!isNaN(n) && n > 0) saOut[c.id] = n;
      });
      var srOut = {};
      subjectRankCols.forEach(function (c) {
        if (c.idx < 0) return;
        var raw = String(line[c.idx] === undefined ? '' : line[c.idx]).trim();
        if (raw === '') return;
        var n = Number(raw.replace(/[^\d]/g, ''));
        if (n > 0) srOut[c.id] = n;
      });
      var sizesOut = {};
      [
        ['class', iClassSize],
        ['grade', iGradeSize]
      ].forEach(function (pair) {
        if (pair[1] < 0) return;
        var n = Number(String(line[pair[1]] === undefined ? '' : line[pair[1]]).replace(/[^\d]/g, ''));
        if (n > 0) sizesOut[pair[0]] = n;
      });
      var adjusted = {};
      var gradeRanks = {};
      var lines = [];
      var previousErrors = errors.length;
      var readValue = function (idx, full) {
        var value = line[idx];
        if (idx < 0 || value === undefined || value === null || String(value).trim() === '') return;
        var n = Number(value);
        if (full === undefined ? !numeric(value) || !Number.isSafeInteger(n) || n <= 0 : !validScore(value, full)) {
          errors.push('第 ' + (r + 1) + ' 行「' + head[idx] + '」数值无效');
          return;
        }
        return n;
      };
      var joint = readValue(iJoint);
      var jointSize = readValue(iJointSize);
      if (jointSize) sizesOut.joint = jointSize;
      if (joint && jointSize && joint > jointSize) errors.push('第 ' + (r + 1) + ' 行联考排名超过联考人数');
      subjectCols.forEach(function (c) {
        var score = readValue(c.adjusted, c.subject.full);
        if (score !== undefined) {
          if (!numeric(scores[c.id])) errors.push('第 ' + (r + 1) + ' 行「' + c.subject.name + '」有赋分但缺少原始分');
          else adjusted[c.id] = score;
        }
        var rank = readValue(c.grade);
        if (rank) gradeRanks[c.id] = rank;
      });
      lineCols.forEach(function (c) {
        var score = readValue(c.idx, fullTotal(state));
        if (score !== undefined) lines.push({ name: c.name, score: score });
      });
      if (errors.length > previousErrors) continue;
      exams.push({
        id: uid() + r,
        name: iName >= 0 ? String(line[iName] || '').trim() || date + ' 考试' : date + ' 考试',
        date: date,
        type: iType >= 0 ? String(line[iType] || '').trim() || DEFAULT_TYPE : DEFAULT_TYPE,
        scores: scores,
        adjusted: adjusted,
        lines: lines,
        gradeRanks: gradeRanks,
        ranks: {
          joint: joint || null,
          class: iClass >= 0 ? Number(String(line[iClass]).replace(/[^\d]/g, '')) || null : null,
          grade: iGrade >= 0 ? Number(String(line[iGrade]).replace(/[^\d]/g, '')) || null : null
        },
        sizes: sizesOut,
        averages: {
          class: iAvgClass >= 0 ? Number(String(line[iAvgClass]).replace(/[^\d.]/g, '')) || null : null,
          grade: iAvgGrade >= 0 ? Number(String(line[iAvgGrade]).replace(/[^\d.]/g, '')) || null : null,
          top: iAvgTop >= 0 ? Number(String(line[iAvgTop]).replace(/[^\d.]/g, '')) || null : null
        },
        subjectAverages: saOut,
        subjectRanks: srOut,
        absent: absent
      });
    }
    return { exams: exams, errors: errors };
  }

  /* 把表格里认作缺考的字眼；其余写法当没填 */
  var ABSENT_WORDS = /^(缺考|未考|免考|缺席)$/;

  function normalizeDate(value) {
    if (value === null || value === undefined || value === '') return null;
    if (typeof value === 'number' || /^\d{5}$/.test(String(value).trim())) {
      /* Excel 序列号 */
      var serial = Number(value);
      if (serial > 20000 && serial < 60000) {
        var ms = Math.round((serial - 25569) * 86400000);
        var d = new Date(ms);
        return d.toISOString().slice(0, 10);
      }
    }
    var text = String(value).trim();
    var m = text.match(/^(\d{4})[-/年.](\d{1,2})[-/月.](\d{1,2})/);
    if (m) {
      var y = Number(m[1]);
      var mo = Number(m[2]);
      var day = Number(m[3]);
      if (mo < 1 || mo > 12 || day < 1 || day > 31) return null;
      /* 2 月 30 日这种不存在的日期要被 Date 顺延，用回读比对挡掉 */
      var probe = new Date(y, mo - 1, day);
      if (probe.getFullYear() !== y || probe.getMonth() !== mo - 1 || probe.getDate() !== day) return null;
      return m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]);
    }
    var t = Date.parse(text);
    if (!isNaN(t)) {
      return new Date(t).toISOString().slice(0, 10);
    }
    return null;
  }

  /* 把导入的行对到已有记录上：同日期同名称的算更新，其余算新增。只对位，不动数据 */
  function matchExams(state, incoming) {
    /* 同名同日可能有好几条，按出现顺序一个一个对，别全指到最后一条 */
    var buckets = {};
    state.exams.forEach(function (e) {
      var key = e.date + '|' + e.name;
      (buckets[key] = buckets[key] || []).push(e);
    });
    var cursor = {};
    return incoming.map(function (e) {
      var key = e.date + '|' + e.name;
      var pool = buckets[key];
      if (!pool || !pool.length) return { incoming: e, target: null };
      var at = cursor[key] || 0;
      cursor[key] = at + 1;
      return { incoming: e, target: pool[Math.min(at, pool.length - 1)] };
    });
  }

  /* 一次导入会新增几条、更新几条，导入前先给人看 */
  function planImport(state, incoming) {
    var pairs = matchExams(state, incoming);
    return {
      pairs: pairs,
      added: pairs.filter(function (p) {
        return !p.target;
      }),
      replaced: pairs.filter(function (p) {
        return !!p.target;
      })
    };
  }

  function applyImport(state, pairs) {
    var added = 0,
      replaced = 0;
    pairs.forEach(function (pair) {
      var e = pair.incoming;
      var target = pair.target;
      if (!target) {
        state.exams.push(e);
        added++;
        return;
      }
      /* 表格里标的缺考要盖掉原来的分数，反过来也一样 */
      var absent = (target.absent || []).slice();
      (e.absent || []).forEach(function (id) {
        if (absent.indexOf(id) < 0) absent.push(id);
        delete target.scores[id];
        if (target.adjusted) delete target.adjusted[id];
        if (target.gradeRanks) delete target.gradeRanks[id];
      });
      Object.keys(e.scores || {}).forEach(function (id) {
        var at = absent.indexOf(id);
        if (at >= 0) absent.splice(at, 1);
      });
      target.absent = absent;
      target.scores = Object.assign({}, target.scores, e.scores);
      target.adjusted = Object.assign({}, target.adjusted, e.adjusted);
      target.gradeRanks = Object.assign({}, target.gradeRanks, e.gradeRanks);
      target.lines = normalizeLines((target.lines || []).concat(e.lines || []));
      target.ranks = Object.assign({}, target.ranks, {
        joint: e.ranks.joint || target.ranks.joint,
        class: e.ranks.class || target.ranks.class,
        grade: e.ranks.grade || target.ranks.grade
      });
      target.averages = Object.assign({}, target.averages || {}, {
        class: e.averages.class || (target.averages && target.averages.class),
        grade: e.averages.grade || (target.averages && target.averages.grade),
        top: e.averages.top || (target.averages && target.averages.top)
      });
      target.subjectRanks = Object.assign({}, target.subjectRanks || {}, e.subjectRanks || {});
      target.subjectAverages = Object.assign({}, target.subjectAverages || {}, e.subjectAverages || {});
      /* 表格里空着的人数不动原来的值 */
      var inSizes = e.sizes || {};
      var keptSizes = Object.assign({}, target.sizes || {});
      Object.keys(inSizes).forEach(function (kind) {
        if (inSizes[kind] > 0) keptSizes[kind] = inSizes[kind];
      });
      target.sizes = keptSizes;
      if (e.type) target.type = e.type;
      replaced++;
    });
    return { added: added, replaced: replaced };
  }

  function mergeExams(state, incoming) {
    return applyImport(state, matchExams(state, incoming));
  }

  global.Store = {
    VERSION: VERSION,
    STORAGE_KEY: STORAGE_KEY,
    BROKEN_KEY: BROKEN_KEY,
    ACK_KEY: ACK_KEY,
    THEME_KEY: THEME_KEY,
    PALETTE_KEY: PALETTE_KEY,
    THEME_TOGGLE_KEY: THEME_TOGGLE_KEY,
    DEFAULT_TYPE: DEFAULT_TYPE,
    TYPE_NAME_MAX: TYPE_NAME_MAX,
    LINE_NAME_MAX: LINE_NAME_MAX,
    SUBJECT_FULL_MAX: SUBJECT_FULL_MAX,
    PASS_RATE_DEFAULT: PASS_RATE_DEFAULT,
    GOOD_RATE_DEFAULT: GOOD_RATE_DEFAULT,
    ABSENT_TEXT: ABSENT_TEXT,
    SEED_COUNT: SEED_COUNT,
    storage: storage,
    DEFAULT_CONFIG: DEFAULT_CONFIG,
    load: load,
    save: save,
    readKey: readKey,
    writeKey: writeKey,
    themeMode: themeMode,
    paletteName: paletteName,
    themeToggleOn: themeToggleOn,
    footprint: footprint,
    brokenExists: brokenExists,
    readBroken: readBroken,
    discardBroken: discardBroken,
    requestPersist: requestPersist,
    clearExams: clearExams,
    resetAll: resetAll,
    loadSample: loadSample,
    sorted: sorted,
    allSorted: allSorted,
    examTotal: examTotal,
    hasAllScores: hasAllScores,
    examSize: examSize,
    isAbsent: isAbsent,
    fullTotal: fullTotal,
    scoreOf: scoreOf,
    withMode: withMode,
    targetTotal: targetTotal,
    rate: rate,
    mean: mean,
    stdev: stdev,
    indexSlope: indexSlope,
    slopeOf: slopeOf,
    prevExamOf: prevExamOf,
    examHeader: examHeader,
    examRows: examRows,
    pad2: pad2,
    toISO: toISO,
    parseISO: parseISO,
    cnDate: cnDate,
    monthOf: monthOf,
    dateTs: dateTs,
    esc: esc,
    signed: signed,
    round2: round2,
    pctText: pctText,
    subjectSeries: subjectSeries,
    subjectRows: subjectRows,
    subjectStats: subjectStats,
    changeSince: changeSince,
    movers: movers,
    typeStats: typeStats,
    smoothMovers: smoothMovers,
    contribution: contribution,
    distribution: distribution,
    priority: priority,
    sensitivity: sensitivity,
    termForecast: termForecast,
    spreadHistory: spreadHistory,
    goalCheck: goalCheck,
    audit: audit,
    auditOpen: auditOpen,
    ackList: ackList,
    ackAll: ackAll,
    ackClear: ackClear,
    typeFacets: typeFacets,
    examVsPeers: examVsPeers,
    subjectRankOf: subjectRankOf,
    subjectSpread: subjectSpread,
    pace: pace,
    insight: insight,
    schoolYearStart: schoolYearStart,
    enrollYear: enrollYear,
    semesterOf: semesterOf,
    groupBySemester: groupBySemester,
    semesterBands: semesterBands,
    suggestName: suggestName,
    toCSV: toCSV,
    parseCSV: parseCSV,
    tableToExams: tableToExams,
    planImport: planImport,
    applyImport: applyImport,
    mergeExams: mergeExams,
    normalizeDate: normalizeDate,
    normalize: normalize,
    defaultState: defaultState,
    uid: uid
  };
})(window);
