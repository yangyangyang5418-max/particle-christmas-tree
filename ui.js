// 页面交互、noel.js 代码流、逐字祝福与重播控制。接口见 CONTRACT.md。
(function () {
  'use strict';

  var STAGE_ORDER = [
    'gift',
    'tree',
    'shatter',
    'cloud',
    'regather',
    'ribbon',
    'heart',
    'wish',
  ];

  var STAGE_TO_FN = {
    gift: 'openGift',
    tree: 'formTree',
    shatter: 'chargeIce',
    cloud: 'scatter',
    regather: 'gather',
    ribbon: 'windRibbon',
    heart: 'lightHeart',
    wish: 'writeWish',
    pulse: 'pulseHeart',
    pulseHeart: 'pulseHeart',
  };

  var STAGE_TO_MOOD = {
    gift: 'sakura',
    tree: 'sakura',
    shatter: 'ice',
    cloud: 'nebula',
    regather: 'ribbon',
    ribbon: 'ribbon',
    heart: 'warm',
    wish: 'warm',
    pulse: 'warm',
    pulseHeart: 'warm',
  };

  // 逐字节奏：每字 84–99ms，同段行间停顿 380ms，两段之间呼吸停顿 680ms
  var CHAR_BASE_DELAY_MS = 84;
  var CHAR_RAMP_STEP_MS = 5;
  var LINE_PAUSE_MS = 380;
  var STANZA_PAUSE_MS = 680;
  var EPILOGUE_HOLD_MS = 620;
  var CHAR_LEAD_MS = 260;

  // 开场 0.0–2.0s 屏息静置：代码面板保持沉静低干扰 1800ms 后渐亮
  var OPENING_HOLD_MS = 1800;

  // 终幕仪式时序：树底 Merry Christmas 在 heart 后 520ms 起笔，1380ms 扫写完成
  var TITLE_WRITE_DELAY_MS = 520;
  var TITLE_WRITE_DURATION_MS = 1380;
  var TITLE_CHARS_START_MS = 1780;

  // BGM："Wish Background" by Kevin MacLeod (incompetech.com), CC BY 4.0
  var BGM_TARGET_VOLUME = 0.58;
  var BGM_FADE_MS = 1200;
  var BGM_MUTED_KEY = 'particle-tree-bgm-muted';

  var state = {
    engineRef: null,
    initialized: false,
    initPending: false,
    stageBound: false,
    hasPlayedOnce: false,
    currentStage: null,
    epilogueReached: false,
    wishRevealStarted: false,
    titleRaf: 0,
    timers: [],
    wishChars: [],
    awakeTimer: null,
    openingTimer: null,
  };

  var dom = {
    canvas: null,
    codePanel: null,
    codePanelToggle: null,
    codeBody: null,
    wishOverlay: null,
    wishTitleStage: null,
    wishTitle: null,
    wishTitleSpark: null,
    wishBlessing: null,
    wishLines: [],
    controls: null,
    bgm: null,
    bgmBtn: null,
    replayBtn: null,
    replayBtnLabel: null,
    stagePill: null,
    stagePillText: null,
    engineHint: null,
    fnLines: Object.create(null),
  };

  function prefersReducedMotion() {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function addTimer(fn, delay) {
    var id = window.setTimeout(function () {
      state.timers = state.timers.filter(function (item) {
        return item !== id;
      });
      fn();
    }, delay);
    state.timers.push(id);
    return id;
  }

  function clearTimers() {
    while (state.timers.length > 0) {
      window.clearTimeout(state.timers.pop());
    }
  }

  function clearAwakeTimer() {
    if (state.awakeTimer) {
      window.clearTimeout(state.awakeTimer);
      state.timers = state.timers.filter(function (item) {
        return item !== state.awakeTimer;
      });
      state.awakeTimer = null;
    }
  }

  function stopOpeningHold() {
    if (state.openingTimer) {
      window.clearTimeout(state.openingTimer);
      state.timers = state.timers.filter(function (item) {
        return item !== state.openingTimer;
      });
      state.openingTimer = null;
    }
    if (dom.codePanel) {
      dom.codePanel.classList.remove('is-opening');
    }
  }

  function beginOpeningHold() {
    if (!dom.codePanel) {
      return;
    }
    stopOpeningHold();
    dom.codePanel.classList.add('is-opening');
    state.openingTimer = addTimer(function () {
      state.openingTimer = null;
      if (dom.codePanel) {
        dom.codePanel.classList.remove('is-opening');
      }
    }, OPENING_HOLD_MS);
  }

  function getEngine() {
    if (typeof window === 'undefined') {
      return null;
    }
    var engine = window.ChristmasTree;
    if (!engine || typeof engine !== 'object') {
      return null;
    }
    return engine;
  }

  function setMood(mood) {
    if (document.body) {
      document.body.setAttribute('data-mood', mood || 'sakura');
    }
  }

  function setClimaxRecede(mode) {
    if (!dom.codePanel) {
      return;
    }
    stopOpeningHold();
    dom.codePanel.classList.toggle('is-climax', mode === 'heart');
    dom.codePanel.classList.toggle('is-deep-rest', mode === 'wish');
    if (mode !== 'wish') {
      clearAwakeTimer();
      dom.codePanel.classList.remove('is-awake');
    }
  }

  function wakeCodePanel() {
    if (!dom.codePanel) {
      return;
    }
    if (dom.codePanel.classList.contains('is-opening')) {
      stopOpeningHold();
      return;
    }
    if (
      !dom.codePanel.classList.contains('is-deep-rest') &&
      !dom.codePanel.classList.contains('is-climax')
    ) {
      return;
    }
    dom.codePanel.classList.add('is-awake');
    clearAwakeTimer();
    state.awakeTimer = addTimer(function () {
      state.awakeTimer = null;
      if (dom.codePanel) {
        dom.codePanel.classList.remove('is-awake');
      }
    }, 4200);
  }

  function sleepCodePanel() {
    clearAwakeTimer();
    if (dom.codePanel) {
      dom.codePanel.classList.remove('is-awake');
    }
  }

  function setControlState(mode) {
    if (!dom.controls) {
      return;
    }
    dom.controls.classList.toggle('is-playing', mode === 'playing');
    dom.controls.classList.toggle('is-resting', mode === 'resting');
  }

  function setStagePill(text, waiting) {
    if (dom.stagePillText) {
      dom.stagePillText.textContent = text;
    }
    if (dom.stagePill) {
      dom.stagePill.classList.toggle('is-waiting', Boolean(waiting));
    }
  }

  function setHint(text) {
    if (!dom.engineHint) {
      return;
    }
    dom.engineHint.textContent = text || '';
    dom.engineHint.classList.toggle('is-visible', Boolean(text));
  }

  function setButtonLabel(label) {
    if (dom.replayBtnLabel) {
      dom.replayBtnLabel.textContent = label;
    }
  }

  function resetCodeHighlight() {
    Object.keys(dom.fnLines).forEach(function (fnName) {
      var el = dom.fnLines[fnName];
      if (!el) {
        return;
      }
      el.classList.remove('is-active', 'is-done', 'is-epilogue');
    });
  }

  function resetCodeScroll() {
    if (dom.codeBody) {
      dom.codeBody.scrollTop = 0;
    }
  }

  function focusCodeLine(fnName) {
    var body = dom.codeBody;
    var line = dom.fnLines[fnName];
    if (!body || !line || !dom.codePanel) {
      return;
    }
    if (dom.codePanel.classList.contains('is-collapsed')) {
      return;
    }
    var maxScroll = Math.max(0, body.scrollHeight - body.clientHeight);
    var targetTop = line.offsetTop - (body.clientHeight - line.offsetHeight) / 2;
    targetTop = Math.max(0, Math.min(targetTop, maxScroll));
    if (prefersReducedMotion()) {
      body.scrollTop = targetTop;
    } else if (typeof body.scrollTo === 'function') {
      body.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      body.scrollTop = targetTop;
    }
  }

  function highlightStage(stageName) {
    var normalized = String(stageName || '').trim();
    var targetFn = STAGE_TO_FN[normalized];
    if (!targetFn) {
      return false;
    }

    resetCodeHighlight();
    setMood(STAGE_TO_MOOD[normalized] || 'sakura');

    var stageIndex = STAGE_ORDER.indexOf(normalized);
    if (stageIndex >= 0) {
      for (var i = 0; i < stageIndex; i += 1) {
        var prevFn = STAGE_TO_FN[STAGE_ORDER[i]];
        if (dom.fnLines[prevFn]) {
          dom.fnLines[prevFn].classList.add('is-done');
        }
      }
      if (dom.fnLines[targetFn]) {
        dom.fnLines[targetFn].classList.add('is-active');
      }
    } else {
      // pulse / pulseHeart 尾声：前 8 个函数均已走过，点亮 pulseHeart
      STAGE_ORDER.forEach(function (name) {
        var fn = STAGE_TO_FN[name];
        if (dom.fnLines[fn]) {
          dom.fnLines[fn].classList.add('is-done');
        }
      });
      if (dom.fnLines.pulseHeart) {
        dom.fnLines.pulseHeart.classList.add('is-epilogue');
      }
    }

    setStagePill(
      normalized === 'pulse' || normalized === 'pulseHeart' ? 'pulseHeart' : normalized,
      false
    );
    focusCodeLine(targetFn);
    return true;
  }

  function markEpilogueLine() {
    resetCodeHighlight();
    STAGE_ORDER.forEach(function (name) {
      var fn = STAGE_TO_FN[name];
      if (dom.fnLines[fn]) {
        dom.fnLines[fn].classList.add('is-done');
      }
    });
    if (dom.fnLines.pulseHeart) {
      dom.fnLines.pulseHeart.classList.add('is-epilogue');
    }
    setStagePill('pulseHeart', false);
    focusCodeLine('pulseHeart');
  }

  function prepareWishCharacters() {
    state.wishChars = [];

    dom.wishLines.forEach(function (line, lineIndex) {
      if (!line) {
        return;
      }
      var text = (line.getAttribute('data-text') || line.textContent || '').trim();
      if (!text) {
        return;
      }
      var stanza = parseInt(line.getAttribute('data-stanza') || '0', 10) || 0;
      line.textContent = '';
      for (var i = 0; i < text.length; i += 1) {
        var span = document.createElement('span');
        span.className = 'wish-char';
        span.textContent = text.charAt(i);
        span.setAttribute('aria-hidden', 'true');
        line.appendChild(span);
        state.wishChars.push({ el: span, line: lineIndex, stanza: stanza });
      }
    });
  }

  function hideWishes() {
    state.wishRevealStarted = false;
    if (dom.wishTitleStage) {
      dom.wishTitleStage.classList.add('is-instant');
    }
    if (dom.wishOverlay) {
      dom.wishOverlay.classList.add('is-instant');
      dom.wishOverlay.classList.remove('has-scrim');
    }
    cancelTitleSweep();
    for (var i = 0; i < state.wishChars.length; i += 1) {
      state.wishChars[i].el.classList.remove('is-visible', 'is-leading');
    }
    // 强制同步样式刷新，确保重播瞬间清空且不产生淡出残影
    var flushEl = dom.wishOverlay || dom.wishTitleStage;
    if (flushEl) {
      void flushEl.offsetWidth;
      if (dom.wishTitleStage) {
        dom.wishTitleStage.classList.remove('is-instant');
      }
      if (dom.wishOverlay) {
        dom.wishOverlay.classList.remove('is-instant');
      }
    }
  }

  function cubicBezier(x1, y1, x2, y2) {
    function sampleX(t) {
      var mt = 1 - t;
      return 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t;
    }
    function sampleY(t) {
      var mt = 1 - t;
      return 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t;
    }
    return function (x) {
      if (x <= 0) {
        return 0;
      }
      if (x >= 1) {
        return 1;
      }
      var lo = 0;
      var hi = 1;
      var t = x;
      for (var i = 0; i < 18; i += 1) {
        t = (lo + hi) / 2;
        var sx = sampleX(t);
        if (sx < x) {
          lo = t;
        } else {
          hi = t;
        }
      }
      return sampleY(t);
    };
  }

  var titleEase = cubicBezier(0.22, 1, 0.36, 1);

  function cancelTitleSweep() {
    if (state.titleRaf) {
      window.cancelAnimationFrame(state.titleRaf);
      state.titleRaf = 0;
    }
    if (dom.wishTitleStage) {
      dom.wishTitleStage.classList.remove('is-writing', 'is-written', 'is-sparking', 'is-spark-burst');
      dom.wishTitleStage.style.removeProperty('--wipe');
      dom.wishTitleStage.style.removeProperty('--spark-x');
    }
  }

  function finishTitleSweep() {
    if (!dom.wishTitleStage) {
      return;
    }
    dom.wishTitleStage.style.setProperty('--wipe', '115%');
    dom.wishTitleStage.classList.remove('is-sparking', 'is-writing');
    dom.wishTitleStage.classList.add('is-written', 'is-spark-burst');
  }

  function startTitleSweep(reduced) {
    cancelTitleSweep();
    state.wishRevealStarted = true;
    if (dom.wishOverlay) {
      dom.wishOverlay.classList.add('has-scrim');
    }
    if (!dom.wishTitleStage) {
      return;
    }
    if (reduced) {
      dom.wishTitleStage.style.setProperty('--wipe', '115%');
      dom.wishTitleStage.classList.add('is-written');
      return;
    }
    dom.wishTitleStage.classList.add('is-writing', 'is-sparking');
    var start = null;
    function frame(now) {
      if (start === null) {
        start = now;
      }
      var elapsed = now - start;
      var t = Math.max(0, Math.min(1, elapsed / TITLE_WRITE_DURATION_MS));
      var p = titleEase(t);
      var wipe = -12 + p * 124;
      var sparkX = 5 + p * 90;
      dom.wishTitleStage.style.setProperty('--wipe', wipe.toFixed(2) + '%');
      dom.wishTitleStage.style.setProperty('--spark-x', sparkX.toFixed(2) + '%');
      if (elapsed < TITLE_WRITE_DURATION_MS) {
        state.titleRaf = window.requestAnimationFrame(frame);
      } else {
        state.titleRaf = 0;
        finishTitleSweep();
      }
    }
    state.titleRaf = window.requestAnimationFrame(frame);
  }

  function ensureTitleWritten() {
    if (!dom.wishTitleStage) {
      return;
    }
    if (
      dom.wishTitleStage.classList.contains('is-written') ||
      dom.wishTitleStage.classList.contains('is-writing')
    ) {
      return;
    }
    cancelTitleSweep();
    dom.wishTitleStage.style.setProperty('--wipe', '115%');
    dom.wishTitleStage.classList.add('is-written');
  }

  function revealAllWishChars() {
    for (var i = 0; i < state.wishChars.length; i += 1) {
      state.wishChars[i].el.classList.remove('is-leading');
      state.wishChars[i].el.classList.add('is-visible');
    }
  }

  function hasAnyWishCharVisible() {
    for (var i = 0; i < state.wishChars.length; i += 1) {
      if (state.wishChars[i].el.classList.contains('is-visible')) {
        return true;
      }
    }
    return false;
  }

  function scheduleWishChars(startDelay) {
    var reduced = prefersReducedMotion();
    var elapsed = startDelay;
    var prevLine = -1;
    var prevStanza = -1;

    for (var i = 0; i < state.wishChars.length; i += 1) {
      var entry = state.wishChars[i];
      if (entry.el.classList.contains('is-visible')) {
        prevLine = entry.line;
        prevStanza = entry.stanza;
        continue;
      }
      if (prevLine !== -1 && entry.line !== prevLine) {
        if (reduced) {
          elapsed += 120;
        } else {
          elapsed += entry.stanza !== prevStanza ? STANZA_PAUSE_MS : LINE_PAUSE_MS;
        }
      }
      addTimer(
        (function (el, animate) {
          return function () {
            if (animate) {
              el.classList.add('is-leading');
              addTimer(function () {
                el.classList.remove('is-leading');
              }, CHAR_LEAD_MS);
            }
            el.classList.add('is-visible');
          };
        })(entry.el, !reduced),
        elapsed
      );
      var step = reduced ? 24 : CHAR_BASE_DELAY_MS + (i % 4) * CHAR_RAMP_STEP_MS;
      elapsed += step;
      prevLine = entry.line;
      prevStanza = entry.stanza;
    }

    var epilogueDelay = Math.max(120, elapsed + (reduced ? 140 : EPILOGUE_HOLD_MS));
    addTimer(function () {
      if (state.epilogueReached) {
        return;
      }
      activateEpiloguePulse();
    }, epilogueDelay);
  }

  function activateEpiloguePulse() {
    state.epilogueReached = true;
    if (dom.wishOverlay) {
      dom.wishOverlay.classList.add('has-scrim');
    }
    ensureTitleWritten();
    revealAllWishChars();
    markEpilogueLine();
    setClimaxRecede('wish');
    setControlState('resting');
  }

  function resetVisualsForReplay() {
    stopOpeningHold();
    clearTimers();
    clearAwakeTimer();
    state.currentStage = null;
    state.epilogueReached = false;
    resetCodeHighlight();
    resetCodeScroll();
    hideWishes();
    setMood('sakura');
    setClimaxRecede('none');
    setStagePill('playing', false);
    setControlState('playing');
  }

  function handleStage(stageName) {
    var normalized = String(stageName || '').trim();
    if (!normalized) {
      return;
    }

    state.currentStage = normalized;
    highlightStage(normalized);

    var stageIndex = STAGE_ORDER.indexOf(normalized);
    if (stageIndex >= 0 && stageIndex < STAGE_ORDER.indexOf('heart')) {
      clearTimers();
      state.epilogueReached = false;
      hideWishes();
      setClimaxRecede('none');
      setControlState('playing');
      if (normalized === 'gift') {
        beginOpeningHold();
      } else {
        stopOpeningHold();
      }
      return;
    }

    if (normalized === 'heart') {
      stopOpeningHold();
      clearTimers();
      state.epilogueReached = false;
      hideWishes();
      setClimaxRecede('heart');
      setControlState('playing');
      var reducedHeart = prefersReducedMotion();
      // heart 后 520ms 树底星芒起笔扫写 Merry Christmas，1780ms 接四行短诗逐字点亮
      // 时序对齐 tree.js 桌面端镜头左移（heart 后 0.1s–1.85s 到位）
      addTimer(function () {
        startTitleSweep(reducedHeart);
      }, reducedHeart ? 80 : TITLE_WRITE_DELAY_MS);
      scheduleWishChars(reducedHeart ? 220 : TITLE_CHARS_START_MS);
      return;
    }

    if (normalized === 'wish') {
      stopOpeningHold();
      sleepCodePanel();
      setClimaxRecede('wish');
      setControlState('playing');
      var reducedWish = prefersReducedMotion();
      if (state.wishRevealStarted) {
        // heart 阶段已起笔并开始逐字写诗，无缝跨入 wish，绝不打断节奏
        return;
      }
      clearTimers();
      state.epilogueReached = false;
      startTitleSweep(reducedWish);
      scheduleWishChars(reducedWish ? 60 : 280);
      return;
    }

    if (normalized === 'pulse' || normalized === 'pulseHeart') {
      clearTimers();
      sleepCodePanel();
      activateEpiloguePulse();
    }
  }

  function ensureEngineReady() {
    var engine = getEngine();
    if (!engine || !dom.canvas) {
      return false;
    }

    if (state.engineRef !== engine) {
      state.engineRef = engine;
      state.initialized = false;
      state.stageBound = false;
    }

    if (!state.initialized) {
      if (typeof engine.init === 'function') {
        try {
          var initResult = engine.init(dom.canvas);
          state.initialized = true;
          if (initResult && typeof initResult.then === 'function') {
            state.initPending = true;
            initResult.then(function () {
              state.initPending = false;
            }, function () {
              state.initPending = false;
              state.initialized = false;
              state.hasPlayedOnce = false;
              setStagePill('waiting', true);
              setButtonLabel('播放');
              setControlState('resting');
              setHint('粒子引擎加载失败，请检查网络后重试');
            });
          } else {
            state.initPending = false;
          }
        } catch (_err) {
          return false;
        }
      } else {
        return false;
      }
    }

    if (!state.stageBound && typeof engine.onStage === 'function') {
      try {
        engine.onStage(handleStage);
        state.stageBound = true;
      } catch (_err) {
        return false;
      }
    }

    return state.initialized;
  }

  function triggerPlay(isUserAction) {
    var engine = getEngine();
    var ready = ensureEngineReady();

    if (!ready || !engine || typeof engine.play !== 'function') {
      setStagePill('waiting', true);
      setButtonLabel('播放');
      setControlState('resting');
      setHint(
        isUserAction
          ? '粒子引擎尚未就绪，请稍后再试'
          : '等待粒子引擎就绪，可点击重试'
      );
      return false;
    }

    resetVisualsForReplay();
    setHint('');
    setControlState('playing');

    try {
      engine.play();
      state.hasPlayedOnce = true;
      setButtonLabel('重播');
      // 若占位 tree.js 未触发任何阶段回调，短暂等待后恢复按钮常亮便于用户点击
      addTimer(function () {
        if (!state.currentStage && !state.initPending) {
          setControlState('resting');
        }
      }, 1500);
      return true;
    } catch (_err) {
      setStagePill('waiting', true);
      setButtonLabel('播放');
      setControlState('resting');
      setHint('播放未就绪，请点击重试');
      return false;
    }
  }

  function spinButtonIcon() {
    if (!dom.replayBtn || prefersReducedMotion()) {
      return;
    }
    dom.replayBtn.classList.remove('is-spinning');
    void dom.replayBtn.offsetWidth;
    dom.replayBtn.classList.add('is-spinning');
  }

  function toggleCodePanel() {
    if (!dom.codePanel || !dom.codePanelToggle) {
      return;
    }
    var collapsed = dom.codePanel.classList.toggle('is-collapsed');
    dom.codePanelToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    if (!collapsed) {
      var fnName = STAGE_TO_FN[state.currentStage] || null;
      if (fnName) {
        addTimer(function () {
          focusCodeLine(fnName);
        }, 240);
      }
    }
  }

  // ---------- BGM 控制器 ----------
  var bgmState = {
    manualMuted: false,
    fadeRaf: 0,
    unlockBound: false,
    wasPlayingBeforeHidden: false,
    loadStarted: false,
  };

  function readPersistedBgmMuted() {
    try {
      return window.localStorage.getItem(BGM_MUTED_KEY) === '1';
    } catch (_err) {
      return false;
    }
  }

  function persistBgmMuted() {
    try {
      window.localStorage.setItem(BGM_MUTED_KEY, bgmState.manualMuted ? '1' : '0');
    } catch (_err) {
      // file:// 等环境 localStorage 可能抛错，静默降级为仅变量记忆
    }
  }

  function cancelBgmFade() {
    if (bgmState.fadeRaf) {
      window.cancelAnimationFrame(bgmState.fadeRaf);
      bgmState.fadeRaf = 0;
    }
  }

  function syncBgmButton() {
    if (!dom.bgmBtn) {
      return;
    }
    var playing = Boolean(dom.bgm && !dom.bgm.paused);
    dom.bgmBtn.classList.toggle('is-playing', playing);
    dom.bgmBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
    dom.bgmBtn.setAttribute('aria-label', playing ? '静音背景音乐' : '播放背景音乐');
  }

  function setBgmHint(on) {
    if (dom.bgmBtn) {
      dom.bgmBtn.classList.toggle('bgm-hint', Boolean(on));
    }
  }

  function fadeBgmIn() {
    if (!dom.bgm) {
      return;
    }
    cancelBgmFade();
    var start = null;
    function frame(now) {
      if (start === null) {
        start = now;
      }
      var t = Math.max(0, Math.min(1, (now - start) / BGM_FADE_MS));
      // ease-out：起音柔和、尾段平稳落到目标音量
      var eased = 1 - (1 - t) * (1 - t);
      try {
        dom.bgm.volume = BGM_TARGET_VOLUME * eased;
      } catch (_err) {
        // 个别环境 volume 只读，忽略即可
      }
      if (t < 1) {
        bgmState.fadeRaf = window.requestAnimationFrame(frame);
      } else {
        bgmState.fadeRaf = 0;
        try {
          dom.bgm.volume = BGM_TARGET_VOLUME;
        } catch (_err) {}
      }
    }
    bgmState.fadeRaf = window.requestAnimationFrame(frame);
  }

  function removeBgmUnlock() {
    if (bgmState.unlockBound) {
      document.removeEventListener('pointerdown', handleBgmUnlock);
      bgmState.unlockBound = false;
    }
  }

  function handleBgmUnlock(event) {
    // 点 BGM 按钮本身走 toggle 逻辑，不消费这次解锁
    if (dom.bgmBtn && event.target && dom.bgmBtn.contains(event.target)) {
      return;
    }
    removeBgmUnlock();
    if (bgmState.manualMuted) {
      return;
    }
    playBgmWithFade();
  }

  function bindBgmUnlock() {
    if (!bgmState.unlockBound) {
      document.addEventListener('pointerdown', handleBgmUnlock, { passive: true });
      bgmState.unlockBound = true;
    }
  }

  function onBgmPlayBlocked() {
    // autoplay 被拦截不报错：呼吸提示 + 等任意一次非按钮交互解锁
    if (!bgmState.manualMuted) {
      setBgmHint(true);
      bindBgmUnlock();
    }
    syncBgmButton();
  }

  function playBgmWithFade() {
    if (!dom.bgm || bgmState.manualMuted) {
      return;
    }
    cancelBgmFade();
    if (!bgmState.loadStarted) {
      // preload="none": only fetch/decode audio after a user gesture,
      // keeping startup memory for the WebGL scene on mobile Safari.
      bgmState.loadStarted = true;
      try { dom.bgm.load(); } catch (_err) {}
    }
    try {
      dom.bgm.volume = 0;
    } catch (_err) {}
    var result;
    try {
      result = dom.bgm.play();
    } catch (_err) {
      onBgmPlayBlocked();
      return;
    }
    function onPlaying() {
      if (bgmState.manualMuted) {
        // play() 待决期间用户已手动静音，立即停下
        dom.bgm.pause();
        syncBgmButton();
        return;
      }
      setBgmHint(false);
      removeBgmUnlock();
      fadeBgmIn();
      syncBgmButton();
    }
    if (result && typeof result.then === 'function') {
      result.then(onPlaying, onBgmPlayBlocked);
    } else {
      onPlaying();
    }
  }

  function pauseBgmByUser() {
    bgmState.manualMuted = true;
    persistBgmMuted();
    cancelBgmFade();
    setBgmHint(false);
    removeBgmUnlock();
    if (dom.bgm) {
      dom.bgm.pause();
    }
    syncBgmButton();
  }

  function toggleBgm() {
    if (!dom.bgm) {
      return;
    }
    if (!dom.bgm.paused) {
      pauseBgmByUser();
    } else {
      bgmState.manualMuted = false;
      persistBgmMuted();
      playBgmWithFade();
    }
  }

  function restartBgmForReplay() {
    if (!dom.bgm || bgmState.manualMuted) {
      return;
    }
    cancelBgmFade();
    try {
      dom.bgm.currentTime = 0;
    } catch (_err) {}
    playBgmWithFade();
  }

  function handleBgmVisibility() {
    if (!dom.bgm) {
      return;
    }
    if (document.hidden) {
      bgmState.wasPlayingBeforeHidden = !dom.bgm.paused;
      if (bgmState.wasPlayingBeforeHidden) {
        cancelBgmFade();
        dom.bgm.pause();
        syncBgmButton();
      }
    } else {
      var resume = bgmState.wasPlayingBeforeHidden && !bgmState.manualMuted;
      bgmState.wasPlayingBeforeHidden = false;
      if (resume) {
        playBgmWithFade();
      }
    }
  }

  function initBgm() {
    if (!dom.bgm) {
      return;
    }
    bgmState.manualMuted = readPersistedBgmMuted();
    if (dom.bgmBtn) {
      dom.bgmBtn.addEventListener('click', toggleBgm);
    }
    dom.bgm.addEventListener('play', syncBgmButton);
    dom.bgm.addEventListener('pause', syncBgmButton);
    document.addEventListener('visibilitychange', handleBgmVisibility);
    syncBgmButton();
    if (!bgmState.manualMuted) {
      // preload="none"：不提前加载/解码音频，呼吸提示 + 首次点击解锁播放
      setBgmHint(true);
      bindBgmUnlock();
    }
  }

  function collectDom() {
    dom.canvas = document.getElementById('scene');
    dom.codePanel = document.getElementById('code-panel');
    dom.codePanelToggle = document.getElementById('code-panel-toggle');
    dom.codeBody = document.getElementById('code-panel-body');
    dom.wishOverlay = document.getElementById('wish-overlay');
    dom.wishTitleStage = document.getElementById('wish-title-stage');
    dom.wishTitle = document.getElementById('wish-title');
    dom.wishTitleSpark = document.getElementById('wish-title-spark');
    dom.wishBlessing = document.getElementById('wish-blessing');
    dom.wishLines = Array.prototype.slice.call(
      document.querySelectorAll('#wish-blessing .wish-line')
    );
    dom.controls = document.getElementById('controls');
    dom.bgm = document.getElementById('bgm');
    dom.bgmBtn = document.getElementById('bgm-btn');
    dom.replayBtn = document.getElementById('replay-btn');
    dom.replayBtnLabel = document.getElementById('replay-btn-label');
    dom.stagePill = document.getElementById('stage-pill');
    dom.stagePillText = document.getElementById('stage-pill-text');
    dom.engineHint = document.getElementById('engine-hint');

    var codeLines = document.querySelectorAll('.code-line[data-fn]');
    for (var i = 0; i < codeLines.length; i += 1) {
      var fnName = codeLines[i].getAttribute('data-fn');
      if (fnName) {
        dom.fnLines[fnName] = codeLines[i];
      }
    }

    prepareWishCharacters();
  }

  function bindEvents() {
    if (dom.replayBtn) {
      dom.replayBtn.addEventListener('click', function () {
        triggerPlay(true);
        spinButtonIcon();
        restartBgmForReplay();
      });
    }
    if (dom.codePanelToggle) {
      dom.codePanelToggle.addEventListener('click', toggleCodePanel);
    }
    if (dom.codePanel) {
      dom.codePanel.addEventListener('pointerdown', wakeCodePanel);
    }
    document.addEventListener('pointerdown', function (event) {
      if (dom.codePanel && !dom.codePanel.contains(event.target)) {
        sleepCodePanel();
      }
    });
  }

  function boot() {
    collectDom();
    bindEvents();
    initBgm();
    triggerPlay(false);

    // 若首次执行时 tree.js 尚未挂出，页面 load 后再静默尝试一次
    window.addEventListener('load', function () {
      if (!state.hasPlayedOnce) {
        triggerPlay(false);
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
