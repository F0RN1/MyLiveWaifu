window.initAssiAfk = function(api, config) {
  var pet = document.getElementById('pet-container');
  var P = window.ASSI_PHRASES;
  var isAfkState = false;
  var afkTimer = null;
  var zzzInterval = null;

  function enterAfkMode() {
    isAfkState = true;
    pet.classList.add('afk-sleep');
    if (api.status) api.status.setMood('sleepy');
    api.writeToConsole(api.randomFrom(P.afkStart), "> SLEEP_MODE:", true);
    zzzInterval = setInterval(function() {
      api.spawnParticle('Zzz', '#a1a1aa', 10, 12);
    }, 2200);
  }

  function wakeUpFromAfk() {
    if (!isAfkState) return;
    isAfkState = false;
    clearInterval(zzzInterval);
    pet.classList.remove('afk-sleep');
    pet.classList.add('startle');
    if (api.status) api.status.setMood('calm');
    api.writeToConsole(api.randomFrom(P.afkWake), "> assi@sys:", true);
    setTimeout(function() { pet.classList.remove('startle'); }, 400);
  }

  function resetAfkTimer() {
    if (isAfkState) wakeUpFromAfk();
    clearTimeout(afkTimer);
    afkTimer = setTimeout(enterAfkMode, config.afkTimeMs);
  }

  var events = new Array('mousemove', 'mousedown', 'keydown', 'wheel');
  events.forEach(function(ev) {
    document.addEventListener(ev, resetAfkTimer);
  });
  resetAfkTimer();

  return {
    isAfk: function() { return isAfkState; },
    wakeUpFromAfk: wakeUpFromAfk,
    resetTimer: resetAfkTimer
  };
};
