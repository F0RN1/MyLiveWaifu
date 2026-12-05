window.initAssiLauncher = function(api) {
  var trigger = document.getElementById('launcher-trigger');
  var win = document.getElementById('launcher-window');
  var grid = document.getElementById('launcher-grid');

  var confirmBox = document.getElementById('launcher-confirm');
  var confirmTitle = document.getElementById('confirm-title');
  var btnDelLauncher = document.getElementById('btn-del-launcher');
  var btnDelDevice = document.getElementById('btn-del-device');
  var btnDelCancel = document.getElementById('btn-del-cancel');

  if (!trigger || !win || !grid) return;

  var AGENT_URL = 'http://127.0.0.1:8090';

  var saved = null;
  try { saved = localStorage.getItem('assi_launcher_apps'); } catch (e) { saved = null; }
  var apps = [];
  try { apps = saved ? JSON.parse(saved) : []; } catch (e) { apps = []; }
  if (!Array.isArray(apps)) apps = [];

  var remoteApps = [];      // список от агента (SendTo / add / steam_import)
  var pendingDeleteIdx = -1;
  var pendingRemote = null;
  var dragSourceIdx = -1;

  // === ПОЛКИ: games / apps / utils / inbox ===
  var CATS = ['games', 'apps', 'utils', 'inbox'];
  var counts = { games: 0, apps: 0, utils: 0, inbox: 0 };
  var activeCat = 'games';
  try {
    var savedTab = localStorage.getItem('assi_tab');
    if (CATS.indexOf(savedTab) > -1) activeCat = savedTab;
  } catch (e) { /* noop */ }

  var tabsEl = document.getElementById('launcher-tabs');
  var dotEl = document.getElementById('agent-dot');

  function setCat(c) {
    if (CATS.indexOf(c) < 0) return;
    activeCat = c;
    try { localStorage.setItem('assi_tab', c); } catch (e) { /* noop */ }
    renderTabs();
    renderApps();
  }

  function renderTabs() {
    if (!tabsEl) return;
    tabsEl.innerHTML = '';
    CATS.forEach(function (c) {
      var n = counts[c] || 0;
      var b = document.createElement('span');
      b.className = 'launcher-tab' + (c === activeCat ? ' active' : '') + (n ? '' : ' empty');
      b.textContent = c === 'inbox' ? ('inbox ' + n) : c;
      b.setAttribute('data-cat', c);

      b.addEventListener('click', function () {
        if (c === 'inbox' && n > 0 && window.assiInboxSort) { window.assiInboxSort(); return; }
        setCat(c);
      });
      b.addEventListener('dragover', function (e) {
        if (e.dataTransfer && e.dataTransfer.types.indexOf('text/assi-app') > -1) {
          e.preventDefault();
          b.classList.add('drop-on');
        }
      });
      b.addEventListener('dragleave', function () { b.classList.remove('drop-on'); });
      b.addEventListener('drop', function (e) {
        e.preventDefault();
        b.classList.remove('drop-on');
        var raw = e.dataTransfer ? e.dataTransfer.getData('text/assi-app') : '';
        if (raw) moveToCategory(raw, c);
      });

      tabsEl.appendChild(b);
    });
  }

  // запись «pc:<id>» или «local:<index>» → перенести на полку
  function moveToCategory(raw, cat) {
    if (raw.indexOf('pc:') === 0) {
      var id = raw.slice(3);
      if (!window.fetch) return;
      fetch(AGENT_URL + '/set_category', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: id, category: cat })
      })
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (d) {
          if (d && d.ok) {
            api.writeToConsole('Перенесено на полку: ' + cat, '> APPS_SYS:', true);
            syncRemote();
          } else {
            api.writeToConsole('Не смогла перенести: агент не ответил', '> APPS_ERR:', true);
          }
        })
        .catch(function () {
          api.writeToConsole('Не смогла перенести: агент не ответил', '> APPS_ERR:', true);
        });
    }
  }

  // === ИНДИКАТОР АГЕНТА ===
  var lastAgentOk = 0;
  var agentStateSent = null;

  function setAgentState(ok) {
    if (ok) lastAgentOk = Date.now();
    if (dotEl) {
      dotEl.className = 'agent-dot ' + (ok ? 'online' : 'offline');
      dotEl.title = ok ? 'агент онлайн' : 'агент офлайн — запусти server/agent.py';
    }
    if (agentStateSent === null) { agentStateSent = ok; return; }
    if (agentStateSent !== ok) {
      agentStateSent = ok;
      api.writeToConsole(ok ? 'Агент проснулся.' : 'Агент отключился.', '> CORE:', true);
    }
  }

  window.assiAgentOnline = function () { return lastAgentOk && (Date.now() - lastAgentOk < 15000); };

  function pingAgent() {
    if (!window.fetch) return;
    fetch(AGENT_URL + '/ping')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { setAgentState(!!(d && d.ok)); })
      .catch(function () { setAgentState(false); });
  }

  function saveApps() {
    try { localStorage.setItem('assi_launcher_apps', JSON.stringify(apps)); } catch (e) { /* noop */ }
  }

  function addApp(name, url) {
    apps.push({ name: name, url: url });
    saveApps();
    renderApps();
    api.writeToConsole('Добавлено в лаунчер: ' + name, '> APPS_SYS:', true);
  }

  // запускаем только безопасные схемы: steam://, ms-settings:, http(s)://
  function openUrl(url, name) {
    if (!/^(steam|ms-settings|https?):/i.test(url || '')) {
      api.writeToConsole('Ссылка «' + (url || '') + '» не запускается — недопустимая схема.', '> APPS_ERR:', true);
      return;
    }
    window.location.href = url;
  }

  // === СИНХРОНИЗАЦИЯ С АГЕНТОМ (ярлыки из SendTo, steam_import и т.п.) ===
  function syncRemote() {
    if (!window.fetch) return;
    fetch(AGENT_URL + '/apps')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        if (!d || !d.apps || !Array.isArray(d.apps)) return;
        setAgentState(true);
        if (d.counts) counts = d.counts;
        var changed = JSON.stringify(remoteApps) !== JSON.stringify(d.apps);
        remoteApps = d.apps;
        renderTabs();
        if (changed && !win.classList.contains('closed')) renderApps();
      })
      .catch(function() {
        setAgentState(false);
        if (remoteApps.length) { remoteApps = []; renderApps(); }
      });
  }
  // агента щупаем всегда (лёгкий /ping раз в 10 с), список тянем только при
  // открытой шторке и после «Поймала!» — закрытый лаунчер сеть не дёргает
  setInterval(pingAgent, 10000);
  setInterval(function() {
    if (!win.classList.contains('closed')) syncRemote();
  }, 60000);
  pingAgent();
  syncRemote();

  // === ИМПОРТ ИЗ STEAM (кнопка в шапке + авто-обновление раз в 5 минут) ===
  function steamImport(silent, done) {
    if (!window.fetch) { if (done) done(); return; }
    fetch(AGENT_URL + '/steam_import')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        try { localStorage.setItem('assi_steam_ts', String(Date.now())); } catch (e) { /* noop */ }
        if (!d || !d.ok) {
          if (!silent) api.writeToConsole('Steam: агент не ответил', '> APPS_ERR:', true);
        } else {
          if (!silent) api.writeToConsole('Steam: импорт — ' + (d.imported || 0) + ' новых', '> APPS_SYS:', true);
          else if (d.imported > 0) api.writeToConsole('Steam: новых игр — ' + d.imported, '> APPS_SYS:', true);
          syncRemote();
        }
      })
      .catch(function() {
        if (!silent) api.writeToConsole('Steam: агент не запущен (server/agent.py)', '> APPS_ERR:', true);
      })
      .then(function() { if (done) done(); });
  }

  function autoSteamImport() {
    var ts = 0;
    try { ts = parseInt(localStorage.getItem('assi_steam_ts') || '0', 10) || 0; } catch (e) { ts = 0; }
    if (Date.now() - ts > 300000) steamImport(true);
  }

  var steamBtn = document.getElementById('launcher-steam-btn');
  if (steamBtn) {
    steamBtn.addEventListener('click', function() {
      if (steamBtn.textContent === '…') return;
      steamBtn.textContent = '…';
      steamImport(false, function() { steamBtn.textContent = '⟳'; });
    });
  }

  // === КОЛЕСО МЫШИ: прокрутка списка (в Lively колесо не всегда доходит до контейнера) ===
  grid.addEventListener('wheel', function(e) {
    if (grid.scrollHeight <= grid.clientHeight) return;
    e.preventDefault();
    var step = e.deltaMode === 1 ? e.deltaY * 16 : (e.deltaMode === 2 ? e.deltaY * grid.clientHeight : e.deltaY);
    grid.scrollTop += step;
  }, { passive: false });

  // точка мгновенного синка: дропзона зовёт её после «Поймала!»,
  // чтобы карточка появилась сразу, а не через 10 секунд
  window.ASSI_LAUNCHER_SYNC = syncRemote;

  // дропзона просит раскрыть панель, чтобы ловить ярлыки прямо в неё
  window.assiLauncherOpen = function() {
    if (win.classList.contains('closed')) trigger.click();
  };

  function launchRemote(app) {
    api.writeToConsole('LAUNCH: ' + app.name, '> APPS_RUN:', true);
    fetch(AGENT_URL + '/launch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: app.id })
    }).catch(function() {
      api.writeToConsole('Не удалось запустить ' + app.name + ': агент не отвечает.', '> APPS_ERR:', true);
    });
  }

  // === B2: подтверждение запуска ===
  var launchConfirm = document.createElement('div');
  launchConfirm.className = 'launcher-confirm hidden';
  var launchConfirmTitle = document.createElement('div');
  launchConfirmTitle.className = 'confirm-title';
  var launchConfirmActions = document.createElement('div');
  launchConfirmActions.className = 'confirm-actions';
  var launchYes = document.createElement('span');
  launchYes.className = 'launcher-btn';
  launchYes.textContent = 'Запустить';
  var launchNo = document.createElement('span');
  launchNo.className = 'launcher-btn muted';
  launchNo.textContent = 'Отмена';
  launchConfirmActions.appendChild(launchYes);
  launchConfirmActions.appendChild(launchNo);
  launchConfirm.appendChild(launchConfirmTitle);
  launchConfirm.appendChild(launchConfirmActions);
  win.appendChild(launchConfirm);

  var pendingLaunch = null;

  function askLaunch(name, fn) {
    var skip = false;
    try { skip = localStorage.getItem('assi_launch_confirm') === 'off'; } catch (e) { skip = false; }
    if (skip) { fn(); return; }
    pendingLaunch = fn;
    closeDeleteConfirm();
    launchConfirmTitle.textContent = 'Запустить «' + name + '»?';
    launchConfirm.classList.remove('hidden');
  }

  launchYes.addEventListener('click', function() {
    var fn = pendingLaunch;
    pendingLaunch = null;
    launchConfirm.classList.add('hidden');
    if (fn) fn();
  });

  launchNo.addEventListener('click', function() {
    pendingLaunch = null;
    launchConfirm.classList.add('hidden');
  });

  function closeLaunchConfirm() {
    pendingLaunch = null;
    launchConfirm.classList.add('hidden');
  }

  // === КЛИК ПО ШТОРКЕ — РОВНО ОДИН ОБРАБОТЧИК, ВНЕ renderApps ===
  trigger.addEventListener('click', function() {
    var isClosed = win.classList.contains('closed');
    if (isClosed) {
      win.classList.remove('closed');
      trigger.classList.add('active');
      trigger.textContent = '/\\';
      renderApps();
      syncRemote();
      autoSteamImport();
    } else {
      win.classList.add('closed');
      trigger.classList.remove('active');
      trigger.textContent = '\\/';
      closeDeleteConfirm();
      closeLaunchConfirm();
    }
  });

  function openDeleteConfirm(idx) {
    pendingDeleteIdx = idx;
    pendingRemote = null;
    var target = apps[idx];
    if (!target || !confirmBox) return;
    closeLaunchConfirm();
    confirmTitle.textContent = 'Удалить «' + target.name + '»?';
    if (btnDelDevice) btnDelDevice.style.display = '';
    confirmBox.classList.remove('hidden');
  }

  function openRemoteDelete(app) {
    pendingDeleteIdx = -1;
    pendingRemote = app;
    if (!confirmBox) return;
    closeLaunchConfirm();
    confirmTitle.textContent = 'Убрать с ПК «' + app.name + '»?';
    if (btnDelDevice) btnDelDevice.style.display = 'none';
    confirmBox.classList.remove('hidden');
  }

  function closeDeleteConfirm() {
    pendingDeleteIdx = -1;
    pendingRemote = null;
    if (confirmBox) confirmBox.classList.add('hidden');
  }

  if (btnDelLauncher) {
    btnDelLauncher.addEventListener('click', function() {
      // B1: удаление карточки, пришедшей от агента
      if (pendingRemote) {
        var target = pendingRemote;
        closeDeleteConfirm();
        fetch(AGENT_URL + '/remove', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ id: target.id })
        }).then(function(r) { return r.ok; }).then(function(ok) {
          if (ok) {
            api.writeToConsole('Убрано с ПК: ' + target.name, '> APPS_SYS:', true);
            syncRemote();
          } else {
            api.writeToConsole('Агент не подтвердил удаление ' + target.name + '.', '> APPS_ERR:', true);
          }
        }).catch(function() {
          api.writeToConsole('Агент не отвечает, ' + target.name + ' не удалён.', '> APPS_ERR:', true);
        });
        return;
      }

      if (pendingDeleteIdx >= 0) {
        var removed = apps.splice(pendingDeleteIdx, 1)[0];
        saveApps();
        renderApps();
        if (removed) api.writeToConsole('Убрано из лаунчера: ' + removed.name, '> APPS_SYS:', true);
      }
      closeDeleteConfirm();
    });
  }

  if (btnDelDevice) {
    btnDelDevice.addEventListener('click', function() {
      if (pendingDeleteIdx >= 0) {
        var removed = apps.splice(pendingDeleteIdx, 1)[0];
        saveApps();
        renderApps();
        if (removed) {
          api.writeToConsole('Открываю управление приложениями Windows для удаления ' + removed.name + '...', '> SYS_UNINSTALL:', true);
          var steamMatch = removed.url.match(/rungameid\/(\d+)/i);
          openUrl(steamMatch ? 'steam://uninstall/' + steamMatch[1] : 'ms-settings:appsfeatures', 'uninstall');
        }
      }
      closeDeleteConfirm();
    });
  }

  if (btnDelCancel) {
    btnDelCancel.addEventListener('click', closeDeleteConfirm);
  }

  // иконка приложения: картинка от агента или буква-заглушка
  function makeIcon(app) {
    var box = document.createElement('span');
    box.className = 'app-icon';
    if (app.icon) {
      var img = document.createElement('img');
      img.src = app.icon;
      img.alt = '';
      img.draggable = false;
      box.appendChild(img);
    } else {
      box.className += ' app-icon-letter';
      box.textContent = (app.name || '?').trim().charAt(0).toUpperCase();
    }
    return box;
  }

  function renderApps() {
    grid.innerHTML = '';

    var shownRemote = remoteApps.filter(function (a) {
      return (a.category || 'inbox') === activeCat;
    });
    var shownLocal = activeCat === 'apps' ? apps : [];

    if (shownLocal.length === 0 && shownRemote.length === 0) {
      var hint = document.createElement('div');
      hint.className = 'launcher-drop-hint';
      if (activeCat === 'inbox') {
        hint.textContent = 'Полка inbox пуста. Новые ярлыки со стола и меню Пуск попадут сюда после скана.';
        hint.title = 'Запустить скан ярлыков';
        hint.addEventListener('click', function () {
          api.writeToConsole('Сканирую ярлыки…', '> APPS_SYS:', true);
          fetch(AGENT_URL + '/scan', { method: 'POST' })
            .then(function (r) { return r.ok ? r.json() : null; })
            .then(function (d) {
              if (d && d.ok) {
                api.writeToConsole('Скан: новых ярлыков — ' + (d.added ? d.added.length : 0), '> APPS_SYS:', true);
                syncRemote();
              } else {
                api.writeToConsole('Скан не удался: агент не ответил', '> APPS_ERR:', true);
              }
            })
            .catch(function () {
              api.writeToConsole('Скан не удался: агент не ответил', '> APPS_ERR:', true);
            });
        });
      } else {
        hint.textContent = 'Полка «' + activeCat + '» пуста. Нажми games в терминале — и тащи ярлыки в лаунчер, я поймаю.';
        hint.title = 'Включить режим ловли ярлыков';
        hint.addEventListener('click', function () {
          if (window.assiDropzone) window.assiDropzone.show();
        });
      }
      grid.appendChild(hint);
      return;
    }

    // --- локальные карточки (хранятся в браузере, можно таскать и удалять) ---
    shownLocal.forEach(function(app) {
      var idx = apps.indexOf(app);
      var item = document.createElement('div');
      item.className = 'app-item';
      item.setAttribute('draggable', 'true');

      var title = document.createElement('span');
      title.className = 'app-name';
      title.textContent = '> ' + app.name;

      var del = document.createElement('span');
      del.className = 'app-del';
      del.textContent = '✕';
      del.title = 'Удалить';
      del.addEventListener('click', function(e) {
        e.stopPropagation();
        openDeleteConfirm(idx);
      });

      // === ЗАПУСК ПО КЛИКУ ===
      item.addEventListener('click', function(e) {
        if (e.target === del) return;
        if (dragSourceIdx >= 0) return;
        askLaunch(app.name, function() {
          api.writeToConsole('LAUNCH: ' + app.name, '> APPS_RUN:', true);
          openUrl(app.url, app.name);  // steam://... срабатывает из обоев
        });
      });

      item.addEventListener('dragstart', function(e) {
        dragSourceIdx = idx;
        item.classList.add('dragging');
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/uri-list', app.url);
          e.dataTransfer.setData('text/plain', app.url);
        }
      });

      item.addEventListener('dragover', function(e) {
        e.preventDefault();
      });

      item.addEventListener('drop', function(e) {
        if (dragSourceIdx >= 0 && dragSourceIdx !== idx) {
          e.preventDefault();
          e.stopPropagation();
          var moved = apps.splice(dragSourceIdx, 1)[0];
          apps.splice(idx, 0, moved);
          dragSourceIdx = -1;
          saveApps();
          renderApps();
        }
      });

      item.addEventListener('dragend', function(e) {
        item.classList.remove('dragging');
        var rect = win.getBoundingClientRect();
        var outside = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        if (outside && dragSourceIdx >= 0) {
          openDeleteConfirm(dragSourceIdx);
        }
        dragSourceIdx = -1;
      });

      item.appendChild(makeIcon(app));
      item.appendChild(title);
      item.appendChild(del);
      grid.appendChild(item);
    });

    // --- карточки от агента (SendTo / steam_import / scan) ---
    shownRemote.forEach(function(app) {
      var item = document.createElement('div');
      item.className = 'app-item app-remote';
      item.setAttribute('draggable', 'true');

      item.addEventListener('dragstart', function (e) {
        if (e.dataTransfer) {
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/assi-app', 'pc:' + app.id);
        }
      });
      item.addEventListener('contextmenu', function (e) {
        e.preventDefault();
        showCatMenu(app, e.clientX, e.clientY);
      });

      var title = document.createElement('span');
      title.className = 'app-name';
      title.textContent = '> ' + app.name;

      var tag = document.createElement('span');
      tag.className = 'app-tag';
      tag.textContent = '[pc]';
      tag.title = 'Добавлено на ПК';

      tag.addEventListener('click', function(e) {
        e.stopPropagation();
        openRemoteDelete(app);
      });

      var del = document.createElement('span');
      del.className = 'app-del';
      del.textContent = '✕';
      del.title = 'Удалить из лаунчера';
      del.addEventListener('click', function(e) {
        e.stopPropagation();
        openRemoteDelete(app);
      });

      item.addEventListener('click', function() {
        askLaunch(app.name, function() { launchRemote(app); });
      });

      item.appendChild(makeIcon(app));
      item.appendChild(title);
      item.appendChild(tag);
      item.appendChild(del);
      grid.appendChild(item);
    });
  }

  // === МИНИ-МЕНЮ: перенести на другую полку (ПКМ по карточке) ===
  var catMenu = null;

  function closeCatMenu() {
    if (catMenu && catMenu.parentNode) catMenu.parentNode.removeChild(catMenu);
    catMenu = null;
  }

  function showCatMenu(app, x, y) {
    closeCatMenu();
    catMenu = document.createElement('div');
    catMenu.className = 'cat-menu';
    CATS.forEach(function (c) {
      if (c === (app.category || 'inbox')) return;
      var row = document.createElement('span');
      row.className = 'cat-menu-row';
      row.textContent = '→ ' + c;
      row.addEventListener('click', function (e) {
        e.stopPropagation();
        closeCatMenu();
        moveToCategory('pc:' + app.id, c);
      });
      catMenu.appendChild(row);
    });
    catMenu.addEventListener('click', function (e) { e.stopPropagation(); });
    document.body.appendChild(catMenu);
    var w = catMenu.offsetWidth, h = catMenu.offsetHeight;
    catMenu.style.left = Math.min(x, window.innerWidth - w - 8) + 'px';
    catMenu.style.top = Math.min(y, window.innerHeight - h - 8) + 'px';
  }

  document.addEventListener('click', closeCatMenu);

  // === ФОРМА ДОБАВЛЕНИЯ ВРУЧНУЮ удалена: приложения приходят от агента и из дропзоны ===

  renderTabs();
  renderApps();

  // dev-хук: index.html#launcher открывает шторку сразу (для проверок в headless)
  if (window.location.hash.indexOf('launcher') > -1) {
    setTimeout(function() { trigger.click(); }, 500);
  }
};
