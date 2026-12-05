window.initAssiStatus = function(api) {
  var block = document.getElementById('sys-status-block');
  var picker = document.getElementById('sys-picker');
  var addBtn = document.getElementById('term-add-btn');
  if (!block || !picker) return null;

  var MODES = ['tsundere', 'strict', 'soft', 'overtime'];

  function storeGet(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function storeSet(key, value) {
    try { localStorage.setItem(key, value); } catch (e) { /* noop */ }
  }
  function storeGetJSON(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return fallback;
      var v = JSON.parse(raw);
      return v === null || v === undefined ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  var currentMode = storeGet('assi_mode') || 'tsundere';
  var currentMood = 'calm';
  var pulseBpm = 72;
  var patience = 100;

  var timerSeconds = 25 * 60;
  var timerRunning = false;
  var sessionStart = Date.now();
  var editingSlot = -2;
  var MAX_SLOTS = 5;

  // Заглушка: реальный список игр подключается позже (window.ASSI_GAMES извне)
  var gamesList = (window.ASSI_GAMES && window.ASSI_GAMES.length)
    ? window.ASSI_GAMES
    : [{ name: 'GAME', version: '1.0', comment: 'Список игр не подключён.' }];
  var gameIdx = parseInt(storeGet('assi_game_idx') || '0', 10);
  if (!(gameIdx >= 0) || gameIdx >= gamesList.length) gameIdx = 0;

  function applyTheme(mode) {
    document.body.setAttribute('data-mode', mode);
  }

  // --- A3: ночью (0–5) включаем overtime, если режим давно не меняли вручную ---
  (function autoNightMode() {
    var h = new Date().getHours();
    if (h < 0 || h >= 5) return;
    if (currentMode === 'overtime') return;
    var lastManual = parseInt(storeGet('assi_mode_manual_ts') || '0', 10);
    var hoursSinceManual = (Date.now() - lastManual) / 3600000;
    if (lastManual && hoursSinceManual < 4) return;
    currentMode = 'overtime';
    storeSet('assi_mode', 'overtime');
  })();

  applyTheme(currentMode);

  var slots = storeGetJSON('assi_slots', []);
  if (!Array.isArray(slots)) slots = [];

  function saveSlots() { storeSet('assi_slots', JSON.stringify(slots)); }

  var WIDGETS = {
    mode: {
      label: 'mode',
      getText: function() { return '[ ' + currentMode + ' ]'; },
      getClass: function() { return currentMode === 'overtime' ? 'sys-val danger' : 'sys-val active'; },
      onClick: function() {
        var nextIdx = (MODES.indexOf(currentMode) + 1) % MODES.length;
        currentMode = MODES[nextIdx];
        storeSet('assi_mode', currentMode);
        storeSet('assi_mode_manual_ts', String(Date.now()));
        applyTheme(currentMode);
        var comments = {
          tsundere: 'Режим: цундере. Не думай, что я буду с тобой церемониться!',
          strict: 'Режим: строгий контроль. Хватит отвлекаться, закрывай задачи.',
          soft: 'Режим: мягкий. Ладно... сегодня можешь гладить меня почаще.',
          overtime: 'Режим: ночной дедлайн. Слежу, чтобы ты не уснул лицом в клавиатуру.'
        };
        api.writeToConsole(comments[currentMode], '> MODE_SET:', true);
        refresh();
      }
    },
    mood: {
      label: 'mood',
      getText: function() { return '[ ' + currentMood + ' ]'; },
      getClass: function() {
        if (currentMood === 'annoyed') return 'sys-val danger';
        if (currentMood === 'flustered') return 'sys-val active';
        return 'sys-val';
      },
      onClick: function() {
        api.writeToConsole('Текущее состояние: ' + currentMood + '. Всё зависит от твоего поведения.', '> MOOD_LOG:', true);
      }
    },
    pulse: {
      label: 'pulse',
      getText: function() { return '[ ' + Math.round(pulseBpm) + ' bpm ]'; },
      getClass: function() {
        if (pulseBpm >= 125) return 'sys-val danger';
        if (pulseBpm >= 95) return 'sys-val active';
        return 'sys-val';
      },
      onClick: function() {
        var msg = pulseBpm > 100 ? 'П-пульс зашкаливает из-за тебя, придурок!!' : 'Пульс в норме. Я абсолютно спокойна.';
        api.writeToConsole(msg, '> BIO_SCAN:', true);
      }
    },
    patience: {
      label: 'patience',
      getText: function() { return '[ ' + patience + '% ]'; },
      getClass: function() {
        if (patience <= 25) return 'sys-val danger';
        if (patience >= 75) return 'sys-val active';
        return 'sys-val';
      },
      onClick: function() {
        var msg = patience < 40 ? 'Моё терпение почти на нуле. Погладь по голове, если хочешь загладить вину.' : 'Терпения пока хватает, но не испытывай судьбу.';
        api.writeToConsole(msg, '> PATIENCE:', true);
      }
    },
    timer: {
      label: 'timer',
      getText: function() {
        var m = String(Math.floor(timerSeconds / 60)).padStart(2, '0');
        var s = String(timerSeconds % 60).padStart(2, '0');
        return '[ ' + (timerRunning ? '> ' : '|| ') + m + ':' + s + ' ]';
      },
      getClass: function() { return timerRunning ? 'sys-val active' : 'sys-val'; },
      onClick: function() {
        timerRunning = !timerRunning;
        var m = Math.floor(timerSeconds / 60);
        var s = String(timerSeconds % 60).padStart(2, '0');
        var msg = timerRunning
          ? 'Таймер продолжается: осталось ' + m + ':' + s + '. За работу!'
          : 'Таймер на паузе. Осталось ' + m + ':' + s + '.';
        api.writeToConsole(msg, '> POMODORO:', true);
        refresh();
      }
    },
    phase: {
      label: 'phase',
      getText: function() {
        var h = new Date().getHours();
        if (h >= 0 && h < 5) return '[ insomnia ]';
        if (h >= 5 && h < 12) return '[ morning ]';
        if (h >= 12 && h < 19) return '[ daylight ]';
        return '[ evening ]';
      },
      getClass: function() {
        var h = new Date().getHours();
        return (h >= 0 && h < 5) ? 'sys-val danger' : 'sys-val active';
      },
      onClick: function() {
        var h = new Date().getHours();
        var msg = (h >= 0 && h < 5) ? 'Уже глубокая ночь! Нормальные люди давно спят.' : 'Слежу за временем, чтобы ты не выпал из графика.';
        api.writeToConsole(msg, '> CIRCADIAN:', true);
      }
    },
    session: {
      label: 'session',
      getText: function() {
        if (api.isAfk && api.isAfk()) return '[ idle / afk ]';
        var mins = Math.floor((Date.now() - sessionStart) / 60000);
        var hh = String(Math.floor(mins / 60)).padStart(2, '0');
        var mm = String(mins % 60).padStart(2, '0');
        return '[ active ' + hh + ':' + mm + ' ]';
      },
      getClass: function() { return (api.isAfk && api.isAfk()) ? 'sys-val' : 'sys-val active'; },
      onClick: function() {
        api.writeToConsole('Время текущей сессии за компьютером. Не забывай разминать спину.', '> SESSION:', true);
      }
    },
    games: {
      label: 'games',
      getText: function() {
        // режим ловли ярлыков активен — показываем это на плашке
        if (window.assiDropzone && window.assiDropzone.isActive()) return '[ catching... ]';
        var g = gamesList[gameIdx];
        return g ? '[ ' + g.name + ' v' + g.version + ' ]' : '[ n/a ]';
      },
      getClass: function() {
        if (window.assiDropzone && window.assiDropzone.isActive()) return 'sys-val danger';
        return 'sys-val active';
      },
      onClick: function() {
        // кнопка games включает/выключает режим ловли ярлыков:
        // Асси раскрывает приёмник поверх себя, ярлыки тащим прямо на неё
        if (window.assiDropzone) {
          window.assiDropzone.toggle();
          refresh();
          return;
        }
        // резерв: старое поведение — листать список игр
        gameIdx = (gameIdx + 1) % gamesList.length;
        storeSet('assi_game_idx', String(gameIdx));
        var g = gamesList[gameIdx];
        api.writeToConsole(g.name + ' (v' + g.version + '): ' + g.comment, '> GAME_VER:', true);
        refresh();
      }
    }
  };

  var ALL_KEYS = Object.keys(WIDGETS);
  var rows = [];          // { key, valEl }
  var renderedKeys = '';  // для пересоздания только при смене состава

  function openPicker(slotIdx) {
    if (editingSlot === slotIdx && !picker.classList.contains('hidden')) {
      picker.classList.add('hidden');
      editingSlot = -2;
      return;
    }
    editingSlot = slotIdx;
    picker.innerHTML = '';

    ALL_KEYS.forEach(function(key) {
      var btn = document.createElement('div');
      btn.className = 'picker-item';
      btn.textContent = '> ' + WIDGETS[key].label;
      btn.addEventListener('click', function() {
        if (slotIdx === -1) {
          if (slots.length < MAX_SLOTS) slots.push(key);
        } else {
          slots.splice(slotIdx, 1, key);
        }
        saveSlots();
        picker.classList.add('hidden');
        editingSlot = -2;
        refresh();
      });
      picker.appendChild(btn);
    });

    if (slotIdx >= 0) {
      var delBtn = document.createElement('div');
      delBtn.className = 'picker-item danger';
      delBtn.textContent = 'x убрать';
      delBtn.addEventListener('click', function() {
        slots.splice(slotIdx, 1);
        saveSlots();
        picker.classList.add('hidden');
        editingSlot = -2;
        refresh();
      });
      picker.appendChild(delBtn);
    }

    picker.classList.remove('hidden');
  }

  if (addBtn) {
    addBtn.addEventListener('click', function() {
      if (slots.length >= MAX_SLOTS) {
        api.writeToConsole('Максимум ' + MAX_SLOTS + ' модулей. Замени или убери один из текущих.', '> SYS_UI:', true);
        return;
      }
      openPicker(-1);
    });
  }

  function buildRows() {
    block.innerHTML = '';
    rows = [];
    if (slots.length === 0) {
      block.classList.add('hidden');
      return;
    }
    block.classList.remove('hidden');

    slots.forEach(function(key, idx) {
      var w = WIDGETS[key] || WIDGETS.session;
      var row = document.createElement('div');
      row.className = 'sys-row';

      var cmd = document.createElement('span');
      cmd.className = 'sys-cmd';
      cmd.title = 'Нажми, чтобы заменить или убрать строку';
      cmd.textContent = '> ' + w.label;
      cmd.addEventListener('click', function() { openPicker(idx); });

      var val = document.createElement('span');
      val.className = w.getClass();
      val.textContent = w.getText();
      val.addEventListener('click', function() { if (w.onClick) w.onClick(); });

      row.appendChild(cmd);
      row.appendChild(val);
      block.appendChild(row);
      rows.push({ key: key, valEl: val });
    });
  }

  function updateRows() {
    for (var i = 0; i < rows.length; i++) {
      var w = WIDGETS[rows[i].key];
      if (!w) continue;
      var text = w.getText();
      if (rows[i].valEl.textContent !== text) rows[i].valEl.textContent = text;
      var cls = w.getClass();
      if (rows[i].valEl.className !== cls) rows[i].valEl.className = cls;
    }
  }

  function refresh() {
    var key = slots.join(',');
    if (key !== renderedKeys) {
      renderedKeys = key;
      buildRows();
    } else {
      updateRows();
    }
  }

  setInterval(function() {
    if (block.classList.contains('hidden')) return;
    if (pulseBpm > 72) pulseBpm = Math.max(72, pulseBpm - 1.5);
    if (timerRunning) {
      if (timerSeconds > 0) {
        timerSeconds--;
      } else {
        timerRunning = false;
        timerSeconds = 25 * 60;
        api.writeToConsole('Время фокуса вышло! Сделай перерыв на 5 минут.', '> POMODORO:', true);
      }
    }
    refresh();
  }, 1000);

  refresh();

  return {
    getMode: function() { return currentMode; },
    setMood: function(m) { currentMood = m; refresh(); },
    boostPulse: function(amount) { pulseBpm = Math.min(165, pulseBpm + amount); refresh(); },
    changePatience: function(delta) { patience = Math.max(0, Math.min(100, patience + delta)); refresh(); },
    refresh: refresh
  };
};
