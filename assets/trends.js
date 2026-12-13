(function (global) {
  'use strict';

  var S = global.Store;
  var categories = {
    rolling: '滚动平均',
    lines: '分数线',
    adjusted: '赋分对照',
    ratio: '排名百分比',
    rank: '名次',
    peers: '平均分差'
  };

  function rolling(values, size) {
    return values.map(function (_, i) {
      if (i + 1 < size) return null;
      var group = values.slice(i + 1 - size, i + 1);
      return group.includes(null) ? null : S.round2(S.mean(group));
    });
  }

  function difference(a, b) {
    return a == null || b == null ? null : S.round2(a - b);
  }

  function total(state, exam) {
    return S.hasAllScores(state, exam) ? S.examTotal(state, exam) : null;
  }

  function table(label, headings, rows) {
    return (
      '<div class="tr-scroll" tabindex="0" role="region" aria-label="' +
      S.esc(label) +
      '"><table class="num"><thead><tr>' +
      headings
        .map(function (text) {
          return '<th scope="col">' + S.esc(text) + '</th>';
        })
        .join('') +
      '</tr></thead><tbody>' +
      rows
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
      '</tbody></table></div>'
    );
  }

  function picker(key, label, items, selected) {
    return (
      '<label for="tr-' +
      key +
      '">' +
      label +
      '</label><select id="tr-' +
      key +
      '" data-tr-select="' +
      key +
      '">' +
      items
        .map(function (item, index) {
          return (
            '<option value="' + index + '"' + (index === selected ? ' selected' : '') + '>' + S.esc(item) + '</option>'
          );
        })
        .join('') +
      '</select>'
    );
  }

  function build(state, selection) {
    var exams = S.sorted(state);
    var subjects = state.config.subjects;
    var panel = {
      exams: exams,
      series: [],
      controls: '',
      summary: '',
      unit: '分',
      note: '',
      empty: '所选范围内没有可用数据。'
    };
    var totals = exams.map(function (exam) {
      return total(state, exam);
    });
    function add(name, values) {
      panel.series.push({ name: name, values: values });
    }
    var index = selection.index || 0;
    var gap = selection.gap || 0;
    var subject;
    switch (selection.kind) {
      case 'lines': {
        var lines = new Map();
        exams.forEach(function (exam, i) {
          (exam.lines || []).forEach(function (line) {
            if (!lines.has(line.name)) lines.set(line.name, new Map());
            lines.get(line.name).set(i, line.score);
          });
        });
        panel.empty = '暂无分数线。可在考试记录中添加分数线。';
        if (!lines.size) break;
        var names = Array.from(lines.keys());
        var name = names[index];
        panel.controls =
          picker('index', '分数线', names, index) + picker('gap', '指标', ['总分与分数线', '距分数线的分差'], gap);
        panel.note = '只统计各科成绩齐全且已记录对应分数线的考试。';
        panel.empty = '暂无各科成绩齐全且已记录该分数线的考试。';
        var values = exams.map(function (_, i) {
          return lines.get(name).has(i) ? lines.get(name).get(i) : null;
        });
        if (gap) {
          panel.signed = true;
          add(
            '总分 − ' + name,
            totals.map(function (value, i) {
              return difference(value, values[i]);
            })
          );
        } else {
          add('总分', totals);
          add(name, values);
        }
        panel.summary = table(
          '各分数线达线统计',
          ['分数线', '可比较场次', '达线次数', '达线比例'],
          names.map(function (key) {
            var hits = 0;
            var count = 0;
            lines.get(key).forEach(function (score, i) {
              if (totals[i] == null) return;
              count++;
              if (totals[i] >= score) hits++;
            });
            return [key, count, hits, count ? S.pctText(hits / count) : '—'];
          })
        );
        break;
      }
      case 'adjusted': {
        var weighted = subjects.filter(function (s) {
          return s.weighted;
        });
        if (!weighted.length) {
          panel.empty = '尚未设置赋分科目。可在科目设置中开启赋分。';
          break;
        }
        subject = weighted[index - 1];
        panel.controls =
          picker(
            'index',
            '范围',
            ['总分'].concat(
              weighted.map(function (s) {
                return s.name;
              })
            ),
            index
          ) + picker('gap', '指标', ['原始分与赋分', '赋分差值'], gap);
        var raw = S.withMode(state, 'raw');
        var adjusted = S.withMode(state, 'adjusted');
        var before = exams.map(function (exam) {
          return subject ? S.scoreOf(raw, exam, subject.id) : total(raw, exam);
        });
        var after = exams.map(function (exam) {
          var recorded = (subject ? [subject] : weighted).some(function (s) {
            return exam.adjusted && exam.adjusted[s.id] != null && S.scoreOf(raw, exam, s.id) != null;
          });
          if (!recorded) return null;
          return subject ? S.scoreOf(adjusted, exam, subject.id) : total(adjusted, exam);
        });
        panel.empty = '所选范围内没有可比较的赋分记录。';
        panel.note = subject
          ? '未记录赋分的场次不计算差值。'
          : '至少有一科记录赋分时才显示赋分总分，其余未赋分科目沿用原始分。';
        if (gap) {
          panel.signed = true;
          add(
            '赋分 − 原始分',
            after.map(function (value, i) {
              return difference(value, before[i]);
            })
          );
        } else {
          add(subject ? '原始分' : '原始总分', before);
          add(subject ? '赋分' : '赋分总分', after);
        }
        break;
      }
      case 'ratio':
        panel.unit = '%';
        panel.reverse = true;
        panel.note = '名次除以当场参考人数，百分比越小越靠前。';
        panel.empty = '暂无排名百分比。请补充名次和参考人数。';
        ['grade', 'class', 'joint'].forEach(function (key, j) {
          add(
            ['年级', '班级', '联考'][j],
            exams.map(function (exam) {
              var size = S.examSize(state, exam, key);
              var rank = (exam.ranks || {})[key];
              return rank > 0 && rank <= size ? S.round2((rank / size) * 100) : null;
            })
          );
        });
        break;
      case 'rank':
        panel.unit = '名';
        panel.reverse = true;
        panel.controls = picker(
          'index',
          '名次',
          ['联考总分'].concat(
            subjects.map(function (s) {
              return s.name + '年级名次';
            })
          ),
          index
        );
        subject = subjects[index - 1];
        panel.empty = '所选范围内没有记录' + (subject ? '该科年级名次。' : '联考名次。');
        add(
          subject ? subject.name + '年级名次' : '联考名次',
          exams.map(function (exam) {
            var rank = subject ? (exam.gradeRanks || {})[subject.id] : (exam.ranks || {}).joint;
            return rank > 0 ? Number(rank) : null;
          })
        );
        break;
      case 'peers': {
        panel.signed = true;
        panel.empty = '暂无平均分差。请补充班级平均分或年级平均分。';
        var peers = exams.map(function (exam, i) {
          return totals[i] == null ? {} : S.examVsPeers(state, exam);
        });
        add(
          '总分 − 班级平均分',
          peers.map(function (p) {
            return p.vsClass == null ? null : S.round2(p.vsClass);
          })
        );
        add(
          '总分 − 年级平均分',
          peers.map(function (p) {
            return p.vsGrade == null ? null : S.round2(p.vsGrade);
          })
        );
        break;
      }
      default:
        add('总分', totals);
        [3, 5].forEach(function (size) {
          add(size + ' 场滚动平均', rolling(totals, size));
        });
        panel.note = '按含当场在内的连续 3 场和 5 场计算平均分，缺考或未填时中断计算。';
        panel.empty = '暂无各科成绩齐全的考试。';
    }
    return panel;
  }

  function text(panel, value) {
    if (value == null) return '—';
    return (panel.signed ? S.signed(value) : value) + panel.unit;
  }

  /* 坐标轴文字和标记不随绘图区拉伸，缺失值两侧不连线。 */
  function plot(panel) {
    var min = Infinity;
    var max = -Infinity;
    var exams = panel.exams;
    var labels = [];
    var legend = '';
    panel.series.forEach(function (line, i) {
      labels.push(line.name);
      var found = false;
      line.values.forEach(function (v) {
        if (v == null) return;
        found = true;
        min = Math.min(min, v);
        max = Math.max(max, v);
      });
      if (found) legend += '<span class="tr-line-' + i + '">' + S.esc(line.name) + '</span>';
    });
    if (min === Infinity) return '<p class="card-sub">' + panel.empty + '</p>';
    if (panel.signed) {
      min = Math.min(min, 0);
      max = Math.max(max, 0);
    }
    if (min === max) {
      min -= 1;
      max += 1;
    }
    var scale = global.Charts.niceScale(min, max, 4);
    var height = 166;
    function x(i) {
      return exams.length === 1 ? 50 : S.round2((i / (exams.length - 1)) * 100);
    }
    function y(v) {
      var ratio = (v - scale.lo) / (scale.hi - scale.lo);
      return S.round2(height * (panel.reverse ? ratio : 1 - ratio));
    }
    var svg = '<svg class="tr-chart num" role="img" aria-label="' + S.esc(labels.join('、')) + '走势">';
    scale.ticks.forEach(function (v) {
      if (panel.unit === '名' && (v < 1 || v % 1)) return;
      if (panel.unit === '%' && (v < 0 || v > 100)) return;
      svg +=
        '<g transform="translate(0 ' +
        y(v) +
        ')"><line class="tr-grid' +
        (v === 0 ? ' tr-zero' : '') +
        '" x2="100%"/><text x="-10" y="4" text-anchor="end">' +
        v +
        (panel.unit === '%' ? '%' : '') +
        '</text></g>';
    });
    panel.series.forEach(function (line, j) {
      var path = '';
      var dots = '';
      line.values.forEach(function (v, i) {
        if (v == null) return;
        path += (line.values[i - 1] == null ? 'M' : 'L') + x(i) + ' ' + y(v);
        dots += '<circle cx="' + x(i) + '%" cy="' + y(v) + '" r="3"/>';
      });
      if (path)
        svg +=
          '<g class="tr-line-' +
          j +
          '"><svg width="100%" height="' +
          height +
          '" viewBox="0 0 100 ' +
          height +
          '" preserveAspectRatio="none"><path vector-effect="non-scaling-stroke" d="' +
          path +
          '"/></svg>' +
          dots +
          '</g>';
    });
    var rows = exams.map(function (exam, i) {
      var row = [exam.date + ' · ' + exam.name];
      panel.series.forEach(function (line) {
        row.push(text(panel, line.values[i]));
      });
      var step = 100 / Math.max(1, exams.length - 1);
      var start = Math.max(0, x(i) - step / 2);
      svg +=
        '<rect x="' +
        start +
        '%" width="' +
        (Math.min(100, x(i) + step / 2) - start) +
        '%" height="' +
        height +
        '" fill="transparent"><title>' +
        S.esc(
          row[0] +
            '\n' +
            labels
              .map(function (name, j) {
                return name + '：' + row[j + 1];
              })
              .join('\n')
        ) +
        '</title></rect>';
      return row;
    });
    var last = exams.length - 1;
    for (var i = 0; i <= Math.min(last, 4); i++) {
      var index = Math.round((i * last) / Math.max(1, Math.min(last, 4)));
      var anchor = last && !index ? 'start' : last && index === last ? 'end' : 'middle';
      svg +=
        '<text class="tr-date" x="' +
        x(index) +
        '%" y="' +
        (height + 24) +
        '" text-anchor="' +
        anchor +
        '">' +
        S.esc(exams[index].date.slice(5)) +
        '</text>';
    }
    return (
      '<figure><figcaption>' +
      legend +
      '</figcaption>' +
      svg +
      '</svg></figure><details><summary>逐场数据 · ' +
      exams.length +
      ' 场</summary>' +
      table('逐场数据', ['考试'].concat(labels), rows.reverse()) +
      '</details>'
    );
  }

  function body(state, selection) {
    var panel = build(state, selection);
    return (
      (panel.controls ? '<div class="tr-options">' + panel.controls + '</div>' : '') +
      (panel.note ? '<p class="card-sub">' + panel.note + '</p>' : '') +
      plot(panel) +
      panel.summary
    );
  }

  function html(state) {
    return (
      '<section class="card tr-card"><div class="card-head"><h2 class="card-title">统计趋势</h2><div class="tr-switch" role="group" aria-label="统计类别">' +
      Object.keys(categories)
        .map(function (kind) {
          return (
            '<button type="button" class="seg-btn" data-tr-kind="' +
            kind +
            '" aria-pressed="' +
            (kind === 'rolling') +
            '">' +
            categories[kind] +
            '</button>'
          );
        })
        .join('') +
      '</div></div><div class="tr-body">' +
      body(state, { kind: 'rolling' }) +
      '</div></section>'
    );
  }

  function mount(host, state) {
    var card = host.querySelector('.tr-card') || host;
    var target = card.querySelector('.tr-body');
    if (!target) return;
    var selection = { kind: 'rolling' };
    card.onclick = function (event) {
      var button = event.target.closest('[data-tr-kind]');
      if (!button || button.getAttribute('aria-pressed') === 'true') return;
      card.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
      button.setAttribute('aria-pressed', 'true');
      selection = { kind: button.dataset.trKind };
      target.innerHTML = body(state, selection);
      global.UI.mountAll(target);
    };
    card.onchange = function (event) {
      var key = event.target.dataset.trSelect;
      if (!key) return;
      selection[key] = Number(event.target.value);
      target.innerHTML = body(state, selection);
      global.UI.mountAll(target);
      target.querySelector('[data-tr-select="' + key + '"] + .sel .sel-btn').focus({ preventScroll: true });
    };
  }

  global.Trends = { html: html, mount: mount };
})(window);
