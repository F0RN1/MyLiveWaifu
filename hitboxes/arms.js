(function() {
  // руки: зоны по видимой части предплечий (ниже рукава), кладутся поверх майки
  window.ASSI_ZONES.push({
    id: 'arm-l',
    top: 61.5, left: 53.4, width: 17, height: 28, zIndex: 17,
    pullable: false,
    holdMs: 900,
    onClick: function(api, sys) {
      sys.triggerBlush(1400);
      api.spawnParticle('!', '#d48c9c', 0, 22);
      api.writeToConsole(api.getPhrase('armClick'), "> assi@sys:");
    },
    onHold: function(api, sys) {
      sys.triggerBlush(2600);
      api.spawnParticle('♥', '#d48c9c', -8, 22);
      api.writeToConsole(api.getPhrase('armHold'), "> assi@soft:", true);
    }
  });

  window.ASSI_ZONES.push({
    id: 'arm-r',
    top: 61.5, left: 29.9, width: 16, height: 28, zIndex: 17,
    pullable: false,
    holdMs: 900,
    onClick: function(api, sys) {
      sys.triggerBlush(1400);
      api.spawnParticle('!', '#d48c9c', 0, 22);
      api.writeToConsole(api.getPhrase('armClick'), "> assi@sys:");
    },
    onHold: function(api, sys) {
      sys.triggerBlush(2600);
      api.spawnParticle('♥', '#d48c9c', 8, 22);
      api.writeToConsole(api.getPhrase('armHold'), "> assi@soft:", true);
    }
  });
})();
