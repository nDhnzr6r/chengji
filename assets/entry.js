(function (global) {
  'use strict';

  var S = global.Store;
  var key = 'scorebook.drafts.v1';

  function drafts() {
    try {
      var data = JSON.parse(S.readKey(key, '{}'));
      if (data && typeof data === 'object' && !Array.isArray(data)) return data;
    } catch (err) {
      return {};
    }
    return {};
  }

  function clearDrafts() {
    try {
      global.localStorage.removeItem(key);
      return true;
    } catch (err) {
      return false;
    }
  }

  function draftFor(exam) {
    var slot = exam ? 'edit:' + exam.id : 'new';
    return {
      read: function () {
        var item = drafts()[slot];
        return item && item.values && Array.isArray(item.lines) && Array.isArray(item.absent) ? item : null;
      },
      save: function (value) {
        var all = drafts();
        if (value) all[slot] = value;
        else delete all[slot];
        return Object.keys(all).length ? S.writeKey(key, JSON.stringify(all)) : clearDrafts();
      }
    };
  }

  function validate(data, state, exam) {
    var values = data.values;
    var result = {
      scores: {},
      adjusted: Object.assign({}, exam && exam.adjusted),
      subjectRanks: {},
      gradeRanks: {},
      subjectAverages: {},
      sizes: {},
      ranks: {},
      averages: {},
      lines: [],
      absent: data.absent
    };
    var error;
    var full = S.fullTotal(state);
    function fail(field, message) {
      if (!error) error = { field: field, message: message };
    }
    function number(field, label, value, max, integer) {
      if (value == null || value === '') return null;
      var n = Number(value);
      if (integer) {
        if (!Number.isSafeInteger(n) || n < 1) fail(field, label + '请填写正整数。');
      } else if (!isFinite(n) || n < 0 || S.round2(n) !== n) {
        fail(field, label + '请填写非负数，最多保留两位小数。');
      }
      if (max && n > max) fail(field, label + '不能超过 ' + max + '。');
      return n;
    }
    var sizes = {};
    [
      ['class', 'Class', '班级'],
      ['grade', 'Grade', '年级'],
      ['joint', 'Joint', '联考']
    ].forEach(function (pair) {
      var kind = pair[0],
        id = 'f' + pair[1];
      var size = number(id + 'Size', pair[2] + '人数', values[id + 'Size'], null, true);
      if (size) result.sizes[kind] = size;
      sizes[kind] = size || S.examSize(state, {}, kind);
      result.ranks[kind] = number(id, pair[2] + '排名', values[id], sizes[kind], true);
    });
    if (sizes.class && sizes.grade && sizes.class > sizes.grade) fail('fClassSize', '班级人数不能超过年级人数。');
    state.config.subjects.forEach(function (s) {
      var id = s.id;
      var absent = data.absent.indexOf(id) >= 0;
      function add(group, prefix, title, max, integer) {
        var field = prefix + ':' + id;
        var value = number(field, s.name + title, values[field], max, integer);
        if (value !== null) result[group][id] = value;
      }
      if (s.weighted || absent) delete result.adjusted[id];
      if (!absent) {
        add('scores', 'subject', '原始分', s.full);
        if (s.weighted) {
          add('adjusted', 'adjusted', '赋分', s.full);
          if (result.adjusted[id] != null && result.scores[id] == null)
            fail('subject:' + id, '请先填写' + s.name + '原始分。');
        }
        add('subjectRanks', 'subrank', '班级名次', sizes.class, true);
        add('gradeRanks', 'graderank', '年级名次', sizes.grade, true);
      }
      add('subjectAverages', 'subavg', '平均分', s.full);
    });
    if (!Object.keys(result.scores).length && !data.absent.length)
      fail('subject:' + state.config.subjects[0].id, '至少填写一科分数。');
    [
      ['class', 'Class', '班级平均'],
      ['grade', 'Grade', '年级平均'],
      ['top', 'Top', '年级最高']
    ].forEach(function (pair) {
      var field = 'fAvg' + pair[1];
      result.averages[pair[0]] = number(field, pair[2], values[field], full);
    });
    var names = Object.create(null);
    data.lines.forEach(function (line, i) {
      var name = line.name.trim();
      if (!name) fail('lineName:' + i, '请填写分数线名称。');
      if (name.length > S.LINE_NAME_MAX) fail('lineName:' + i, '分数线名称最多填写 ' + S.LINE_NAME_MAX + ' 个字符。');
      if (names[name]) fail('lineName:' + i, '同一次考试的分数线名称不能重复。');
      names[name] = true;
      var score = number('lineScore:' + i, name + '分数线', line.score, full);
      if (score === null) fail('lineScore:' + i, '请填写分数线分值。');
      result.lines.push({ name: name, score: score });
    });
    return error ? { error: error } : { record: result };
  }

  function mount(form, state, exam, discard) {
    var draft = draftFor(exam);
    var restored = draft.read();
    var subjects = state.config.subjects;
    var weighted = subjects.filter(function (s) {
      return s.weighted;
    });
    var date = form.querySelector('#fDate');
    var type = form.querySelector('.sel[data-field="type"]');
    var more = form.querySelector('.form-more');
    var fields = Object.create(null);
    var status = document.createElement('div');
    status.className = 'entry-status';
    status.innerHTML =
      '<span role="status"></span><button type="button" class="btn btn-ghost" data-discard-draft hidden>丢弃草稿</button>';
    var footer = form.querySelector('.form-foot');
    footer.before(form.querySelector('#formError'));
    footer.prepend(status);
    var remove = status.querySelector('button');
    var message = status.querySelector('span');

    function grid(list, attr, label, map) {
      return (
        '<div class="field-label form-more-label">' +
        label +
        '</div><div class="score-grid">' +
        list
          .map(function (s, i) {
            var id = 'entry-' + attr + i;
            var value = map && map[s.id];
            return (
              '<div class="field"><label class="field-label" for="' +
              id +
              '">' +
              S.esc(s.name) +
              '</label><input class="input num" type="number" id="' +
              id +
              '" data-' +
              attr +
              '="' +
              S.esc(s.id) +
              '" ' +
              (attr === 'adjusted' ? 'min="0" step="0.01" max="' + S.esc(s.full) + '"' : 'min="1"') +
              ' value="' +
              S.esc(value == null ? '' : value) +
              '" placeholder="—"></div>'
            );
          })
          .join('') +
        '</div>'
      );
    }
    if (weighted.length) {
      var raw = form.querySelector('.score-grid');
      raw.insertAdjacentHTML('beforebegin', '<div class="field-label entry-title">原始分</div>');
      raw.insertAdjacentHTML(
        'afterend',
        '<div class="entry-adjusted">' +
          grid(weighted, 'adjusted', '赋分（留空使用原始分）', exam && exam.adjusted) +
          '</div>'
      );
      form.querySelector('.field-total .field-label').textContent =
        state.config.scoreMode === 'adjusted' ? '赋分合计' : '原始分合计';
    }
    more.insertAdjacentHTML(
      'beforebegin',
      '<div class="field-row field-row-2"><div class="field"><label for="fJoint" class="field-label">联考排名</label><input class="input num" type="number" min="1" id="fJoint" placeholder="—"></div><div class="field"><label class="field-label" for="fJointSize">联考人数</label><input class="input num" type="number" min="1" id="fJointSize" placeholder="—"></div></div><section class="entry-lines"><div class="entry-line-head"><span class="field-label">考试分数线</span><button type="button" class="btn btn-ghost" data-add-line>添加分数线</button></div><div class="entry-rows"></div></section>'
    );
    more
      .querySelector('.score-grid')
      .insertAdjacentHTML('afterend', grid(subjects, 'graderank', '各科在年级的名次', exam && exam.gradeRanks));
    form.querySelector('#fJoint').value = (exam && exam.ranks.joint) || '';
    form.querySelector('#fJointSize').value = (exam && exam.sizes && exam.sizes.joint) || '';
    form.querySelectorAll('input').forEach(function (input) {
      var name = input.id;
      ['subject', 'adjusted', 'subrank', 'graderank', 'subavg'].forEach(function (attr) {
        if (input.hasAttribute('data-' + attr)) name = attr + ':' + input.getAttribute('data-' + attr);
      });
      if (!name) return;
      input.name = name;
      fields[name] = input;
      if (restored && typeof restored.values[name] === 'string') input.value = restored.values[name];
    });
    if (restored) {
      if (S.normalizeDate(restored.date)) date.setAttribute('data-value', S.normalizeDate(restored.date));
      if (state.config.types.indexOf(restored.type) >= 0) type.setAttribute('data-value', restored.type);
      message.textContent = '已恢复草稿';
      remove.hidden = false;
      more.open = !!restored.expanded;
    }
    var rows = form.querySelector('.entry-rows');
    var add = form.querySelector('[data-add-line]');
    var serial = 0;
    function append(line) {
      var row = document.createElement('div');
      var id = 'entry-line-' + ++serial;
      row.className = 'entry-line';
      row.innerHTML =
        '<div class="field"><label class="field-label" for="' +
        id +
        '">名称</label><input class="input" id="' +
        id +
        '" name="' +
        id +
        '" data-line-name required></div><div class="field"><label class="field-label" for="' +
        id +
        '-score">分值</label><input type="number" min="0" step="0.01" class="input num" id="' +
        id +
        '-score" name="' +
        id +
        '-score" data-line-score required></div><button type="button" class="btn btn-ghost" data-remove-line>移除</button>';
      var name = row.querySelector('[data-line-name]');
      name.maxLength = S.LINE_NAME_MAX;
      name.value = (line && line.name) || '';
      if (line && line.score != null) row.querySelector('[data-line-score]').value = line.score;
      rows.appendChild(row);
      return name;
    }
    (restored ? restored.lines : (exam && exam.lines) || []).forEach(append);
    function toggle(btn, on) {
      var id = btn.getAttribute('data-absent');
      btn.setAttribute('aria-pressed', String(on));
      btn.closest('.field-score').classList.toggle('is-absent', on);
      ['subject', 'adjusted', 'subrank', 'graderank'].forEach(function (prefix) {
        var input = fields[prefix + ':' + id];
        if (!input) return;
        input.disabled = on;
        if (on) input.value = '';
        input.placeholder = on ? S.ABSENT_TEXT : '—';
      });
    }
    var toggles = form.querySelectorAll('.absent-toggle');
    toggles.forEach(function (btn) {
      toggle(
        btn,
        restored
          ? restored.absent.indexOf(btn.getAttribute('data-absent')) >= 0
          : btn.getAttribute('aria-pressed') === 'true'
      );
    });
    function snapshot() {
      var values = Object.create(null),
        absent = [],
        lines = [];
      Object.keys(fields).forEach(function (name) {
        values[name] = fields[name].value;
      });
      toggles.forEach(function (btn) {
        if (btn.getAttribute('aria-pressed') === 'true') absent.push(btn.getAttribute('data-absent'));
      });
      rows.querySelectorAll('.entry-line').forEach(function (row) {
        lines.push({
          name: row.querySelector('[data-line-name]').value,
          score: row.querySelector('[data-line-score]').value
        });
      });
      return {
        values: values,
        absent: absent,
        lines: lines,
        expanded: more.open,
        date: date.getAttribute('data-value'),
        type: type.getAttribute('data-value')
      };
    }
    function changed() {
      if (form.inert) return;
      var next = draft.save(snapshot()) ? '草稿已保存' : '草稿保存失败';
      if (message.textContent !== next) message.textContent = next;
      remove.hidden = false;
    }
    form.addEventListener('input', changed);
    form.addEventListener('selchange', changed);
    form.addEventListener('datechange', changed);
    form.addEventListener('click', function (event) {
      var button = event.target.closest('button');
      if (!button) return;
      if (button === remove) {
        if (draft.save(null)) discard();
        else message.textContent = '草稿清除失败';
        return;
      }
      if (button === add) append().focus();
      else if (button.hasAttribute('data-remove-line')) {
        button.closest('.entry-line').remove();
        add.focus();
      } else if (button.hasAttribute('data-absent')) {
        event.preventDefault();
        toggle(button, button.getAttribute('aria-pressed') !== 'true');
      } else return;
      form.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return {
      total: function () {
        var record = { scores: {}, adjusted: {} };
        subjects.forEach(function (s) {
          var raw = fields['subject:' + s.id],
            adjusted = fields['adjusted:' + s.id];
          if (raw.disabled || raw.value === '') return;
          record.scores[s.id] = S.round2(Number(raw.value));
          if (adjusted && adjusted.value !== '') record.adjusted[s.id] = S.round2(Number(adjusted.value));
        });
        return S.examTotal(state, record);
      },
      collect: function (showError) {
        var invalid = Array.from(form.querySelectorAll('input[type="number"]:invalid')).find(function (input) {
          return input.validity.badInput || input.validity.rangeOverflow;
        });
        if (invalid) {
          showError(invalid.validationMessage, invalid);
          return null;
        }
        var result = validate(snapshot(), state, exam);
        if (!result.error) return result.record;
        var parts = result.error.field.split(':');
        var input = fields[result.error.field];
        if (parts[0] === 'lineName' || parts[0] === 'lineScore')
          input = rows.children[parts[1]].querySelector(
            parts[0] === 'lineName' ? '[data-line-name]' : '[data-line-score]'
          );
        showError(result.error.message, input);
        return null;
      },
      clear: function () {
        return draft.save(null);
      }
    };
  }
  global.Entry = { mount: mount, clearDrafts: clearDrafts, validate: validate, draftFor: draftFor };
})(window);
