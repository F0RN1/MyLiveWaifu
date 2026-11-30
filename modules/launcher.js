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

  var saved = localStorage.getItem('assi_launcher_apps');
  var apps = saved ? JSON.parse(saved) : new Array();
  var pendingDeleteIdx = -1;
  var dragSourceIdx = -1;

  function saveApps() {
    localStorage.setItem('assi_launcher_apps', JSON.stringify(apps));
  }

  function addApp(name, url) {
    apps.push({ name: name, url: url });
    saveApps();
    renderApps();
    api.writeToConsole('Добавлено в лаунчер: ' + name, '> APPS_SYS:', true);
  }

  function openDeleteConfirm(idx) {
    pendingDeleteIdx = idx;
    var target = apps.at(idx);
    if (!target || !confirmBox) return;
    form.classList.add('hidden');
    confirmTitle.textContent = 'Удалить «' + target.name + '»?';
    confirmBox.classList.remove('hidden');
  }

  function closeDeleteConfirm() {
    pendingDeleteIdx = -1;
    if (confirmBox) confirmBox.classList.add('hidden');
  }

  if (btnDelLauncher) {
    btnDelLauncher.addEventListener('click', function() {
      if (pendingDeleteIdx >= 0) {
        var removed = apps.splice(pendingDeleteIdx, 1).at(0);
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
        var removed = apps.splice(pendingDeleteIdx, 1).at(0);
        saveApps();
        renderApps();
        if (removed) {
          api.writeToConsole('Открываю управление приложениями Windows для удаления ' + removed.name + '...', '> SYS_UNINSTALL:', true);
          // Если это Steam-игра — открываем деинсталляцию в Steam, иначе настройки приложений Windows
          var steamMatch = removed.url.match(/rungameid\/(\d+)/i);
          window.location.href = steamMatch
            ? 'steam://uninstall/' + steamMatch.at(1)
            : 'ms-settings:appsfeatures';
        }
      }
      closeDeleteConfirm();
    });
  }

  if (btnDelCancel) {
    btnDelCancel.addEventListener('click', closeDeleteConfirm);
  }

  function renderApps() {
    grid.innerHTML = '';

    if (apps.length === 0) {
      var hint = document.createElement('div');
      hint.className = 'launcher-drop-hint';
      hint.textContent = 'Перетащи сюда ярлык (.url) или нажми +';
      grid.appendChild(hint);
      return;
    }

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

  trigger.addEventListener('click', function() {
    var isClosed = win.classList.contains('closed');
    if (isClosed) {
      win.classList.remove('closed');
      trigger.classList.add('active');
      trigger.textContent = '/\\';
    } else {
      win.classList.add('closed');
      trigger.classList.remove('active');
      trigger.textContent = '\\/';
      form.classList.add('hidden');
      closeDeleteConfirm();
    }
  });



      // === ПЕРЕТАСКИВАНИЕ ИЗ ЛАУНЧЕРА (СОРТИРОВКА / ВЫНОС ЗА ПРЕДЕЛЫ ОКНА) ===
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
          var moved = apps.splice(dragSourceIdx, 1).at(0);
          apps.splice(idx, 0, moved);
          dragSourceIdx = -1;
          saveApps();
          renderApps();
        }
      });

      item.addEventListener('dragend', function(e) {
        item.classList.remove('dragging');
        // Если карточку вытащили за пределы окна лаунчера — предлагаем удалить
        var rect = win.getBoundingClientRect();
        var outside = e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
        if (outside && dragSourceIdx >= 0) {
          openDeleteConfirm(dragSourceIdx);
        }
        dragSourceIdx = -1;
      });

      item.appendChild(title);
      item.appendChild(del);
      grid.appendChild(item);
    });
  }

  // === ПЕРЕТАСКИВАНИЕ ВНУТРЬ ЛАУНЧЕРА С РАБОЧЕГО СТОЛА ===
  win.addEventListener('dragover', function(e) {
    e.preventDefault();
    e.stopPropagation();
    win.classList.add('drag-over');
  });

  win.addEventListener('dragleave', function(e) {
    e.preventDefault();
    e.stopPropagation();
    win.classList.remove('drag-over');
  });

  win.addEventListener('drop', function(e) {
    e.preventDefault();
    e.stopPropagation();
    win.classList.remove('drag-over');

    if (dragSourceIdx >= 0) return;

    var files = e.dataTransfer ? e.dataTransfer.files : null;
    if (!files || files.length === 0) return;

    for (var i = 0; i < files.length; i++) {
      (function(file) {
        var rawName = file.name.replace(/\.(url|lnk|exe)$/i, '');

        if (/\.url$/i.test(file.name)) {
          var reader = new FileReader();
          reader.onload = function(ev) {
            var text = ev.target.result || '';
            var match = text.match(/URL=(.+)/i);
            if (match && match.at(1)) {
              addApp(rawName, match.at(1).trim());
            } else {
              api.writeToConsole('Не удалось прочитать ссылку из ярлыка ' + rawName, '> APPS_ERR:', true);
            }
          };
          reader.readAsText(file);
        } else {
          closeDeleteConfirm();
          form.classList.remove('hidden');
          inpName.value = rawName;
          inpUrl.value = '';
          inpUrl.focus();
          api.writeToConsole('Введи URI-ссылку для запуска ' + rawName + ' (например, steam://...)', '> APPS_INFO:', true);
        }
      })(files.item(i));
    }
  });

  trigger.addEventListener('click', function() {
    var isClosed = win.classList.contains('closed');
    if (isClosed) {
      win.classList.remove('closed');
      trigger.classList.add('active');
    } else {
      win.classList.add('closed');
      trigger.classList.remove('active');
      form.classList.add('hidden');
      closeDeleteConfirm();
    }
  });

  if (addToggle) {
    addToggle.addEventListener('click', function() {
      closeDeleteConfirm();
      form.classList.toggle('hidden');
      if (!form.classList.contains('hidden')) inpName.focus();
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
};
