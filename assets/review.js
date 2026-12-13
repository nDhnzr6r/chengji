/* 按考试日期回顾目标与考前保存的总分预测 */
(function (global) {
  'use strict';

  var S = global.Store;

  function day() {
    return S.toISO(new Date());
  }

  function number(value) {
    return typeof value === 'number' && isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
  }

  function rank(value) {
    return number(value) && Number.isInteger(value) ? value : 0;
  }

  function dated(rows, today) {
    if (!Array.isArray(rows)) return [];
    return rows
      .filter(function (row) {
        return row && typeof row.date === 'string' && row.date <= today && S.parseISO(row.date);
      })
      .sort(function (a, b) {
        return a.date.localeCompare(b.date);
      });
  }

  function normalize(state) {
    var today = day();
    var exams = new Map();
    state.exams.forEach(function (exam) {
      exams.set(exam.id, exam);
    });
    state.goalHistory = dated(state.goalHistory, today)
      .filter(function (goal) {
        return number(goal.total);
      })
      .map(function (goal) {
        var targets = {};
        state.config.subjects.forEach(function (s) {
          if (goal.targets && number(goal.targets[s.id])) targets[s.id] = goal.targets[s.id];
        });
        return {
          date: goal.date,
          total: goal.total,
          classRank: rank(goal.classRank),
          gradeRank: rank(goal.gradeRank),
          targets: targets
        };
      });
    var forecasts = new Map();
    dated(state.predictions, today).forEach(function (p) {
      if (!number(p.value) || (p.mode !== 'raw' && p.mode !== 'adjusted')) return;
      var exam = exams.get(p.examId);
      if (p.examId !== null && (!exam || exam.date <= p.date || exam.date > today)) return;
      if (!Array.isArray(p.weighted)) return;
      var weighted = state.config.subjects
        .filter(function (s) {
          return p.weighted.indexOf(s.id) !== -1;
        })
        .map(function (s) {
          return s.id;
        });
      forecasts.set(JSON.stringify([p.mode, p.examId]), {
        date: p.date,
        mode: p.mode,
        value: p.value,
        examId: p.examId,
        weighted: weighted
      });
    });
    state.predictions = Array.from(forecasts.values());
  }

  function goalFor(state, exam) {
    var rows = state.goalHistory || [];
    for (var i = rows.length - 1; i >= 0; i--) {
      if (rows[i].date < exam.date) return rows[i].total || null;
    }
    return null;
  }

  function saveGoal(state, today) {
    var config = state.config;
    var goals = state.goalHistory;
    var last = goals[goals.length - 1];
    var targets = {};
    config.subjects.forEach(function (s) {
      targets[s.id] = Number(s.target) || 0;
    });
    var next = {
      date: today,
      total: S.round2(S.targetTotal(state)),
      classRank: rank(config.targetRankClass),
      gradeRank: rank(config.targetRankGrade),
      targets: targets
    };
    if (
      !last ||
      last.total !== next.total ||
      last.classRank !== next.classRank ||
      last.gradeRank !== next.gradeRank ||
      JSON.stringify(last.targets) !== JSON.stringify(targets)
    )
      goals.push(next);
  }

  function complete(state, exam) {
    return state.config.subjects.every(function (s) {
      return number(S.scoreOf(state, exam, s.id));
    });
  }

  function capture(previous, state) {
    if (state.sample) return false;
    var before = JSON.stringify([state.goalHistory, state.predictions]);
    normalize(state);
    var today = day();
    saveGoal(state, today);
    var known = new Set(
      (previous && !previous.sample ? previous.exams : state.exams).map(function (e) {
        return e.id;
      })
    );
    var exams = S.allSorted(state).filter(function (e) {
      return e.date <= today;
    });
    var weighted = state.config.subjects
      .filter(function (s) {
        return s.weighted;
      })
      .map(function (s) {
        return s.id;
      });
    var pending = {};
    state.predictions = state.predictions.filter(function (p) {
      if (p.examId !== null) return true;
      /* 同一天没有场次时间，无法证明预测早于考试。批量导入只匹配第一场。 */
      var next = exams.find(function (e) {
        return e.date > p.date;
      });
      if (!next) pending[p.mode] = p;
      if (!next || known.has(next.id)) return false;
      p.examId = next.id;
      return true;
    });
    (weighted.length || state.config.scoreMode === 'adjusted' ? ['raw', 'adjusted'] : ['raw']).forEach(function (mode) {
      var view = S.withMode(state, mode);
      view.filter = 'all';
      view.exams = exams.filter(function (e) {
        return complete(view, e);
      });
      var pace = S.pace(view);
      if (!pace || pace.predict === null) return;
      var value = Math.round(pace.predict);
      var ids = mode === 'raw' ? [] : weighted;
      var last = pending[mode];
      if (last && last.value === value && JSON.stringify(last.weighted) === JSON.stringify(ids))
        state.predictions.push(last);
      else state.predictions.push({ date: today, mode: mode, value: value, examId: null, weighted: ids });
    });
    state.predictions = dated(state.predictions, today);
    return before !== JSON.stringify([state.goalHistory, state.predictions]);
  }

  function review(state) {
    var mode = state.config.scoreMode;
    var exams = new Map();
    var rows = [];
    var pending = null;
    S.allSorted(state).forEach(function (e) {
      exams.set(e.id, e);
    });
    (state.predictions || []).forEach(function (p) {
      if (p.mode !== mode) return;
      if (p.examId === null) {
        pending = p;
        return;
      }
      var exam = exams.get(p.examId);
      if (!exam || exam.date <= p.date) return;
      var view = S.withMode(state, mode);
      view.config.subjects = state.config.subjects.map(function (s) {
        return Object.assign({}, s, { weighted: p.weighted.indexOf(s.id) !== -1 });
      });
      if (!complete(view, exam)) return;
      var actual = S.examTotal(view, exam);
      rows.push({ exam: exam, date: p.date, value: p.value, actual: actual, difference: S.round2(actual - p.value) });
    });
    var error = rows.length
      ? S.round2(
          S.mean(
            rows.map(function (r) {
              return Math.abs(r.difference);
            })
          )
        )
      : null;
    var range =
      pending && error !== null
        ? [S.round2(Math.max(0, pending.value - error)), S.round2(Math.min(S.fullTotal(state), pending.value + error))]
        : null;
    return { pending: pending, rows: rows, error: error, range: range };
  }

  function table(title, labels, rows) {
    if (!rows.length) return '';
    return (
      '<details><summary>' +
      title +
      '</summary><div class="review-scroll" tabindex="0" role="region" aria-label="' +
      title +
      '"><table aria-label="' +
      title +
      '"><thead><tr>' +
      labels
        .map(function (label) {
          return '<th scope="col">' + label + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      rows
        .reverse()
        .map(function (row) {
          return (
            '<tr><th scope="row">' +
            S.esc(row[0]) +
            '</th>' +
            row
              .slice(1)
              .map(function (value) {
                return '<td>' + S.esc(value) + '</td>';
              })
              .join('') +
            '</tr>'
          );
        })
        .join('') +
      '</tbody></table></div></details>'
    );
  }

  function goalsHtml(state) {
    var goals = state.goalHistory || [];
    var subjects = state.config.subjects;
    var records = [];
    var reached = 0;
    var today = day();
    S.allSorted(state).forEach(function (e) {
      var goal = goalFor(state, e);
      if (goal === null || e.date > today || !complete(state, e)) return;
      var actual = S.examTotal(state, e);
      if (actual >= goal) reached++;
      records.push([e.name, e.date, goal, actual, S.signed(actual - goal), actual >= goal ? '已达到' : '未达到']);
    });
    var summary = records.length
      ? records.length + ' 场中有 ' + reached + ' 场达到当时的总分目标'
      : '目标从保存次日起用于统计，成绩填齐后可查看达成情况。';
    return (
      '<section class="card review-card"><h2 class="card-title">历史目标</h2><p>' +
      summary +
      '</p>' +
      table(
        '目标更改记录',
        ['保存日期', '总分', '班级名次', '年级名次'].concat(
          subjects.map(function (s) {
            return S.esc(s.name);
          })
        ),
        goals.map(function (g) {
          return [g.date, g.total || '—', g.classRank || '—', g.gradeRank || '—'].concat(
            subjects.map(function (s) {
              return g.targets[s.id] || '—';
            })
          );
        })
      ) +
      table('各场达成情况', ['考试', '考试日期', '当时目标', '实际总分', '分差', '结果'], records) +
      '</section>'
    );
  }

  function html(state) {
    var data = review(state);
    var next = data.pending;
    var summary =
      data.error === null
        ? '只统计预测保存次日起的第一场考试，成绩填齐后可查看偏差。'
        : data.rows.length + ' 场预测的平均绝对误差为 <strong>' + data.error + ' 分</strong>。';
    var forecast = next
      ? S.esc(next.date) + ' 预测下一场约 ' + next.value + ' 分'
      : '累计三场完整成绩后保存下一场预测。';
    if (state.sample) forecast = next ? '示例预测：下一场约 ' + next.value + ' 分' : '示例预测';
    if (data.range) forecast += '，按平均绝对误差估算的参考区间为 ' + data.range.join(' 至 ') + ' 分。';
    return (
      '<div class="review-history">' +
      goalsHtml(state) +
      '<section class="card review-card"><h2 class="card-title">预测准确度回顾</h2><p>' +
      summary +
      '</p><p class="card-sub">' +
      forecast +
      '</p>' +
      table(
        '预测与实际成绩',
        ['考试', '预测日期', '考试日期', '预测总分', '实际总分', '实际减预测'],
        data.rows.map(function (r) {
          return [r.exam.name, r.date, r.exam.date, r.value, r.actual, S.signed(r.difference)];
        })
      ) +
      '</section></div>'
    );
  }

  function mount(host, state) {
    host.innerHTML = html(state);
  }

  global.Review = {
    normalize: normalize,
    capture: capture,
    goalFor: goalFor,
    review: review,
    html: html,
    mount: mount
  };
})(window);
