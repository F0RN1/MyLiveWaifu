/* modules/server.js — панель управления сервером (C:\Server).
   Справа от консоли кнопка ⚙, окно: статус процесса, запуск/стоп/рестарт через агент. */
window.initAssiServer = function (api) {
  'use strict';

  var trigger = document.getElementById('server-trigger');
  var win = document.getElementById('server-window');
  if (!trigger || !win) return;

  var AGENT_URL = 'http://127.0.0.1:8090';

  var dot = document.getElementById('server-dot');
  var elProcess = document.getElementById('srv-process');
  var elState = document.getElementById('srv-state');
  var elAgent = document.getElementById('srv-agent');
  var btnStart = document.getElementById('srv-start');
  var btnStop = document.getElementById('srv-stop');
  var btnRestart = document.getElementById('srv-restart');

  var running = null;
  var timer = null;

  function say(msg, tag) {
    if (api && api.writeToConsole) api.writeToConsole(msg, tag || '> SERVER:', true);
  }

  function paint(ok, data) {
    if (!ok) {
      dot.className = 'agent-dot offline';
      elState.textContent = 'агент недоступен';
      elState.className = 'server-val off';
      elAgent.textContent = 'offline';
      elAgent.className = 'server-val off';
      return;
    }
    var isRun = !!data.running;
    running = isRun;
    dot.className = 'agent-dot ' + (isRun ? 'online' : 'offline');
    elProcess.textContent = data.process || '—';
    elState.textContent = isRun ? 'запущен' : 'остановлен';
    elState.className = 'server-val ' + (isRun ? 'on' : 'off');
    elAgent.textContent = 'online';
    elAgent.className = 'server-val on';
  }

  function refresh() {
    if (!window.fetch) return;
    fetch(AGENT_URL + '/status')
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { paint(!!(d && d.ok), d || {}); })
      .catch(function () { paint(false, {}); });
  }

  function action(name, path) {
    if (!window.fetch) return;
    var btn = { start: btnStart, stop: btnStop, restart: btnRestart }[name];
    if (btn) btn.classList.add('busy');
    say(name.toUpperCase() + ' → запрос агенту…');
    fetch(AGENT_URL + path, { method: 'POST' })
      .then(function (r) { return r.ok ? r.text() : null; })
      .then(function (t) {
        if (btn) btn.classList.remove('busy');
        if (t === null) {
          say('Агент не ответил. Запусти server/agent.py', '> SERVER_ERR:');
        } else {
          say('Сервер: ' + t);
        }
        setTimeout(refresh, 1200);
        setTimeout(refresh, 3500);
      })
      .catch(function () {
        if (btn) btn.classList.remove('busy');
        say('Агент не ответил. Запусти server/agent.py', '> SERVER_ERR:');
      });
  }

  function open() {
    win.classList.remove('closed');
    trigger.classList.add('open');
    refresh();
    if (!timer) timer = setInterval(refresh, 5000);
  }

  function close() {
    win.classList.add('closed');
    trigger.classList.remove('open');
    if (timer) { clearInterval(timer); timer = null; }
  }

  trigger.addEventListener('click', function () {
    if (win.classList.contains('closed')) open();
    else close();
  });

  if (btnStart) btnStart.addEventListener('click', function () { action('start', '/start'); });
  if (btnStop) btnStop.addEventListener('click', function () { action('stop', '/stop'); });
  if (btnRestart) btnRestart.addEventListener('click', function () { action('restart', '/restart'); });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !win.classList.contains('closed')) close();
  });

  // стартовый статус — без открытия окна, чтобы кнопка сразу знала обстановку
  refresh();

  window.assiServer = { open: open, close: close, refresh: refresh, isRunning: function () { return running; } };
};
