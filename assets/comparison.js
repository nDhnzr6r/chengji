(function (global) {
  'use strict';

  var S = global.Store;
  var KEY = 'scorebook.comparison.v1';
  var RECENT = 3;

  function id(item) {
    return String(item.id);
  }

  function selected(items, ids, fallback) {
    if (!Array.isArray(ids)) return fallback;
    var set = new Set(ids);
    var found = items.filter(function (item) {
      return set.has(id(item));
    });
    return found.length || !ids.length ? found : fallback;
  }

  function selection(state, exams) {
    var saved;
    try {
      saved = JSON.parse(S.readKey(KEY, '{}')) || {};
    } catch (err) {
      saved = {};
    }
    var subjects = state.config.subjects;
    return {
      exams: selected(exams, saved.exams, exams.slice(-RECENT)),
      subjects: selected(subjects, saved.subjects, subjects)
    };
  }

  function change(a, b) {
    return a === null || b === null ? null : S.round2(b - a);
  }

  function deltaCell(value) {
    var cls = value > 0 ? 'good' : value < 0 ? 'bad' : 'muted';
    return '<td class="' + cls + '">' + S.signed(value) + '</td>';
  }

  function row(state, exam, subjects) {
    var total = 0;
    var scores = subjects.map(function (subject) {
      var score = S.scoreOf(state, exam, subject.id);
      if (score == null) {
        total = null;
        return null;
      }
      if (total !== null) total += score;
      return score;
    });
    return { exam: exam, scores: scores, total: total === null ? null : S.round2(total) };
  }

  function results(state, choice) {
    var subjects = choice.subjects;
    if (!choice.exams.length || !subjects.length) {
      return '<p class="card-sub">请选择至少一场考试和一个科目。</p>';
    }
    var rows = choice.exams.map(function (exam) {
      return row(state, exam, subjects);
    });
    var full = subjects.reduce(function (sum, subject) {
      return sum + Number(subject.full);
    }, 0);
    var totals = [];
    var body = rows
      .map(function (r, i) {
        if (r.total !== null) totals.push(r.total);
        var cells = r.scores
          .map(function (score, j) {
            if (score !== null) return '<td>' + score + '</td>';
            return '<td class="muted">' + (S.isAbsent(r.exam, subjects[j].id) ? S.ABSENT_TEXT : '未填') + '</td>';
          })
          .join('');
        return (
          '<tr><th scope="row">' +
          S.esc(r.exam.name) +
          '<small>' +
          S.esc(r.exam.date) +
          '</small></th>' +
          cells +
          '<td><strong>' +
          (r.total === null ? '—' : r.total) +
          '</strong></td><td>' +
          (r.total === null ? '—' : S.pctText(S.rate(r.total, full))) +
          '</td>' +
          deltaCell(i ? change(rows[i - 1].total, r.total) : null) +
          '</tr>'
        );
      })
      .join('');
    var foot = '';
    var summary = '组合满分 ' + S.round2(full) + ' 分';
    if (totals.length) summary += ' · ' + totals.length + ' 场平均 ' + S.round2(S.mean(totals)) + ' 分';
    if (rows.length > 1) {
      var first = rows[0];
      var last = rows[rows.length - 1];
      var plus = 0;
      var minus = 0;
      var contributions = first.scores.map(function (score, j) {
        var d = change(score, last.scores[j]);
        if (d > 0) plus += d;
        if (d < 0) minus -= d;
        return deltaCell(d);
      });
      var net = change(first.total, last.total);
      foot =
        '<tfoot><tr><th scope="row">首末场变化</th>' +
        contributions.join('') +
        deltaCell(net) +
        '<td></td><td></td></tr></tfoot>';
      if (net !== null)
        summary +=
          ' · 首末场各科共增加 ' +
          S.round2(plus) +
          ' 分，减少 ' +
          S.round2(minus) +
          ' 分，合计变化 ' +
          S.signed(net) +
          ' 分';
    }
    var headers = subjects
      .map(function (sub) {
        return '<th scope="col">' + S.esc(sub.name) + '</th>';
      })
      .join('');
    return (
      '<div class="multi-scroll" tabindex="0" role="region" aria-labelledby="multi-caption"><table class="num"><caption id="multi-caption">' +
      summary +
      '</caption><thead><tr><th scope="col">考试</th>' +
      headers +
      '<th scope="col">合计</th><th scope="col">得分率</th><th scope="col">较上场</th></tr></thead><tbody>' +
      body +
      '</tbody>' +
      foot +
      '</table></div>' +
      (totals.length < rows.length
        ? '<p class="card-sub">所选科目有缺考或未填时，该场不计入平均分，合计、得分率和相关差值显示为「—」。</p>'
        : '')
    );
  }

  function options(name, items, picks) {
    var checked = new Set(picks);
    return items
      .map(function (item, i) {
        var key = 'multi-' + name + '-' + i;
        return (
          '<label for="' +
          key +
          '"><input id="' +
          key +
          '" type="checkbox" name="' +
          name +
          '" value="' +
          S.esc(id(item)) +
          '"' +
          (checked.has(item) ? ' checked' : '') +
          '><span>' +
          S.esc(item.name) +
          (name === 'exams' ? '<small class="num">' + S.esc(item.date) + '</small>' : '') +
          '</span></label>'
        );
      })
      .join('');
  }

  function count(choice) {
    return '已选 ' + choice.exams.length + ' 场 · ' + choice.subjects.length + ' 科';
  }

  function html(state) {
    var exams = S.sorted(state);
    if (!exams.length) return '';
    var choice = selection(state, exams);
    return (
      '<section class="card multi-compare"><div class="card-head"><div><h2 class="card-title">多场考试对比</h2><p class="card-sub">' +
      (state.config.scoreMode === 'adjusted' ? '赋分优先，未赋分时使用原始分' : '原始分') +
      ' · 按日期排列，选择多场可查看各科对合计变化的贡献。</p></div>' +
      '<span class="card-meta num" role="status">' +
      count(choice) +
      '</span></div>' +
      '<search><details><summary>选择考试</summary><fieldset><legend>考试场次</legend><div class="multi-buttons">' +
      '<button type="button" class="btn btn-sm" data-pick="recent">最近 ' +
      RECENT +
      ' 场</button><button type="button" class="btn btn-sm" data-pick="all">全部考试</button><button type="button" class="btn btn-sm" data-pick="clear">清空选择</button></div>' +
      '<div class="multi-exams">' +
      options('exams', exams.reverse(), choice.exams) +
      '</div></fieldset></details>' +
      '<fieldset><legend>科目组合</legend><div class="multi-subjects">' +
      options('subjects', state.config.subjects, choice.subjects) +
      '</div></fieldset></search>' +
      '<div class="multi-results">' +
      results(state, choice) +
      '</div></section>'
    );
  }

  function mount(host, state) {
    var panel = host && host.querySelector('.multi-compare');
    if (!panel) return;
    var exams = S.sorted(state);
    function picks(name) {
      return Array.from(panel.querySelectorAll('input[name="' + name + '"]:checked'), function (input) {
        return input.value;
      });
    }
    function update() {
      var ids = { exams: picks('exams'), subjects: picks('subjects') };
      var choice = {
        exams: selected(exams, ids.exams, []),
        subjects: selected(state.config.subjects, ids.subjects, [])
      };
      var saved = S.writeKey(KEY, JSON.stringify(ids));
      panel.querySelector('[role="status"]').textContent = count(choice) + (saved ? '' : ' · 未能保存选择');
      panel.querySelector('.multi-results').innerHTML = results(state, choice);
    }
    panel.onchange = update;
    panel.onclick = function (event) {
      var action = event.target.getAttribute('data-pick');
      if (!action) return;
      panel.querySelectorAll('input[name="exams"]').forEach(function (input, i) {
        input.checked = action === 'all' || (action === 'recent' && i < RECENT);
      });
      update();
    };
  }

  global.Comparison = { html: html, mount: mount };
})(window);
