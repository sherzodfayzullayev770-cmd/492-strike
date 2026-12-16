/* 492 Strike — raycaster renderer, procedural textures, sprites, HUD radar. */
(function (root) {
  'use strict';

  var TAU = Math.PI * 2;

  var TEAM_STYLE = {
    CT: { main: '#37609c', light: '#5c8fd6', dark: '#223e68', accent: '#7dc4ff', pants: '#1f2a3d', pantsDark: '#172130', vest: '#131b29', skin: '#d7a17e', glove: '#23262d', head: '#161c28' },
    T: { main: '#b96e32', light: '#de9856', dark: '#7a441d', accent: '#ffb347', pants: '#3a2d22', pantsDark: '#2c2119', vest: '#2a211b', skin: '#c98f68', glove: '#262019', head: '#1c1713' }
  };
  var SLEEVE = {
    CT: { main: '#345b96', dark: '#213b63', light: '#5a8ccf' },
    T: { main: '#a8682f', dark: '#70421d', light: '#d39154' }
  };

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function clampInt(v) { return Math.max(0, Math.min(255, Math.round(v))); }
  function rgb(r, g, b) { return 'rgb(' + clampInt(r) + ',' + clampInt(g) + ',' + clampInt(b) + ')'; }

  function rrPath(g, x, y, w, h, r) {
    var rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    g.beginPath();
    g.moveTo(x + rr, y);
    g.lineTo(x + w - rr, y);
    g.quadraticCurveTo(x + w, y, x + w, y + rr);
    g.lineTo(x + w, y + h - rr);
    g.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    g.lineTo(x + rr, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - rr);
    g.lineTo(x, y + rr);
    g.quadraticCurveTo(x, y, x + rr, y);
    g.closePath();
  }
  function fillRR(g, x, y, w, h, r, fill) { rrPath(g, x, y, w, h, r); g.fillStyle = fill; g.fill(); }
  function fillPoly(g, pts, fill) {
    g.beginPath();
    g.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]);
    g.closePath();
    g.fillStyle = fill;
    g.fill();
  }
  function strokeLine(g, x1, y1, x2, y2, w, color) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  }
  function seeded(seed) {
    var s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  // ---------------------------------------------------------------------------
  // Procedural wall textures (64 x 64)
  // ---------------------------------------------------------------------------
  function makeWallTexture(type) {
    var c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    var g = c.getContext('2d');
    var rnd = seeded(type * 7919 + 17);

    if (type === 1) {
      // Sandstone bricks
      g.fillStyle = '#6b5337';
      g.fillRect(0, 0, 64, 64);
      var bh = 16, bw = 32;
      for (var row = 0; row < 4; row++) {
        var off = (row % 2) ? 16 : 0;
        for (var col = -1; col < 3; col++) {
          var x = col * bw + off, y = row * bh;
          var t = Math.floor((rnd() - 0.5) * 30);
          g.fillStyle = rgb(172 + t, 140 + t, 102 + Math.floor(t * 0.8));
          g.fillRect(x + 1, y + 1, bw - 2, bh - 2);
          g.fillStyle = 'rgba(255,232,190,0.10)';
          g.fillRect(x + 1, y + 1, bw - 2, 2);
          g.fillStyle = 'rgba(20,12,6,0.18)';
          g.fillRect(x + 1, y + bh - 3, bw - 2, 2);
        }
      }
      for (var i = 0; i < 130; i++) {
        var sx = Math.floor(rnd() * 64), sy = Math.floor(rnd() * 64);
        g.fillStyle = rnd() < 0.5 ? 'rgba(30,18,8,0.14)' : 'rgba(255,235,200,0.10)';
        g.fillRect(sx, sy, 2, 2);
      }
    } else if (type === 2) {
      // Wooden crate
      g.fillStyle = '#6b4520';
      g.fillRect(0, 0, 64, 64);
      for (var p = 0; p < 4; p++) {
        var px = p * 16, q = Math.floor((rnd() - 0.5) * 26);
        g.fillStyle = rgb(146 + q, 98 + q, 52 + q);
        g.fillRect(px + 1, 0, 14, 64);
        g.fillStyle = 'rgba(0,0,0,0.24)';
        g.fillRect(px, 0, 2, 64);
        g.fillStyle = 'rgba(255,220,170,0.10)';
        g.fillRect(px + 2.5, 0, 1.5, 64);
        for (var k = 0; k < 3; k++) {
          var gx = px + 4 + Math.floor(rnd() * 8);
          g.fillStyle = 'rgba(60,32,10,0.28)';
          g.fillRect(gx, 2 + Math.floor(rnd() * 10), 1, 36 + Math.floor(rnd() * 22));
        }
      }
      g.strokeStyle = '#4f3214';
      g.lineWidth = 5;
      g.strokeRect(2.5, 2.5, 59, 59);
      g.strokeStyle = 'rgba(228,176,106,0.38)';
      g.lineWidth = 1.5;
      g.strokeRect(5.5, 5.5, 53, 53);
      g.strokeStyle = '#5d3a18';
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(7, 57);
      g.lineTo(57, 7);
      g.stroke();
      g.strokeStyle = 'rgba(232,182,112,0.28)';
      g.lineWidth = 1.5;
      g.beginPath();
      g.moveTo(7, 54);
      g.lineTo(54, 7);
      g.stroke();
      var nails = [[9, 9], [55, 9], [9, 55], [55, 55]];
      g.fillStyle = '#2b2016';
      for (var n = 0; n < nails.length; n++) {
        g.beginPath();
        g.arc(nails[n][0], nails[n][1], 1.8, 0, TAU);
        g.fill();
      }
    } else {
      // Blue-grey concrete
      g.fillStyle = '#687482';
      g.fillRect(0, 0, 64, 64);
      for (var s = 0; s < 90; s++) {
        var cx = Math.floor(rnd() * 64), cy = Math.floor(rnd() * 64), sz = 2 + Math.floor(rnd() * 5);
        g.fillStyle = rnd() < 0.55 ? 'rgba(24,32,42,0.15)' : 'rgba(214,228,244,0.08)';
        g.fillRect(cx, cy, sz, sz);
      }
      g.fillStyle = 'rgba(18,24,32,0.42)';
      g.fillRect(0, 31, 64, 2);
      g.fillRect(31, 0, 2, 64);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(0, 33, 64, 1);
      g.fillRect(33, 0, 1, 64);
      g.fillStyle = 'rgba(10,14,20,0.28)';
      g.fillRect(0, 0, 64, 4);
      g.fillStyle = 'rgba(255,200,120,0.10)';
      g.fillRect(0, 8, 64, 3);
    }
    return c;
  }

  // ---------------------------------------------------------------------------
  // Bot sprites (64 x 96 pixel-style soldiers, two walk frames)
  // ---------------------------------------------------------------------------
  function drawBotSprite(g, team, frame) {
    var S = TEAM_STYLE[team];
    var off = frame === 0 ? 0 : 1;
    g.clearRect(0, 0, 64, 96);

    // ground shadow
    g.fillStyle = 'rgba(0,0,0,0.48)';
    g.beginPath();
    g.ellipse(32, 92, 19, 4.5, 0, 0, TAU);
    g.fill();

    // legs + boots
    var lx = 20.5 - off * 1.5, rx = 33.5 + off * 1.5;
    fillRR(g, lx, 62, 10, 26 - off * 2, 3.5, S.pants);
    fillRR(g, rx, 62, 10, 24 + off * 2, 3.5, S.pantsDark);
    fillRR(g, lx + 1, 73, 8, 6, 2, S.vest);
    fillRR(g, rx + 1, 73, 8, 6, 2, S.vest);
    fillRR(g, lx - 1.5, 86 - off * 2, 13, 6, 2, '#101216');
    fillRR(g, rx - 1.5, 84 + off * 2, 13, 6, 2, '#101216');

    // belt
    fillRR(g, 20, 62, 24, 5, 2, '#14171d');
    fillRR(g, 29, 62, 6, 5, 1.5, '#4b5361');

    // torso
    fillRR(g, 19, 31, 26, 34, 8, S.dark);
    fillRR(g, 22, 35, 20, 27, 5, S.main);
    fillRR(g, 25, 38, 14, 20, 3, S.vest);
    fillRR(g, 27, 41, 3.5, 11, 1.5, S.accent);
    fillRR(g, 33.5, 41, 3.5, 11, 1.5, S.accent);
    fillRR(g, 26, 57, 12, 2.5, 1, S.accent);

    // shoulders
    fillRR(g, 17, 31, 9, 12, 4, S.main);
    fillRR(g, 38, 31, 9, 12, 4, S.main);
    fillRR(g, 17, 31, 9, 4, 2, S.light);
    fillRR(g, 38, 31, 9, 4, 2, S.light);

    // neck
    fillRR(g, 28, 27, 8, 8, 2, '#b98663');

    // head
    if (team === 'CT') {
      fillRR(g, 23, 9, 18, 19, 7, S.head);
      fillRR(g, 25.5, 15, 13, 11, 4, S.skin);
      fillRR(g, 24, 16.5, 16, 5, 2, '#1b2638');
      fillRR(g, 28, 17.5, 3.6, 3, 1, '#8fd0ff');
      fillRR(g, 32.8, 17.5, 3.6, 3, 1, '#8fd0ff');
      fillRR(g, 28, 23, 8, 3, 1, '#10151f');
    } else {
      fillRR(g, 23, 9, 18, 18, 7, '#1d1a18');
      fillRR(g, 26, 14, 12, 12, 4, S.skin);
      fillRR(g, 23.5, 15, 17, 4, 1.5, S.accent);
      g.fillStyle = '#1a1512';
      g.fillRect(28.5, 19.5, 2.5, 2);
      g.fillRect(33.5, 19.5, 2.5, 2);
      fillRR(g, 27, 23, 10, 3.5, 1, '#3a2a1e');
    }

    // rifle held across the chest
    g.save();
    g.lineCap = 'round';
    strokeLine(g, 24, 59.5, 38, 54.5, 5, '#17191e');
    strokeLine(g, 35, 54.5, 58, 45.5, 4, '#22252c');
    strokeLine(g, 36, 52.5, 57, 44.5, 1.5, '#4a4f5c');
    fillRR(g, 38, 50, 5, 10, 1.5, '#14161a');
    fillRR(g, 56, 42.5, 5, 5, 1.5, '#3a3f4a');
    g.restore();

    // arms
    var aw = frame === 0 ? 0 : 1.5;
    g.lineCap = 'round';
    strokeLine(g, 22, 38, 25 + aw, 48, 7, S.main);
    strokeLine(g, 25 + aw, 48, 34, 56, 7, S.main);
    strokeLine(g, 42, 38, 45, 47, 7, S.dark);
    strokeLine(g, 45, 47, 41, 54, 7, S.dark);
    strokeLine(g, 21, 36, 24, 44, 2, S.light);
    fillRR(g, 31, 52 + aw * 0.5, 8, 7, 3, S.glove);
    fillRR(g, 38, 49, 8, 7, 3, S.glove);
  }

  function makeFlashSprite(src) {
    var c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    var g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(255,255,255,0.96)';
    g.fillRect(0, 0, c.width, c.height);
    return c;
  }

  var assets = null;
  function buildAssets() {
    if (assets) return assets;
    var textures = { 1: makeWallTexture(1), 2: makeWallTexture(2), 3: makeWallTexture(3) };
    var sprites = { CT: [], T: [] };
    var spritesFlash = { CT: [], T: [] };
    var teams = ['CT', 'T'];
    for (var t = 0; t < teams.length; t++) {
      for (var f = 0; f < 2; f++) {
        var c = document.createElement('canvas');
        c.width = 64;
        c.height = 96;
        drawBotSprite(c.getContext('2d'), teams[t], f);
        sprites[teams[t]].push(c);
        spritesFlash[teams[t]].push(makeFlashSprite(c));
      }
    }
    assets = { textures: textures, sprites: sprites, spritesFlash: spritesFlash };
    return assets;
  }

  // ---------------------------------------------------------------------------
  // First-person weapons (drawn straight onto the scene canvas)
  // ---------------------------------------------------------------------------
  function drawMuzzleFlash(g, x, y, alpha, seed) {
    g.save();
    g.globalCompositeOperation = 'lighter';
    g.translate(x, y);
    var grd = g.createRadialGradient(0, 0, 2, 0, 0, 70);
    grd.addColorStop(0, 'rgba(255,252,225,' + (0.98 * alpha) + ')');
    grd.addColorStop(0.3, 'rgba(255,206,110,' + (0.82 * alpha) + ')');
    grd.addColorStop(0.65, 'rgba(255,130,40,' + (0.36 * alpha) + ')');
    grd.addColorStop(1, 'rgba(255,90,20,0)');
    g.fillStyle = grd;
    g.beginPath();
    g.arc(0, 0, 70, 0, TAU);
    g.fill();
    g.rotate(seed * 4.1);
    for (var i = 0; i < 5; i++) {
      g.rotate(TAU / 5);
      var len = 66 + ((i * 37 + Math.floor(seed * 10)) % 3) * 18;
      fillPoly(g, [[0, -10], [len, 0], [0, 10]], 'rgba(255,238,176,' + (0.72 * alpha) + ')');
    }
    g.rotate(-seed * 2.3);
    fillPoly(g, [[0, -16], [54, 0], [0, 16]], 'rgba(255,252,228,' + (0.86 * alpha) + ')');
    g.restore();
  }

  function drawGunAK(g, S) {
    // stock
    fillPoly(g, [[150, -84], [256, -104], [288, -88], [286, -36], [196, -40], [150, -72]], '#6b3819');
    fillPoly(g, [[166, -84], [252, -100], [278, -88], [276, -48], [204, -52], [166, -74]], '#9a562b');
    fillPoly(g, [[176, -84], [246, -96], [268, -87], [240, -82], [180, -76]], '#b56b3b');

    // receiver
    fillPoly(g, [[-26, -132], [184, -142], [196, -96], [24, -80], [-2, -96]], '#171a20');
    fillPoly(g, [[-14, -128], [176, -137], [186, -124], [-8, -116]], '#2b303a');
    strokeLine(g, -8, -130, 176, -139, 2.5, '#515a69');
    fillRR(g, 148, -154, 28, 12, 3, '#2b303a');
    fillRR(g, 158, -158, 8, 6, 2, '#171a20');

    // barrel, gas tube, muzzle brake, front sight
    strokeLine(g, -148, -123, -296, -130, 10, '#171a20');
    strokeLine(g, -148, -127, -296, -134, 3, '#4d5664');
    strokeLine(g, -146, -143, -246, -147, 7, '#242831');
    fillRR(g, -316, -144, 28, 24, 5, '#14171c');
    strokeLine(g, -310, -132, -294, -132, 4, '#050608');
    fillPoly(g, [[-270, -135], [-267, -166], [-253, -166], [-250, -135]], '#242831');
    strokeLine(g, -160, -111, -298, -115, 3, '#333944');

    // handguard
    fillPoly(g, [[-160, -136], [-28, -140], [-22, -100], [-148, -102]], '#5a2d13');
    fillPoly(g, [[-152, -134], [-34, -138], [-30, -112], [-144, -112]], '#8f4c25');
    strokeLine(g, -146, -128, -36, -132, 3, '#bd7745');
    fillRR(g, -148, -151, 116, 11, 5, '#242831');
    strokeLine(g, -142, -148, -38, -150, 2, '#4d5664');

    // magazine
    fillPoly(g, [[-62, -93], [-20, -92], [-32, -6], [-78, 8], [-94, -22]], '#171a20');
    fillPoly(g, [[-58, -88], [-38, -88], [-49, -12], [-68, -6], [-80, -24]], '#2e3440');
    strokeLine(g, -64, -80, -80, -24, 2, '#4d5664');

    // trigger guard + pistol grip
    g.strokeStyle = '#171a20';
    g.lineWidth = 5;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(8, -86);
    g.quadraticCurveTo(44, -84, 48, -66);
    g.stroke();
    fillPoly(g, [[8, -94], [48, -92], [66, -18], [28, -8]], '#3b2415');
    strokeLine(g, 26, -82, 48, -24, 3, '#6c4228');

    // left sleeve + glove supporting the handguard
    fillPoly(g, [[-238, 84], [-196, -10], [-142, -52], [-118, -86], [-82, -92], [-64, -66], [-96, -36], [-136, 22], [-170, 96]], S.dark);
    fillPoly(g, [[-228, 78], [-190, -8], [-138, -48], [-118, -78], [-96, -84], [-86, -68], [-112, -42], [-158, 26], [-188, 86]], S.main);
    fillPoly(g, [[-176, -30], [-138, -50], [-120, -78], [-140, -42]], S.light);
    fillRR(g, -126, -106, 52, 44, 16, '#23262d');
    fillRR(g, -112, -100, 24, 30, 10, '#30343d');
    strokeLine(g, -110, -84, -92, -86, 2.5, '#4c515c');
    strokeLine(g, -108, -74, -90, -76, 2.5, '#4c515c');

    // right sleeve + glove on the grip
    fillPoly(g, [[34, -62], [70, -74], [116, -8], [150, 42], [214, 118], [136, 142], [92, 58], [54, 4]], S.dark);
    fillPoly(g, [[38, -60], [70, -72], [108, -10], [136, 36], [186, 100], [146, 112], [100, 46], [64, 2]], S.main);
    fillPoly(g, [[42, -56], [68, -68], [92, -24], [62, -18]], S.light);
    fillRR(g, 12, -82, 52, 54, 17, '#23262d');
    fillRR(g, 22, -72, 30, 32, 11, '#30343d');
    strokeLine(g, 23, -58, 46, -60, 2.5, '#4c515c');
    strokeLine(g, 24, -48, 48, -50, 2.5, '#4c515c');
  }

  function drawGunDeagle(g, S) {
    // right sleeve (behind the grip)
    fillPoly(g, [[40, -40], [86, -54], [150, 8], [196, 74], [128, 128], [72, 40], [30, 4]], S.dark);
    fillPoly(g, [[44, -38], [84, -52], [138, 4], [170, 52], [132, 90], [80, 34], [44, 0]], S.main);
    fillPoly(g, [[48, -36], [82, -48], [110, -6], [82, 2]], S.light);

    // left sleeve supporting from below
    fillPoly(g, [[-150, 86], [-104, 10], [-52, -42], [-20, -62], [2, -34], [-22, -6], [-62, 40], [-92, 100]], S.dark);
    fillPoly(g, [[-142, 84], [-98, 12], [-48, -38], [-22, -56], [-8, -36], [-28, -10], [-72, 40], [-98, 96]], S.main);

    // grip
    fillPoly(g, [[8, -88], [56, -78], [84, 28], [34, 50], [2, -4]], '#17191e');
    fillPoly(g, [[12, -86], [44, -80], [70, 24], [40, 40], [12, -6]], '#2a2e36');
    strokeLine(g, 20, -76, 48, 26, 3, '#3c414c');
    strokeLine(g, 30, -70, 56, 20, 2, '#101216');
    strokeLine(g, 38, -66, 62, 14, 2, '#101216');

    // trigger guard + hammer
    g.strokeStyle = '#7f8794';
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(4, -86);
    g.quadraticCurveTo(56, -82, 64, -44);
    g.lineTo(40, -38);
    g.stroke();
    fillRR(g, 42, -136, 20, 18, 5, '#242831');

    // frame + slide
    fillPoly(g, [[-196, -146], [26, -136], [54, -98], [48, -70], [-18, -62], [-180, -96], [-204, -118]], '#6f7785');
    fillPoly(g, [[-194, -142], [24, -132], [46, -102], [-4, -66], [-172, -94], [-200, -116]], '#aeb6c3');
    fillPoly(g, [[-188, -138], [22, -128], [36, -110], [-4, -78], [-166, -100], [-190, -116]], '#c9d0db');
    strokeLine(g, -182, -137, 20, -128, 2.5, '#f2f5fa');

    // ejection port + serrations
    fillRR(g, -66, -132, 44, 14, 3, '#4d5564');
    fillRR(g, -60, -128, 32, 5, 2, '#9aa3b1');
    var serr = [-10, 0, 10, 20];
    for (var i = 0; i < serr.length; i++) strokeLine(g, serr[i], -128, serr[i] - 5, -102, 3, '#7f8795');

    // sights + muzzle
    fillRR(g, -182, -158, 12, 16, 3, '#7b8391');
    fillRR(g, 8, -154, 24, 16, 4, '#5f6775');
    strokeLine(g, -182, -151, 28, -150, 2, '#aeb6c3');
    fillRR(g, -212, -142, 22, 32, 5, '#5e6674');
    fillRR(g, -218, -135, 10, 19, 3, '#0e1013');

    // left glove under the frame
    fillRR(g, -40, -64, 46, 48, 15, '#23262d');
    fillRR(g, -28, -56, 26, 32, 10, '#30343d');

    // right glove wrapped around the grip
    fillRR(g, 10, -74, 52, 64, 18, '#23262d');
    fillRR(g, 20, -64, 32, 42, 12, '#30343d');
    strokeLine(g, 20, -48, 46, -44, 2.5, '#4c515c');
    strokeLine(g, 22, -36, 48, -32, 2.5, '#4c515c');
    strokeLine(g, 24, -24, 48, -20, 2.5, '#4c515c');
  }

  function drawWeapon(g, state, now, W, H) {
    var C = root.StrikeCore;
    var p = state.player;
    var id = p.current;
    var w = C.WEAPONS[id];
    if (!w || !p.weapons[id]) return;
    var s = clamp(Math.min(W / 900, H / 620), 0.5, 1.28);
    if (H > W * 1.3) s *= 1.14;
    var S = SLEEVE[p.team] || SLEEVE.CT;

    var bobX = Math.sin(p.bob) * 5 * s;
    var bobY = Math.abs(Math.cos(p.bob)) * 4.5 * s;
    var idleY = Math.sin(now * 1.7) * 2.2 * s;
    var recX = p.recoil * 7 * s;
    var recY = p.recoil * 21 * s;

    var dip = 0;
    if (p.reloadTimer > 0 && p.reloadTotal > 0) {
      var r = clamp(1 - p.reloadTimer / p.reloadTotal, 0, 1);
      dip = Math.sin(Math.min(1, r / 0.9) * Math.PI);
      if (dip < 0) dip = 0;
    }

    var ax = W * 0.655 + bobX + recX + dip * 14 * s;
    var ay = H + (H > W * 1.3 ? 26 : 18) * s + idleY + bobY + recY + dip * 62 * s;
    var rot = (id === 'ak' ? 0.46 : 0.35) + p.recoil * 0.045 + dip * 0.28;

    g.save();
    g.translate(ax, ay);
    g.rotate(rot);
    g.scale(s, s);
    var muzzle;
    if (id === 'ak') {
      drawGunAK(g, S);
      muzzle = [-320, -132];
    } else {
      drawGunDeagle(g, S);
      muzzle = [-220, -126];
    }
    if (p.muzzleFlash > 0 && p.alive) {
      drawMuzzleFlash(g, muzzle[0], muzzle[1], clamp(p.muzzleFlash / 0.07, 0, 1), now);
    }
    g.restore();
  }

  // ---------------------------------------------------------------------------
  // Renderer
  // ---------------------------------------------------------------------------
  function create(opts) {
    var C = root.StrikeCore;
    var canvas = opts.canvas;
    var ctx = canvas.getContext('2d', { alpha: false });
    var radarCanvas = opts.radarCanvas;
    var rctx = radarCanvas.getContext('2d');
    var A = buildAssets();
    var W = 0, H = 0, proj = 0, focal = 1;
    var zBuf = new Float32Array(1);
    var effectsList = [];

    function resize() {
      var cw = Math.max(240, window.innerWidth || 960);
      var ch = Math.max(200, window.innerHeight || 540);
      var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      var budget = 950000;
      var scale = Math.min(dpr, 1.3, Math.sqrt(budget / (cw * ch)));
      scale = Math.max(scale, 0.4);
      W = Math.max(320, Math.floor((cw * scale) / 2) * 2);
      H = Math.max(240, Math.floor(ch * scale));
      canvas.width = W;
      canvas.height = H;
      proj = Math.min(H, W * 1.3);
      focal = (W / 2) / Math.tan(C.FOV / 2);
      zBuf = new Float32Array(W + 2);
    }

    // -----------------------------------------------------------------------
    // Radar / minimap
    // -----------------------------------------------------------------------
    function drawRadar(state, now) {
      var S = radarCanvas.width;
      var cx = S / 2, cy = S / 2, R = S / 2 - 3;
      var p = state.player;
      rctx.clearRect(0, 0, S, S);
      rctx.save();
      rctx.beginPath();
      rctx.arc(cx, cy, R, 0, TAU);
      rctx.clip();

      var bg = rctx.createRadialGradient(cx, cy, 8, cx, cy, R);
      bg.addColorStop(0, '#172435');
      bg.addColorStop(1, '#060a11');
      rctx.fillStyle = bg;
      rctx.fillRect(0, 0, S, S);

      var range = 11;
      var sc = (R - 12) / range;
      var theta = -p.angle - Math.PI / 2;
      rctx.save();
      rctx.translate(cx, cy);
      rctx.rotate(theta);

      var c0x = Math.floor(p.x), c0y = Math.floor(p.y);
      for (var gy = c0y - 12; gy <= c0y + 12; gy++) {
        for (var gx = c0x - 12; gx <= c0x + 12; gx++) {
          if (gx < 0 || gy < 0 || gy >= C.MAP_HEIGHT || gx >= C.MAP_WIDTH) continue;
          var dx = (gx + 0.5 - p.x) * sc, dy = (gy + 0.5 - p.y) * sc;
          if (Math.hypot(dx, dy) > (R - 12) + sc * 1.6) continue;
          var cell = C.MAP[gy][gx];
          if (cell === 0) {
            rctx.fillStyle = 'rgba(96,120,150,0.20)';
            rctx.fillRect(dx - sc / 2, dy - sc / 2, sc + 0.6, sc + 0.6);
          } else {
            rctx.fillStyle = cell === 2 ? 'rgba(206,142,74,0.88)' : cell === 3 ? 'rgba(128,160,192,0.86)' : 'rgba(184,158,118,0.84)';
            rctx.fillRect(dx - sc / 2, dy - sc / 2, sc + 0.6, sc + 0.6);
          }
        }
      }

      // enemies
      for (var i = 0; i < state.bots.length; i++) {
        var b = state.bots[i];
        if (!b.alive) continue;
        var ex = (b.x - p.x) * sc, ey = (b.y - p.y) * sc;
        var len = Math.hypot(ex, ey);
        var maxR = R - 16;
        var edge = false;
        if (len > maxR) {
          ex *= maxR / len;
          ey *= maxR / len;
          edge = true;
        }
        if (b.seesPlayer && !edge) {
          var pulse = 8 + Math.sin(now * 0.012) * 2.5;
          rctx.strokeStyle = 'rgba(255,90,90,0.55)';
          rctx.lineWidth = 2.5;
          rctx.beginPath();
          rctx.arc(ex, ey, pulse, 0, TAU);
          rctx.stroke();
        }
        var pulse2 = 1 + 0.15 * Math.sin(now * 0.01 + i);
        rctx.fillStyle = edge ? 'rgba(255,80,80,0.55)' : '#ff5252';
        rctx.beginPath();
        rctx.arc(ex, ey, (edge ? 4.2 : 6.5) * pulse2, 0, TAU);
        rctx.fill();
        rctx.strokeStyle = 'rgba(0,0,0,0.55)';
        rctx.lineWidth = 1.5;
        rctx.stroke();
      }
      rctx.restore();

      // player arrow
      rctx.save();
      rctx.translate(cx, cy);
      rctx.fillStyle = '#ffffff';
      rctx.beginPath();
      rctx.moveTo(0, -10);
      rctx.lineTo(7, 8);
      rctx.lineTo(0, 4);
      rctx.lineTo(-7, 8);
      rctx.closePath();
      rctx.fill();
      rctx.strokeStyle = 'rgba(0,0,0,0.65)';
      rctx.lineWidth = 2;
      rctx.stroke();
      rctx.restore();

      // north marker
      var nx = cx + Math.sin(theta) * (R - 16);
      var ny = cy - Math.cos(theta) * (R - 16);
      rctx.fillStyle = 'rgba(255,214,140,0.9)';
      rctx.font = '800 17px "Segoe UI", Arial, sans-serif';
      rctx.textAlign = 'center';
      rctx.textBaseline = 'middle';
      rctx.fillText('N', nx, ny);
      rctx.restore();

      rctx.strokeStyle = 'rgba(255,255,255,0.22)';
      rctx.lineWidth = 3;
      rctx.beginPath();
      rctx.arc(cx, cy, R, 0, TAU);
      rctx.stroke();
    }

    // -----------------------------------------------------------------------
    // Scene drawing
    // -----------------------------------------------------------------------
    function drawBotTag(g, b, cx, topY, aimed) {
      var fs = Math.round(clamp(W / 95, 10, 15));
      var bw = clamp(fs * 4.6, 46, 74);
      var bh = Math.max(3, Math.round(fs * 0.34));
      var y = topY - 6;
      if (y < fs + 16) y = fs + 16;
      var bx = cx - bw / 2;
      g.save();
      g.imageSmoothingEnabled = true;
      g.font = '800 ' + fs + 'px "Segoe UI", system-ui, Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'bottom';
      g.lineWidth = Math.max(2, fs * 0.28);
      g.strokeStyle = 'rgba(0,0,0,0.82)';
      g.strokeText(b.name, cx, y - 2);
      g.fillStyle = aimed ? '#ffd27a' : '#ffffff';
      g.fillText(b.name, cx, y - 2);
      g.fillStyle = 'rgba(0,0,0,0.72)';
      g.fillRect(bx - 1, y + 1, bw + 2, bh + 2);
      g.fillStyle = b.team === 'CT' ? '#63a9ff' : '#ff9b4f';
      g.fillRect(bx, y + 2, bw * clamp(b.hp / b.maxHp, 0, 1), bh);
      g.restore();
    }

    function drawSprites(g, state, horizon, aimTarget) {
      var p = state.player;
      var list = [];
      for (var i = 0; i < state.bots.length; i++) {
        var bot = state.bots[i];
        if (!bot.alive && bot.deadTimer <= 0) continue;
        var bdx = bot.x - p.x, bdy = bot.y - p.y;
        var bdist = Math.hypot(bdx, bdy);
        if (bdist < 0.2) continue;
        var brel = C.normalizeAngle(Math.atan2(bdy, bdx) - p.angle);
        if (Math.abs(brel) > C.FOV / 2 + 0.55) continue;
        list.push({ b: bot, dist: bdist, rel: brel });
      }
      list.sort(function (a, b) { return b.dist - a.dist; });
      var tags = [];

      for (var k = 0; k < list.length; k++) {
        var b = list[k].b;
        var perp = Math.max(0.08, list[k].dist * Math.cos(list[k].rel));
        var cx = W / 2 + focal * Math.tan(list[k].rel);
        var spriteH0 = (proj * b.height) / perp;
        var spriteW = spriteH0 * (64 / 96);
        if (cx + spriteW / 2 < -4 || cx - spriteW / 2 > W + 4) continue;
        var feetY = horizon + (proj * 0.5) / perp;
        var scaleY = 1, alpha = 1;
        if (!b.alive) {
          var prog = 1 - clamp(b.deadTimer / C.DEATH_ANIM_TIME, 0, 1);
          scaleY = 1 - 0.72 * prog;
          alpha = b.deadTimer < 0.3 ? clamp(b.deadTimer / 0.3, 0, 1) : 1;
        }
        var drawH = spriteH0 * scaleY;
        var topY = feetY - drawH;
        var left = cx - spriteW / 2;
        var frame = (b.alive && b.walking) ? (Math.abs(Math.floor(b.walkPhase)) % 2) : 0;
        var img = A.sprites[b.team][frame];
        var flashImg = A.spritesFlash[b.team][frame];
        var startX = Math.max(0, Math.floor(left));
        var endX = Math.min(W, Math.ceil(left + spriteW));
        var runStart = -1;

        var flush = function (x0, x1) {
          if (x1 <= x0) return;
          var sx = clamp((x0 - left) / spriteW * img.width, 0, img.width - 0.01);
          var sw = Math.max(0.01, Math.min((x1 - x0) / spriteW * img.width, img.width - sx));
          g.globalAlpha = alpha;
          g.drawImage(img, sx, 0, sw, img.height, x0, topY, x1 - x0, drawH);
          if (b.alive && b.hitFlash > 0) {
            g.globalAlpha = clamp(b.hitFlash / 0.18, 0, 1) * alpha * 0.92;
            g.drawImage(flashImg, sx, 0, sw, img.height, x0, topY, x1 - x0, drawH);
          }
        };

        for (var x = startX; x < endX; x += 2) {
          var x1 = Math.min(endX, x + 2);
          var mid = Math.min(W - 1, Math.floor((x + x1) / 2));
          var visible = zBuf[mid] > perp - 0.06;
          if (visible && runStart < 0) runStart = x;
          if (!visible && runStart >= 0) {
            flush(runStart, x);
            runStart = -1;
          }
        }
        if (runStart >= 0) flush(runStart, endX);
        g.globalAlpha = 1;

        var centerCol = Math.min(W - 1, Math.max(0, Math.floor(cx)));
        var centerVis = zBuf[centerCol] > perp - 0.06;
        if (b.alive && b.muzzleFlash > 0 && centerVis) {
          var fx = cx + spriteW * 0.26;
          var fy = topY + drawH * 0.5;
          var fr = Math.max(8, spriteW * 0.36);
          g.save();
          g.globalCompositeOperation = 'lighter';
          var mg = g.createRadialGradient(fx, fy, 0, fx, fy, fr);
          mg.addColorStop(0, 'rgba(255,250,210,0.95)');
          mg.addColorStop(0.4, 'rgba(255,180,70,0.72)');
          mg.addColorStop(1, 'rgba(255,120,30,0)');
          g.fillStyle = mg;
          g.beginPath();
          g.arc(fx, fy, fr, 0, TAU);
          g.fill();
          g.restore();
        }
        if (b.alive && centerVis) tags.push({ b: b, cx: cx, topY: topY, aimed: aimTarget === b });
      }

      for (var t = 0; t < tags.length; t++) {
        drawBotTag(g, tags[t].b, tags[t].cx, tags[t].topY, tags[t].aimed);
      }
    }

    function drawEffects(g, p, horizon) {
      if (!effectsList.length) return;
      for (var i = 0; i < effectsList.length; i++) {
        var fx = effectsList[i];
        var dx = fx.x - p.x, dy = fx.y - p.y;
        var dist = Math.hypot(dx, dy);
        if (dist < 0.15) continue;
        var rel = C.normalizeAngle(Math.atan2(dy, dx) - p.angle);
        if (Math.abs(rel) > C.FOV / 2 + 0.3) continue;
        var sx = W / 2 + focal * Math.tan(rel);
        if (sx < -40 || sx > W + 40) continue;
        var perp = dist * Math.cos(rel);
        if (perp < 0.1) continue;
        var col = Math.min(W - 1, Math.max(0, Math.floor(sx)));
        if (fx.kind !== 'blood' && zBuf[col] < perp - 0.1) continue;
        var sy = horizon + proj * (C.EYE_Z - fx.z) / perp;
        var a = clamp(fx.ttl / fx.maxTtl, 0, 1);
        var size = clamp(proj * 0.085 / perp * (0.55 + a * 0.7), 2, 28);
        g.save();
        g.globalCompositeOperation = 'lighter';
        var grd = g.createRadialGradient(sx, sy, 0, sx, sy, size * 1.6);
        if (fx.kind === 'blood') {
          grd.addColorStop(0, 'rgba(255,220,210,' + (0.85 * a) + ')');
          grd.addColorStop(0.35, 'rgba(255,96,80,' + (0.6 * a) + ')');
          grd.addColorStop(1, 'rgba(190,30,30,0)');
        } else {
          grd.addColorStop(0, 'rgba(255,250,210,' + (0.95 * a) + ')');
          grd.addColorStop(0.35, 'rgba(255,180,70,' + (0.8 * a) + ')');
          grd.addColorStop(1, 'rgba(255,120,30,0)');
        }
        g.fillStyle = grd;
        g.beginPath();
        g.arc(sx, sy, size * 1.6, 0, TAU);
        g.fill();
        g.strokeStyle = fx.kind === 'blood' ? 'rgba(255,170,150,' + (0.85 * a) + ')' : 'rgba(255,220,150,' + (0.9 * a) + ')';
        g.lineWidth = Math.max(1, size * 0.12);
        for (var s = 0; s < 4; s++) {
          var sa = fx.seed + s * 1.57;
          var r0 = size * 0.3, r1 = size * (1.0 + (s % 2) * 0.5);
          g.beginPath();
          g.moveTo(sx + Math.cos(sa) * r0, sy + Math.sin(sa) * r0);
          g.lineTo(sx + Math.cos(sa) * r1, sy + Math.sin(sa) * r1);
          g.stroke();
        }
        g.restore();
      }
    }

    function renderScene(state, opts) {
      if (!W || !H) return;
      var o = opts || {};
      effectsList = o.effects || [];
      var now = o.now || 0;
      var aimTarget = o.aimTarget || null;
      var p = state.player;
      var map = state.map;
      var horizon = H * 0.5 + (proj * 0.5) * C.effectiveTanPitch(p);

      ctx.imageSmoothingEnabled = false;

      // --- ceiling + floor base -------------------------------------------------
      var hz = clamp(horizon, 0, H);
      var cg = ctx.createLinearGradient(0, 0, 0, Math.max(1, hz));
      cg.addColorStop(0, '#05080d');
      cg.addColorStop(0.55, '#131923');
      cg.addColorStop(1, '#2a2f3a');
      ctx.fillStyle = cg;
      ctx.fillRect(0, 0, W, Math.ceil(hz));

      var fg = ctx.createLinearGradient(0, hz, 0, H);
      fg.addColorStop(0, '#131318');
      fg.addColorStop(0.3, '#211e1c');
      fg.addColorStop(1, '#3c332a');
      ctx.fillStyle = fg;
      ctx.fillRect(0, Math.floor(hz), W, H - Math.floor(hz) + 1);

      // warm light haze around the horizon
      var haze = ctx.createRadialGradient(W * 0.5, horizon, 0, W * 0.5, horizon, Math.max(W, H) * 0.55);
      haze.addColorStop(0, 'rgba(255,186,105,0.14)');
      haze.addColorStop(0.45, 'rgba(255,160,80,0.045)');
      haze.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, 0, W, H);

      // perspective floor / ceiling lines for a sense of motion
      for (var d = 1.2; d <= 20; d += 1.2) {
        var la = 0.095 - d * 0.0044;
        if (la <= 0.006) break;
        var yF = horizon + (proj * 0.5) / d;
        var yC = horizon - (proj * 0.5) / d;
        ctx.strokeStyle = 'rgba(255,255,255,' + la.toFixed(3) + ')';
        ctx.lineWidth = 1;
        if (yF < H + 1) {
          ctx.beginPath(); ctx.moveTo(0, yF); ctx.lineTo(W, yF); ctx.stroke();
        }
        if (yC > -1) {
          ctx.beginPath(); ctx.moveTo(0, yC); ctx.lineTo(W, yC); ctx.stroke();
        }
      }

      // --- walls (ray casting, one strip every 2 pixels) ------------------------
      for (var x = 0; x < W; x += 2) {
        var camX = (x + 1 - W / 2) / focal;
        var rel = Math.atan(camX);
        var ang = p.angle + rel;
        var ray = C.castRay(map, p.x, p.y, ang, 64);
        var rdx = Math.cos(ang), rdy = Math.sin(ang);
        var perp = ray.dist * Math.cos(rel);
        if (perp < 0.12) perp = 0.12;
        var lineH = proj / perp;
        var top = horizon - lineH * 0.5;

        var wallX = ray.side === 0 ? p.y + ray.dist * rdy : p.x + ray.dist * rdx;
        wallX -= Math.floor(wallX);
        var texX = Math.floor(wallX * 64);
        if ((ray.side === 0 && rdx > 0) || (ray.side === 1 && rdy < 0)) texX = 63 - texX;
        texX = clamp(texX, 0, 63);
        var tex = A.textures[ray.wallType] || A.textures[1];

        ctx.drawImage(tex, texX, 0, 1, 64, x, top, 2, lineH);
        var shade = (ray.side === 1 ? 0.22 : 0) + Math.min(0.8, Math.pow(perp / 24, 1.25));
        if (shade > 0.012) {
          ctx.fillStyle = 'rgba(4,7,12,' + shade.toFixed(3) + ')';
          ctx.fillRect(x, top, 2, lineH);
        }
        zBuf[x] = perp;
        zBuf[x + 1] = perp;
      }

      // --- enemy sprites + effects ----------------------------------------------
      drawSprites(ctx, state, horizon, aimTarget);
      ctx.imageSmoothingEnabled = true;
      drawEffects(ctx, p, horizon);

      // --- first-person weapon ---------------------------------------------------
      if (p.weapons[p.current] && (p.alive || state.phase === 'menu')) {
        ctx.imageSmoothingEnabled = true;
        drawWeapon(ctx, state, now, W, H);
      }

      // --- damage / low health vignette -----------------------------------------
      var vig = clamp(p.hitFlash * 1.7, 0, 0.78);
      if (p.alive && p.hp <= 30 && (state.phase === 'live' || state.phase === 'buy')) {
        vig = Math.max(vig, 0.17 + 0.07 * Math.sin(now * 5));
      }
      if (vig > 0.01) {
        var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.26, W / 2, H / 2, Math.max(W, H) * 0.72);
        vg.addColorStop(0, 'rgba(160,10,10,0)');
        vg.addColorStop(0.68, 'rgba(160,10,10,' + (vig * 0.42).toFixed(3) + ')');
        vg.addColorStop(1, 'rgba(110,0,0,' + vig.toFixed(3) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    return {
      resize: resize,
      renderScene: renderScene,
      drawRadar: drawRadar,
      getWidth: function () { return W; },
      getHeight: function () { return H; }
    };
  }

  root.StrikeRender = { create: create };
})(window);
