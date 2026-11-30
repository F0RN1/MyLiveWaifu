(function () {
  'use strict';

  var mounted = [];

  function isOff(def) {
    var S = window.ASSI_SETTINGS;
    if (!def.setting || !S) return false;
    var v = S[def.setting];
    return v === false || v === 'false';
  }

  function applyVisibility(def, el) {
    if (isOff(def)) el.setAttribute('hidden', '');
    else el.removeAttribute('hidden');
  }

  function mountAll() {
    var root = document.getElementById('widgets-root');
    if (!root) return;
    var list = window.ASSI_WIDGETS || [];

    for (var i = 0; i < list.length; i++) {
      var def = list[i];
      if (!def || !def.id) continue;
      var el = document.createElement('div');
      el.className = 'widget widget-' + def.id;
      el.setAttribute('data-widget', def.id);
      root.appendChild(el);

      try { if (def.init) def.init(el); } catch (e) { /* noop */ }

      applyVisibility(def, el);
      mounted.push({ def: def, el: el });
    }

    if (window.assiOnSetting) {
      window.assiOnSetting(function (name) {
        for (var j = 0; j < mounted.length; j++) {
          var m = mounted[j];
          if (m.def.setting === name) applyVisibility(m.def, m.el);
        }
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAll, { once: true });
  } else {
    mountAll();
  }
})();
