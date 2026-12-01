(function() {
  // п.6: бёдра — средний пулл, упруго-вязкая пружина между «щёкой» и «грудью»
  var thighPat = 0;

  window.ASSI_ZONES.push({
    id: 'hips',
    top: 73, left: 26, width: 44, height: 27,
    pullable: true, maxPull: 30, radiusMult: 0.30,
    spring: { stiffness: 0.08, damping: 0.82 },
    onClick: function(api, sys) {
      sys.triggerBlush(2200);
      api.spawnParticle('♥', '#d48c9c', -18, 65);
      api.spawnParticle('!', '#ef4444', 18, 65);
      api.writeToConsole(api.getPhrase('hipsClick'), "> assi@blush:", true);
    },
    onPull: function(api, sys) {
      sys.triggerBlush(2500);
      api.spawnParticle('!', '#ef4444', 0, 65);
      api.writeToConsole(api.getPhrase('pullHips'), "> assi@blush:", true);
    }
  });

  window.ASSI_ZONES.push({
    id: 'innerThighs',
    top: 86, left: 41, width: 12, height: 14, zIndex: 18,
    pullable: false,
    onClick: function(api, sys) {
      var isSoft = sys.getMode() === 'soft';
      if (!isSoft) sys.triggerAngry(2400);
      sys.triggerBlush(2600);
      api.spawnParticle(isSoft ? '♥' : '💢', isSoft ? '#d48c9c' : '#ef4444', -10, 72);
      api.spawnParticle('♥', '#d48c9c', 10, 72);
      api.writeToConsole(api.getPhrase('innerThighsClick'), isSoft ? "> assi@flustered:" : "> assi@shock:", true);
    },
    onHoverMove: function(api, sys) {
      thighPat++;
      if (thighPat > 30) {
        thighPat = 0;
        sys.triggerBlush(3000);
        api.spawnParticle('♥', '#d48c9c', -8, 72);
        api.spawnParticle('♥', '#ef4444', 8, 70);
        api.writeToConsole(api.getPhrase('innerThighsPat'), "> assi@flustered:", true);
      }
    }
  });
})();
