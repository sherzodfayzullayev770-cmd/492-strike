/* 492 Strike — input, HUD, menus, game flow. Rendering lives in render.js. */
(function () {
  'use strict';

  var C = window.StrikeCore;
  var $ = function (id) { return document.getElementById(id); };

  if (!C || !window.StrikeAudio || !window.StrikeRender) {
    document.body.innerHTML = '<p style="color:#fff;padding:24px;font-family:sans-serif">492 Strike yuklanmadi: js fayllarini tekshiring.</p>';
    return;
  }

  // ---------------------------------------------------------------------------
  // DOM references
  // ---------------------------------------------------------------------------
  var canvas = $('scene');
  var hudEl = $('hud');
  var menuEl = $('menu');
  var buyEl = $('buy');
  var pauseEl = $('pause');
  var endEl = $('end');
  var endPanel = endEl.querySelector('.panel');
  var buyPanel = buyEl.querySelector('.panel');

  var scoreEl = $('scoreboard');
  var teamCtEl = $('team-ct');
  var teamTEl = $('team-t');
  var ctScoreEl = $('ct-score');
  var tScoreEl = $('t-score');
  var roundLabelEl = $('round-label');
  var roundTimerEl = $('round-timer');
  var moneyEl = $('money');
  var btnBuyEl = $('btn-buy');
  var btnSoundEl = $('btn-sound');
  var btnPauseEl = $('btn-pause');
  var killfeedEl = $('killfeed');
  var crosshairEl = $('crosshair');
  var hitmarkerEl = $('hitmarker');
  var aimLabelEl = $('aim-label');
  var aimNameEl = $('aim-name');
  var aimHpEl = $('aim-hp');
  var reloadIndEl = $('reload-indicator');
  var reloadFillEl = $('reload-fill');
  var hintEl = $('hint');
  var hpBoxEl = $('hp-box');
  var hpValueEl = $('hp-value');
  var hpBarEl = $('hp-bar');
  var ammoBoxEl = $('ammo-box');
  var weaponNameEl = $('weapon-name');
  var ammoMagEl = $('ammo-mag');
  var ammoReserveEl = $('ammo-reserve');
  var bannerEl = $('round-banner');
  var bannerTitleEl = $('banner-title');
  var bannerSubEl = $('banner-sub');

  var buyMoneyEl = $('buy-money');
  var buyTimerEl = $('buy-timer');
  var buyFillEl = $('buy-timer-fill');
  var buyBtns = Array.prototype.slice.call(document.querySelectorAll('[data-buy]'));
  var teamCards = Array.prototype.slice.call(document.querySelectorAll('.team-card'));

  var endTitleEl = $('end-title');
  var endScoreEl = $('end-score');
  var endRoundsEl = $('end-rounds');
  var endKillsEl = $('end-kills');
  var endDeathsEl = $('end-deaths');
  var endAccEl = $('end-acc');
  var endHeadshotsEl = $('end-headshots');
  var endMoneyEl = $('end-money');

  var joyZone = $('joystick-zone');
  var joyBase = $('joystick-base');
  var joyKnob = $('joystick-knob');
  var tFireEl = $('t-fire');
  var tReloadEl = $('t-reload');
  var tSwitchEl = $('t-switch');
  var tSwitchNameEl = $('t-switch-name');

  var audio = window.StrikeAudio.create();
  var renderer = window.StrikeRender.create({ canvas: canvas, radarCanvas: $('radar') });

  // ---------------------------------------------------------------------------
  // App state
  // ---------------------------------------------------------------------------
  var selectedTeam = 'CT';
  var state = C.createState({ team: selectedTeam });
  var active = false;
  var paused = false;
  var buyOpen = false;
  var endOpen = false;
  var isTouch = false;

  var effects = [];
  var hintTimer = 0;
  var hintSeq = 0;
  var bannerHideAt = 0;
  var hitmarkKillUntil = 0;
  var lastTs = 0;
  var pointerLocked = false;
  var ignoreUnlockUntil = 0;
  var pausedAt = 0;

  var mouseFire = false;
  var touchFire = false;
  var spaceFire = false;
  var firePressed = false;
  var keys = new Set();
  var joy = { pointerId: null, active: false, forward: 0, strafe: 0, centerX: 0, centerY: 0 };
  var look = { pointerId: null, lastX: 0, lastY: 0, touch: false };

  var JOY_RADIUS = 46;
  var MOVE_KEYS = { KeyW: 1, KeyA: 1, KeyS: 1, KeyD: 1, ArrowUp: 1, ArrowDown: 1, ArrowLeft: 1, ArrowRight: 1 };

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  function setText(el, v) {
    if (el && el.__txt !== v) {
      el.__txt = v;
      el.textContent = v;
    }
  }

  function fmtTime(sec) {
    sec = Math.max(0, Math.ceil(sec));
    var m = Math.floor(sec / 60);
    var s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s;
  }

  function enableTouchUI() {
    isTouch = true;
    document.documentElement.classList.add('is-touch');
    document.body.classList.add('is-touch');
  }

  function blurFocus() {
    try {
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    } catch (e) {}
  }

  // ---------------------------------------------------------------------------
  // HUD helpers: toast, banner, kill feed, effects
  // ---------------------------------------------------------------------------
  function clearToast() {
    hintSeq++;
    clearTimeout(hintTimer);
    hintEl.classList.add('hidden');
  }

  function showToast(text, ms, warn) {
    var seq = ++hintSeq;
    hintEl.textContent = text;
    hintEl.classList.remove('hidden');
    hintEl.classList.toggle('warn', !!warn);
    clearTimeout(hintTimer);
    hintTimer = setTimeout(function () {
      if (seq === hintSeq) hintEl.classList.add('hidden');
    }, ms == null ? 1700 : ms);
  }

  function hideBanner() {
    bannerEl.classList.add('hidden');
    bannerHideAt = 0;
  }

  function showBanner(title, sub, cls, autoHideMs) {
    bannerEl.className = 'round-banner' + (cls ? ' ' + cls : '');
    setText(bannerTitleEl, title);
    setText(bannerSubEl, sub || '');
    bannerEl.classList.remove('hidden');
    bannerHideAt = autoHideMs ? performance.now() + autoHideMs : 0;
  }

  function clearKillfeed() {
    killfeedEl.innerHTML = '';
  }

  function addKillfeed(killer, victim, reward, cls, headshot) {
    var item = document.createElement('div');
    item.className = 'kf-item' + (cls ? ' ' + cls : '');
    var a = document.createElement('span');
    a.textContent = killer;
    var arrow = document.createElement('span');
    arrow.className = 'kf-arrow';
    arrow.textContent = '\u25B8';
    var b = document.createElement('span');
    b.textContent = victim;
    item.appendChild(a);
    item.appendChild(arrow);
    item.appendChild(b);
    if (headshot) {
      var h = document.createElement('span');
      h.className = 'kf-head';
      h.textContent = 'BOSH!';
      item.appendChild(h);
    }
    if (reward) {
      var r = document.createElement('span');
      r.className = 'kf-reward';
      r.textContent = reward;
      item.appendChild(r);
    }
    killfeedEl.appendChild(item);
    while (killfeedEl.children.length > 4) killfeedEl.removeChild(killfeedEl.firstChild);
    setTimeout(function () {
      item.classList.add('out');
      setTimeout(function () {
        if (item.parentNode) item.parentNode.removeChild(item);
      }, 450);
    }, 3300);
  }

  function addEffect(kind, x, y, z, ttl) {
    effects.push({ kind: kind, x: x, y: y, z: z, ttl: ttl, maxTtl: ttl, seed: Math.random() * 6.283 });
    if (effects.length > 40) effects.shift();
  }

  function updateEffects(dt) {
    for (var i = effects.length - 1; i >= 0; i--) {
      effects[i].ttl -= dt;
      if (effects[i].ttl <= 0) effects.splice(i, 1);
    }
  }

  // ---------------------------------------------------------------------------
  // HUD update (called each simulated frame)
  // ---------------------------------------------------------------------------
  function updateHud(now) {
    var p = state.player;
    var wpn = C.WEAPONS[p.current];
    var owned = !!p.weapons[p.current];

    setText(ctScoreEl, String(state.scores.CT));
    setText(tScoreEl, String(state.scores.T));
    teamCtEl.classList.toggle('active', state.team === 'CT');
    teamCtEl.classList.toggle('inactive', state.team !== 'CT');
    teamTEl.classList.toggle('active', state.team === 'T');
    teamTEl.classList.toggle('inactive', state.team !== 'T');

    var label, timer, urgent = false;
    if (state.phase === 'buy') {
      label = 'XARID VAQTI';
      timer = fmtTime(state.phaseTimer);
      urgent = state.phaseTimer <= 2.5;
    } else if (state.phase === 'live') {
      label = 'ROUND ' + state.round;
      timer = fmtTime(state.roundTimer);
      urgent = state.roundTimer <= 10;
    } else if (state.phase === 'roundEnd') {
      label = state.matchOver ? "O'YIN TUGADI" : 'KEYINGI RAUND';
      timer = fmtTime(state.phaseTimer);
    } else {
      label = "O'YIN TUGADI";
      timer = '0:00';
    }
    setText(roundLabelEl, label);
    setText(roundTimerEl, timer);
    scoreEl.classList.toggle('urgent', urgent);

    setText(moneyEl, '$' + p.money);
    moneyEl.classList.toggle('negative', p.money < 0);

    setText(hpValueEl, String(Math.max(0, Math.round(p.hp))));
    hpBarEl.style.width = clamp((p.hp / p.maxHp) * 100, 0, 100) + '%';
    hpBoxEl.classList.toggle('low', p.hp <= 30);

    if (owned && wpn) {
      var ammo = p.ammo[p.current];
      setText(weaponNameEl, wpn.short);
      setText(ammoMagEl, String(ammo.mag));
      setText(ammoReserveEl, String(ammo.reserve));
      ammoBoxEl.classList.toggle('empty', ammo.mag === 0);
    } else {
      setText(weaponNameEl, "QUROL YO'Q");
      setText(ammoMagEl, '--');
      setText(ammoReserveEl, '--');
      ammoBoxEl.classList.add('empty');
    }

    // Aim label + crosshair colour
    var aiming = state.phase === 'live' && p.alive && p.reloadTimer <= 0;
    var aim = aiming ? C.getAimTarget(state) : null;
    if (aim) {
      crosshairEl.classList.add('enemy');
      setText(aimNameEl, aim.name);
      setText(aimHpEl, Math.max(0, Math.ceil(aim.hp)) + ' HP');
      aimLabelEl.classList.remove('hidden');
    } else {
      crosshairEl.classList.remove('enemy');
      aimLabelEl.classList.add('hidden');
    }

    var gap = 4 + (owned && wpn ? wpn.spread * 280 : 5) + p.recoil * 11 + (p.moving ? 1.5 : 0);
    crosshairEl.style.setProperty('--gap', gap.toFixed(1) + 'px');
    var faded = !owned || p.reloadTimer > 0 || !p.alive || state.phase !== 'live';
    crosshairEl.classList.toggle('faded', faded);

    hitmarkerEl.classList.toggle('show', p.hitMarker > 0);
    hitmarkerEl.classList.toggle('kill', now < hitmarkKillUntil);

    if (p.reloadTimer > 0 && p.reloadTotal > 0) {
      reloadIndEl.classList.remove('hidden');
      reloadFillEl.style.width = clamp((1 - p.reloadTimer / p.reloadTotal) * 100, 0, 100) + '%';
      hudEl.classList.add('reloading');
    } else {
      reloadIndEl.classList.add('hidden');
      hudEl.classList.remove('reloading');
    }

    btnBuyEl.classList.toggle('hidden', state.phase !== 'buy');

    setText(tSwitchNameEl, owned && wpn ? wpn.short : "YO'Q");

    if (buyOpen) updateBuyUI();
  }

  function updateBuyUI() {
    var p = state.player;
    setText(buyMoneyEl, '$' + p.money);
    var remain = Math.max(0, state.phaseTimer);
    setText(buyTimerEl, Math.ceil(remain) + 's');
    buyFillEl.style.width = clamp((remain / C.BUY_TIME) * 100, 0, 100) + '%';

    for (var i = 0; i < buyBtns.length; i++) {
      var btn = buyBtns[i];
      var id = btn.getAttribute('data-buy');
      var w = C.WEAPONS[id];
      if (!w) continue;
      var owned = !!p.weapons[id];
      var afford = p.money >= w.price;
      btn.disabled = owned || !afford;
      btn.classList.toggle('primary', !owned && afford);
      btn.classList.toggle('ghost', owned || !afford);
      var label = owned ? 'Olingan \u2713' : afford ? 'Sotib olish \u00B7 $' + w.price : 'Pul yetarli emas \u00B7 $' + w.price;
      setText(btn, label);
      var card = btn.closest('.weapon-card');
      if (card) {
        card.classList.toggle('owned', owned);
        card.classList.toggle('affordable', !owned && afford);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Pointer lock helpers
  // ---------------------------------------------------------------------------
  function releaseLockForModal() {
    ignoreUnlockUntil = performance.now() + 900;
    if (document.pointerLockElement === canvas && document.exitPointerLock) {
      try { document.exitPointerLock(); } catch (e) {}
    }
  }

  function requestLock() {
    if (isTouch || !active || paused || buyOpen || endOpen) return;
    if (state.phase === 'menu' || state.phase === 'matchEnd') return;
    if (document.pointerLockElement === canvas) return;
    if (canvas.requestPointerLock) {
      try {
        var pr = canvas.requestPointerLock();
        if (pr && pr.catch) pr.catch(function () {});
      } catch (e) {}
    }
  }

  function onPointerLockChange() {
    pointerLocked = document.pointerLockElement === canvas;
    if (pointerLocked) {
      ignoreUnlockUntil = 0;
      return;
    }
    if (isTouch || !active || paused || buyOpen || endOpen) return;
    if (performance.now() < ignoreUnlockUntil) return;
    if (state.phase === 'menu' || state.phase === 'matchEnd') return;
    pauseGame();
  }

  // ---------------------------------------------------------------------------
  // Buy menu
  // ---------------------------------------------------------------------------
  function hasAnyWeapon() {
    var w = state.player.weapons;
    return !!(w.deagle || w.ak);
  }

  function openBuy() {
    if (!active || paused || state.phase !== 'buy') return;
    if (buyOpen) return;
    buyOpen = true;
    buyEl.classList.remove('hidden');
    hudEl.classList.add('no-touch');
    releaseLockForModal();
    blurFocus();
    updateBuyUI();
  }

  function closeBuy(silent) {
    if (!buyOpen) return;
    buyOpen = false;
    buyEl.classList.add('hidden');
    if (active && !paused && !endOpen) hudEl.classList.remove('no-touch');
    blurFocus();
    if (!silent && state.phase === 'buy' && !hasAnyWeapon()) {
      showToast("Qurolingiz yo'q. Xarid qilish uchun B yoki XARID tugmasini bosing.", 1900, true);
    }
  }

  function closeBuyByUser() {
    closeBuy(false);
    requestLock();
  }

  function handleBuyClick(id) {
    if (!active || paused || state.phase !== 'buy') return;
    var res = C.buyWeapon(state, id);
    if (!res.ok) showToast(res.reason || 'Xarid amalga oshmadi', 1500, true);
    updateBuyUI();
    blurFocus();
  }

  // ---------------------------------------------------------------------------
  // Pause / menu / start
  // ---------------------------------------------------------------------------
  function pauseGame() {
    if (!active || paused || endOpen) return;
    if (state.phase === 'menu' || state.phase === 'matchEnd') return;
    paused = true;
    pausedAt = performance.now();
    resetInputState();
    releaseLockForModal();
    pauseEl.classList.remove('hidden');
    hudEl.classList.add('no-touch');
    audio.setPaused(true);
    blurFocus();
  }

  function resumeGame() {
    if (!paused) return;
    paused = false;
    pauseEl.classList.add('hidden');
    hudEl.classList.toggle('no-touch', buyOpen || endOpen);
    audio.setPaused(false);
    audio.ensure();
    resetInputState();
    blurFocus();
    if (!buyOpen) requestLock();
  }

  function showMenu() {
    active = false;
    paused = false;
    buyOpen = false;
    endOpen = false;
    releaseLockForModal();
    audio.setPaused(false);
    buyEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    endEl.classList.add('hidden');
    menuEl.classList.remove('hidden');
    hudEl.classList.add('hidden');
    hudEl.classList.add('no-touch');
    hudEl.classList.remove('reloading');
    effects = [];
    bannerHideAt = 0;
    clearKillfeed();
    clearToast();
    hideBanner();
    resetInputState();
    state = C.createState({ team: selectedTeam });
    blurFocus();
  }

  function startGame() {
    audio.ensure();
    audio.setPaused(false);
    active = true;
    paused = false;
    buyOpen = false;
    endOpen = false;
    menuEl.classList.add('hidden');
    buyEl.classList.add('hidden');
    pauseEl.classList.add('hidden');
    endEl.classList.add('hidden');
    hudEl.classList.remove('hidden');
    hudEl.classList.remove('no-touch');
    hudEl.classList.remove('reloading');
    effects = [];
    bannerHideAt = 0;
    hitmarkKillUntil = 0;
    clearKillfeed();
    clearToast();
    hideBanner();
    resetInputState();
    state = C.createState({ team: selectedTeam });
    C.startMatch(state);
    processEvents(C.drainEvents(state));
    blurFocus();
    lastTs = performance.now();
  }

  // ---------------------------------------------------------------------------
  // End-of-match overlay
  // ---------------------------------------------------------------------------
  function showEndOverlay(ev) {
    endOpen = true;
    paused = false;
    resetInputState();
    releaseLockForModal();
    closeBuy(true);
    hudEl.classList.add('no-touch');
    clearToast();
    hideBanner();
    audio.setPaused(false);

    var won = !!ev.playerWon;
    endPanel.classList.toggle('win', won);
    endPanel.classList.toggle('lose', !won);
    setText(endTitleEl, won ? "Siz g'olib bo'ldingiz!" : "Mag'lub bo'ldingiz!");
    setText($('end-eyebrow'), "O'YIN TUGADI \u00B7 ROUND " + state.round);
    var sc = state.scores;
    setText(endScoreEl, 'CT ' + sc.CT + ' : ' + sc.T + ' T');
    var st = state.stats;
    var acc = st.shots > 0 ? Math.round((st.hits / st.shots) * 100) : 0;
    setText(endRoundsEl, String(st.roundsPlayed));
    setText(endKillsEl, String(st.kills));
    setText(endDeathsEl, String(st.deaths));
    setText(endAccEl, acc + '%');
    setText(endHeadshotsEl, String(st.headshots));
    setText(endMoneyEl, '$' + state.player.money);
    endEl.classList.remove('hidden');
    blurFocus();
  }

  // ---------------------------------------------------------------------------
  // Core events -> audio, HUD, overlays
  // ---------------------------------------------------------------------------
  var lastEmptyToast = 0;

  function processEvents(events) {
    if (!events || !events.length) return;
    var now = performance.now();
    var p = state.player;
    for (var i = 0; i < events.length; i++) {
      var ev = events[i];
      switch (ev.type) {
        case 'roundStart':
          closeBuy(true);
          effects = [];
          showBanner('ROUND ' + ev.round, 'Xarid qiling yoki tayyorlaning \u00B7 B \u2014 xarid', '', 0);
          openBuy();
          break;

        case 'live':
          closeBuy(true);
          showBanner('JANG!', "Botlarni yo'q qiling!", 'live-now', 950);
          audio.roundStart();
          break;

        case 'roundEnd':
          closeBuy(true);
          mouseFire = false;
          touchFire = false;
          spaceFire = false;
          firePressed = false;
          tFireEl.classList.remove('pressed');
          showBanner(
            ev.playerWon ? "Siz g'olib bo'ldingiz!" : "Mag'lub bo'ldingiz!",
            'Hisob: CT ' + ev.score.CT + ' : ' + ev.score.T + ' T' + (ev.matchOver ? " \u00B7 O'yin tugadi" : ' \u00B7 Keyingi raund tayyorlanmoqda...'),
            ev.playerWon ? 'win' : 'lose',
            0
          );
          if (!ev.matchOver) {
            if (ev.playerWon) audio.roundWin();
            else audio.roundLose();
          }
          break;

        case 'matchEnd':
          showEndOverlay(ev);
          audio.matchEnd(!!ev.playerWon);
          break;

        case 'shot':
          audio.shoot(ev.weapon, false, 1);
          break;

        case 'botShot':
          var vol = clamp(0.78 - (ev.dist || 5) * 0.05, 0.12, 0.7);
          audio.shoot(ev.weapon || 'ak', true, vol);
          break;

        case 'hit':
          audio.hit(!!ev.headshot);
          if (ev.hp <= 0) hitmarkKillUntil = now + 260;
          addEffect('blood', ev.x, ev.y, 0.6, 0.26);
          break;

        case 'kill':
          audio.kill();
          addKillfeed('Siz', ev.name, '+$' + ev.reward, 'mine', !!ev.headshot);
          break;

        case 'impact':
          (function () {
            var d = Math.max(0.1, Math.hypot(ev.x - p.x, ev.y - p.y));
            var z = C.EYE_Z + C.effectiveTanPitch(p) * d;
            addEffect('spark', ev.x, ev.y, z, 0.26);
          })();
          break;

        case 'empty':
          audio.empty();
          (function () {
            var a = p.ammo[p.current];
            if (a && a.mag === 0 && a.reserve === 0 && now - lastEmptyToast > 1500) {
              lastEmptyToast = now;
              showToast("O'qlar tugadi! Keyingi raundda xarid qiling.", 1800, true);
            }
          })();
          break;

        case 'reloadStart':
          audio.reloadStart();
          break;

        case 'reloadEnd':
          audio.reloadEnd();
          break;

        case 'buy':
          audio.buy();
          break;

        case 'select':
          audio.select();
          break;

        case 'noWeapon':
          showToast(ev.message || "Qurolingiz yo'q. Xarid menyusidan qurol oling.", 1600, true);
          audio.empty();
          break;

        case 'playerHit':
          audio.hurt();
          break;

        case 'playerDeath':
          audio.playerDeath();
          addKillfeed(ev.by || 'Bot', 'Siz', '', 'bad', false);
          break;

        default:
          break;
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Input state helpers
  // ---------------------------------------------------------------------------
  function resetJoystick() {
    joy.pointerId = null;
    joy.active = false;
    joy.forward = 0;
    joy.strafe = 0;
    joyZone.classList.remove('active');
    joyBase.style.left = '';
    joyBase.style.top = '';
    joyKnob.style.transform = 'translate(0px,0px)';
  }

  function resetInputState() {
    keys.clear();
    mouseFire = false;
    touchFire = false;
    spaceFire = false;
    firePressed = false;
    look.pointerId = null;
    resetJoystick();
    tFireEl.classList.remove('pressed');
  }

  function buildInput() {
    var f = 0, s = 0, turn = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
    if (keys.has('KeyD')) s += 1;
    if (keys.has('KeyA')) s -= 1;
    if (keys.has('ArrowRight')) turn += 1;
    if (keys.has('ArrowLeft')) turn -= 1;
    f += joy.forward;
    s += joy.strafe;
    return {
      forward: clamp(f, -1, 1),
      strafe: clamp(s, -1, 1),
      turn: turn,
      fireHeld: mouseFire || touchFire || spaceFire,
      firePressed: firePressed
    };
  }

  function applyLook(dx, dy, touch) {
    if (!active || paused || buyOpen || endOpen) return;
    if (state.phase === 'menu' || state.phase === 'matchEnd') return;
    var p = state.player;
    dx = clamp(dx, -160, 160);
    dy = clamp(dy, -160, 160);
    p.angle = C.normalizeAngle(p.angle + dx * (touch ? 0.0052 : 0.0024));
    p.pitch = clamp(p.pitch - dy * (touch ? 0.0036 : 0.0019), -0.26, 0.26);
  }

  // ---------------------------------------------------------------------------
  // Virtual joystick (left side of the screen)
  // ---------------------------------------------------------------------------
  function joyEnd(e) {
    if (e.pointerId !== joy.pointerId) return;
    joy.pointerId = null;
    joy.active = false;
    joy.forward = 0;
    joy.strafe = 0;
    joyZone.classList.remove('active');
    joyBase.style.left = '';
    joyBase.style.top = '';
    joyKnob.style.transform = 'translate(0px,0px)';
  }

  joyZone.addEventListener('pointerdown', function (e) {
    if (!active || paused || buyOpen || endOpen) return;
    if (joy.pointerId !== null) return;
    joy.pointerId = e.pointerId;
    joy.active = true;
    var rect = joyZone.getBoundingClientRect();
    var lx = clamp(e.clientX - rect.left, 12, rect.width - 12);
    var ly = clamp(e.clientY - rect.top, 12, rect.height - 12);
    joy.centerX = lx;
    joy.centerY = ly;
    joyBase.style.left = lx + 'px';
    joyBase.style.top = ly + 'px';
    joyKnob.style.transform = 'translate(0px,0px)';
    joyZone.classList.add('active');
    try { joyZone.setPointerCapture(e.pointerId); } catch (err) {}
    e.preventDefault();
    e.stopPropagation();
  });

  joyZone.addEventListener('pointermove', function (e) {
    if (e.pointerId !== joy.pointerId) return;
    var rect = joyZone.getBoundingClientRect();
    var dx = e.clientX - rect.left - joy.centerX;
    var dy = e.clientY - rect.top - joy.centerY;
    var len = Math.hypot(dx, dy);
    if (len > JOY_RADIUS) {
      dx = (dx / len) * JOY_RADIUS;
      dy = (dy / len) * JOY_RADIUS;
    }
    joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px,' + dy.toFixed(1) + 'px)';
    var nx = dx / JOY_RADIUS;
    var ny = dy / JOY_RADIUS;
    var dead = 0.16;
    joy.strafe = Math.abs(nx) < dead ? 0 : nx;
    joy.forward = Math.abs(ny) < dead ? 0 : -ny;
    e.preventDefault();
  });
  joyZone.addEventListener('pointerup', joyEnd);
  joyZone.addEventListener('pointercancel', joyEnd);
  joyZone.addEventListener('lostpointercapture', joyEnd);

  // ---------------------------------------------------------------------------
  // Looking around: touch drag on the right side, desktop mouse / pointer lock
  // ---------------------------------------------------------------------------
  function endPointer(e) {
    if (look.pointerId === e.pointerId) look.pointerId = null;
    if (e.pointerType === 'mouse' && (e.type === 'pointercancel' || e.button === 0 || pointerLocked)) {
      mouseFire = false;
    }
    if (joy.pointerId === e.pointerId) joyEnd(e);
  }
  window.addEventListener('pointerup', endPointer);
  window.addEventListener('pointercancel', endPointer);

  window.addEventListener('pointermove', function (e) {
    if (look.pointerId !== e.pointerId) return;
    if (pointerLocked) return; // pointer lock movement is handled by mousemove
    var dx = e.clientX - look.lastX;
    var dy = e.clientY - look.lastY;
    look.lastX = e.clientX;
    look.lastY = e.clientY;
    applyLook(dx, dy, look.touch);
  });

  document.addEventListener('mousemove', function (e) {
    if (!pointerLocked) return;
    applyLook(e.movementX || 0, e.movementY || 0, false);
  });

  canvas.addEventListener('pointerdown', function (e) {
    if (e.pointerType === 'touch') {
      if (!isTouch) enableTouchUI();
      if (!active || paused || buyOpen || endOpen) return;
      if (look.pointerId !== null) return;
      look.pointerId = e.pointerId;
      look.lastX = e.clientX;
      look.lastY = e.clientY;
      look.touch = true;
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
      e.preventDefault();
      return;
    }

    if (!active || paused || buyOpen || endOpen) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    audio.ensure();
    if (look.pointerId === null) {
      look.pointerId = e.pointerId;
      look.lastX = e.clientX;
      look.lastY = e.clientY;
      look.touch = e.pointerType !== 'mouse';
      try { canvas.setPointerCapture(e.pointerId); } catch (err) {}
    }
    if (e.pointerType === 'mouse') {
      mouseFire = true;
      firePressed = true;
      requestLock();
    }
    e.preventDefault();
  });

  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // ---------------------------------------------------------------------------
  // Touch action buttons
  // ---------------------------------------------------------------------------
  function canAct() {
    return active && !paused && !buyOpen && !endOpen;
  }

  tFireEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (!canAct()) return;
    audio.ensure();
    touchFire = true;
    firePressed = true;
    tFireEl.classList.add('pressed');
    try { tFireEl.setPointerCapture(e.pointerId); } catch (err) {}
  });
  function releaseFire(e) {
    if (e) e.preventDefault();
    touchFire = false;
    tFireEl.classList.remove('pressed');
  }
  tFireEl.addEventListener('pointerup', releaseFire);
  tFireEl.addEventListener('pointercancel', releaseFire);
  tFireEl.addEventListener('lostpointercapture', releaseFire);

  tReloadEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (!canAct()) return;
    audio.ensure();
    if (state.phase === 'live') {
      if (!C.startReload(state)) showToast("Hozir qayta o'qlash shart emas.", 1100, false);
    }
  });

  function cycleWeapon() {
    var p = state.player;
    var other = p.current === 'deagle' ? 'ak' : 'deagle';
    var res = C.selectWeapon(state, other);
    if (res.ok) audio.select();
  }

  tSwitchEl.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    e.stopPropagation();
    if (!canAct()) return;
    audio.ensure();
    cycleWeapon();
  });

  // ---------------------------------------------------------------------------
  // Keyboard
  // ---------------------------------------------------------------------------
  function onKeyDown(e) {
    if (e.code === 'Escape') {
      if (endOpen) return;
      if (buyOpen) {
        closeBuyByUser();
        e.preventDefault();
        return;
      }
      if (paused) {
        if (performance.now() - pausedAt < 350) return;
        resumeGame();
        e.preventDefault();
        return;
      }
      if (active) {
        pauseGame();
        e.preventDefault();
      }
      return;
    }

    if (!active || paused || endOpen) return;

    if (e.code === 'KeyB') {
      if (buyOpen) {
        closeBuyByUser();
        e.preventDefault();
        return;
      }
      if (state.phase === 'buy') {
        openBuy();
        e.preventDefault();
        return;
      }
      if (state.phase === 'live') {
        showToast('Xarid faqat raund boshida (xarid vaqti) mumkin.', 1500, true);
        e.preventDefault();
      }
      return;
    }

    if (buyOpen) return;
    if (state.phase !== 'live') return;

    if (e.code === 'Space') {
      if (!e.repeat) firePressed = true;
      spaceFire = true;
      e.preventDefault();
      return;
    }
    if (e.code === 'KeyR') {
      if (!e.repeat) C.startReload(state);
      e.preventDefault();
      return;
    }
    if (e.code === 'Digit1' || e.code === 'Numpad1') {
      if (!e.repeat) C.selectWeapon(state, 'deagle');
      e.preventDefault();
      return;
    }
    if (e.code === 'Digit2' || e.code === 'Numpad2') {
      if (!e.repeat) C.selectWeapon(state, 'ak');
      e.preventDefault();
      return;
    }
    if (MOVE_KEYS[e.code]) {
      keys.add(e.code);
      e.preventDefault();
    }
  }

  function onKeyUp(e) {
    if (MOVE_KEYS[e.code]) keys.delete(e.code);
    if (e.code === 'Space') spaceFire = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', function () { resetInputState(); });
  document.addEventListener('pointerlockchange', onPointerLockChange);
  document.addEventListener('pointerlockerror', function () { pointerLocked = false; });

  // ---------------------------------------------------------------------------
  // Menu / overlay button bindings
  // ---------------------------------------------------------------------------
  teamCards.forEach(function (card) {
    card.addEventListener('click', function () {
      selectedTeam = card.getAttribute('data-team') === 'T' ? 'T' : 'CT';
      teamCards.forEach(function (c) {
        var on = c === card;
        c.classList.toggle('selected', on);
        c.setAttribute('aria-pressed', on ? 'true' : 'false');
      });
      audio.ensure();
      audio.select();
      blurFocus();
    });
  });

  $('btn-start').addEventListener('click', function () {
    audio.ensure();
    startGame();
  });

  buyBtns.forEach(function (btn) {
    btn.addEventListener('click', function () {
      audio.ensure();
      handleBuyClick(btn.getAttribute('data-buy'));
    });
  });

  $('btn-buy-close').addEventListener('click', function () {
    audio.ensure();
    closeBuyByUser();
  });

  $('btn-resume').addEventListener('click', function () {
    resumeGame();
  });

  $('btn-restart').addEventListener('click', function () {
    audio.ensure();
    audio.setPaused(false);
    startGame();
  });

  $('btn-pause-menu').addEventListener('click', function () {
    audio.setPaused(false);
    showMenu();
  });

  $('btn-again').addEventListener('click', function () {
    audio.ensure();
    startGame();
  });

  $('btn-end-menu').addEventListener('click', function () {
    showMenu();
  });

  btnPauseEl.addEventListener('click', function () {
    pauseGame();
    blurFocus();
  });

  btnBuyEl.addEventListener('click', function () {
    audio.ensure();
    openBuy();
    blurFocus();
  });

  btnSoundEl.addEventListener('click', function () {
    audio.ensure();
    var m = audio.toggleMute();
    btnSoundEl.classList.toggle('muted', m);
    btnSoundEl.textContent = m ? '\u2715' : '\u266B';
    btnSoundEl.setAttribute('aria-label', m ? 'Ovozni yoqish' : "Ovozni o'chirish");
    btnSoundEl.title = m ? 'Ovoz o\'chirilgan \u2014 yoqish' : "Ovozni o'chirish";
    blurFocus();
  });

  window.addEventListener('resize', function () { renderer.resize(); });
  window.addEventListener('orientationchange', function () {
    setTimeout(function () { renderer.resize(); }, 260);
  });

  // ---------------------------------------------------------------------------
  // Main loop
  // ---------------------------------------------------------------------------
  function gameLoop(ts) {
    window.requestAnimationFrame(gameLoop);

    var dt = (ts - lastTs) / 1000;
    if (!(dt > 0) || dt > 0.25) dt = 0.016;
    dt = Math.min(dt, 0.05);
    lastTs = ts;
    var now = ts;

    if (!active) {
      // Idle preview behind the main menu: slow camera pan at the spawn point.
      state.player.angle = C.PLAYER_SPAWN.angle + Math.sin(now / 2600) * 0.32;
      state.player.pitch = Math.sin(now / 3900) * 0.03;
      state.player.recoil = 0;
    } else if (!paused) {
      C.update(state, dt, buildInput());
      firePressed = false;
      processEvents(C.drainEvents(state));
      if (active) {
        updateEffects(dt);
        updateHud(now);
        renderer.drawRadar(state, now);
      }
      if (bannerHideAt && now >= bannerHideAt && !buyOpen) hideBanner();
    } else {
      firePressed = false;
    }

    var aim = (active && state.phase === 'live' && state.player.alive) ? C.getAimTarget(state) : null;
    renderer.renderScene(state, { now: now / 1000, effects: effects, aimTarget: aim });
  }

  // ---------------------------------------------------------------------------
  // Init
  // ---------------------------------------------------------------------------
  (function init() {
    renderer.resize();

    var coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
    var noHover = !!(window.matchMedia && window.matchMedia('(hover: none)').matches);
    if (coarse || (noHover && (navigator.maxTouchPoints || 0) > 0)) enableTouchUI();

    // Start state for the menu backdrop.
    state = C.createState({ team: selectedTeam });

    // Small debug handle for automated checks (not used by gameplay code).
    window.__strikeDebug = {
      getState: function () { return state; },
      startGame: startGame,
      showMenu: showMenu
    };

    lastTs = performance.now();
    window.requestAnimationFrame(gameLoop);
  })();
})();
