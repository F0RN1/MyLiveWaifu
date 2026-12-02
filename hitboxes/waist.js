(function() {
  var tickleProgress = 0;

  window.ASSI_ZONES.push({
    id: 'waist',
    top: 56, left: 29, width: 38, height: 14,
    pullable: false,
    onClick: function(api) {
      api.writeToConsole(api.getPhrase('waistClick'), "> assi@sys:");
    },
    onHoverMove: function(api, sys) {
      tickleProgress++;
      if (tickleProgress > 35) {
        tickleProgress = 0;
        sys.triggerStartle();
        sys.triggerBlush(2200);
        api.spawnParticle('!', '#d48c9c', 0, 55);
        api.writeToConsole(api.getPhrase('waistTickle'), "> assi@tickle:");
      }
    }
  });
})();
