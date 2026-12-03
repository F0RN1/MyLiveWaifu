window.initAssiLauncher = function(api) {
  var trigger = document.getElementById('launcher-trigger');
  var win = document.getElementById('launcher-window');
  var grid = document.getElementById('launcher-grid');
  var addToggle = document.getElementById('launcher-add-toggle');
  var form = document.getElementById('launcher-form');
  var inpName = document.getElementById('inp-app-name');
  var inpUrl = document.getElementById('inp-app-url');
  var btnSave = document.getElementById('btn-save-app');
  var btnCancel = document.getElementById('btn-cancel-app');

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

  function saveApps() {
    try { localStorage.setItem('assi_launcher_apps', JSON.stringify(apps)); } catch (e) { /* noop */ }
  }

  function addApp(name, url) {
    apps.push({ name: name, url: url });
    saveApps();
    renderApps();
    api.writeToConsole('Добавлено в лаунчер: ' + name, '> APPS_SYS:', true);
  }

  // === СИНХРОНИЗАЦИЯ С АГЕНТОМ (ярлыки из SendTo, steam_import и т.п.) ===
  function syncRemote() {
    if (!window.fetch) return;
    fetch(AGENT_URL + '/apps')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        if (!d || !d.apps || !Array.isArray(d.apps)) return;
        var changed = JSON.stringify(remoteApps) !== JSON.stringify(d.apps);
        remoteApps = d.apps;
        if (changed && !win.classList.contains('closed')) renderApps();
      })
      .catch(function() {
        if (remoteApps.length) { remoteApps = []; renderApps(); }
      });
  }
  setInterval(syncRemote, 10000);
  syncRemote();

  // === ИМПОРТ ИЗ STEAM (кнопка в шапке + авто-обновление раз в 5 минут) ===
  function steamImport(silent) {
    if (!window.fetch) return;
    fetch(AGENT_URL + '/steam_import')
      .then(function(r) { return r.ok ? r.json() : null; })
      .then(function(d) {
        try { localStorage.setItem('assi_steam_ts', String(Date.now())); } catch (e) { /* noop */ }
        if (!d || !d.ok) return;
        if (!silent && d.imported > 0) {
          api.writeToConsole('Steam: новых игр — ' + d.imported, '> APPS_SYS:', true);
        }
        syncRemote();
      })
      .catch(function() { /* агент не запущен */ });
  }

  function autoSteamImport() {
    var ts = 0;
    try { ts = parseInt(localStorage.getItem('assi_steam_ts') || '0', 10) || 0; } catch (e) { ts = 0; }
    if (Date.now() - ts > 300000) steamImport(true);
  }

  var steamBtn = document.getElementById('launcher-steam-btn');
  if (steamBtn) {
    steamBtn.addEventListener('click', function() {
      steamBtn.textContent = '…';
      fetch(AGENT_URL + '/steam_import')
        .then(function(r) { return r.ok ? r.json() : null; })
        .then(function(d) {
          try { localStorage.setItem('assi_steam_ts', String(Date.now())); } catch (e) { /* noop */ }
          steamBtn.textContent = '⟳';
          if (d && d.ok) {
            api.writeToConsole('Steam: импорт — ' + (d.imported || 0) + ' новых', '> APPS_SYS:', true);
            syncRemote();
          } else {
            api.writeToConsole('Steam: агент не ответил', '> APPS_ERR:', true);
          }
        })
        .catch(function() {
          steamBtn.textContent = '⟳';
          api.writeToConsole('Steam: агент не запущен (server/agent.py)', '> APPS_ERR:', true);
        });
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
    form.classList.add('hidden');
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
      form.classList.add('hidden');
      closeDeleteConfirm();
      closeLaunchConfirm();
    }
  });

  function openDeleteConfirm(idx) {
    pendingDeleteIdx = idx;
    pendingRemote = null;
    var target = apps[idx];
    if (!target || !confirmBox) return;
    form.classList.add('hidden');
    closeLaunchConfirm();
    confirmTitle.textContent = 'Удалить «' + target.name + '»?';
    if (btnDelDevice) btnDelDevice.style.display = '';
    confirmBox.classList.remove('hidden');
  }

  function openRemoteDelete(app) {
    pendingDeleteIdx = -1;
    pendingRemote = app;
    if (!confirmBox) return;
    form.classList.add('hidden');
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
          window.location.href = steamMatch
            ? 'steam://uninstall/' + steamMatch[1]
            : 'ms-settings:appsfeatures';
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

    if (apps.length === 0 && remoteApps.length === 0) {
      var hint = document.createElement('div');
      hint.className = 'launcher-drop-hint';
      hint.textContent = 'Лаунчер пуст. Нажми games в терминале — и тащи ярлыки прямо на меня, я поймаю. Работает и ПКМ по ярлыку → Отправить → Assi.';
      hint.title = 'Включить режим ловли ярлыков';
      hint.addEventListener('click', function() {
        if (window.assiDropzone) window.assiDropzone.show();
      });
      grid.appendChild(hint);
      return;
    }

    // --- локальные карточки (хранятся в браузере, можно таскать и удалять) ---
    apps.forEach(function(app, idx) {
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
          window.location.href = app.url;  // steam://... срабатывает из обоев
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

    // --- карточки от агента (SendTo / steam_import) ---
    remoteApps.forEach(function(app) {
      var item = document.createElement('div');
      item.className = 'app-item app-remote';

      var title = document.createElement('span');
      title.className = 'app-name';
      title.textContent = '> ' + app.name;

      var tag = document.createElement('span');
      tag.className = 'app-tag';
      tag.textContent = '[pc]';
      tag.title = 'Добавлено на ПК — нажми, чтобы убрать';

      tag.addEventListener('click', function(e) {
        e.stopPropagation();
        openRemoteDelete(app);
      });

      item.addEventListener('click', function() {
        askLaunch(app.name, function() { launchRemote(app); });
      });

      item.appendChild(makeIcon(app));
      item.appendChild(title);
      item.appendChild(tag);
      grid.appendChild(item);
    });
  }

  // === ФОРМА ДОБАВЛЕНИЯ ВРУЧНУЮ ===
  if (addToggle) {
    addToggle.addEventListener('click', function() {
      closeDeleteConfirm();
      closeLaunchConfirm();
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden') && inpName) inpName.focus();
    });
  }

  if (btnCancel) {
    btnCancel.addEventListener('click', function() {
      form.classList.add('hidden');
      inpName.value = '';
      inpUrl.value = '';
    });
  }

  if (btnSave) {
    btnSave.addEventListener('click', function() {
      var name = inpName.value.trim();
      var url = inpUrl.value.trim();
      if (!name || !url) return;
      addApp(name, url);
      inpName.value = '';
      inpUrl.value = '';
      form.classList.add('hidden');
    });
  }

  renderApps();

  // dev-хук: index.html#launcher открывает шторку сразу (для проверок в headless)
  if (window.location.hash.indexOf('launcher') > -1) {
    setTimeout(function() { trigger.click(); }, 500);
  }
};
