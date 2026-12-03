/* modules/layeredit.js — dev-инструмент: ручная подгонка стыков слоёв персонажа.
   Открывается только страницей layeredit.html, на обои не влияет.
   Координаты хранятся в пикселях кадра 976×1147, на выходе — проценты для styles/pet.css. */
(function () {
  'use strict';

  var FRAME_W = 976, FRAME_H = 1147;

  // стартовые значения — ровно то, что сейчас в styles/pet.css
  var START = {
    'pet-hair':  { left: 324, top: 93,  width: 312 },
    'pet-leg':   { left: 252, top: 901, width: 491 },
    'pet-arm-l': { left: 0,   top: 0,   width: 976 },
    'pet-arm-r': { left: 0,   top: 0,   width: 976 },
    'pet-shirt': { left: 0,   top: 0,   width: 976 },
    'pet-neck':  { left: 0,   top: 0,   width: 976 },
    'pet-head':  { left: 323, top: 93,  width: 314 }
  };

  var NAMES = {
    'pet-hair': 'волосы',
    'pet-leg': 'ноги',
    'pet-arm-l': 'рука справа',
    'pet-arm-r': 'рука слева',
    'pet-shirt': 'майка',
    'pet-neck': 'шея',
    'pet-head': 'голова'
  };

  var els = {};       // id -> img
  var state = {};     // id -> {left, top, width}
  var order = [];
  var selected = null;
  var zoom = 0.7;
  var drag = null;

  var stage = document.getElementById('stage');
  var scaler = document.getElementById('scaler');
  var list = document.getElementById('list');
  var out = document.getElementById('out');

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
  function r1(v) { return Math.round(v * 10) / 10; }

  function render() {
    order.forEach(function (id) {
      var el = els[id], s = state[id];
      el.style.left = s.left + 'px';
      el.style.top = s.top + 'px';
      el.style.width = s.width + 'px';
      el.classList.toggle('selected', id === selected);
      var row = list.querySelector('[data-row="' + id + '"]');
      if (row) {
        row.classList.toggle('selected', id === selected);
        row.querySelector('[data-f="left"]').value = r1(s.left);
        row.querySelector('[data-f="top"]').value = r1(s.top);
        row.querySelector('[data-f="width"]').value = r1(s.width);
      }
    });
    out.value = css();
  }

  function css() {
    var lines = [];
    order.forEach(function (id) {
      var s = state[id];
      lines.push('#' + id + ' { left: ' + (s.left / FRAME_W * 100).toFixed(3) +
        '%; top: ' + (s.top / FRAME_H * 100).toFixed(3) +
        '%; width: ' + (s.width / FRAME_W * 100).toFixed(3) + '%; }');
    });
    return lines.join('\n');
  }

  function select(id) { selected = id; render(); }

  function buildList() {
    list.innerHTML = '';
    order.forEach(function (id) {
      var row = document.createElement('div');
      row.className = 'layer-row';
      row.setAttribute('data-row', id);

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = true;
      cb.addEventListener('change', function () {
        els[id].classList.toggle('hidden', !cb.checked);
        if (cb.checked) select(id);
      });

      var name = document.createElement('span');
      name.className = 'name';
      name.textContent = NAMES[id] || id;
      name.addEventListener('click', function () { select(id); });

      var fields = ['left', 'top', 'width'];
      row.appendChild(cb);
      row.appendChild(name);
      fields.forEach(function (f) {
        var inp = document.createElement('input');
        inp.type = 'number';
        inp.step = '0.1';
        inp.setAttribute('data-f', f);
        inp.addEventListener('change', function () {
          state[id][f] = parseFloat(inp.value) || 0;
          select(id);
        });
        row.appendChild(inp);
      });
      row.addEventListener('mouseenter', function () { if (!drag) selected = id; });
      list.appendChild(row);
    });
  }

  function setZoom(z) {
    zoom = clamp(z, 0.3, 1.4);
    stage.style.transform = 'scale(' + zoom + ')';
    scaler.style.width = (FRAME_W * zoom + 48) + 'px';
    scaler.style.height = (FRAME_H * zoom + 48) + 'px';
    document.getElementById('zoomval').textContent = zoom.toFixed(2);
    document.getElementById('zoom').value = zoom;
  }

  // --- перетаскивание ---
  function onDown(e) {
    var id = e.currentTarget.getAttribute('data-id');
    select(id);
    drag = {
      id: id,
      x: e.clientX,
      y: e.clientY,
      left: state[id].left,
      top: state[id].top
    };
    e.currentTarget.classList.add('dragging');
    e.currentTarget.setPointerCapture(e.pointerId);
    e.preventDefault();
  }

  function onMove(e) {
    if (!drag) return;
    state[drag.id].left = drag.left + (e.clientX - drag.x) / zoom;
    state[drag.id].top = drag.top + (e.clientY - drag.y) / zoom;
    render();
  }

  function onUp(e) {
    if (!drag) return;
    if (els[drag.id]) els[drag.id].classList.remove('dragging');
    drag = null;
    if (e && e.pointerId != null && els[selected] && els[selected].hasPointerCapture(e.pointerId)) {
      els[selected].releasePointerCapture(e.pointerId);
    }
  }

  // --- клавиатура ---
  function onKey(e) {
    if (!selected) return;
    var step = e.shiftKey ? 10 : 1;
    var s = state[selected];
    var handled = true;

    switch (e.key) {
      case 'ArrowLeft':  s.left -= step; break;
      case 'ArrowRight': s.left += step; break;
      case 'ArrowUp':    s.top -= step; break;
      case 'ArrowDown':  s.top += step; break;
      case '+': case '=': s.width = Math.max(4, s.width * 1.002); break;
      case '-': case '_': s.width = Math.max(4, s.width * 0.998); break;
      default: handled = false;
    }
    if (handled) { e.preventDefault(); render(); }
  }

  // --- выход ---
  function copyCss() {
    var text = css();
    out.value = text;
    out.select();
    var done = function () {
      var btn = document.getElementById('copy');
      btn.textContent = 'Скопировано ✓';
      setTimeout(function () { btn.textContent = 'Скопировать CSS'; }, 1200);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { document.execCommand('copy'); done(); });
    } else {
      document.execCommand('copy');
      done();
    }
  }

  function init() {
    order = Array.prototype.map.call(document.querySelectorAll('.lay'), function (el) {
      var id = el.getAttribute('data-id');
      els[id] = el;
      state[id] = {
        left: START[id].left,
        top: START[id].top,
        width: START[id].width
      };
      el.addEventListener('pointerdown', onDown);
      return id;
    });

    buildList();
    setZoom(0.7);
    selected = 'pet-head';
    render();

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('keydown', onKey);
    document.getElementById('zoom').addEventListener('input', function (e) {
      setZoom(parseFloat(e.target.value));
    });
    document.getElementById('outlines').addEventListener('change', function (e) {
      document.body.classList.toggle('no-outline', !e.target.checked);
    });
    document.getElementById('copy').addEventListener('click', copyCss);
    document.getElementById('reset').addEventListener('click', function () {
      order.forEach(function (id) {
        state[id].left = START[id].left;
        state[id].top = START[id].top;
        state[id].width = START[id].width;
        els[id].classList.remove('hidden');
        list.querySelector('[data-row="' + id + '"] input[type="checkbox"]').checked = true;
      });
      render();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
