/* modules/motion.js — лёгкая физика персонажа от движения курсора.
   Голова/волосы/тело тянутся за мышью на пружинах; без движения курсора — тихое покачивание. */
(function () {
  'use strict';

  var head, hair, body;
  var vw = 1, vh = 1;
  var mx = 0, my = 0;          // нормализованный курсор -1..1
  var nx = 0, ny = 0;          // сглаженный
  var lastMove = 0;
  var t = 0;
  var raf = null;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  // пружинная память для каждого слоя
  function spring(k, d) { return { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0, k: k, d: d }; }

  var st = {
    head: spring(0.16, 0.72),
    hair: spring(0.09, 0.80),
    body: spring(0.07, 0.86)
  };

  function stepState(s, tx, ty, tr) {
    s.vx = (s.vx + (tx - s.x) * s.k) * s.d;
    s.vy = (s.vy + (ty - s.y) * s.k) * s.d;
    s.vr = (s.vr + (tr - s.r) * s.k * 0.7) * s.d;
    s.x += s.vx;
    s.y += s.vy;
    s.r += s.vr;
  }

  function apply(el, s, origin) {
    if (!el) return;
    el.style.transform = 'translate3d(' + s.x.toFixed(2) + 'px,' + s.y.toFixed(2) +
      'px,0) rotate(' + s.r.toFixed(3) + 'deg)';
  }

  function tick() {
    raf = null;
    if (document.hidden) return;

    var idle = (performance.now() - lastMove) > 3500;
    var swayX = idle ? Math.sin(t * 0.7) * 0.35 : 0;
    var swayHair = idle ? Math.sin(t * 0.9 + 1.1) * 1.6 : 0;
    var swayHead = idle ? Math.sin(t * 0.8 + 0.4) * 0.5 : 0;

    // сглаживание входа курсора
    nx += ((idle ? 0 : mx) - nx) * 0.06;
    ny += ((idle ? 0 : my) - ny) * 0.06;
    t += 0.016;

    // голова — ведёт сильнее всех
    stepState(st.head, nx * 8 + swayX + swayHead, ny * 4.5, nx * 1.1);
    apply(head, st.head);

    // волосы — отстают, поэтому амплитуда меньше, но покачивание заметнее
    stepState(st.hair, nx * 5 + swayX * 0.8 + swayHair, ny * 3 + Math.abs(swayHair) * 0.15, nx * 0.7);
    apply(hair, st.hair);

    // тело — едва шевелится
    stepState(st.body, nx * 2.4, ny * 1.2, nx * 0.25);
    apply(body, st.body);

    raf = requestAnimationFrame(tick);
  }

  function start() {
    if (raf === null) raf = requestAnimationFrame(tick);
  }

  function onMove(e) {
    vw = window.innerWidth || 1;
    vh = window.innerHeight || 1;
    mx = clamp((e.clientX / vw) * 2 - 1, -1, 1);
    my = clamp((e.clientY / vh) * 2 - 1, -1, 1);
    lastMove = performance.now();
    start();
  }

  function onResize() {
    vw = window.innerWidth || 1;
    vh = window.innerHeight || 1;
  }

  window.initAssiMotion = function () {
    head = document.querySelector('.pet-layer-head');
    hair = document.querySelector('.pet-layer-hair');
    body = null; // body — дубль слоя кожи (layer-skin), его не двигаем, иначе двойной контур
    if (!head && !hair && !body) return;

    lastMove = performance.now() - 5000; // стартуем в idle-покачивании
    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', function () { lastMove = 0; });
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) start();
    });

    tick(); // первый кадр сразу — слои получают базовый transform
  };
})();
