window.initAssiStatus = function(api) {
  var block = document.getElementById('sys-status-block');
  var picker = document.getElementById('sys-picker');
  var terminalEl = document.getElementById('terminal');
  var addBtn = document.getElementById('term-add-btn');
  if (!block || !picker) return null;

  var MODES = new Array('tsundere', 'strict', 'soft', 'overtime');
  var currentMode = localStorage.getItem('assi_mode') || 'tsundere';
  var currentMood = 'calm';
  var pulseBpm = 72;
  var patience = 100;

  var timerSeconds = 25 * 60;
  var timerRunning = false;
  var sessionStart = Date.now();
  var editingSlot = -2;
  var MAX_SLOTS = 5;

  var gamesList = window.ASSI_GAMES || new Array({ name: 'Game', version: '1.0', comment: 'Список игр пуст.' });
  var gameIdx = parseInt(localStorage.getItem('assi_game_idx') || '0', 10);
  if (gameIdx >= gamesList.length) gameIdx = 0;

  function applyTheme(mode) {
    if (terminalEl) terminalEl.setAttribute('data-mode', mode);
    document.body.setAttribute('data-mode', mode);
  }

  applyTheme(currentMode);

  var savedSlots = localStorage.getItem('assi_slots');
  var slots = savedSlots ? JSON.parse(savedSlots) : new Array();

  function saveSlots() {
    localStorage.setItem('assi_slots', JSON.stringify(slots));
  }

  var WIDGETS = {
    mode: {
      label: 'mode',
      getText: function() { return '&#91; ' + currentMode + ' &#93;'; },
      getClass: function() { return currentMode === 'overtime' ? 'sys-val danger' : 'sys-val active'; },
      onClick: function() {
        var nextIdx = (MODES.indexOf(currentMode) + 1) % MODES.length;
        currentMode = MODES.at(nextIdx);
        localStorage.setItem('assi_mode', currentMode);
        applyTheme(currentMode);
        var comments = {
          tsundere: 'Режим: цундере. Не думай, что я буду с тобой церемониться!',
          strict: 'Режим: строгий контроль. Хватит отвлекаться, закрывай задачи.',
          soft: 'Режим: мягкий. Ладно... сегодня можешь гладить меня почаще.',
          overtime: 'Режим: ночной дедлайн. Слежу, чтобы ты не уснул лицом в клавиатуру.'
        };
        api.writeToConsole(comments[currentMode], '> MODE_SET:', true);
        renderSlots();
      }
    },
    mood: {
      label: 'mood',
      getText: function() { return '&#91; ' + currentMood + ' &#93;'; },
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
      getText: function() { return '&#91; ' + Math.round(pulseBpm) + ' bpm &#93;'; },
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
      getText: function() { return '&#91; ' + patience + '% &#93;'; },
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
        return '&#91; ' + (timerRunning ? '▶ ' : '❚❚ ') + m + ':' + s + ' &#93;';
      },
      getClass: function() { return timerRunning ? 'sys-val active' : 'sys-val'; },
      onClick: function() {
        timerRunning = !timerRunning;
        var msg = timerRunning ? 'Таймер фокуса запущен на 25 минут. За работу!' : 'Таймер на паузе. Решил передохнуть?';
        api.writeToConsole(msg, '> POMODORO:', true);
        renderSlots();
      }
    },
    phase: {
      label: 'phase',
      getText: function() {
        var h = new Date().getHours();
        if (h >= 0 && h < 5) return '&#91; insomnia &#93;';
        if (h >= 5 && h < 12) return '&#91; morning &#93;';
        if (h >= 12 && h < 19) return '&#91; daylight &#93;';
        return '&#91; evening &#93;';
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
        if (api.isAfk && api.isAfk()) return '&#91; idle / afk &#93;';
        var mins = Math.floor((Date.now() - sessionStart) / 60000);
        var hh = String(Math.floor(mins / 60)).padStart(2, '0');
        var mm = String(mins % 60).padStart(2, '0');
        return '&#91; active ' + hh + ':' + mm + ' &#93;';
      },
      getClass: function() { return (api.isAfk && api.isAfk()) ? 'sys-val' : 'sys-val active'; },
      onClick: function() {
        api.writeToConsole('Время текущей сессии за компьютером. Не забывай разминать спину.', '> SESSION:', true);
      }
    },
    games: {
      label: 'games',
      getText: function() {
        var g = gamesList.at(gameIdx);
        return '&#91; ' + g.name + ' v' + g.version + ' &#93;';
      },
      getClass: function() {
        return 'sys-val active';
      },
      onClick: function() {
        gameIdx = (gameIdx + 1) % gamesList.length;
        localStorage.setItem('assi_game_idx', gameIdx);
        var g = gamesList.at(gameIdx);
        api.writeToConsole(g.name + ' (v' + g.version + '): ' + g.comment, '> GAME_VER:', true);
        renderSlots();
      }
    }
  };

  var ALL_KEYS = Object.keys(WIDGETS);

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
        renderSlots();
      });
      picker.appendChild(btn);
    });

    if (slotIdx >= 0) {
      var delBtn = document.createElement('div');
      delBtn.className = 'picker-item danger';
      delBtn.textContent = '✕ убрать';
      delBtn.addEventListener('click', function() {
        slots.splice(slotIdx, 1);
        saveSlots();
        picker.classList.add('hidden');
        editingSlot = -2;
        renderSlots();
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

  function renderSlots() {
    block.innerHTML = '';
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
      val.innerHTML = w.getText();
      val.addEventListener('click', function() {
        if (w.onClick) w.onClick();
      });

      row.appendChild(cmd);
      row.appendChild(val);
      block.appendChild(row);
    });
  }

  setInterval(function() {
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
    renderSlots();
  }, 1000);

  renderSlots();

  return {
    getMode: function() { return currentMode; },
    setMood: function(m) { currentMood = m; renderSlots(); },
    boostPulse: function(amount) { pulseBpm = Math.min(165, pulseBpm + amount); renderSlots(); },
    changePatience: function(delta) { patience = Math.max(0, Math.min(100, patience + delta)); renderSlots(); },
    refresh: renderSlots
  };
};
