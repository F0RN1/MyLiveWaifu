window.initAssiClock = function(config) {
  var clockEl = document.getElementById('term-clock');
  var timer = null;

  function is24() {
    var S = window.ASSI_SETTINGS;
    if (S && S.clock24) return S.clock24 !== '12';
    return !config || config.clock24 !== '12';
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function updateClock() {
    if (!clockEl) return;
    var now = new Date();
    var h = now.getHours();
    var mm = pad(now.getMinutes());

    if (is24()) {
      clockEl.textContent = pad(h) + ':' + mm;
    } else {
      var suffix = h >= 12 ? ' PM' : ' AM';
      clockEl.textContent = pad(h % 12 || 12) + ':' + mm + suffix;
    }
  }

  function start() {
    updateClock();
    if (timer) clearInterval(timer);
    timer = setInterval(updateClock, 1000);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  if (window.assiOnSetting) {
    window.assiOnSetting(function(name) {
      if (name === 'clock24') updateClock();
    });
  }

  return { updateClock: updateClock, is24: is24 };
};
