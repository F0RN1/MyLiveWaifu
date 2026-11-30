(function () {
  'use strict';

  var scene = null;

  function fit() {
    if (!scene) scene = document.getElementById('scene');
    if (!scene) return;
    var w = scene.clientWidth;
    if (!w) return;
    // 1em = 1% ширины сцены — все внутренние размеры в em масштабируются вместе с кадром
    scene.style.fontSize = (w / 100) + 'px';
  }

  function schedule() {
    requestAnimationFrame(fit);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', schedule);
  } else {
    schedule();
  }

  window.addEventListener('resize', schedule);
  window.addEventListener('load', schedule);

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', schedule);
  }
})();
