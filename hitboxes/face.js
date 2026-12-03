(function() {
  // п.6: щёки — маленький пулл, упругая быстрая пружина («щёлк» и вернулась)
  var hairPat = 0;

  window.ASSI_ZONES.push({
    id: 'hair',
    top: 8, left: 33, width: 32, height: 19,
    pullable: false,
    onClick: function(api) {
      api.writeToConsole(api.getPhrase('hairClick'), "> assi@sys:");
    },
    onHoverMove: function(api, sys) {
      hairPat++;
      if (hairPat > 35) {
        hairPat = 0;
        sys.triggerBlush(2800);
        if (api.status) api.status.changePatience(3);
        api.spawnParticle('♥', '#d48c9c', 0, 10);
        api.writeToConsole(api.getPhrase('pat'), "> assi@soft:");
      }
    },
    // C: пасхалка — долгое удержание на волосах
    holdMs: 2500,
    onHold: function(api, sys) {
      sys.triggerBlush(4200);
      if (api.status) api.status.changePatience(8);
      api.spawnParticle('♥', '#d48c9c', -8, 14);
      api.spawnParticle('♥', '#d48c9c', 8, 12);
      api.writeToConsole(api.getPhrase('headHold'), "> assi@quiet:", true);
    }
  });

  window.ASSI_ZONES.push({
    id: 'face',
    top: 18, left: 36, width: 24, height: 9,
    pullable: true, maxPull: 14, radiusMult: 0.22,
    spring: { stiffness: 0.13, damping: 0.78 },
    onClick: function(api, sys) {
      sys.triggerBlush(1800);
      api.spawnParticle('!', '#d48c9c', 0, 18);
      api.writeToConsole(api.getPhrase('faceClick'), "> assi@blush:");
    },
    onPull: function(api, sys) {
      sys.triggerBlush(2500);
      api.writeToConsole(api.getPhrase('pullFace'), "> assi@blush:", true);
    }
  });

  window.ASSI_ZONES.push({
    id: 'neck',
    top: 33.6, left: 43.6, width: 10, height: 5.4, zIndex: 17,
    pullable: false,
    holdMs: 650,
    onClick: function(api, sys) {
      sys.triggerBlush(2000);
      api.spawnParticle('!', '#d48c9c', 0, 28);
      api.writeToConsole(api.getPhrase('neckClick'), "> assi@shiver:");
    },
    onHold: function(api, sys) {
      var isSoft = sys.getMode() === 'soft';
      if (!isSoft) sys.triggerAngry(2200);
      sys.triggerBlush(2800);
      api.spawnParticle(isSoft ? '♥' : '💢', isSoft ? '#d48c9c' : '#ef4444', -10, 28);
      api.spawnParticle('!', '#d48c9c', 10, 28);
      api.writeToConsole(api.getPhrase('neckHold'), isSoft ? "> assi@yield:" : "> assi@panic:", true);
    }
  });
})();
