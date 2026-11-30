window.initAssiConsole = function(config, getModeFn) {
  var consoleFeed = document.getElementById('console-feed');
  var pet = document.getElementById('pet-container');
  var activeTextSpan = null;
  var activeFullText = "";
  var lastMsgTime = 0;
  var lastSaidText = "";

  // печать: rAF + страховочный интервал, чтобы не зависеть от троттлинга таймеров
  var typingToken = 0;
  var typingTimer = null;
  var typingRaf = 0;

  function stopTyping(finish) {
    typingToken++;
    if (typingTimer) { clearInterval(typingTimer); typingTimer = null; }
    if (typingRaf) { cancelAnimationFrame(typingRaf); typingRaf = 0; }
    if (finish && activeTextSpan) activeTextSpan.textContent = activeFullText;
  }

  function typeInto(span, text) {
    stopTyping(false);
    var token = typingToken;
    var start = 0;
    var shown = 0;

    function done() {
      if (token !== typingToken) return;
      stopTyping(false);
      span.textContent = text;
    }

    function step() {
      if (token !== typingToken) return;
      var now = performance.now();
      if (!start) start = now;
      var speed = Math.max(1, parseInt(config.typeSpeed, 10) || 22);
      var target = Math.min(text.length, Math.floor((now - start) / speed) + 1);
      if (target !== shown) {
        span.textContent = text.slice(0, target);
        shown = target;
      }
      if (target >= text.length) done();
    }

    function frame() {
      if (token !== typingToken) return;
      step();
      if (token === typingToken) typingRaf = requestAnimationFrame(frame);
    }

    typingRaf = requestAnimationFrame(frame);
    typingTimer = setInterval(step, 50);
  }

  function writeToConsole(text, prefix, force) {
    if (!prefix) prefix = "> assi@sys:";
    if (text === undefined || text === null) return;
    text = String(text);

    var now = Date.now();
    if (!force && (now - lastMsgTime < config.msgCooldownMs)) return;
    lastMsgTime = now;

    stopTyping(true);

    var cursors = document.querySelectorAll('.cursor');
    for (var c = cursors.length - 1; c >= 0; c--) cursors[c].remove();

    var line = document.createElement('div');
    line.className = 'log-line';

    var prefixEl = document.createElement('span');
    prefixEl.className = 'log-prefix';
    prefixEl.textContent = prefix;

    var textEl = document.createElement('span');
    textEl.className = 'log-text';

    var cursorEl = document.createElement('span');
    cursorEl.className = 'cursor';

    line.appendChild(prefixEl);
    line.appendChild(textEl);
    line.appendChild(cursorEl);
    consoleFeed.appendChild(line);

    while (consoleFeed.children.length > config.maxLogs) {
      consoleFeed.removeChild(consoleFeed.firstChild);
    }

    activeTextSpan = textEl;
    activeFullText = text;
    typeInto(textEl, text);
  }

  function spawnParticle(symbol, color, xOffset, yPercent) {
    if (!xOffset) xOffset = 0;
    if (!yPercent) yPercent = 12;
    var p = document.createElement('div');
    p.className = 'particle';
    p.textContent = symbol;
    p.style.color = color;
    p.style.fontSize = (18 + Math.random() * 6) + 'px';
    p.style.left = (45 + xOffset + (Math.random() * 20 - 10)) + '%';
    p.style.top = yPercent + '%';
    pet.appendChild(p);
    setTimeout(function() { p.remove(); }, 1800);
  }

  function randomFrom(arr) {
    if (!arr) return "";
    if (typeof arr === 'string') return arr;
    if (!arr.length) return "";
    if (arr.length === 1) return arr[0];
    var candidate = arr[Math.floor(Math.random() * arr.length)];
    var attempts = 0;
    while (candidate === lastSaidText && attempts < 10) {
      candidate = arr[Math.floor(Math.random() * arr.length)];
      attempts++;
    }
    lastSaidText = candidate;
    return candidate;
  }

  function getPhrase(key) {
    var P = window.ASSI_PHRASES || {};
    var mode = getModeFn ? getModeFn() : 'tsundere';
    if (mode && P.modes && P.modes[mode] && P.modes[mode][key]) {
      return randomFrom(P.modes[mode][key]);
    }
    return randomFrom(P[key]);
  }

  function setTypeSpeed(ms) {
    var n = parseInt(ms, 10);
    if (!n || n < 1) return;
    config.typeSpeed = n;
    // если строка ещё печатается — продолжаем с текущей позиции и новой скоростью
    if (typingTimer && activeTextSpan) {
      var rest = activeFullText.slice(activeTextSpan.textContent.length);
      if (rest) {
        var full = activeFullText;
        activeFullText = rest;
        typeInto(activeTextSpan, rest);
        activeFullText = full;
      }
    }
  }

  return {
    writeToConsole: writeToConsole,
    spawnParticle: spawnParticle,
    randomFrom: randomFrom,
    getPhrase: getPhrase,
    setTypeSpeed: setTypeSpeed,
    stopTyping: stopTyping
  };
};
