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


  if (progressBar && progressBar.children.length === 0) {
    for (var i = 0; i < 20; i++) {
      var seg = document.createElement('div');
      seg.className = i < 7 ? 'seg filled' : 'seg';
      progressBar.appendChild(seg);
    }
  }


  if (window.initAssiScene) window.initAssiScene();
  if (window.initAssiSettings) window.initAssiSettings(CONFIG);
  window.initAssiClock(CONFIG);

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

  var afkApi = window.initAssiAfk(fullApi, CONFIG);
  fullApi.isAfk = afkApi.isAfk;
  fullApi.wakeUpFromAfk = afkApi.wakeUpFromAfk;

  statusApi = window.initAssiStatus ? window.initAssiStatus(fullApi) : null;
  fullApi.status = statusApi;

  if (window.initAssiHitboxes) window.initAssiHitboxes(fullApi);
  if (window.initAssiLauncher) window.initAssiLauncher(fullApi);

  setTimeout(function() {
    consoleApi.writeToConsole(P.boot, "> assi@sys:", true);
  }, 500);

  setInterval(function() {
    if (afkApi.isAfk()) return;
    consoleApi.writeToConsole(consoleApi.getPhrase('ambient'), "> SYS_NOTE:");
  }, CONFIG.ambientMsgMs);
});
