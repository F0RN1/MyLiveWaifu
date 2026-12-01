/**
 * modules/face.js — слой эмоций поверх персонажа (пункт 1).
 *
 * Принимает атлас assets/faces.png (сетка 4x5, собран prep_atlas.py) и
 * накладывает нужную клетку поверх головы персонажа. Клетка выбирается по
 * настроению из status-модуля, с транзитными эмоциями и морганием.
 *
 * Подключение (в index.html, ПОСЛЕ main.js):
 *   <link rel="stylesheet" href="styles/face.css">
 *   <script src="modules/face.js"></script>
 *
 * Управление:
 *   Ctrl+Alt+F  — debug-калибровка: рамка слоя + сетка клеток с номерами.
 *   window.assiSetFace(cell, ms) — показать клетку cell на ms миллисекунд
 *                                  (для реплик/рота из других модулей).
 *
 * ВАЖНО: координаты в FACE.box выставлены «на глаз» под новый арт
 * (Мonochrome manga portrait). После подключения открой Ctrl+Alt+F и
 * подгони top/left/width/height в FACE.box под голову на character.png.
 */
(function () {
  'use strict';

  var FACE = {
    atlas: 'assets/faces.png',
    cols: 4,
    rows: 5,

    // Положение слоя лица в % от #pet-container. Соотношение сторон держи
    // близким к клетке атласа (366:384), иначе лицо растянется.
    box: { top: 1.5, left: 29, width: 40, height: 31 },

    // Клетка (cellIndex = row*4 + col) для каждого состояния.
    cells: {
      calm: 0,        // ровное лицо с лёгкой улыбкой
      flustered: 14,  // смущение (спираль в глазах)
      annoyed: 15,    // злое
      afk: 16         // спит
    },

    // Клетки с закрытыми глазами — из них выбирается «моргание»
    blinkCells: [4, 5, 6, 16],
    blinkMinMs: 2600,
    blinkMaxMs: 6800,
    blinkDurMs: 110,
    doubleBlinkChance: 0.15,

    // Параллакс: слой лица чуть уезжает за курсором, доля от ширины слоя
    parallax: 0.035,

    debugKey: 'KeyF'
  };

  var overlay = null;
  var currentCell = -1;
  var transient = { cell: -1, until: 0 };
  var blinkUntil = 0;
  var mood = 'calm';
  var debugOn = false;
  var parallaxX = 0, parallaxY = 0;

  function cellPos(cell) {
    var col = cell % FACE.cols;
    var row = Math.floor(cell / FACE.cols);
    var x = FACE.cols > 1 ? (col / (FACE.cols - 1)) * 100 : 0;
    var y = FACE.rows > 1 ? (row / (FACE.rows - 1)) * 100 : 0;
    return x + '% ' + y + '%';
  }

  function showCell(cell) {
    if (cell === currentCell) return;
    currentCell = cell;
    if (overlay) overlay.style.backgroundPosition = cellPos(cell);
  }

  // приоритет: моргание < транзит < моргание поверх базы... просто:
  // активный транзит > моргание > базовая по настроению
  function resolveCell() {
    var now = Date.now();
    if (transient.cell >= 0 && now < transient.until) return transient.cell;
    if (transient.cell >= 0) transient.cell = -1;

    var isAfk = window.assi && window.assi.isAfk && window.assi.isAfk();
    if (isAfk) return FACE.cells.afk;

    if (now < blinkUntil && FACE.blinkCells.length) {
      return FACE.blinkCells[Math.floor(Math.random() * FACE.blinkCells.length)];
    }
    return FACE.cells[mood] !== undefined ? FACE.cells[mood] : FACE.cells.calm;
  }

  function tick() {
    showCell(resolveCell());
    // трансформ параллакса применяется всегда — это один style-апдейт
    if (overlay) {
      overlay.style.transform =
        'translate3d(' + parallaxX.toFixed(2) + '%,' + parallaxY.toFixed(2) + '%,0)';
    }
  }

  setInterval(tick, 120);

  // --- моргание ---
  function scheduleBlink() {
    var delay = FACE.blinkMinMs + Math.random() * (FACE.blinkMaxMs - FACE.blinkMinMs);
    setTimeout(function () {
      // отдельный слой глаз отключает атласное моргание
      if (!window.ASSI_EYES_ACTIVE) {
        blinkUntil = Date.now() + FACE.blinkDurMs;
        // иногда двойное моргание
        if (Math.random() < FACE.doubleBlinkChance) {
          setTimeout(function () { blinkUntil = Date.now() + FACE.blinkDurMs; }, FACE.blinkDurMs + 90);
        }
      }
      scheduleBlink();
    }, delay);
  }

  // --- перехват настроения из status.js ---
  function hookStatus() {
    var st = window.assi && window.assi.status;
    if (!st || st.__assiFaceHooked) return;
    var origSetMood = st.setMood;
    st.setMood = function (m) {
      mood = (m && FACE.cells[m] !== undefined) ? m : 'calm';
      return origSetMood.call(st, m);
    };
    st.__assiFaceHooked = true;
  }

  // --- параллакс за курсором ---
  var rafPending = false;
  document.addEventListener('mousemove', function (e) {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(function () {
      rafPending = false;
      var pet = document.getElementById('pet-container');
      if (!pet) return;
      var rect = pet.getBoundingClientRect();
      var cx = rect.left + rect.width / 2;
      var cy = rect.top + rect.height * 0.15; // «центр взгляда» — голова
      var dx = e.clientX - cx;
      var dy = e.clientY - cy;
      var max = Math.max(window.innerWidth, window.innerHeight);
      // отклонение курсора нормируем в [-1,1] и умножаем на силу параллакса
      // (в % от размеров самого слоя лица)
      parallaxX = Math.max(-1, Math.min(1, dx / (max / 2))) * FACE.parallax * 100;
      parallaxY = Math.max(-1, Math.min(1, dy / (max / 2))) * FACE.parallax * 100 * 0.5;
    });
  });

  // --- debug-калибровка ---
  function buildDebug() {
    var d = document.createElement('div');
    d.id = 'face-debug';
    var html = '';
    for (var r = 0; r < FACE.rows; r++) {
      for (var c = 0; c < FACE.cols; c++) {
        html += '<div class="fd-cell" style="' +
          'left:' + (c / FACE.cols * 100) + '%;top:' + (r / FACE.rows * 100) + '%;' +
          'width:' + (100 / FACE.cols) + '%;height:' + (100 / FACE.rows) + '%">' +
          '<span>' + (r * FACE.cols + c) + '</span></div>';
      }
    }
    d.innerHTML = html;
    return d;
  }

  document.addEventListener('keydown', function (e) {
    if (!(e.ctrlKey && e.altKey) || e.code !== FACE.debugKey) return;
    e.preventDefault();
    if (!overlay) return;
    debugOn = !debugOn;
    if (debugOn) {
      if (!document.getElementById('face-debug')) overlay.appendChild(buildDebug());
      overlay.classList.add('face-debug-on');
    } else {
      overlay.classList.remove('face-debug-on');
    }
  });

  // --- публичная функция для других модулей («рот» при печати и т.п.) ---
  window.assiSetFace = function (cell, ms) {
    if (typeof cell !== 'number' || cell < 0) return;
    transient.cell = cell;
    transient.until = Date.now() + (ms || 800);
  };

  window.ASSI_FACE = FACE;

  window.initAssiFace = function () {
    var pet = document.getElementById('pet-container');
    if (!pet) return;
    overlay = document.createElement('div');
    overlay.id = 'face-overlay';
    overlay.style.top = FACE.box.top + '%';
    overlay.style.left = FACE.box.left + '%';
    overlay.style.width = FACE.box.width + '%';
    overlay.style.height = FACE.box.height + '%';
    overlay.style.backgroundImage = "url('" + FACE.atlas + "')";
    overlay.style.backgroundSize = (FACE.cols * 100) + '% ' + (FACE.rows * 100) + '%';
    overlay.style.backgroundPosition = cellPos(0);
    pet.appendChild(overlay);
    currentCell = 0;

    hookStatus();
    scheduleBlink();
  };
})();
