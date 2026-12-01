window.ASSI_ZONES = new Array();

window.initAssiHitboxes = function(api) {
  var layer = document.getElementById('hitboxes-layer');
  var pet = document.getElementById('pet-container');
  var DEBUG_BOXES = false;

  // A4: CTRL+клик по любой зоне включает/выключает подсветку хитбоксов
  function paintDebugZones() {
    var zones = layer.querySelectorAll('.hitbox-zone');
    for (var z = 0; z < zones.length; z++) {
      if (DEBUG_BOXES) {
        zones[z].style.border = '1px solid rgba(255, 0, 100, 0.7)';
        zones[z].style.background = 'rgba(255, 0, 100, 0.15)';
      } else {
        zones[z].style.border = 'none';
        zones[z].style.background = 'transparent';
      }
    }
  }

  var clickCount = 0;
  var clickResetTimer = null;
  var blushTimer = null;
  var angryTimer = null;

  var isPulling = false;
  var isAnimatingSpring = false;
  var activePullZone = null;
  var currentMaxPull = 38;
  var currentRadiusMult = 0.34;
  // п.6: пружина теперь настраивается на каждую зону (zone.spring)
  var currentStiffness = 0.09;
  var currentDamping = 0.84;
  var pullStartX = 0;
  var pullStartY = 0;
  var pullAnchor = { x: 0.5, y: 0.5 };
  var pullOffset = { x: 0, y: 0 };
  var pullVel = { x: 0, y: 0 };
  var pullSpoken = false;
  var wasPulled = false;
  // п.5: троттлинг обновления карты смещения во время спринга
  var filterRefreshTick = true;

  var dispMapImg = document.getElementById('disp-map-img');
  var dispMapNode = document.getElementById('disp-map-node');
  var mapCanvas = document.createElement('canvas');
  mapCanvas.width = 128;
  mapCanvas.height = 128;
  var mapCtx = mapCanvas.getContext('2d');

  function triggerBlush(duration) {
    if (!duration) duration = 2800;
    pet.classList.add('blush-state');
    if (api.status) {
      api.status.setMood('flustered');
      api.status.boostPulse(12);
    }
    clearTimeout(blushTimer);
    blushTimer = setTimeout(function() {
      pet.classList.remove('blush-state');
      if (api.status) api.status.setMood('calm');
    }, duration);
  }

  function triggerAngry(duration) {
    if (!duration) duration = 2000;
    pet.classList.add('angry-state');
    if (api.status) {
      api.status.setMood('annoyed');
      api.status.boostPulse(22);
      api.status.changePatience(-10);
    }
    clearTimeout(angryTimer);
    angryTimer = setTimeout(function() {
      pet.classList.remove('angry-state');
      if (api.status) api.status.setMood('calm');
    }, duration);
  }

  function triggerStartle() {
    pet.classList.remove('startle');
    void pet.offsetWidth;
    pet.classList.add('startle');
  }

  function resetNeutralMap() {
    mapCtx.fillStyle = 'rgb(128, 128, 0)';
    mapCtx.fillRect(0, 0, 128, 128);
    if (dispMapImg) dispMapImg.setAttribute('href', mapCanvas.toDataURL());
    if (dispMapNode) dispMapNode.setAttribute('scale', '0');
  }
  resetNeutralMap();

  function updateLiquifyFilter() {
    if (!isPulling && isAnimatingSpring) {
      // п.6: жёсткость/затухание берутся из параметров активной зоны
      pullVel.x = (pullVel.x - pullOffset.x * currentStiffness) * currentDamping;
      pullVel.y = (pullVel.y - pullOffset.y * currentStiffness) * currentDamping;
      pullOffset.x += pullVel.x;
      pullOffset.y += pullVel.y;

      if (Math.abs(pullOffset.x) < 0.1 && Math.abs(pullOffset.y) < 0.1 && Math.abs(pullVel.x) < 0.1 && Math.abs(pullVel.y) < 0.1) {
        pullOffset.x = 0;
        pullOffset.y = 0;
        pullVel.x = 0;
        pullVel.y = 0;
        isAnimatingSpring = false;
        resetNeutralMap();
        return;
      }
    }

    var w = mapCanvas.width;
    var h = mapCanvas.height;
    mapCtx.fillStyle = 'rgb(128, 128, 0)';
    mapCtx.fillRect(0, 0, w, h);

    var maxShift = Math.max(Math.abs(pullOffset.x), Math.abs(pullOffset.y));
    if (maxShift > 0.1) {
      var normX = pullOffset.x / maxShift;
      var normY = pullOffset.y / maxShift;
      var rVal = Math.round(128 - normX * 127);
      var gVal = Math.round(128 - normY * 127);
      var cx = pullAnchor.x * w;
      var cy = pullAnchor.y * h;
      var rad = w * currentRadiusMult;

      var grad = mapCtx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, 'rgba(' + rVal + ',' + gVal + ',0,1)');
      grad.addColorStop(0.5, 'rgba(' + rVal + ',' + gVal + ',0,0.65)');
      grad.addColorStop(1, 'rgba(128,128,0,0)');

      mapCtx.fillStyle = grad;
      mapCtx.fillRect(0, 0, w, h);
      // п.5 (оптимизация): toDataURL каждый кадр — самая дорогая операция
      // эффект-фильтра. Во время спринга карта смещения меняется слабо,
      // обновляем её через кадр, визуальная разница незаметна.
      filterRefreshTick = !filterRefreshTick;
      if (isPulling || filterRefreshTick) {
        if (dispMapImg) dispMapImg.setAttribute('href', mapCanvas.toDataURL());
        if (dispMapNode) dispMapNode.setAttribute('scale', (maxShift * 1.4).toFixed(1));
      }
    }

    if (isPulling || isAnimatingSpring) {
      requestAnimationFrame(updateLiquifyFilter);
    }
  }

  var sys = {
    triggerBlush: triggerBlush,
    triggerAngry: triggerAngry,
    triggerStartle: triggerStartle,
    getMode: function() { return api.status ? api.status.getMode() : 'tsundere'; },
    isBusy: function() { return api.isAfk() || isPulling; }
  };

  for (var i = 0; i < window.ASSI_ZONES.length; i++) {
    (function(zone) {
      var el = document.createElement('div');
      el.className = 'hitbox-zone';
      el.setAttribute('data-zone', zone.id);
      el.style.top = zone.top + '%';
      el.style.left = zone.left + '%';
      el.style.width = zone.width + '%';
      el.style.height = zone.height + '%';
      if (zone.zIndex) el.style.zIndex = zone.zIndex;
      if (DEBUG_BOXES) {
        el.style.border = '1px solid rgba(255, 0, 100, 0.7)';
        el.style.background = 'rgba(255, 0, 100, 0.15)';
      }

      el.addEventListener('click', function(e) {
        if (e.ctrlKey || e.metaKey) {
          DEBUG_BOXES = !DEBUG_BOXES;
          paintDebugZones();
          return;
        }
        if (wasPulled) return;
        api.wakeUpFromAfk();

        clickCount++;
        clearTimeout(clickResetTimer);
        clickResetTimer = setTimeout(function() { clickCount = 0; }, 2500);

        triggerStartle();

        if (clickCount >= 6) {
          triggerAngry(2000);
          api.writeToConsole(api.getPhrase('angry'), "> ALERT:", true);
          api.spawnParticle('💢', '#ef4444', -15, 12);
          api.spawnParticle('💢', '#ef4444', 15, 12);
          clickCount = 0;
          return;
        }

        if (zone.onClick) zone.onClick(api, sys);
      });

      if (zone.onHoverMove) {
        el.addEventListener('mousemove', function() {
          if (sys.isBusy()) return;
          zone.onHoverMove(api, sys);
        });
      }

      if (zone.onHold) {
        var holdTimer = null;
        var wasHeld = false;

        el.addEventListener('mousedown', function(e) {
          if (e.button !== 0 || sys.isBusy()) return;
          wasHeld = false;
          holdTimer = setTimeout(function() {
            wasHeld = true;
            zone.onHold(api, sys);
          }, zone.holdMs || 700);
        });

        var cancelHold = function() {
          clearTimeout(holdTimer);
          if (wasHeld) {
            wasPulled = true;
            setTimeout(function() { wasPulled = false; }, 100);
          }
        };

        el.addEventListener('mouseup', cancelHold);
        el.addEventListener('mouseleave', cancelHold);
      }

      if (zone.pullable) {
        el.addEventListener('mousedown', function(e) {
          if (e.button !== 0 || api.isAfk()) return;
          var rect = pet.getBoundingClientRect();
          pullAnchor.x = (e.clientX - rect.left) / rect.width;
          pullAnchor.y = (e.clientY - rect.top) / rect.height;

          isPulling = true;
          activePullZone = zone;
          currentMaxPull = zone.maxPull || 38;
          currentRadiusMult = zone.radiusMult || 0.34;
          // п.6: каждая зона тянет «по-своему»
          var sp = zone.spring || {};
          currentStiffness = sp.stiffness || 0.09;
          currentDamping = sp.damping || 0.84;
          pullStartX = e.clientX;
          pullStartY = e.clientY;
          pullSpoken = false;
          wasPulled = false;

          if (!isAnimatingSpring) {
            isAnimatingSpring = true;
            requestAnimationFrame(updateLiquifyFilter);
          }
        });
      }

      layer.appendChild(el);
    })(window.ASSI_ZONES[i]);
  }

  document.addEventListener('mousemove', function(e) {
    if (!isPulling) return;
    var dx = e.clientX - pullStartX;
    var dy = e.clientY - pullStartY;

    if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
      wasPulled = true;
      var scaleFactor = 320 / Math.max(200, pet.offsetWidth);
      pullOffset.x = Math.max(-currentMaxPull, Math.min(currentMaxPull, dx * scaleFactor));
      pullOffset.y = Math.max(-currentMaxPull, Math.min(currentMaxPull, dy * scaleFactor));

      if (!pullSpoken && activePullZone && activePullZone.onPull) {
        pullSpoken = true;
        activePullZone.onPull(api, sys);
      }
    }
  });

  document.addEventListener('mouseup', function() {
    if (!isPulling) return;
    isPulling = false;
    setTimeout(function() {
      wasPulled = false;
    }, 600);
  });
};
