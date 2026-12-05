// ============================================================
// ASSI DROPZONE — режим ловли ярлыков.
// Клик по «games» в терминале: невидимый приёмник (server/dropbox.py)
// показывается ровно поверх лаунчера, и ярлыки из проводника можно
// бросать прямо в панель. Сами обои принять drop не могут — их окно
// лежит за слоем значков Windows.
//
// Хук для будущей анимации «ловит руками»:
//   body.catching  — режим ловли включён
//   body.catch-hit — только что поймала (ставится на ~1.5 с)
// ============================================================

window.initAssiDropzone = function(api) {
  var DROPBOX = 'http://127.0.0.1:8091';
  var pet = document.getElementById('pet-container');
  if (!pet) return null;

  var active = false;
  var pollTimer = null;
  var lastDrops = 0;
  var hitResetTimer = null;

  function say(msg, tag) {
    if (api && api.writeToConsole) api.writeToConsole(msg, tag || '> APPS_SYS:', true);
  }

  // dropbox.py помечен DPI-aware и ждёт физические пиксели,
  // поэтому CSS-координаты умножаем на масштаб экрана.
  function dpr() { return window.devicePixelRatio || 1; }

  // координаты приёмника в физических пикселях экрана.
  // Целимся в сам лаунчер: он открыт, пока идёт ловля, и ярлык падает
  // ровно на панель. Если панель закрыта — запасной вариант, персонаж.
  function targetEl() {
    var lw = document.getElementById('launcher-window');
    if (lw && !lw.classList.contains('closed')) return lw;
    return pet;
  }

  function targetRect() {
    var el = targetEl();
    var r = el.getBoundingClientRect();
    var k = dpr();
    var padX = Math.round(r.width * 0.015);
    var padY = Math.round(r.height * 0.02);
    return {
      x: Math.round((r.left - padX) * k),
      y: Math.round((r.top - padY) * k),
      w: Math.round((r.width + padX * 2) * k),
      h: Math.round((r.height + padY * 2) * k)
    };
  }

  function setBody(cls, on) {
    if (on) document.body.classList.add(cls);
    else document.body.classList.remove(cls);
  }

  function startPoll() {
    stopPoll();
    lastDrops = -1;              // первый ответ просто фиксируем
    pollTimer = setInterval(function() {
      fetch(DROPBOX + '/state')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d) {
          if (!d || !d.ok) return;
          if (lastDrops < 0) { lastDrops = d.drops; return; }

          if (d.drops > lastDrops) {
            lastDrops = d.drops;
            var names = (d.last_added || []).join(', ');
            say(names ? 'Поймала: ' + names : 'Что-то поймала, но ярлык не разобрался.',
                '> APPS_CATCH:');
            setBody('catch-hit', true);
            if (hitResetTimer) clearTimeout(hitResetTimer);
            hitResetTimer = setTimeout(function() { setBody('catch-hit', false); }, 1500);
            // мгновенный синк лаунчера, не ждать 10-секундный поллинг
            if (window.ASSI_LAUNCHER_SYNC) { try { window.ASSI_LAUNCHER_SYNC(); } catch (e) {} }
          }

          // окно само спряталось (бросок / таймаут / клик) — выключаем режим
          if (!d.visible && active) {
            active = false;
            setBody('catching', false);
            stopPoll();
            say('Ловлю выключила.', '> APPS_SYS:');
          }
        })
        .catch(function() { /* дропбокс закрыли — просто молчим */ });
    }, 1000);
  }

  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }

  function show() {
    if (!window.fetch) { say('fetch недоступен — режим ловли невозможен.', '> APPS_ERR:'); return; }
    // без агента ловить некуда: ярлыки некуда отправить
    if (window.assiAgentOnline && !window.assiAgentOnline()) {
      say('Агент офлайн. Запусти: python server/agent.py', '> APPS_ERR:');
      return;
    }
    // ловим в лаунчер: сначала раскрываем панель, потом считаем её рамку
    if (window.assiLauncherOpen) window.assiLauncherOpen();
    setTimeout(openReceiver, 420);
  }

  function openReceiver() {
    var r = targetRect();
    fetch(DROPBOX + '/show?x=' + r.x + '&y=' + r.y + '&w=' + r.w + '&h=' + r.h)
      .then(function(res) { return res.ok ? res.json() : null; })
      .then(function(d) {
        if (d && d.ok) {
          active = true;
          setBody('catching', true);
          startPoll();
          say('Ловлю включена. Тащи ярлыки в лаунчер, я поймаю.', '> APPS_CATCH:');
        } else {
          say('Дропбокс не отвечает окном. Запусти: pythonw server/dropbox.py', '> APPS_ERR:');
        }
      })
      .catch(function() {
        say('Дропбокс не запущен. Запусти: pythonw server/dropbox.py', '> APPS_ERR:');
      });
  }

  function hide(silent) {
    fetch(DROPBOX + '/hide').catch(function() {});
    active = false;
    setBody('catching', false);
    stopPoll();
    if (!silent) say('Ловлю выключила.', '> APPS_SYS:');
  }

  function toggle() {
    if (active) hide();
    else show();
  }

  window.assiDropzone = {
    toggle: toggle,
    show: show,
    hide: function() { hide(); },
    isActive: function() { return active; }
  };

  return {
    toggle: toggle,
    show: show,
    hide: function() { hide(); },
    isActive: function() { return active; }
  };
};
