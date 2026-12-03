(function() {
  // п.6: грудь — большой пулл, мягкая «тяжёлая» пружина:
  // медленно нарастает (низкий stiffness) и долго колышется (высокий damping)
  window.ASSI_ZONES.push({
    id: 'chest',
    top: 39, left: 27.5, width: 38.5, height: 20.5,
    pullable: true, maxPull: 38, radiusMult: 0.34,
    spring: { stiffness: 0.06, damping: 0.88 },
    onClick: function(api, sys) {
      var isSoft = sys.getMode() === 'soft';
      if (!isSoft) sys.triggerAngry(2000);
      sys.triggerBlush(2200);
      api.spawnParticle(isSoft ? '♥' : '💢', isSoft ? '#d48c9c' : '#ef4444', -12, 35);
      api.spawnParticle('!', '#d48c9c', 12, 35);
      api.writeToConsole(api.getPhrase('chestClick'), isSoft ? "> assi@blush:" : "> assi@panic:", true);
    },
    onPull: function(api, sys) {
      var isSoft = sys.getMode() === 'soft';
      if (!isSoft) sys.triggerAngry(2500);
      sys.triggerBlush(2800);
      api.spawnParticle(isSoft ? '♥' : '💢', isSoft ? '#d48c9c' : '#ef4444', 0, 35);
      api.writeToConsole(api.getPhrase('pullChest'), isSoft ? "> assi@flustered:" : "> assi@panic:", true);
    }
  });
})();
