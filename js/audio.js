/* 492 Strike — Web Audio synthesized sound effects (no external files). */
(function (root) {
  'use strict';

  function create() {
    var AudioCtx = window.AudioContext || window.webkitAudioContext;
    var ctx = null;
    var master = null;
    var noiseBuf = null;
    var muted = false;
    var ducked = false;

    function ensure() {
      if (!AudioCtx) return false;
      if (!ctx) {
        try {
          ctx = new AudioCtx();
          master = ctx.createGain();
          master.gain.value = 0.7;
          master.connect(ctx.destination);
          var len = Math.floor(ctx.sampleRate * 1.2);
          noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
          var data = noiseBuf.getChannelData(0);
          for (var i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        } catch (e) {
          ctx = null;
          return false;
        }
      }
      if (ctx.state === 'suspended') {
        try { ctx.resume(); } catch (e2) {}
      }
      return true;
    }

    function ok() {
      return !!ctx && !muted && !ducked;
    }

    function env(g, t0, peak, attack, decay) {
      var p = Math.max(0.0002, peak);
      g.gain.cancelScheduledValues(t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(p, t0 + Math.max(0.001, attack));
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + Math.max(0.005, attack + decay));
    }

    function noise(t0, dur, peak, type, f0, f1, q) {
      if (!ok()) return;
      var src = ctx.createBufferSource();
      src.buffer = noiseBuf;
      src.loop = true;
      var filt = ctx.createBiquadFilter();
      filt.type = type || 'lowpass';
      filt.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1) filt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      if (q) filt.Q.value = q;
      var g = ctx.createGain();
      env(g, t0, peak, 0.003, dur);
      src.connect(filt);
      filt.connect(g);
      g.connect(master);
      var start = Math.max(0, t0 - 0.005);
      src.start(start);
      src.stop(t0 + dur + 0.08);
    }

    function tone(t0, type, f0, f1, dur, peak, attack) {
      if (!ok()) return;
      var o = ctx.createOscillator();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(Math.max(20, f0), t0);
      if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
      var g = ctx.createGain();
      env(g, t0, peak, attack == null ? 0.004 : attack, dur);
      o.connect(g);
      g.connect(master);
      o.start(Math.max(0, t0 - 0.005));
      o.stop(t0 + dur + 0.08);
    }

    function now() {
      return ctx ? ctx.currentTime + 0.005 : 0;
    }

    function shoot(weapon, enemy, vol) {
      if (!ok()) return;
      var t = now();
      var v = Math.max(0.05, Math.min(1, vol == null ? 1 : vol));
      var gs = enemy ? 0.46 * v : 1;
      if (weapon === 'ak') {
        noise(t, 0.16, 0.4 * gs, 'lowpass', enemy ? 2400 : 4800, 420, 0.8);
        tone(t, 'triangle', 165, 46, 0.11, 0.55 * gs, 0.002);
        noise(t, 0.035, 0.18 * gs, 'highpass', 1700, 1700, 0.7);
      } else {
        noise(t, 0.26, 0.62 * gs, 'lowpass', enemy ? 2200 : 3600, 240, 0.9);
        tone(t, 'square', 125, 38, 0.16, 0.5 * gs, 0.002);
        noise(t, 0.04, 0.26 * gs, 'highpass', 1400, 1400, 0.6);
      }
    }

    function reloadStart() {
      if (!ok()) return;
      var t = now();
      noise(t, 0.045, 0.22, 'bandpass', 1500, 900, 2);
      tone(t, 'square', 190, 110, 0.04, 0.07, 0.002);
      noise(t + 0.3, 0.05, 0.2, 'bandpass', 1100, 700, 2);
      noise(t + 0.82, 0.06, 0.18, 'bandpass', 1900, 1300, 2);
    }

    function reloadEnd() {
      if (!ok()) return;
      var t = now();
      noise(t, 0.055, 0.28, 'highpass', 1900, 1500, 0.8);
      tone(t, 'square', 260, 150, 0.045, 0.1, 0.002);
      noise(t + 0.09, 0.035, 0.16, 'bandpass', 2400, 1800, 2);
    }

    function hit(headshot) {
      if (!ok()) return;
      var t = now();
      tone(t, 'sine', 760, 1180, 0.055, 0.16, 0.002);
      if (headshot) tone(t + 0.045, 'sine', 1500, 1800, 0.07, 0.15, 0.002);
    }

    function kill() {
      if (!ok()) return;
      var t = now();
      tone(t, 'triangle', 880, 660, 0.11, 0.24, 0.003);
      tone(t + 0.07, 'sine', 1320, 1500, 0.12, 0.17, 0.003);
    }

    function empty() {
      if (!ok()) return;
      var t = now();
      noise(t, 0.032, 0.18, 'highpass', 1100, 1100, 0.7);
      tone(t, 'square', 300, 150, 0.04, 0.08, 0.002);
    }

    function buy() {
      if (!ok()) return;
      var t = now();
      tone(t, 'sine', 1046.5, 1046.5, 0.09, 0.17, 0.002);
      tone(t + 0.085, 'sine', 1568, 1568, 0.14, 0.19, 0.002);
      noise(t, 0.04, 0.08, 'highpass', 2500, 2500, 0.7);
    }

    function select() {
      if (!ok()) return;
      var t = now();
      noise(t, 0.04, 0.15, 'highpass', 1800, 1800, 0.7);
      tone(t, 'square', 240, 180, 0.04, 0.07, 0.002);
    }

    function hurt() {
      if (!ok()) return;
      var t = now();
      noise(t, 0.16, 0.42, 'lowpass', 340, 120, 0.8);
      tone(t, 'sine', 95, 45, 0.2, 0.38, 0.003);
    }

    function playerDeath() {
      if (!ok()) return;
      var t = now();
      tone(t, 'sawtooth', 270, 48, 0.8, 0.28, 0.01);
      tone(t + 0.06, 'triangle', 180, 40, 0.9, 0.2, 0.01);
      noise(t, 0.6, 0.26, 'lowpass', 520, 80, 0.7);
    }

    function roundStart() {
      if (!ok()) return;
      var t = now();
      tone(t, 'sawtooth', 98, 146.8, 0.42, 0.1, 0.04);
      tone(t + 0.24, 'sawtooth', 146.8, 196, 0.36, 0.08, 0.03);
      noise(t, 0.35, 0.05, 'lowpass', 400, 200, 0.7);
    }

    function roundWin() {
      if (!ok()) return;
      var t = now();
      var notes = [523.25, 659.25, 783.99, 1046.5];
      for (var i = 0; i < notes.length; i++) {
        var last = i === notes.length - 1;
        tone(t + i * 0.11, 'triangle', notes[i], notes[i], last ? 0.42 : 0.16, last ? 0.24 : 0.19, 0.006);
        tone(t + i * 0.11, 'sine', notes[i] * 2, notes[i] * 2, last ? 0.3 : 0.1, 0.05, 0.006);
      }
      tone(t + 0.33, 'sine', 261.63, 261.63, 0.45, 0.1, 0.02);
    }

    function roundLose() {
      if (!ok()) return;
      var t = now();
      var notes = [392, 329.63, 293.66, 246.94];
      for (var i = 0; i < notes.length; i++) {
        tone(t + i * 0.15, 'sawtooth', notes[i], notes[i] * 0.985, i === 3 ? 0.42 : 0.2, i === 3 ? 0.12 : 0.1, 0.008);
        tone(t + i * 0.15, 'sine', notes[i] / 2, notes[i] / 2, 0.22, 0.09, 0.01);
      }
    }

    function matchEnd(won) {
      if (!ok()) return;
      var t = now();
      if (won) {
        var notes = [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98];
        for (var i = 0; i < notes.length; i++) {
          var last = i === notes.length - 1;
          tone(t + i * 0.13, 'triangle', notes[i], notes[i], last ? 0.65 : 0.17, last ? 0.26 : 0.2, 0.006);
          tone(t + i * 0.13, 'sine', notes[i] * 2, notes[i] * 2, 0.12, 0.055, 0.006);
        }
        tone(t + 0.65, 'sine', 261.63, 261.63, 0.75, 0.12, 0.02);
        tone(t + 0.65, 'triangle', 392, 392, 0.65, 0.09, 0.02);
      } else {
        var low = [329.63, 293.66, 246.94, 196];
        for (var k = 0; k < low.length; k++) {
          tone(t + k * 0.19, 'sawtooth', low[k], low[k] * 0.97, k === 3 ? 0.6 : 0.25, 0.13, 0.02);
          tone(t + k * 0.19, 'sine', low[k] / 2, low[k] / 2, 0.28, 0.11, 0.02);
        }
        noise(t + 0.5, 0.6, 0.12, 'lowpass', 350, 90, 0.7);
      }
    }

    return {
      ensure: ensure,
      shoot: shoot,
      reloadStart: reloadStart,
      reloadEnd: reloadEnd,
      hit: hit,
      kill: kill,
      empty: empty,
      buy: buy,
      select: select,
      hurt: hurt,
      playerDeath: playerDeath,
      roundStart: roundStart,
      roundWin: roundWin,
      roundLose: roundLose,
      matchEnd: matchEnd,
      toggleMute: function () { muted = !muted; return muted; },
      isMuted: function () { return muted; },
      setPaused: function (v) { ducked = !!v; }
    };
  }

  root.StrikeAudio = { create: create };
})(window);
