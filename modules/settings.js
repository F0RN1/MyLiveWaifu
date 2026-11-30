(function () {
  'use strict';

  var S = window.ASSI_SETTINGS = {
    audioVisualizer: true,
    deadMode: true,
    clock24: '24',
    petScale: 1,
    typeSpeed: 22,
    ambientSec: 45
  };

  var listeners = [];

  window.assiOnSetting = function (fn) {
    if (typeof fn === 'function') listeners.push(fn);
  };

  function emit(name) {
    for (var i = 0; i < listeners.length; i++) {
      try { listeners[i](name, S[name]); } catch (e) { /* noop */ }
    }
  }

  function apply(name, value) {
    if (name === undefined || name === null) return;

    if (value === undefined || value === null || value === '') return;

    switch (name) {
      case 'petScale': {
        var n = parseFloat(value);
        if (isNaN(n)) return;
        S.petScale = Math.max(0.4, Math.min(2.5, n));
        var scene = document.getElementById('scene');
        if (scene) scene.style.setProperty('--pet-scale', String(S.petScale));
        break;
      }
      case 'typeSpeed':
        S.typeSpeed = value;
        if (window.assi && window.assi.setTypeSpeed) window.assi.setTypeSpeed(value);
        break;
      case 'ambientSec':
        S.ambientSec = value;
        if (window.assi && window.assi.setAmbientSeconds) window.assi.setAmbientSeconds(value);
        break;
      case 'clock24':
        S.clock24 = String(value) === '12' ? '12' : '24';
        if (window.assi && window.assi.updateClock) window.assi.updateClock();
        break;
      case 'deadMode':
        S.deadMode = !!value;
        break;
      case 'audioVisualizer':
        S.audioVisualizer = !!value;
        var eq = document.getElementById('audio-equalizer');
        if (eq) eq.hidden = !S.audioVisualizer;
        break;
      default:
        S[name] = value;
    }

    emit(name);
  }

  window.livelyPropertyListener = function (name, value) {
    apply(name, value);
  };

  // Применяем стартовые значения после загрузки (персонаж/масштаб сцены)
  window.addEventListener('load', function () {
    apply('petScale', S.petScale);
  });
})();
