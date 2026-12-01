window.addEventListener('DOMContentLoaded', function() {
  var P = window.ASSI_PHRASES;
  var progressBar = document.getElementById('progress-bar');

  var CONFIG = {
    afkTimeMs: 120000,
    ambientMsgMs: 45000,
    maxLogs: 18,
    typeSpeed: 22,
    msgCooldownMs: 1100,
    clock24: '24'
  };

  var S = window.ASSI_SETTINGS;
  if (S) {
    if (S.typeSpeed) CONFIG.typeSpeed = parseInt(S.typeSpeed, 10) || CONFIG.typeSpeed;
    if (S.ambientSec) CONFIG.ambientMsgMs = (parseInt(S.ambientSec, 10) || 45) * 1000;
    if (S.clock24) CONFIG.clock24 = S.clock24;
  }

  if (progressBar && progressBar.children.length === 0) {
    for (var i = 0; i < 20; i++) {
      var seg = document.createElement('div');
      seg.className = i < 7 ? 'seg filled' : 'seg';
      progressBar.appendChild(seg);
    }
  }

  if (window.initAssiScene) window.initAssiScene();

  // --- часы в шапке консоли ---
  var clockApi = window.initAssiClock(CONFIG);

  // --- консоль ---
  var statusApi = null;
  var consoleApi = window.initAssiConsole(CONFIG, function() {
    return statusApi ? statusApi.getMode() : 'tsundere';
  });

  var fullApi = {
    writeToConsole: consoleApi.writeToConsole,
    spawnParticle: consoleApi.spawnParticle,
    randomFrom: consoleApi.randomFrom,
    getPhrase: consoleApi.getPhrase,
    isAfk: function() { return false; },
    wakeUpFromAfk: function() {},
    status: null
  };

  // --- AFK ---
  var afkApi = window.initAssiAfk(fullApi, CONFIG);
  fullApi.isAfk = afkApi.isAfk;
  fullApi.wakeUpFromAfk = afkApi.wakeUpFromAfk;

  // --- статус ---
  statusApi = window.initAssiStatus ? window.initAssiStatus(fullApi) : null;
  fullApi.status = statusApi;

  // --- хитбоксы, дропзона и лаунчер ---
  if (window.initAssiHitboxes) window.initAssiHitboxes(fullApi);
  if (window.initAssiDropzone) window.initAssiDropzone(fullApi);
  if (window.initAssiLauncher) window.initAssiLauncher(fullApi);

  // --- слой лица и глаза (upgrade: эмоции, моргание, взгляд) ---
  if (window.initAssiFace) window.initAssiFace();
  if (window.initAssiEyes) window.initAssiEyes();

  // --- реплика при старте ---
  setTimeout(function() {
    consoleApi.writeToConsole(P.boot, "> assi@sys:", true);
  }, 500);

  // --- ambient: пересоздаваемый интервал ---
  var ambientTimer = null;
  function restartAmbient() {
    if (ambientTimer) clearInterval(ambientTimer);
    ambientTimer = setInterval(function() {
      if (afkApi.isAfk()) return;
      consoleApi.writeToConsole(consoleApi.getPhrase('ambient'), "> SYS_NOTE:");
    }, CONFIG.ambientMsgMs);
  }
  restartAmbient();

  function setTypeSpeed(ms) {
    var n = parseInt(ms, 10);
    if (!n || n < 1) return;
    CONFIG.typeSpeed = n;
    if (consoleApi.setTypeSpeed) consoleApi.setTypeSpeed(n);
  }

  function setAmbientSeconds(sec) {
    var n = parseInt(sec, 10);
    if (!n || n < 1) return;
    CONFIG.ambientMsgMs = n * 1000;
    restartAmbient();
  }

  function updateClock() {
    if (clockApi && clockApi.updateClock) clockApi.updateClock();
  }

  // --- единая точка для настроек и внешних модулей ---
  window.assi = {
    config: CONFIG,
    writeToConsole: consoleApi.writeToConsole,
    spawnParticle: consoleApi.spawnParticle,
    randomFrom: consoleApi.randomFrom,
    getPhrase: consoleApi.getPhrase,
    isAfk: function() { return afkApi.isAfk(); },
    wakeUpFromAfk: function() { afkApi.wakeUpFromAfk(); },
    setTypeSpeed: setTypeSpeed,
    setAmbientSeconds: setAmbientSeconds,
    updateClock: updateClock,
    get status() { return statusApi; }
  };

  // настройки, пришедшие от Lively, применяем после сборки API
  if (window.initAssiSettings) window.initAssiSettings(CONFIG);
});
