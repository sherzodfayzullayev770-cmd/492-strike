/*
 * 492 Strike — game core (pure logic, no DOM).
 * Works in the browser as window.StrikeCore and in Node via module.exports.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.StrikeCore = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants
  // ---------------------------------------------------------------------------
  const ROUNDS_TO_WIN = 7;
  const ROUND_TIME = 90;
  const BUY_TIME = 6;
  const ROUND_END_TIME = 4.5;
  const START_MONEY = 800;
  const KILL_REWARD = 300;
  const WIN_REWARD = 3250;
  const LOSS_REWARD = 1400;
  const PLAYER_HP = 100;
  const PLAYER_SPEED = 3.0;
  const PLAYER_RADIUS = 0.26;
  const BOT_RADIUS = 0.26;
  const BOT_HP = 100;
  const BOT_HEIGHT = 0.96;
  const HEAD_MIN_Z = 0.72;
  const BOT_VISION = 20;
  const BOT_ATTACK_RANGE = 10;
  const BOT_COUNT = 3;
  const DEATH_ANIM_TIME = 1.4;
  const RECOIL_PITCH = 0.035;
  const EYE_Z = 0.5;
  const FOV = (66 * Math.PI) / 180;
  const MAX_STEP = 0.25;

  const TEAM_CT = 'CT';
  const TEAM_T = 'T';

  // 24 x 24 arena. '#' = sandstone wall, 'C' = crate, 'W' = concrete wall.
  const MAP_ROWS = [
    '########################',
    '#......................#',
    '#..WW....####....WW....#',
    '#..WW....#..#....WW....#',
    '#........#..#..........#',
    '#...CC...#..#...CC.....#',
    '#........#..#..........#',
    '#........#..#..........#',
    '####..####..####..######',
    '#......................#',
    '#..CC....#....#....CC..#',
    '#........#....#........#',
    '#........#....#........#',
    '#........#....#........#',
    '#........#....#...CC...#',
    '####..####....####..####',
    '#......................#',
    '#...CC......#.....CC...#',
    '#...........#..........#',
    '#......................#',
    '#..WW....CC....CC.WW...#',
    '#......................#',
    '#......................#',
    '########################'
  ];

  const MAP_HEIGHT = MAP_ROWS.length;
  const MAP_WIDTH = MAP_ROWS[0].length;

  function cellFromChar(ch) {
    if (ch === '#') return 1;
    if (ch === 'C') return 2;
    if (ch === 'W') return 3;
    return 0;
  }

  const MAP = MAP_ROWS.map(function (row) {
    return row.split('').map(cellFromChar);
  });

  const PLAYER_SPAWN = { x: 11.5, y: 21.5, angle: -Math.PI / 2 };
  const BOT_SPAWNS = [
    { x: 5.5, y: 3.5, name: 'Aziz' },
    { x: 16.5, y: 3.5, name: 'Bekzod' },
    { x: 11.5, y: 9.5, name: 'Diyor' }
  ];

  const WEAPONS = {
    deagle: {
      id: 'deagle',
      slot: 1,
      name: 'Desert Eagle',
      short: 'DEAGLE',
      price: 700,
      damage: 52,
      fireRate: 0.34,
      auto: false,
      magSize: 7,
      reserveMax: 21,
      reloadTime: 1.5,
      spread: 0.012,
      recoil: 0.6,
      range: 40
    },
    ak: {
      id: 'ak',
      slot: 2,
      name: 'AK-47',
      short: 'AK-47',
      price: 2700,
      damage: 34,
      fireRate: 0.115,
      auto: true,
      magSize: 30,
      reserveMax: 90,
      reloadTime: 2.25,
      spread: 0.028,
      recoil: 0.24,
      range: 60
    }
  };
  const WEAPON_ORDER = ['deagle', 'ak'];

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------
  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function angleDiff(a, b) {
    return normalizeAngle(a - b);
  }

  function turnToward(current, target, maxStep) {
    const d = angleDiff(target, current);
    if (Math.abs(d) <= maxStep) return normalizeAngle(target);
    return normalizeAngle(current + Math.sign(d) * maxStep);
  }

  function hasFlag(obj, name) {
    return Object.prototype.hasOwnProperty.call(obj, name);
  }

  function isWall(grid, x, y) {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    if (cx < 0 || cy < 0 || cy >= grid.length || cx >= grid[0].length) return true;
    return grid[cy][cx] > 0;
  }

  // ---------------------------------------------------------------------------
  // Collision + movement
  // ---------------------------------------------------------------------------
  function circleHitsWall(grid, x, y, r) {
    const minX = Math.floor(x - r);
    const maxX = Math.floor(x + r);
    const minY = Math.floor(y - r);
    const maxY = Math.floor(y + r);
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        if (cx < 0 || cy < 0 || cy >= grid.length || cx >= grid[0].length || grid[cy][cx] > 0) {
          const nx = clamp(x, cx, cx + 1);
          const ny = clamp(y, cy, cy + 1);
          const ddx = x - nx;
          const ddy = y - ny;
          if (ddx * ddx + ddy * ddy < r * r) return true;
        }
      }
    }
    return false;
  }

  // Moves a circle by (dx, dy) with axis sliding. Returns the distance actually moved.
  function moveWithCollision(grid, x, y, dx, dy, r) {
    const total = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(total / MAX_STEP));
    const sx = dx / steps;
    const sy = dy / steps;
    let px = x;
    let py = y;
    for (let i = 0; i < steps; i++) {
      if (!circleHitsWall(grid, px + sx, py, r)) px += sx;
      if (!circleHitsWall(grid, px, py + sy, r)) py += sy;
    }
    return { x: px, y: py, moved: Math.hypot(px - x, py - y) };
  }

  // ---------------------------------------------------------------------------
  // Ray casting (DDA) + line of sight
  // ---------------------------------------------------------------------------
  function castRay(grid, ox, oy, angle, maxDist) {
    const limit = maxDist == null ? 64 : maxDist;
    const dx = Math.cos(angle);
    const dy = Math.sin(angle);
    let mapX = Math.floor(ox);
    let mapY = Math.floor(oy);
    const deltaX = dx === 0 ? 1e30 : Math.abs(1 / dx);
    const deltaY = dy === 0 ? 1e30 : Math.abs(1 / dy);
    let stepX;
    let stepY;
    let sideDistX;
    let sideDistY;

    if (dx < 0) {
      stepX = -1;
      sideDistX = (ox - mapX) * deltaX;
    } else {
      stepX = 1;
      sideDistX = (mapX + 1 - ox) * deltaX;
    }
    if (dy < 0) {
      stepY = -1;
      sideDistY = (oy - mapY) * deltaY;
    } else {
      stepY = 1;
      sideDistY = (mapY + 1 - oy) * deltaY;
    }

    let side = 0;
    let hit = false;
    let wallType = 0;
    let dist = limit;
    for (let i = 0; i < 160; i++) {
      if (sideDistX < sideDistY) {
        sideDistX += deltaX;
        mapX += stepX;
        side = 0;
      } else {
        sideDistY += deltaY;
        mapY += stepY;
        side = 1;
      }
      if (mapX < 0 || mapY < 0 || mapY >= grid.length || mapX >= grid[0].length) break;
      if (grid[mapY][mapX] > 0) {
        hit = true;
        wallType = grid[mapY][mapX];
        dist = side === 0 ? sideDistX - deltaX : sideDistY - deltaY;
        break;
      }
      if ((side === 0 ? sideDistX : sideDistY) > limit) break;
    }
    return { dist: Math.max(0.0001, dist), hit: hit, side: side, wallType: wallType, mapX: mapX, mapY: mapY };
  }

  function hasLineOfSight(grid, ax, ay, bx, by) {
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.001) return true;
    const ray = castRay(grid, ax, ay, Math.atan2(dy, dx), dist);
    return !ray.hit || ray.dist >= dist - 0.05;
  }

  // ---------------------------------------------------------------------------
  // Path finding (A* on the map grid, 4 directions)
  // ---------------------------------------------------------------------------
  function nearestOpenCell(grid, cx, cy) {
    const w = grid[0].length;
    const h = grid.length;
    if (cx >= 0 && cy >= 0 && cx < w && cy < h && grid[cy][cx] === 0) return { x: cx, y: cy };
    const seen = new Set();
    const queue = [{ x: clamp(cx, 0, w - 1), y: clamp(cy, 0, h - 1) }];
    seen.add(queue[0].y * w + queue[0].x);
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      if (grid[cur.y][cur.x] === 0) return { x: cur.x, y: cur.y };
      for (let i = 0; i < dirs.length; i++) {
        const nx = cur.x + dirs[i][0];
        const ny = cur.y + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const key = ny * w + nx;
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
    return null;
  }

  function findPath(grid, start, goal) {
    const w = grid[0].length;
    const h = grid.length;
    const s = nearestOpenCell(grid, Math.floor(start.x), Math.floor(start.y));
    const g = nearestOpenCell(grid, Math.floor(goal.x), Math.floor(goal.y));
    if (!s || !g) return [];
    if (s.x === g.x && s.y === g.y) return [];

    const startKey = s.y * w + s.x;
    const goalKey = g.y * w + g.x;
    const open = [{ x: s.x, y: s.y, key: startKey, g: 0, f: Math.abs(g.x - s.x) + Math.abs(g.y - s.y) }];
    const gScore = new Map([[startKey, 0]]);
    const came = new Map();
    const closed = new Set();
    const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];

    while (open.length > 0) {
      let bestIdx = 0;
      for (let i = 1; i < open.length; i++) {
        if (open[i].f < open[bestIdx].f || (open[i].f === open[bestIdx].f && open[i].g > open[bestIdx].g)) {
          bestIdx = i;
        }
      }
      const cur = open.splice(bestIdx, 1)[0];
      if (cur.key === goalKey) {
        const path = [];
        let k = goalKey;
        while (k !== startKey) {
          const prev = came.get(k);
          if (prev == null) break;
          path.push({ x: (k % w) + 0.5, y: Math.floor(k / w) + 0.5 });
          k = prev;
        }
        path.reverse();
        return path;
      }
      if (closed.has(cur.key)) continue;
      closed.add(cur.key);
      for (let i = 0; i < dirs.length; i++) {
        const nx = cur.x + dirs[i][0];
        const ny = cur.y + dirs[i][1];
        if (nx < 0 || ny < 0 || nx >= w || ny >= h || grid[ny][nx] > 0) continue;
        const nk = ny * w + nx;
        if (closed.has(nk)) continue;
        const tentative = cur.g + 1;
        const old = gScore.get(nk);
        if (old == null || tentative < old) {
          gScore.set(nk, tentative);
          came.set(nk, cur.key);
          open.push({ x: nx, y: ny, key: nk, g: tentative, f: tentative + Math.abs(g.x - nx) + Math.abs(g.y - ny) });
        }
      }
    }
    return [];
  }

  // ---------------------------------------------------------------------------
  // State creation
  // ---------------------------------------------------------------------------
  function makePlayer() {
    return {
      x: PLAYER_SPAWN.x,
      y: PLAYER_SPAWN.y,
      angle: PLAYER_SPAWN.angle,
      pitch: 0,
      hp: PLAYER_HP,
      maxHp: PLAYER_HP,
      alive: true,
      money: START_MONEY,
      weapons: { deagle: false, ak: false },
      current: 'deagle',
      ammo: {
        deagle: { mag: 0, reserve: 0 },
        ak: { mag: 0, reserve: 0 }
      },
      fireCooldown: 0,
      autoReloadTimer: 0,
      reloadTimer: 0,
      reloadTotal: 0,
      recoil: 0,
      muzzleFlash: 0,
      hitFlash: 0,
      hitMarker: 0,
      bob: 0,
      moving: false,
      kills: 0,
      deaths: 0,
      noWeaponCooldown: 0
    };
  }

  function makeBot(index, team, spawned) {
    const spawn = BOT_SPAWNS[index % BOT_SPAWNS.length];
    const isDeagle = index === 2;
    return {
      id: index,
      name: spawn.name,
      team: team,
      x: spawned ? spawn.x : -100,
      y: spawned ? spawn.y : -100,
      angle: Math.PI / 2,
      radius: BOT_RADIUS,
      height: BOT_HEIGHT,
      hp: BOT_HP,
      maxHp: BOT_HP,
      alive: spawned,
      weapon: isDeagle ? 'deagle' : 'ak',
      damage: isDeagle ? 14 : 9,
      fireRate: isDeagle ? 1.25 : 0.92,
      accuracy: isDeagle ? 0.62 : 0.68,
      accuracyFalloff: 0.035,
      speed: 1.5 + index * 0.06,
      fireCooldown: 0.7 + index * 0.15,
      reactionTimer: 0.45,
      seesPlayer: false,
      muzzleFlash: 0,
      hitFlash: 0,
      hitMarker: 0,
      deadTimer: 0,
      path: [],
      pathTimer: 0,
      strafeDir: index % 2 === 0 ? 1 : -1,
      strafeTimer: 0.6 + index * 0.25,
      stuck: 0,
      walkPhase: 0,
      walking: false,
      alertTimer: 0,
      kills: 0
    };
  }

  function createState(opts) {
    const options = opts || {};
    const team = options.team === TEAM_T ? TEAM_T : TEAM_CT;
    const enemy = team === TEAM_CT ? TEAM_T : TEAM_CT;
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    const player = makePlayer();
    // Preview state (menu backdrop): the player holds a Deagle, no match running.
    player.weapons.deagle = true;
    player.current = 'deagle';
    player.ammo.deagle = { mag: WEAPONS.deagle.magSize, reserve: WEAPONS.deagle.reserveMax };

    const state = {
      team: team,
      enemyTeam: enemy,
      rng: rng,
      map: MAP,
      scores: { CT: 0, T: 0 },
      round: 0,
      phase: 'menu',
      phaseTimer: 0,
      roundTimer: ROUND_TIME,
      winner: null,
      lastRoundReason: null,
      matchWinner: null,
      matchOver: false,
      player: player,
      bots: BOT_SPAWNS.map(function (_, i) {
        return makeBot(i, enemy, true);
      }),
      stats: { kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, roundsPlayed: 0 },
      events: [],
      time: 0
    };
    return state;
  }

  function emit(state, type, data) {
    const ev = { type: type };
    if (data) {
      for (const k in data) {
        if (hasFlag(data, k)) ev[k] = data[k];
      }
    }
    state.events.push(ev);
  }

  function drainEvents(state) {
    const out = state.events;
    state.events = [];
    return out;
  }

  // ---------------------------------------------------------------------------
  // Round / match flow
  // ---------------------------------------------------------------------------
  function resetPlayerForRound(state) {
    const p = state.player;
    p.x = PLAYER_SPAWN.x;
    p.y = PLAYER_SPAWN.y;
    p.angle = PLAYER_SPAWN.angle;
    p.pitch = 0;
    p.hp = PLAYER_HP;
    p.alive = true;
    p.fireCooldown = 0;
    p.autoReloadTimer = 0;
    p.reloadTimer = 0;
    p.reloadTotal = 0;
    p.recoil = 0;
    p.muzzleFlash = 0;
    p.hitFlash = 0;
    p.hitMarker = 0;
    p.bob = 0;
    p.moving = false;
    p.noWeaponCooldown = 0;

    for (let i = 0; i < WEAPON_ORDER.length; i++) {
      const id = WEAPON_ORDER[i];
      if (p.weapons[id]) {
        p.ammo[id].mag = WEAPONS[id].magSize;
        p.ammo[id].reserve = WEAPONS[id].reserveMax;
      } else {
        p.ammo[id].mag = 0;
        p.ammo[id].reserve = 0;
      }
    }
    if (p.weapons.ak) p.current = 'ak';
    else if (p.weapons.deagle) p.current = 'deagle';
    else p.current = 'deagle';
  }

  function startRound(state) {
    state.round += 1;
    state.winner = null;
    state.lastRoundReason = null;
    resetPlayerForRound(state);
    state.bots = BOT_SPAWNS.map(function (_, i) {
      return makeBot(i, state.enemyTeam, true);
    });
    state.phase = 'buy';
    state.phaseTimer = BUY_TIME;
    state.roundTimer = ROUND_TIME;
    state.stats.roundsPlayed += 1;
    emit(state, 'roundStart', { round: state.round, buyTime: BUY_TIME });
  }

  function startMatch(state) {
    state.scores = { CT: 0, T: 0 };
    state.round = 0;
    state.matchWinner = null;
    state.matchOver = false;
    state.stats = { kills: 0, deaths: 0, shots: 0, hits: 0, headshots: 0, roundsPlayed: 0 };
    const p = state.player;
    p.money = START_MONEY;
    p.kills = 0;
    p.deaths = 0;
    p.weapons = { deagle: false, ak: false };
    p.ammo = { deagle: { mag: 0, reserve: 0 }, ak: { mag: 0, reserve: 0 } };
    p.current = 'deagle';
    state.events = [];
    startRound(state);
    return state;
  }

  function beginLive(state) {
    if (state.phase !== 'buy') return false;
    state.phase = 'live';
    state.roundTimer = ROUND_TIME;
    state.player.fireCooldown = 0;
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      b.fireCooldown = 0.55 + state.rng() * 0.35;
      b.reactionTimer = 0.35 + state.rng() * 0.3;
      b.seesPlayer = false;
      b.walking = false;
    }
    emit(state, 'live', { round: state.round });
    return true;
  }

  function aliveBots(state) {
    return state.bots.filter(function (b) {
      return b.alive;
    });
  }

  function endRound(state, winner, reason) {
    if (state.phase !== 'live') return;
    state.phase = 'roundEnd';
    state.phaseTimer = ROUND_END_TIME;
    state.winner = winner;
    state.lastRoundReason = reason;
    state.scores[winner] += 1;
    const playerWon = winner === state.team;
    const reward = playerWon ? WIN_REWARD : LOSS_REWARD;
    state.player.money += reward;
    state.matchOver = state.scores[winner] >= ROUNDS_TO_WIN;
    state.matchWinner = state.matchOver ? winner : null;
    emit(state, 'roundEnd', {
      winner: winner,
      reason: reason,
      playerWon: playerWon,
      reward: reward,
      score: { CT: state.scores.CT, T: state.scores.T },
      matchOver: state.matchOver
    });
  }

  // ---------------------------------------------------------------------------
  // Buying, switching, reloading
  // ---------------------------------------------------------------------------
  function buyWeapon(state, id) {
    const w = WEAPONS[id];
    const p = state.player;
    if (!w) return { ok: false, reason: "Noma'lum qurol" };
    if (state.phase !== 'buy') return { ok: false, reason: 'Xarid vaqti tugadi' };
    if (!p.alive) return { ok: false, reason: 'Siz tirik emassiz' };
    if (p.weapons[id]) return { ok: false, reason: 'Bu qurol allaqachon sizda' };
    if (p.money < w.price) return { ok: false, reason: 'Pul yetarli emas' };
    p.money -= w.price;
    p.weapons[id] = true;
    p.ammo[id] = { mag: w.magSize, reserve: w.reserveMax };
    p.current = id;
    p.reloadTimer = 0;
    p.fireCooldown = 0.25;
    p.autoReloadTimer = 0;
    emit(state, 'buy', { weapon: id, price: w.price, money: p.money });
    return { ok: true };
  }

  function selectWeapon(state, id) {
    const p = state.player;
    if (!WEAPONS[id]) return { ok: false, reason: "Noma'lum qurol" };
    if (state.phase !== 'buy' && state.phase !== 'live') return { ok: false, reason: 'Hozir qurol almashtirib bo\'lmaydi' };
    if (!p.alive) return { ok: false, reason: 'Siz tirik emassiz' };
    if (!p.weapons[id]) {
      const reason = id === 'ak' ? 'AK-47 hali sotib olinmagan' : 'Deagle hali sotib olinmagan';
      emit(state, 'noWeapon', { weapon: id, message: reason });
      return { ok: false, reason: reason };
    }
    if (p.current === id && p.reloadTimer <= 0) return { ok: true };
    p.current = id;
    p.reloadTimer = 0;
    p.reloadTotal = 0;
    p.autoReloadTimer = 0;
    p.fireCooldown = Math.max(p.fireCooldown, 0.3);
    emit(state, 'select', { weapon: id });
    return { ok: true };
  }

  function startReload(state) {
    const p = state.player;
    if (state.phase !== 'live' || !p.alive) return false;
    const id = p.current;
    const w = WEAPONS[id];
    const a = p.ammo[id];
    if (!w || !p.weapons[id] || p.reloadTimer > 0 || a.mag >= w.magSize || a.reserve <= 0) return false;
    p.reloadTimer = w.reloadTime;
    p.reloadTotal = w.reloadTime;
    p.autoReloadTimer = 0;
    emit(state, 'reloadStart', { weapon: id, duration: w.reloadTime });
    return true;
  }

  function finishReload(state) {
    const p = state.player;
    const id = p.current;
    const w = WEAPONS[id];
    const a = p.ammo[id];
    if (w && p.weapons[id] && a) {
      const need = Math.min(w.magSize - a.mag, a.reserve);
      if (need > 0) {
        a.mag += need;
        a.reserve -= need;
      }
    }
    p.reloadTimer = 0;
    p.reloadTotal = 0;
    emit(state, 'reloadEnd', { weapon: id });
  }

  // ---------------------------------------------------------------------------
  // Shooting
  // ---------------------------------------------------------------------------
  function effectiveTanPitch(player) {
    return Math.tan(player.pitch + player.recoil * RECOIL_PITCH);
  }

  // Returns the bot under the crosshair right now (used by HUD) or null.
  function getAimTarget(state) {
    const p = state.player;
    if (!p.alive || state.phase === 'menu' || state.phase === 'matchEnd') return null;
    const id = p.current;
    if (!p.weapons[id]) return null;
    const tanP = effectiveTanPitch(p);
    const dx = Math.cos(p.angle);
    const dy = Math.sin(p.angle);
    const wall = castRay(state.map, p.x, p.y, p.angle, WEAPONS[id].range);
    let best = null;
    let bestD = Math.min(wall.dist, WEAPONS[id].range);
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      if (!b.alive) continue;
      const rx = b.x - p.x;
      const ry = b.y - p.y;
      const along = rx * dx + ry * dy;
      if (along <= 0.05 || along >= bestD) continue;
      const perp = Math.abs(rx * dy - ry * dx);
      if (perp > b.radius * 1.05) continue;
      const z = EYE_Z + tanP * along;
      if (z < 0 || z > b.height) continue;
      best = b;
      bestD = along;
    }
    return best;
  }

  function killBot(state, bot, headshot) {
    bot.alive = false;
    bot.hp = 0;
    bot.deadTimer = DEATH_ANIM_TIME;
    bot.seesPlayer = false;
    bot.path = [];
    bot.walking = false;
    bot.fireCooldown = 0.2;
    const p = state.player;
    p.kills += 1;
    state.stats.kills += 1;
    if (headshot) state.stats.headshots += 1;
    p.money += KILL_REWARD;
    emit(state, 'botDeath', { id: bot.id, name: bot.name, x: bot.x, y: bot.y });
    emit(state, 'kill', {
      bot: bot.id,
      name: bot.name,
      reward: KILL_REWARD,
      headshot: !!headshot,
      money: p.money,
      kills: p.kills
    });
  }

  function firePlayer(state) {
    const p = state.player;
    if (state.phase !== 'live' || !p.alive || p.fireCooldown > 0 || p.reloadTimer > 0) return null;
    const id = p.current;
    const w = WEAPONS[id];
    const a = p.ammo[id];
    if (!w || !p.weapons[id] || !a) {
      emit(state, 'noWeapon', { message: 'Qurolingiz yo\'q. Xarid menyusidan qurol oling.' });
      return null;
    }
    if (a.mag <= 0) {
      p.fireCooldown = 0.25;
      emit(state, 'empty', { weapon: id });
      if (a.reserve > 0) startReload(state);
      return null;
    }

    a.mag -= 1;
    p.fireCooldown = w.fireRate;
    p.recoil = clamp(p.recoil + w.recoil, 0, 1);
    p.muzzleFlash = 0.07;
    state.stats.shots += 1;

    const spread = (state.rng() * 2 - 1) * w.spread;
    const shotAngle = p.angle + spread;
    const dx = Math.cos(shotAngle);
    const dy = Math.sin(shotAngle);
    const wall = castRay(state.map, p.x, p.y, shotAngle, w.range);
    const tanP = effectiveTanPitch(p);

    let target = null;
    let targetDist = Math.min(wall.dist, w.range);
    let headshot = false;
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      if (!b.alive) continue;
      const rx = b.x - p.x;
      const ry = b.y - p.y;
      const along = rx * dx + ry * dy;
      if (along <= 0.1 || along >= targetDist) continue;
      const perp = Math.abs(rx * dy - ry * dx);
      if (perp > b.radius * 0.95) continue;
      const z = EYE_Z + tanP * along;
      if (z < 0 || z > b.height) continue;
      target = b;
      targetDist = along;
      headshot = z >= HEAD_MIN_Z;
    }

    emit(state, 'shot', {
      weapon: id,
      x: p.x,
      y: p.y,
      angle: shotAngle,
      enemy: false,
      hit: !!target,
      headshot: headshot,
      dist: target ? targetDist : wall.dist
    });

    // Gunfire alerts nearby bots and forces them to re-plan their route.
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      if (!b.alive) continue;
      const bd = Math.hypot(b.x - p.x, b.y - p.y);
      if (bd < 9) {
        b.alertTimer = Math.max(b.alertTimer, 4);
        if (!b.seesPlayer) b.pathTimer = 0;
      }
    }

    let killed = false;
    if (target) {
      const damage = Math.round(w.damage * (headshot ? 2 : 1));
      target.hp -= damage;
      target.hitFlash = 0.18;
      target.alertTimer = 5;
      state.stats.hits += 1;
      p.hitMarker = 0.2;
      emit(state, 'hit', {
        bot: target.id,
        damage: damage,
        headshot: headshot,
        x: target.x,
        y: target.y,
        hp: Math.max(0, target.hp)
      });
      if (target.hp <= 0) {
        killBot(state, target, headshot);
        killed = true;
      }
    } else if (wall.hit) {
      emit(state, 'impact', {
        x: p.x + dx * wall.dist,
        y: p.y + dy * wall.dist,
        angle: shotAngle,
        wall: wall.wallType
      });
    }

    if (a.mag === 0) {
      p.autoReloadTimer = 0.35;
      emit(state, 'empty', { weapon: id });
    }
    return { hit: !!target, killed: killed, headshot: headshot };
  }

  // ---------------------------------------------------------------------------
  // Bots
  // ---------------------------------------------------------------------------
  function moveBot(state, bot, dx, dy) {
    const res = moveWithCollision(state.map, bot.x, bot.y, dx, dy, bot.radius);
    bot.x = res.x;
    bot.y = res.y;
    if (res.moved > 0.0002) {
      bot.walkPhase += res.moved * 5.2;
    }
    return res.moved;
  }

  function botFire(state, bot, dist) {
    const p = state.player;
    if (!p.alive) return;
    bot.fireCooldown = bot.fireRate * (0.85 + state.rng() * 0.35);
    bot.muzzleFlash = 0.09;
    let acc = clamp(bot.accuracy - dist * bot.accuracyFalloff, 0.16, 0.72);
    if (p.moving) acc *= 0.8;
    const hit = state.rng() < acc;
    let shotAngle = bot.angle;
    if (!hit) {
      shotAngle = bot.angle + (state.rng() < 0.5 ? -1 : 1) * (0.14 + state.rng() * 0.2);
    } else {
      shotAngle = Math.atan2(p.y - bot.y, p.x - bot.x);
    }
    emit(state, 'botShot', {
      bot: bot.id,
      weapon: bot.weapon,
      x: bot.x,
      y: bot.y,
      angle: shotAngle,
      hit: hit,
      dist: dist
    });
    if (!hit) return;
    const dmg = bot.damage;
    p.hp = Math.max(0, p.hp - dmg);
    p.hitFlash = 0.5;
    emit(state, 'playerHit', { damage: dmg, hp: p.hp, bot: bot.id });
    if (p.hp <= 0) {
      p.alive = false;
      p.hp = 0;
      p.deaths += 1;
      p.reloadTimer = 0;
      p.reloadTotal = 0;
      p.autoReloadTimer = 0;
      state.stats.deaths += 1;
      bot.kills += 1;
      emit(state, 'playerDeath', { by: bot.name, bot: bot.id });
    }
  }

  function updateBots(state, dt) {
    const p = state.player;
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      if (!b.alive) continue;
      b.fireCooldown = Math.max(0, b.fireCooldown - dt);
      b.muzzleFlash = Math.max(0, b.muzzleFlash - dt);
      b.hitFlash = Math.max(0, b.hitFlash - dt);

      const dx = p.x - b.x;
      const dy = p.y - b.y;
      const dist = Math.hypot(dx, dy);
      const los = p.alive && dist <= BOT_VISION && hasLineOfSight(state.map, b.x, b.y, p.x, p.y);

      if (los) {
        if (!b.seesPlayer) {
          b.seesPlayer = true;
          b.reactionTimer = 0.32 + state.rng() * 0.3;
        }
        b.alertTimer = Math.max(b.alertTimer, 3);
      } else {
        b.seesPlayer = false;
      }

      if (los && dist <= BOT_ATTACK_RANGE) {
        // --- Combat: face the player, close in a little / strafe, shoot. ---
        b.walking = false;
        const targetAngle = Math.atan2(dy, dx);
        b.angle = turnToward(b.angle, targetAngle, 6.5 * dt);
        b.reactionTimer = Math.max(0, b.reactionTimer - dt);

        b.strafeTimer -= dt;
        if (b.strafeTimer <= 0) {
          b.strafeDir = state.rng() < 0.5 ? -1 : 1;
          b.strafeTimer = 0.8 + state.rng() * 1.1;
        }
        const fx = Math.cos(targetAngle);
        const fy = Math.sin(targetAngle);
        const rx = -Math.sin(targetAngle);
        const ry = Math.cos(targetAngle);
        let mx;
        let my;
        let sp = b.speed;
        if (dist > 6.0) {
          mx = fx * 0.85 + rx * b.strafeDir * 0.35;
          my = fy * 0.85 + ry * b.strafeDir * 0.35;
          sp = b.speed * 0.62;
        } else if (dist < 3.4) {
          mx = -fx * 0.7 + rx * b.strafeDir * 0.55;
          my = -fy * 0.7 + ry * b.strafeDir * 0.55;
          sp = b.speed * 0.68;
        } else {
          mx = rx * b.strafeDir + fx * 0.15;
          my = ry * b.strafeDir + fy * 0.15;
          sp = b.speed * 0.72;
        }
        const vx = mx * sp * dt;
        const vy = my * sp * dt;
        const moved = moveBot(state, b, vx, vy);
        b.walking = true;
        if (moved < sp * dt * 0.15) {
          // Blocked while strafing: immediately switch strafe direction.
          b.stuck += dt;
          if (b.stuck > 0.2) {
            b.strafeDir *= -1;
            b.strafeTimer = 0.7 + state.rng() * 0.7;
            b.stuck = 0;
          }
        } else {
          b.stuck = 0;
        }

        const diff = Math.abs(angleDiff(targetAngle, b.angle));
        if (b.reactionTimer <= 0 && b.fireCooldown <= 0 && diff < 0.22) {
          botFire(state, b, dist);
        }
      } else {
        // --- Navigation: follow an A* path toward the player's cell. ---
        b.pathTimer -= dt;
        if (b.pathTimer <= 0) {
          b.path = findPath(state.map, { x: b.x, y: b.y }, { x: p.x, y: p.y });
          b.pathTimer = b.path.length === 0 ? 0.25 : 0.65 + state.rng() * 0.45;
        }
        while (b.path.length > 0) {
          const wp = b.path[0];
          if (Math.hypot(wp.x - b.x, wp.y - b.y) < 0.16) b.path.shift();
          else break;
        }
        if (b.path.length > 0) {
          const wp = b.path[0];
          const wx = wp.x - b.x;
          const wy = wp.y - b.y;
          const wl = Math.hypot(wx, wy) || 1;
          const targetAngle = Math.atan2(wy, wx);
          b.angle = turnToward(b.angle, targetAngle, 7.5 * dt);
          const sp = b.speed;
          let vx = (wx / wl) * sp * dt;
          let vy = (wy / wl) * sp * dt;
          // Keep a little space between bots so they do not stack in corridors.
          for (let j = 0; j < state.bots.length; j++) {
            const o = state.bots[j];
            if (o === b || !o.alive) continue;
            const ox = b.x - o.x;
            const oy = b.y - o.y;
            const od = Math.hypot(ox, oy);
            if (od > 0.001 && od < 0.58) {
              vx += (ox / od) * 0.6 * dt;
              vy += (oy / od) * 0.6 * dt;
            }
          }
          const moved = moveBot(state, b, vx, vy);
          b.walking = true;
          if (moved < sp * dt * 0.15) {
            b.stuck += dt;
            if (b.stuck > 0.35) {
              b.pathTimer = 0;
              b.stuck = 0;
              b.strafeDir *= -1;
            }
          } else {
            b.stuck = 0;
          }
        } else {
          b.walking = false;
          const face = Math.atan2(dy, dx);
          b.angle = turnToward(b.angle, face, 5 * dt);
        }
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Player update + main update
  // ---------------------------------------------------------------------------
  function updatePlayerMovement(state, dt, input) {
    const p = state.player;
    let f = Number(input.forward) || 0;
    let s = Number(input.strafe) || 0;
    if (Math.abs(f) < 0.06) f = 0;
    if (Math.abs(s) < 0.06) s = 0;
    const len = Math.hypot(f, s);
    if (len > 1) {
      f /= len;
      s /= len;
    }
    const dirX = Math.cos(p.angle);
    const dirY = Math.sin(p.angle);
    const rightX = -dirY;
    const rightY = dirX;
    const dx = (dirX * f + rightX * s) * PLAYER_SPEED * dt;
    const dy = (dirY * f + rightY * s) * PLAYER_SPEED * dt;
    const res = moveWithCollision(state.map, p.x, p.y, dx, dy, PLAYER_RADIUS);
    p.x = res.x;
    p.y = res.y;
    p.moving = res.moved > 0.0005;
    if (p.moving) p.bob += res.moved * 4.6;
  }

  function update(state, dt, input) {
    const step = clamp(Number(dt) || 0, 0, 0.05);
    const inp = input || {};
    state.time += step;
    const p = state.player;

    // Timers / visual decay that run in every phase.
    p.fireCooldown = Math.max(0, p.fireCooldown - step);
    p.muzzleFlash = Math.max(0, p.muzzleFlash - step);
    p.hitFlash = Math.max(0, p.hitFlash - step);
    p.hitMarker = Math.max(0, p.hitMarker - step);
    p.noWeaponCooldown = Math.max(0, p.noWeaponCooldown - step);
    p.recoil = Math.max(0, p.recoil - step * 4.2);
    for (let i = 0; i < state.bots.length; i++) {
      const b = state.bots[i];
      b.hitFlash = Math.max(0, b.hitFlash - step);
      b.muzzleFlash = Math.max(0, b.muzzleFlash - step);
      if (!b.alive) b.deadTimer = Math.max(0, b.deadTimer - step);
    }

    if (state.phase === 'buy') {
      if (p.reloadTimer > 0) {
        p.reloadTimer = Math.max(0, p.reloadTimer - step);
        if (p.reloadTimer === 0) finishReload(state);
      }
      state.phaseTimer -= step;
      if (state.phaseTimer <= 0) beginLive(state);
      return;
    }

    if (state.phase === 'roundEnd') {
      state.phaseTimer -= step;
      if (state.phaseTimer <= 0) {
        if (state.matchOver) {
          state.phase = 'matchEnd';
          emit(state, 'matchEnd', {
            winner: state.matchWinner,
            playerWon: state.matchWinner === state.team,
            score: { CT: state.scores.CT, T: state.scores.T }
          });
        } else {
          startRound(state);
        }
      }
      return;
    }

    if (state.phase !== 'live') return;

    state.roundTimer = Math.max(0, state.roundTimer - step);

    // ------- Player -------
    if (p.alive) {
      p.angle = normalizeAngle(p.angle + (Number(inp.turn) || 0) * 2.4 * step);
      p.pitch = clamp(p.pitch + (Number(inp.pitchTurn) || 0) * 1.3 * step, -0.26, 0.26);
      updatePlayerMovement(state, step, inp);

      if (p.reloadTimer > 0) {
        p.reloadTimer = Math.max(0, p.reloadTimer - step);
        if (p.reloadTimer === 0) finishReload(state);
      }

      if (p.autoReloadTimer > 0) {
        p.autoReloadTimer -= step;
        if (p.autoReloadTimer <= 0) {
          p.autoReloadTimer = 0;
          startReload(state);
        }
      }

      const w = WEAPONS[p.current];
      const wantsFire = !!(inp.firePressed || (inp.fireHeld && w && w.auto));
      const id = p.current;
      if (!p.weapons[id]) {
        if (inp.firePressed && p.noWeaponCooldown <= 0) {
          p.noWeaponCooldown = 0.6;
          emit(state, 'noWeapon', { message: "Qurolingiz yo'q. Xarid menyusidan qurol oling." });
        }
      } else if (wantsFire && p.reloadTimer <= 0 && p.fireCooldown <= 0) {
        firePlayer(state);
      }
    } else {
      p.moving = false;
    }

    // ------- Bots -------
    if (p.alive) updateBots(state, step);

    // ------- Round result -------
    if (!p.alive) {
      endRound(state, state.enemyTeam, 'player_down');
    } else if (aliveBots(state).length === 0) {
      endRound(state, state.team, 'elimination');
    } else if (state.roundTimer <= 0) {
      const enemyHp = aliveBots(state).reduce(function (sum, b) {
        return sum + b.hp;
      }, 0);
      if (p.hp >= enemyHp) endRound(state, state.team, 'time');
      else endRound(state, state.enemyTeam, 'time');
    }
  }

  return {
    // constants
    ROUNDS_TO_WIN: ROUNDS_TO_WIN,
    ROUND_TIME: ROUND_TIME,
    BUY_TIME: BUY_TIME,
    ROUND_END_TIME: ROUND_END_TIME,
    START_MONEY: START_MONEY,
    KILL_REWARD: KILL_REWARD,
    WIN_REWARD: WIN_REWARD,
    LOSS_REWARD: LOSS_REWARD,
    PLAYER_HP: PLAYER_HP,
    PLAYER_SPEED: PLAYER_SPEED,
    PLAYER_RADIUS: PLAYER_RADIUS,
    BOT_RADIUS: BOT_RADIUS,
    BOT_HP: BOT_HP,
    BOT_HEIGHT: BOT_HEIGHT,
    BOT_VISION: BOT_VISION,
    BOT_ATTACK_RANGE: BOT_ATTACK_RANGE,
    BOT_COUNT: BOT_COUNT,
    DEATH_ANIM_TIME: DEATH_ANIM_TIME,
    RECOIL_PITCH: RECOIL_PITCH,
    EYE_Z: EYE_Z,
    FOV: FOV,
    TEAM_CT: TEAM_CT,
    TEAM_T: TEAM_T,
    MAP: MAP,
    MAP_ROWS: MAP_ROWS,
    MAP_WIDTH: MAP_WIDTH,
    MAP_HEIGHT: MAP_HEIGHT,
    PLAYER_SPAWN: PLAYER_SPAWN,
    BOT_SPAWNS: BOT_SPAWNS,
    WEAPONS: WEAPONS,
    WEAPON_ORDER: WEAPON_ORDER,
    // helpers
    clamp: clamp,
    normalizeAngle: normalizeAngle,
    angleDiff: angleDiff,
    isWall: isWall,
    circleHitsWall: circleHitsWall,
    moveWithCollision: moveWithCollision,
    castRay: castRay,
    hasLineOfSight: hasLineOfSight,
    findPath: findPath,
    effectiveTanPitch: effectiveTanPitch,
    getAimTarget: getAimTarget,
    // state / flow
    createState: createState,
    startMatch: startMatch,
    startRound: startRound,
    beginLive: beginLive,
    endRound: endRound,
    buyWeapon: buyWeapon,
    selectWeapon: selectWeapon,
    startReload: startReload,
    firePlayer: firePlayer,
    update: update,
    aliveBots: aliveBots,
    drainEvents: drainEvents
  };
});
