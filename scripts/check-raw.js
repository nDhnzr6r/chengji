/* global window, document */
/* 在 shot.mjs 中同时作为 --pre-file 和 --js-file 使用。 */
(async function () {
  const S = window.Store;
  const state = S.load();
  if (state.sample) {
    state.sample = false;
    state.config.scoreMode = 'adjusted';
    const id = state.config.subjects[0].id;
    state.config.subjects[0].weighted = true;
    state.exams.at(-1).adjusted = { [id]: 83 };
    S.save(state);
    return;
  }
  const mode = () => document.querySelector('.subject-tools .score-modes .is-on').dataset.mode;
  const tabs = document.querySelector('.tabs');
  if (tabs.scrollHeight > tabs.clientHeight) throw Error('科目栏出现纵向滚动');
  if (mode() !== 'raw') throw Error('刷新后未显示原始分');
  document.querySelector('[data-mode="adjusted"]').click();
  if (mode() !== 'adjusted') throw Error('无法切换赋分');
  state.config.scoreMode = 'adjusted';
  const transfer = new window.DataTransfer();
  transfer.items.add(new window.File([JSON.stringify(state)], 'backup.json'));
  const input = document.querySelector('#fileInput');
  input.files = transfer.files;
  input.dispatchEvent(new Event('change'));
  for (let i = 0; i < 100 && mode() !== 'raw'; i++) await new Promise((resolve) => setTimeout(resolve, 20));
  if (mode() !== 'raw' || S.load().exams.at(-1).adjusted[state.config.subjects[0].id] !== 83)
    throw Error('备份恢复异常');
  return '刷新与恢复均显示原始分，赋分保留';
})();
