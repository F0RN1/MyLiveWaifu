/**
 * modules/eyes.js — отдельные слои глаз: моргание + взгляд за курсором (пункт 2).
 *
 * Требует РЕЭКСПОРТИРОВАННЫЕ слои глаз в размере полного холста арта:
 *   assets/eyes/eye-l.png   (Глаз слева — исходная рисовка, full canvas)
 *   assets/eyes/eye-r.png   (Глаз справа — исходная рисовка, full canvas)
 *
 * Текущие PNG из архива НЕ подходят: они обрезаны по контенту, координаты
 * на холсте потеряны. Пересохраняй из PSD с холстом целиком — тогда
 * оба слоя просто накладываются с inset:0, и позиции из gen_layers_config.py
 * ложатся сюда без ручной подгонки.
 *
 * Подключение (в index.html, ПОСЛЕ main.js):
 *   <script src="modules/eyes.js"></script>
 *
 * Управление:
 *   Ctrl+Alt+E — debug: рамки позиций глаз.
 *   Если файлы глаз не загрузились — модуль тихо выключается, атласное
 *   моргание из face.js остаётся активным.
 */
(function () {
  'use strict';

  var EYES = {
    left:  { src: 'assets/eyes/eye-l.png', top: 21.5, left: 37.5, width: 8.5, height: 4.5 },
    right: { src: 'assets/eyes/eye-r.png', top: 21.5, left: 49.5, width: 8.5, height: 4.5 },

    blinkMinMs: 2800,
    blinkMaxMs: 7200,
    blinkDurMs: 120,        // длительность закрытия
    doubleBlinkChance: 0.2,

    // насколько далеко уезжают глаза за курсором: доля ширины/высоты глаза
    lookMaxX: 0.22,
    lookMaxY: 0.35,
    lookEase: 0.08          // плавность догоняния (0..1), меньше = мягче
  };

  window.ASSI_EYES = EYES;

  window.initAssiEyes = function () {
    var pet = document.getElementById('pet-container');
    if (!pet) return;

    var layers = [];
    var loaded = 0;

    ['left', 'right'].forEach(function (side) {
      var cfg = EYES[side];
      var el = document.createElement('img');
      el.className = 'eye-layer';
      el.draggable = false;
      el.style.top = cfg.top + '%';
      el.style.left = cfg.left + '%';
      el.style.width = cfg.width + '%';
      el.style.height = cfg.height + '%';
      el.addEventListener('load', function () {
        loaded++;
        if (loaded === 2) activate();
      });
      el.addEventListener('error', function () {
        el.remove();
      });
      el.src = cfg.src;
      pet.appendChild(el);
      layers.push(el);
    });

    function activate() {
      window.ASSI_EYES_ACTIVE = true; // отключает атласное моргание в face.js

      // --- моргание ---
      var closed = false;
      function scheduleBlink() {
        var delay = EYES.blinkMinMs + Math.random() * (EYES.blinkMaxMs - EYES.blinkMinMs);
        setTimeout(function () {
          close();
          setTimeout(function () {
            open();
            // двойное моргание
            if (Math.random() < EYES.doubleBlinkChance) {
              setTimeout(function () {
                close();
                setTimeout(open, EYES.blinkDurMs);
              }, 90);
            }
          }, EYES.blinkDurMs);
          scheduleBlink();
        }, delay);
      }
      function close() {
        if (closed) return;
        closed = true;
        layers.forEach(function (el) { el.classList.add('eye-closed'); });
      }
      function open() {
        closed = false;
        layers.forEach(function (el) { el.classList.remove('eye-closed'); });
      }
      scheduleBlink();

      // --- взгляд за курсором ---
      var targetX = 0, targetY = 0;   // [-1..1]
      var curX = 0, curY = 0;
      var pending = false;

      document.addEventListener('mousemove', function (e) {
        if (pending) return;
        pending = true;
        requestAnimationFrame(function () {
          pending = false;
          var pet2 = document.getElementById('pet-container');
          if (!pet2) return;
          var rect = pet2.getBoundingClientRect();
          var faceCx = rect.left + rect.width / 2;
          var faceCy = rect.top + rect.height * 0.24; // центр глаз на арте
          var dx = e.clientX - faceCx;
          var dy = e.clientY - faceCy;
          var max = Math.max(window.innerWidth, window.innerHeight) / 2;
          targetX = Math.max(-1, Math.min(1, dx / max));
          targetY = Math.max(-1, Math.min(1, dy / max));
        });
      });

      (function lookLoop() {
        curX += (targetX - curX) * EYES.lookEase;
        curY += (targetY - curY) * EYES.lookEase;
        // не дёргаем DOM, если сдвиг пренебрежимо мал
        if (Math.abs(curX) > 0.002 || Math.abs(curY) > 0.002) {
          var tx = (curX * EYES.lookMaxX * 100).toFixed(2) + '%';
          var ty = (curY * EYES.lookMaxY * 100).toFixed(2) + '%';
          layers.forEach(function (el) {
            el.style.marginLeft = tx;
            el.style.marginTop = ty;
          });
        }
        requestAnimationFrame(lookLoop);
      })();

      // --- debug ---
      document.addEventListener('keydown', function (e) {
        if (!(e.ctrlKey && e.altKey) || e.code !== 'KeyE') return;
        e.preventDefault();
        var on = layers[0].classList.toggle('eye-debug-on');
        layers.forEach(function (el) { el.classList.toggle('eye-debug-on', on); });
      });
    }
  };
})();
