window.initAssiConsole = function(config, getModeFn) {
  var consoleFeed = document.getElementById('console-feed');
  var pet = document.getElementById('pet-container');
  var currentTypeInterval = null;
  var activeTextSpan = null;
  var activeFullText = "";
  var lastMsgTime = 0;
  var lastSaidText = "";

  function writeToConsole(text, prefix, force) {
    if (!prefix) prefix = "> assi@sys:";
    var now = Date.now();
    if (!force && (now - lastMsgTime < config.msgCooldownMs)) return;
    lastMsgTime = now;

    if (currentTypeInterval) {
      clearInterval(currentTypeInterval);
      if (activeTextSpan) activeTextSpan.textContent = activeFullText;
    }

    var cursors = document.querySelectorAll('.cursor');
    cursors.forEach(function(c) { c.remove(); });

    var line = document.createElement('div');
    line.className = 'log-line';
    line.innerHTML = '<span class="log-prefix">' + prefix + '</span><span class="log-text"></span><span class="cursor"></span>';
    consoleFeed.appendChild(line);

    while (consoleFeed.children.length > config.maxLogs) {
      consoleFeed.removeChild(consoleFeed.firstChild);
    }

    activeTextSpan = line.querySelector('.log-text');
    activeFullText = text;
    var idx = 0;

    currentTypeInterval = setInterval(function() {
      if (idx < text.length) {
        activeTextSpan.textContent += text.charAt(idx);
        idx++;
      } else {
        clearInterval(currentTypeInterval);
        currentTypeInterval = null;
      }
    }, config.typeSpeed);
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
    if (!arr || arr.length === 0) return "";
    if (arr.length === 1) return arr.at(0);
    var candidate = arr.at(Math.floor(Math.random() * arr.length));
    var attempts = 0;
    while (candidate === lastSaidText && attempts < 10) {
      candidate = arr.at(Math.floor(Math.random() * arr.length));
      attempts++;
    }
    lastSaidText = candidate;
    return candidate;
  }

  function getPhrase(key) {
    var P = window.ASSI_PHRASES;
    var mode = getModeFn ? getModeFn() : 'tsundere';
    if (mode && P.modes && P.modes[mode] && P.modes[mode][key]) {
      return randomFrom(P.modes[mode][key]);
    }
    return randomFrom(P[key]);
  }

  return {
    writeToConsole: writeToConsole,
    spawnParticle: spawnParticle,
    randomFrom: randomFrom,
    getPhrase: getPhrase
  };
};
