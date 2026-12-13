/* global document, window, location */
/* 与 shot.mjs 的 --js-file 配合，在隔离的浏览器配置中运行。 */
(async function () {
  const query = (selector) => document.querySelector(selector);
  async function measure(path) {
    for (let i = 0; i < 150; i++) {
      if (query('.book-links [aria-current]')?.hash === path && !document.documentElement.hasAttribute('data-vt')) {
        return ['.page-head h1', '.page-head [data-action="new-exam"]', '.book-links'].map((selector) => {
          const { x, y, width, height } = query(selector).getBoundingClientRect();
          return [x, y, width, height];
        });
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    throw Error('未进入 ' + path);
  }
  for (const count of [1, 4]) {
    const store = window.Store;
    const state = store.defaultState();
    state.exams = store.loadSample().exams.slice(0, count);
    state.sample = false;
    store.save(state);
    window.dispatchEvent(
      new window.StorageEvent('storage', { key: store.STORAGE_KEY, newValue: JSON.stringify(state) })
    );
    query('[data-action="reload-external"]').click();
    for (const name of ['overview', 'compare', 'exams']) {
      const base = '#/' + name;
      location.hash = base;
      const original = await measure(base);
      const links = Array.from(document.querySelectorAll('.book-links a'), (a) => a.hash);
      for (const path of links.slice(1).concat(base)) {
        query('.book-links a[href="' + path + '"]').click();
        const next = await measure(path);
        if (JSON.stringify(original) !== JSON.stringify(next)) throw Error(path + JSON.stringify([original, next]));
      }
    }
  }
  return window.innerWidth + 'px：三个板块的标题、按钮及导航坐标和尺寸一致';
})();
