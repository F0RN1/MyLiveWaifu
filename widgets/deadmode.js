(function () {
  'use strict';

  var DOW = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  var SEGMENTS = 20;

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  window.ASSI_WIDGETS = window.ASSI_WIDGETS || [];

  window.ASSI_WIDGETS.push({
    id: 'deadmode',
    setting: 'deadMode',

    init: function (root) {
      root.innerHTML =
        '<div class="dm-title" data-text="DEAD MODE">DEAD MODE</div>' +
        '<div class="dm-clock"><span class="dm-hm">--:--</span><span class="dm-ss">00</span></div>' +
        '<div class="dm-row"><span class="dm-date"></span><span class="dm-dow"></span></div>' +
        '<div class="dm-bar"></div>' +
        '<div class="dm-note"></div>';

      var hmEl = root.querySelector('.dm-hm');
      var ssEl = root.querySelector('.dm-ss');
      var dateEl = root.querySelector('.dm-date');
      var dowEl = root.querySelector('.dm-dow');
      var barEl = root.querySelector('.dm-bar');
      var noteEl = root.querySelector('.dm-note');

      var segs = [];
      for (var i = 0; i < SEGMENTS; i++) {
        var s = document.createElement('i');
        s.className = 'dm-seg';
        barEl.appendChild(s);
        segs.push(s);
      }

      function is24() {
        var S = window.ASSI_SETTINGS;
        return !S || S.clock24 !== '12';
      }

      function tick() {
        var d = new Date();
        var h = d.getHours();
        var m = d.getMinutes();
        var sec = d.getSeconds();

        var suffix = '';
        if (!is24()) {
          suffix = h >= 12 ? 'PM' : 'AM';
          h = h % 12 || 12;
        }

        hmEl.textContent = pad(h) + ':' + pad(m);
        ssEl.textContent = pad(sec) + (suffix ? ' ' + suffix : '');
        dateEl.textContent = pad(d.getDate()) + '.' + pad(d.getMonth() + 1) + '.' + d.getFullYear();
        dowEl.textContent = DOW[d.getDay()];

        var dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
        var frac = (d.getTime() - dayStart.getTime()) / 86400000;
        var filled = Math.round(frac * SEGMENTS);
        for (var i = 0; i < SEGMENTS; i++) {
          if (i < filled) segs[i].classList.add('on');
          else segs[i].classList.remove('on');
        }

        var leftMin = Math.round((1 - frac) * 1440);
        var leftH = Math.floor(leftMin / 60);
        var leftM = leftMin % 60;
        var note;

        if (d.getHours() < 5) {
          note = 'night shift · ' + leftH + 'h ' + pad(leftM) + 'm left';
        } else if (leftMin < 90) {
          note = 'day ends in ' + leftMin + 'm';
        } else {
          note = 'day ' + Math.round(frac * 100) + '% · ' + leftH + 'h ' + pad(leftM) + 'm left';
        }
        noteEl.textContent = note;
      }

      tick();
      setInterval(tick, 1000);

      if (window.assiOnSetting) {
        window.assiOnSetting(function (name) {
          if (name === 'clock24') tick();
        });
      }

      return { refresh: tick };
    }
  });
})();
