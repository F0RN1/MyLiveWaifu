window.initAssiClock = function(config) {
  var clockEl = document.getElementById('term-clock');

  function updateClock() {
    if (!clockEl) return;
    var now = new Date();
    var h = now.getHours();
    var mm = String(now.getMinutes()).padStart(2, '0');

    if (config.clock24 === '12') {
      var suffix = h >= 12 ? ' PM' : ' AM';
      h = h % 12 || 12;
      clockEl.textContent = String(h).padStart(2, '0') + ':' + mm + suffix;
    } else {
      clockEl.textContent = String(h).padStart(2, '0') + ':' + mm;
    }
  }

  updateClock();
  setInterval(updateClock, 1000);
};
s