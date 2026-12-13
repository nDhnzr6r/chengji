/* global document, location, window */
/* 使用 node scripts/shot.mjs --reduced true --js-file scripts/check-book.js 在隔离配置中运行 */
(async function () {
  const query = (css) => document.querySelector(css);
  const state = () => JSON.parse(localStorage.getItem(window.Store.STORAGE_KEY));
  const check = (ok, msg) => {
    if (!ok) throw new Error(location.hash + ' ' + msg);
  };
  async function wait(css) {
    for (let n = 0; n < 100; n++) {
      if (query(css)) return query(css);
      await new Promise((resolve) => setTimeout(resolve, 30));
    }
    throw new Error('未找到 ' + css + ' ' + document.body.innerText.slice(-240));
  }
  async function visit(hash, css) {
    location.hash = '#/' + hash;
    await wait(css);
    check(document.documentElement.scrollWidth <= window.innerWidth, '页面溢出');
  }
  function fill(css, value) {
    const el = typeof css === 'string' ? query(css) : css;
    check(el, css);
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  await visit('settings?sec=subjects', '.weight-check');
  query('.weight-check').click();
  check(state().config.subjects[0].weighted, '赋分未保存');
  await visit('overview', '.score-modes');
  query('[data-action="new-exam"]').click();
  await wait('#fName');
  fill('#fName', '录入检查');
  query('dialog [data-absent]').click();
  check(query('[data-adjusted]').disabled && query('[data-graderank]').disabled, '缺考联动');
  query('dialog [data-absent]').click();
  const type = query('dialog .sel[data-field="type"]');
  type.querySelector('.sel-btn').click();
  type.querySelectorAll('[role="option"]')[1].click();
  const chosen = type.getAttribute('data-value');
  document.querySelectorAll('dialog input[data-subject]').forEach((el) => fill(el, 60));
  fill('[data-adjusted]', 75.25);
  fill('#fJoint', 12);
  fill('#fJointSize', 120);
  fill('[data-graderank]', 999999);
  query('[data-add-line]').click();
  fill('[data-line-name]', '参考线');
  fill('[data-line-score]', 350);
  query('dialog [data-action="close-dialog"]').click();
  for (let n = 0; n < 60 && query('dialog'); n++) await new Promise((resolve) => setTimeout(resolve, 25));
  query('[data-action="new-exam"]').click();
  await wait('#fName');
  check(
    query('#fName').value === '录入检查' &&
      query('[data-line-score]').value === '350' &&
      query('[data-adjusted]').value === '75.25',
    '草稿未恢复'
  );
  check(query('dialog .sel[data-field="type"]').getAttribute('data-value') === chosen, '草稿类型');
  query('dialog button[type="submit"]').click();
  await new Promise((resolve) => setTimeout(resolve, 200));
  check(
    document.activeElement === query('[data-graderank]') && query('[data-graderank]').closest('details').open,
    '错误定位 ' +
      document.activeElement.id +
      ' ' +
      query('#formError')?.textContent +
      query('[data-graderank]').outerHTML +
      query('[data-graderank]').closest('details').open
  );
  fill('[data-graderank]', 9);
  query('dialog button[type="submit"]').click();
  check(!window.Entry.draftFor(null).read(), '草稿清除');
  const record = state().exams.find((e) => e.name === '录入检查');
  check(
    record && record.ranks.joint === 12 && record.lines[0].score === 350,
    '记录未保存 ' + query('#formError')?.textContent
  );
  await visit('exam/' + record.id, '.exam-facts');
  query('.score-modes [data-mode="adjusted"]').click();
  check(
    state().config.scoreMode === 'raw' &&
      query('.score-modes .is-on').dataset.mode === 'adjusted' &&
      query('.exam-facts tbody').textContent.includes('+25.25'),
    '分差计算'
  );
  await visit('compare/multiple', '.multi-compare');
  query('.multi-compare [data-pick="all"]').click();
  check(document.querySelectorAll('.multi-results tbody tr').length === state().exams.length, '多场对比');
  query('.multi-compare input[name="subjects"]').click();
  check(query('.multi-results tfoot'), '科目贡献');
  await visit('exams/semester', '.term-calendar');
  query('[data-month="-1"]').click();
  query('[data-month="1"]').click();
  query('[data-day]').click();
  check(query('.term-links a'), '日历详情');
  const term = query('[data-term]');
  function choose(select, index) {
    const menu = select.nextElementSibling;
    check(select.hidden && menu.matches('.sel'), '自定义菜单未启用');
    menu.querySelector('.sel-btn').click();
    menu.querySelectorAll('.sel-opt')[index].click();
    check(select.selectedIndex === index, '菜单选项未切换');
  }
  choose(term, term.options.length - 1);
  check(query('.term-report table'), '学期报告');
  let printed = false;
  window.print = () => {
    printed = !!query('body.term-print > .term-report');
  };
  query('[data-print-term]').click();
  check(printed, '打印范围');
  await visit('overview/review', '.review-card');
  check(state().goalHistory.length && state().predictions.length, '历史记录');
  await visit('overview/trends', '.tr-card');
  for (const kind of ['rolling', 'peers', 'ratio', 'rank', 'adjusted', 'lines']) {
    query('[data-tr-kind="' + kind + '"]').click();
    if (kind === 'rank' || kind === 'adjusted') choose(query('#tr-index'), 1);
    if (kind === 'lines')
      choose(
        query('#tr-index'),
        Array.from(query('#tr-index').options).findIndex((o) => o.textContent === '参考线')
      );
    if (kind === 'lines' || kind === 'adjusted') choose(query('#tr-gap'), 1);
    check(query('.tr-body svg') && query('.tr-body table'), '缺少趋势图或数据表 ' + kind);
  }
  check(query('.tr-body').textContent.includes('25.25'), '分差走势');
  return '录入、草稿、计分、分数线、多场比较、日历、学期打印范围、历史记录与六种走势通过';
})();
