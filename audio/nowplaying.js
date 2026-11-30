(function () {
  'use strict';

  var lastSignature = '';

  window.livelyCurrentTrack = function (data) {
    if (!data) {
      lastSignature = '';
      return;
    }

    var track = null;
    try {
      track = JSON.parse(data);
    } catch (e) {
      return;
    }

    if (!track || !track.Title) return;

    var artist = track.Artist || 'Unknown Artist';
    var signature = artist + ' - ' + track.Title;
    if (signature === lastSignature) return;
    lastSignature = signature;

    var api = window.assi;
    if (api && api.writeToConsole) {
      api.writeToConsole('NOW PLAYING: ' + signature, '> AUDIO:', true);
    }
  };
})();
