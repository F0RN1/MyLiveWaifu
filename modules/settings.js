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

  function toBool(v) {
    if (typeof v === 'string') return v !== 'false' && v !== '0' && v !== '';
    return !!v;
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
        S.typeSpeed = parseInt(value, 10) || S.typeSpeed;
        if (window.assi && window.assi.setTypeSpeed) window.assi.setTypeSpeed(S.typeSpeed);
        break;
      case 'ambientSec':
        S.ambientSec = parseInt(value, 10) || S.ambientSec;
        if (window.assi && window.assi.setAmbientSeconds) window.assi.setAmbientSeconds(S.ambientSec);
        break;
      case 'clock24':
        S.clock24 = String(value) === '12' ? '12' : '24';
        if (window.assi && window.assi.updateClock) window.assi.updateClock();
        break;
      case 'deadMode':
        S.deadMode = toBool(value);
        break;
      case 'audioVisualizer':
        S.audioVisualizer = toBool(value);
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
    try { localStorage.setItem('assi_setting_' + name, JSON.stringify(S[name])); } catch (e) { /* noop */ }
  };

  // точное применение после сборки всех модулей (main.js вызывает)
  window.initAssiSettings = function () {
    apply('petScale', S.petScale);
    apply('typeSpeed', S.typeSpeed);
    apply('ambientSec', S.ambientSec);
    apply('clock24', S.clock24);
    apply('deadMode', S.deadMode);
    apply('audioVisualizer', S.audioVisualizer);
  };

  // в браузере (без Lively) восстанавливаем последние значения
  window.addEventListener('load', function () {
    var keys = ['petScale', 'typeSpeed', 'ambientSec', 'clock24', 'deadMode', 'audioVisualizer'];
    for (var i = 0; i < keys.length; i++) {
      try {
        var raw = localStorage.getItem('assi_setting_' + keys[i]);
        if (raw === null) continue;
        apply(keys[i], JSON.parse(raw));
      } catch (e) { /* noop */ }
    }
    apply('petScale', S.petScale);
  });
})();
