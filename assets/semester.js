(function (global) {
  'use strict';

  var S = global.Store;

  function calendar(exams, month) {
    var prefix = S.toISO(month).slice(0, 7);
    var label = month.getFullYear() + ' 年 ' + (month.getMonth() + 1) + ' 月';
    var offset = (month.getDay() + 6) % 7;
    var days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    var byDate = {};
    var count = 0;
    exams.forEach(function (exam) {
      if (!S.parseISO(exam.date) || exam.date.slice(0, 7) !== prefix) return;
      if (!byDate[exam.date]) byDate[exam.date] = [];
      byDate[exam.date].push(exam);
      count++;
    });
    var grid = '';
    for (var i = 0; i < Math.ceil((offset + days) / 7) * 7; i++) {
      if (i % 7 === 0) grid += '<tr>';
      var day = i - offset + 1;
      var date = prefix + '-' + S.pad2(day);
      var entries = byDate[date];
      grid += '<td>';
      if (entries) {
        grid +=
          '<button type="button" data-day="' +
          date +
          '" aria-pressed="false" aria-label="' +
          S.cnDate(date) +
          '，' +
          entries.length +
          ' 场考试">' +
          day +
          (entries.length > 1 ? '<sup>' + entries.length + '</sup>' : '') +
          '</button>';
      } else if (day > 0 && day <= days) grid += day;
      grid += '</td>';
      if (i % 7 === 6) grid += '</tr>';
    }
    var links = Object.keys(byDate)
      .map(function (date) {
        return byDate[date]
          .map(function (exam) {
            return (
              '<li data-date="' +
              date +
              '"><a href="#/exam/' +
              S.esc(exam.id) +
              '"><time datetime="' +
              date +
              '">' +
              date.slice(5) +
              '</time>' +
              S.esc(exam.name || exam.type || '考试') +
              '</a></li>'
            );
          })
          .join('');
      })
      .join('');
    return (
      '<table class="term-days num"><caption aria-live="polite">' +
      label +
      ' · ' +
      count +
      ' 场</caption><thead><tr>' +
      '一二三四五六日'
        .split('')
        .map(function (day) {
          return '<th scope="col">周' + day + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      grid +
      '</tbody></table>' +
      (links ? '<ul class="term-links">' + links + '</ul>' : '<p class="card-sub">这个月没有考试记录。</p>')
    );
  }

  function report(state, group) {
    var term = { config: state.config, exams: group.exams };
    var goals = 0;
    var met = 0;
    var totals = [];
    var details = group.exams
      .map(function (exam) {
        var total = S.hasAllScores(state, exam) ? S.examTotal(state, exam) : null;
        if (total !== null) totals.push(total);
        var target = global.Review.goalFor(state, exam);
        if (target > 0 && total !== null) {
          goals++;
          if (total >= target) met++;
        }
        return (
          '<tr><th scope="row">' +
          S.esc(exam.name || exam.type || '考试') +
          '</th><td>' +
          S.esc(exam.date) +
          '</td><td>' +
          (total === null ? '—' : total) +
          '</td><td>' +
          (target > 0 ? target : '—') +
          '</td><td>' +
          (target > 0 && total !== null ? S.signed(total - target) : '—') +
          '</td></tr>'
        );
      })
      .join('');
    var first = totals[0];
    var last = totals[totals.length - 1];
    var rows = state.config.subjects
      .map(function (subject) {
        var stats = S.subjectStats(term, subject.id);
        var diff = stats.count > 1 ? stats.last.score - stats.series[0].score : null;
        return (
          '<tr><th scope="row">' +
          S.esc(subject.name) +
          '</th><td>' +
          stats.count +
          '</td><td>' +
          (stats.count ? S.round2(stats.mean) : '—') +
          '</td><td>' +
          (stats.best ? stats.best.score : '—') +
          '</td><td>' +
          (stats.worst ? stats.worst.score : '—') +
          '</td><td>' +
          S.signed(diff) +
          '</td></tr>'
        );
      })
      .join('');
    return (
      '<h3 class="card-title">' +
      S.esc(group.label) +
      ' · ' +
      group.count +
      ' 场考试</h3>' +
      '<p class="card-sub">' +
      S.esc(group.first.date) +
      ' 至 ' +
      S.esc(group.last.date) +
      ' · ' +
      (state.config.scoreMode === 'adjusted' ? '赋分' : '原始分') +
      (state.filter && state.filter !== 'all' ? ' · ' + S.esc(state.filter) : '') +
      '</p>' +
      '<dl class="term-metrics"><div><dt>平均总分</dt><dd>' +
      (totals.length ? S.round2(S.mean(totals)) : '—') +
      '</dd></div><div><dt>首末总分变化</dt><dd>' +
      (totals.length > 1 ? S.signed(last - first) : '—') +
      '</dd></div><div><dt>达到总分目标</dt><dd>' +
      (goals ? met + ' / ' + goals + ' 场' : '—') +
      '</dd></div></dl>' +
      '<p class="card-sub">' +
      (totals.length > 1
        ? '首场 ' + first + ' 分，末场 ' + last + ' 分。'
        : totals.length
          ? '仅有一场记录，暂无变化。'
          : '') +
      (group.count > totals.length ? group.count - totals.length + ' 场成绩不完整，不计入总分统计。' : '') +
      (goals < totals.length ? totals.length - goals + ' 场没有当时的目标，不计入达标统计。' : '') +
      '</p>' +
      table('科目统计', ['科目', '场次', '平均', '最高', '最低', '首末变化'], rows) +
      '<p class="card-sub">各科仅统计已录入的成绩，首末变化按该科首次和末次有成绩的考试计算。</p>' +
      table('历次总分与目标', ['考试', '日期', '总分', '当时目标', '分差'], details)
    );
  }

  function table(title, headings, rows) {
    return (
      '<div class="term-table" tabindex="0" role="region" aria-label="' +
      title +
      '"><table class="num"><caption>' +
      title +
      '</caption><thead><tr>' +
      headings
        .map(function (text) {
          return '<th scope="col">' + text + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      rows +
      '</tbody></table></div>'
    );
  }

  function monthOfLast(exams) {
    var last = S.parseISO(exams[exams.length - 1].date) || new Date();
    return new Date(last.getFullYear(), last.getMonth(), 1);
  }

  function html(state) {
    var groups = S.groupBySemester(state).reverse();
    if (!groups.length) return '<div class="block-empty"><p>暂无考试记录。</p></div>';
    var exams = S.sorted(state);
    return (
      '<div class="term-layout"><section class="card term-calendar"><div class="card-head"><h2 class="card-title">考试日历</h2><div class="term-actions"><button type="button" class="btn btn-ghost btn-sm" data-month="-1">上个月</button><button type="button" class="btn btn-ghost btn-sm" data-month="0">最近考试</button><button type="button" class="btn btn-ghost btn-sm" data-month="1">下个月</button></div></div><div data-calendar>' +
      calendar(exams, monthOfLast(exams)) +
      '</div></section>' +
      '<section class="card"><div class="card-head"><h2 class="card-title">学期总结</h2><div class="term-actions"><select data-term aria-label="选择学期">' +
      groups
        .map(function (group) {
          return (
            '<option value="' +
            S.esc(group.key) +
            '">' +
            S.esc(group.label) +
            ' · ' +
            S.esc(group.first.date.slice(0, 4)) +
            '</option>'
          );
        })
        .join('') +
      '</select><button type="button" class="btn btn-ghost btn-sm" data-print-term>打印学期报告</button></div></div><div class="term-report">' +
      report(state, groups[0]) +
      '</div></section></div>'
    );
  }

  function printReport(node) {
    var copy = node.cloneNode(true);
    var title = document.createElement('h2');
    title.textContent = '学期总结';
    copy.insertBefore(title, copy.firstChild);
    document.body.appendChild(copy);
    document.body.classList.add('term-print');
    try {
      global.print();
    } finally {
      copy.remove();
      document.body.classList.remove('term-print');
    }
  }

  function mount(host, state) {
    var panel = host.querySelector('[data-calendar]');
    if (!panel) return;
    var exams = S.sorted(state);
    var month = monthOfLast(exams);
    var summary = host.querySelector('.term-report');
    host.querySelector('[data-term]').onchange = function () {
      var key = this.value;
      var group = S.groupBySemester(state).find(function (item) {
        return item.key === key;
      });
      if (group) summary.innerHTML = report(state, group);
    };
    host.querySelector('[data-print-term]').onclick = function () {
      printReport(summary);
    };
    host.querySelector('.term-calendar').onclick = function (event) {
      var button = event.target.closest('button');
      if (!button) return;
      if (button.hasAttribute('data-month')) {
        var step = Number(button.getAttribute('data-month'));
        month = step ? new Date(month.getFullYear(), month.getMonth() + step, 1) : monthOfLast(exams);
        panel.innerHTML = calendar(exams, month);
      } else if (button.hasAttribute('data-day')) {
        var selected = button.getAttribute('aria-pressed') === 'true' ? '' : button.getAttribute('data-day');
        panel.querySelectorAll('[data-day]').forEach(function (item) {
          item.setAttribute('aria-pressed', String(item.getAttribute('data-day') === selected));
        });
        panel.querySelectorAll('[data-date]').forEach(function (item) {
          item.hidden = !!selected && item.getAttribute('data-date') !== selected;
        });
      }
    };
  }

  global.Semester = { html: html, mount: mount };
})(window);
