(function () {
  'use strict';

  var BARS = 20;
  var bars = [];
  var lastFrame = 0;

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

    var S = window.ASSI_SETTINGS;
    var enabled = !S || S.audioVisualizer !== false;
    var peak = 0;

    var usable = Math.min(96, bins.length);
    var per = Math.max(1, Math.floor(usable / BARS));

    for (var i = 0; i < BARS; i++) {
      var sum = 0;
      for (var j = 0; j < per; j++) sum += bins[i * per + j] || 0;
      var v = Math.min(1, (sum / per) * 5.5); // подъём чувствительности
      if (v > peak) peak = v;

      var bar = bars[i];
      bar.style.transform = 'scaleY(' + (0.14 + v * 0.86).toFixed(3) + ')';
      if (enabled && v > 0.22) bar.classList.add('on');
      else bar.classList.remove('on');
    }

    setSceneLevel(enabled ? peak : 0);
  };
})();
