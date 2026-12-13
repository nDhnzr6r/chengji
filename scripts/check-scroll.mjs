/* node scripts/shot.mjs --scroll-test true --height 680 --reduced true */
import assert from 'node:assert/strict';
import { setTimeout as delay } from 'node:timers/promises';

export async function checkScroll(send) {
  const run = async (expression) => {
    const res = await send('Runtime.evaluate', { expression, returnByValue: true });
    if (res.exceptionDetails) throw Error(res.exceptionDetails.exception.description);
    return res.result.value;
  };
  const mouse = (type, x, y, buttons = 0) =>
    send('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      buttons,
      button: type === 'mouseMoved' ? 'none' : 'left',
      clickCount: 1
    });
  const wheel = (x, y, deltaY, deltaX = 0) =>
    send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX, deltaY });
  const q = (css) => 'document.querySelector(' + JSON.stringify(css) + ')';
  const rect = (css) => run(q(css) + '.getBoundingClientRect().toJSON()');
  async function drag(axis, end) {
    const sel = '.scroll-' + axis + ' .scroll-thumb';
    const r = await rect(sel);
    const x = r.x + r.width / 2,
      y = r.y + r.height / 2;
    await mouse('mouseMoved', x, y);
    await delay(270);
    assert.equal((await rect(sel))[axis === 'y' ? 'width' : 'height'], 8);
    await mouse('mousePressed', x, y, 1);
    assert.ok(await run('!!' + q('.scroll-layer.is-dragging')));
    const a = axis === 'y' ? x : end,
      b = axis === 'y' ? end : y;
    await mouse('mouseMoved', a, b, 1);
    await mouse('mouseReleased', a, b);
    await mouse('mouseMoved', 200, 200);
    await delay(150);
    assert.ok(await run('!' + q('.scroll-layer.is-dragging')));
  }
  const [w, h] = await run('[innerWidth,innerHeight]');
  assert.equal(await run('getComputedStyle(document.documentElement).scrollbarWidth'), 'none');
  await wheel(w / 2, h / 2, 200);
  await delay(300);
  assert.ok(await run('scrollY>0'));
  assert.equal((await rect('.scroll-y .scroll-thumb')).width, 4);
  await drag('y', h - 1);
  assert.ok(await run('scrollY+innerHeight>=document.documentElement.scrollHeight-1'));
  await drag('y', 0);
  assert.equal(await run('scrollY'), 0);
  await delay(1550);
  assert.equal(await run('getComputedStyle(' + q('.scroll-y') + ').opacity'), '0');
  await run(q('[data-action="new-exam"]') + '.click();' + q('dialog details') + '.open=true');
  await delay(650);
  await wheel(w / 2, h / 2, 160);
  await delay(250);
  assert.ok(await run(q('dialog .form-body') + '.scrollTop>0 && scrollY===0 && !!' + q('dialog .scroll-y.is-visible')));
  await drag('y', h - 1);
  assert.ok(await run('((el)=>el.scrollTop+el.clientHeight>=el.scrollHeight-1)(' + q('dialog .form-body') + ')'));
  await run(q('dialog [data-action="close-dialog"]') + '.click()');
  await delay(600);
  await run('location.hash="#/compare/multiple"');
  await delay(800);
  await run(q('.multi-scroll table') + '.style.minWidth="2000px"');
  await delay(300);
  const box = await rect('.multi-scroll');
  await wheel(box.left + 80, box.top + 20, 0, 60);
  await delay(300);
  assert.ok(await run(q('.multi-scroll') + '.scrollLeft>0'));
  await drag('x', w - 1);
  assert.ok(await run('((el)=>el.scrollLeft+el.clientWidth>=el.scrollWidth-1)(' + q('.multi-scroll') + ')'));
  await run('location.hash="#/compare"');
  await delay(800);
  await run(q('.cmp-bar .sel-btn') + '.click()');
  await delay(500);
  const menu = await rect('.sel.is-open .sel-pop');
  await wheel(menu.left + 45, menu.top + 20, -150);
  await delay(300);
  assert.ok(await run('!!' + q('.sel.is-open .sel-pop') + ' && !!' + q('.scroll-y.is-visible')));
  await run('location.hash="#/overview"');
  await delay(800);
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'forced-colors', value: 'active' }] });
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: 350, deviceScaleFactor: 1, mobile: false });
  await run(q('[data-action="new-exam"]') + '.click()');
  await delay(600);
  await run(q('dialog .date-btn') + '.click()');
  await delay(500);
  const calendar = await rect('.cal-in-dialog');
  await wheel(calendar.left + 55, calendar.top + 50, 110);
  await delay(280);
  assert.ok(await run(q('.cal-in-dialog') + '.scrollTop>0 && !!' + q('dialog .scroll-y.is-visible')));
  assert.equal(await run('getComputedStyle(' + q('.cal-in-dialog') + ').scrollbarWidth'), 'none');
  assert.ok(await run('matchMedia("(forced-colors: active)").matches'));
  console.log('页面、弹窗、表格、下拉菜单和高对比度日期面板滚动验证通过');
}
