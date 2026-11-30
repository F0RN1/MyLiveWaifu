// A2: реакции на батарею ноутбука (Lively battery API)
(function () {
  'use strict';

  var lowNotified = false;
  var okNotified = false;

  function readBattery(data) {
    if (data === null || data === undefined) return null;

    if (typeof data === 'number') {
      return { percent: data, charging: false };
    }
    if (typeof data === 'object') {
      var percent = data.percent;
      if (percent === undefined) percent = data.Percent;
      if (percent === undefined) percent = data.level;
      if (percent === undefined) percent = data.Level;
      if (percent === undefined) return null;

      var charging = data.charging;
      if (charging === undefined) charging = data.Charging;
      if (charging === undefined) charging = data.isCharging;
      if (charging === undefined) charging = false;

      return { percent: parseFloat(percent), charging: !!charging };
    }
    return null;
  }

  function onBattery(data) {
    var b = readBattery(data);
    if (!b || isNaN(b.percent)) return;

    var api = window.assi;
    if (!api) return;

    if (b.percent <= 20 && !b.charging) {
      if (!lowNotified) {
        lowNotified = true;
        okNotified = false;
        if (api.status && api.status.changePatience) api.status.changePatience(-15);
        if (api.status && api.status.setMood) api.status.setMood('sleepy');
        api.writeToConsole(api.randomFrom(window.ASSI_PHRASES.batteryLow), '> POWER_LOW:', true);
      }
      return;
    }

    if (b.charging && lowNotified) {
      lowNotified = false;
      if (!okNotified) {
        okNotified = true;
        if (api.status && api.status.changePatience) api.status.changePatience(5);
        if (api.status && api.status.setMood) api.status.setMood('calm');
        if (api.wakeUpFromAfk) api.wakeUpFromAfk();
        api.writeToConsole(api.randomFrom(window.ASSI_PHRASES.batteryOk), '> POWER_OK:', true);
      }
    }

    if (b.percent > 35) okNotified = false;
  }

  window.livelyBatteryListener = onBattery;
})();
