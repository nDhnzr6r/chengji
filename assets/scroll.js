/* 滚动仍由浏览器处理，悬浮层只绘制当前区域并接管滑块拖动。 */
(function () {
  'use strict';
  if (!window.ResizeObserver || !window.PointerEvent) return;
  var root = document.scrollingElement;
  root.classList.add('floating-scroll');
  var layer = document.createElement('div');
  layer.className = 'scroll-layer';
  layer.setAttribute('aria-hidden', 'true');
  var size = 14;
  var current, drag, timer, frame;
  var resize = new ResizeObserver(schedule);
  var rails = ['y', 'x'].map(function (axis) {
    var rail = document.createElement('div');
    rail.className = 'scroll-rail scroll-' + axis;
    var thumb = document.createElement('div');
    thumb.className = 'scroll-thumb';
    rail.appendChild(thumb);
    layer.appendChild(rail);
    return { el: rail, thumb: thumb, vertical: axis === 'y' };
  });

  function schedule() {
    if (!frame && current) frame = requestAnimationFrame(draw);
  }
  function draw() {
    frame = 0;
    if (!current || !current.isConnected || !current.getClientRects().length) return reset();
    var box = current === root ? { left: 0, top: 0 } : current.getBoundingClientRect();
    var bounds = layer.getBoundingClientRect();
    var width = current.clientWidth,
      height = current.clientHeight;
    var x = current.scrollWidth - width,
      y = current.scrollHeight - height;
    rails.forEach(function (bar) {
      var v = bar.vertical;
      var view = v ? height : width;
      var max = v ? y : x;
      var length = view - ((v ? x : y) > 0 ? size : 0) - 4;
      bar.el.hidden = max <= 0 || length <= 32 || !width || !height;
      if (bar.el.hidden) return;
      var span = Math.max(28, (length * view) / (max + view));
      bar.travel = length - span;
      bar.max = max;
      bar.start = (v ? box.top + current.clientTop : box.left + current.clientLeft) + 2;
      bar.edge = v ? box.left + current.clientLeft + width : box.top + current.clientTop + height;
      bar.length = length;
      bar.pos = (bar.travel * (v ? current.scrollTop : current.scrollLeft)) / max;
      bar.span = span;
      var style = bar.el.style;
      style.left = (v ? bar.edge - size : bar.start) - bounds.left + 'px';
      style.top = (v ? bar.start : bar.edge - size) - bounds.top + 'px';
      style.width = (v ? size : length) + 'px';
      style.height = (v ? length : size) + 'px';
      bar.thumb.style[v ? 'height' : 'width'] = span + 'px';
      bar.thumb.style.transform = (v ? 'translateY(' : 'translateX(') + bar.pos + 'px)';
    });
  }
  function reset() {
    clearTimeout(timer);
    resize.disconnect();
    current = drag = null;
    layer.remove();
    layer.classList.remove('is-dragging');
    rails.forEach(function (bar) {
      bar.el.classList.remove('is-visible', 'is-near');
    });
  }
  function use(el) {
    if (el === current) return;
    reset();
    current = el;
    (el.closest('dialog') || document.body).appendChild(layer);
    resize.observe(el);
    resize.observe(document.body);
    draw();
  }
  function show() {
    clearTimeout(timer);
    rails.forEach(function (bar) {
      bar.el.classList.add('is-visible');
    });
    timer = setTimeout(function () {
      rails.forEach(function (bar) {
        bar.el.classList.remove('is-visible');
      });
    }, 1200);
  }
  function position(bar, event) {
    return (bar.vertical ? event.clientY : event.clientX) - bar.start;
  }
  function near(bar, event) {
    if (bar.el.hidden) return false;
    var edge = bar.edge - (bar.vertical ? event.clientX : event.clientY);
    var pos = position(bar, event);
    return edge >= 0 && edge <= size && pos >= 0 && pos <= bar.length;
  }
  function seek(event) {
    var bar = drag.bar;
    current[bar.vertical ? 'scrollTop' : 'scrollLeft'] = ((position(bar, event) - drag.offset) * bar.max) / bar.travel;
    schedule();
  }
  function scrollable(el) {
    if (el === root) return !document.body.classList.contains('no-scroll');
    if (!el.clientWidth || !el.clientHeight) return false;
    var y = el.scrollHeight > el.clientHeight;
    var x = el.scrollWidth > el.clientWidth;
    if (!x && !y) return false;
    var style = getComputedStyle(el);
    return (y && /^(auto|scroll)$/.test(style.overflowY)) || (x && /^(auto|scroll)$/.test(style.overflowX));
  }
  function pointer(event) {
    if (event.pointerType === 'touch') return;
    if (drag) {
      if (!event.buttons) return release();
      if (event.pointerId === drag.id) seek(event);
      return;
    }
    var el = event.target;
    while (el && el !== root && !scrollable(el)) el = el.parentElement;
    if (
      !el ||
      (el === root &&
        (!scrollable(root) || (event.clientX < root.clientWidth - size && event.clientY < root.clientHeight - size)))
    )
      return leave();
    if (el !== root) {
      var rect = el.getBoundingClientRect();
      if (event.clientX < rect.right - size && event.clientY < rect.bottom - size) return leave();
    }
    use(el);
    rails.forEach(function (bar) {
      var hit = near(bar, event);
      if (hit && !bar.el.classList.contains('is-near')) show();
      bar.el.classList.toggle('is-near', hit);
      if (!hit || event.type !== 'pointerdown' || event.button !== 0) return;
      var offset = position(bar, event) - bar.pos;
      if (offset < 0 || offset > bar.span) return;
      event.preventDefault();
      event.stopPropagation();
      drag = { id: event.pointerId, bar: bar, offset: offset };
      layer.classList.add('is-dragging');
      layer.setPointerCapture(event.pointerId);
    });
  }
  function leave() {
    if (!current || drag) return;
    rails.forEach(function (bar) {
      bar.el.classList.remove('is-near');
    });
  }
  function release() {
    if (!drag) return;
    drag = null;
    layer.classList.remove('is-dragging');
    leave();
    show();
  }
  function sync() {
    if (current && (!current.isConnected || !layer.isConnected || !scrollable(current))) return reset();
    schedule();
  }
  document.addEventListener(
    'scroll',
    function (event) {
      var el = event.target === document ? root : event.target;
      if (!scrollable(el) || (drag && current !== el)) return;
      use(el);
      schedule();
      show();
    },
    true
  );
  document.addEventListener('pointermove', pointer, true);
  document.addEventListener('pointerdown', pointer, true);
  document.addEventListener('pointerup', release, true);
  document.addEventListener('pointercancel', release, true);
  document.documentElement.addEventListener('pointerleave', leave);
  layer.addEventListener('lostpointercapture', release);
  window.addEventListener('blur', release);
  window.addEventListener('resize', schedule);
  document.addEventListener('toggle', schedule, true);
  new MutationObserver(sync).observe(document.body, {
    childList: true,
    subtree: true,
    attributeFilter: ['hidden', 'open']
  });
  sync();
})();
