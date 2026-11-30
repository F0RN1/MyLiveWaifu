(function () {
  'use strict';

  var BARS = 20;
  var bars = [];
  var lastFrame = 0;
  var lastBoost = 0;

  function ensureBars() {
    if (bars.length) return;
    var host = document.getElementById('audio-equalizer');
    if (!host) return;
    for (var i = 0; i < BARS; i++) {
      var b = document.createElement('div');
      b.className = 'eq-seg';
      host.appendChild(b);
      bars.push(b);
    }
  }

  function setSceneLevel(level) {
    var scene = document.getElementById('scene');
    if (scene) scene.style.setProperty('--audio', level.toFixed(3));
  }

  function paint(bins) {
    var S = window.ASSI_SETTINGS;
    var enabled = !S || S.audioVisualizer !== false;
    var peak = 0;

    var usable = Math.min(96, bins.length);
    var per = Math.max(1, Math.floor(usable / BARS));

    for (var i = 0; i < BARS; i++) {
      var sum = 0;
      for (var j = 0; j < per; j++) sum += bins[i * per + j] || 0;
      var v = Math.min(1, (sum / per) * 5.5);
      if (v > peak) peak = v;

      var bar = bars[i];
      bar.style.transform = 'scaleY(' + (0.14 + v * (enabled ? 0.86 : 0.12)).toFixed(3) + ')';
      if (enabled && v > 0.22) bar.classList.add('on');
      else bar.classList.remove('on');
    }

    setSceneLevel(enabled ? peak : 0);

    // A1: музыка «торкает» персонажа — учащается пульс, но не чаще раза в 2 с
    if (enabled && peak > 0.6) {
      var now = performance.now();
      if (now - lastBoost > 2000) {
        lastBoost = now;
        var st = window.assi && window.assi.status;
        if (st && st.boostPulse) st.boostPulse(1);
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureBars, { once: true });
  } else {
    ensureBars();
  }

  window.livelyAudioListener = function (bins) {
    if (!bins || !bins.length) return;
    ensureBars();
    if (!bars.length) return;

    var now = performance.now();
    if (now - lastFrame < 33) return; // ~30 fps
    lastFrame = now;

    paint(bins);
  };

  // DEV STUB, не влияет в Lively: живые обои открывают file://, там заглушка не включается.
  // Нужна только чтобы визуализатор можно было смотреть в браузере по http(s)://
  (function devStub() {
    if (location.protocol === 'file:') return;
    if (location.search.indexOf('noaudiostub') !== -1) return;

    var lastReal = performance.now();
    var orig = window.livelyAudioListener;
    window.livelyAudioListener = function (bins) {
      lastReal = performance.now();
      orig(bins);
    };

    setInterval(function () {
      if (performance.now() - lastReal < 2500) return;
      ensureBars();
      if (!bars.length) return;
      var fake = [];
      var t = performance.now() / 1000;
      for (var i = 0; i < 96; i++) {
        fake.push(Math.max(0, Math.sin(t * 2 + i * 0.35) * 0.5 + Math.sin(t * 5.1 + i) * 0.25 + 0.12));
      }
      paint(fake);
    }, 120);
  })();
})();
