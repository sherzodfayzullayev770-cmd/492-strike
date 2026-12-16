'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');

const MID = () => 0.5; // deterministic "no spread" random

function newState(opts) {
  return C.createState(Object.assign({ rng: MID }, opts || {}));
}

function freezeBots(state) {
  for (const b of state.bots) {
    b.fireCooldown = 9999;
    b.reactionTimer = 9999;
    b.speed = 0;
    b.fireRate = 9999;
  }
}

function buyAndGoLive(state, weapons) {
  C.startMatch(state);
  for (const id of weapons || []) {
    const res = C.buyWeapon(state, id);
    assert.equal(res.ok, true, 'buy ' + id + ': ' + res.reason);
  }
  C.beginLive(state);
}

function drainTypes(state) {
  return C.drainEvents(state).map((e) => e.type);
}

test('map is a valid 24x24 arena with open spawns and reachable bots', () => {
  assert.equal(C.MAP_ROWS.length, 24);
  for (const row of C.MAP_ROWS) assert.equal(row.length, 24);
  assert.equal(C.isWall(C.MAP, C.PLAYER_SPAWN.x, C.PLAYER_SPAWN.y), false);
  assert.equal(C.isWall(C.MAP, 0.5, 0.5), true);
  assert.equal(C.isWall(C.MAP, -1, 5), true);

  for (const spawn of C.BOT_SPAWNS) {
    assert.equal(C.isWall(C.MAP, spawn.x, spawn.y), false, spawn.name + ' spawn must be open');
    const path = C.findPath(C.MAP, C.PLAYER_SPAWN, spawn);
    assert.ok(path.length > 0, 'path to ' + spawn.name);
    let prev = { x: C.PLAYER_SPAWN.x, y: C.PLAYER_SPAWN.y };
    for (const wp of path) {
      assert.equal(C.isWall(C.MAP, wp.x, wp.y), false, 'waypoint must be on a floor cell');
      assert.equal(Math.abs(wp.x - prev.x) + Math.abs(wp.y - prev.y), 1, 'waypoints are 4-neighbours');
      prev = wp;
    }
    assert.deepEqual(
      { x: Math.floor(prev.x), y: Math.floor(prev.y) },
      { x: Math.floor(spawn.x), y: Math.floor(spawn.y) },
      'path ends at the bot spawn cell'
    );
  }
});

test('line of sight is blocked by walls and open along clear corridors', () => {
  assert.equal(C.hasLineOfSight(C.MAP, 8.5, 11.5, 10.5, 11.5), false);
  assert.equal(C.hasLineOfSight(C.MAP, 10.5, 11.5, 13.5, 11.5), true);
  assert.equal(C.hasLineOfSight(C.MAP, 11.5, 21.5, 11.5, 16.5), true);
  assert.equal(C.hasLineOfSight(C.MAP, 2.5, 3.5, 5.5, 3.5), false);
});

test('match starts with buy phase, correct money and empty loadout', () => {
  const state = newState();
  C.startMatch(state);
  assert.equal(state.phase, 'buy');
  assert.equal(state.round, 1);
  assert.equal(state.phaseTimer, C.BUY_TIME);
  assert.equal(state.player.hp, C.PLAYER_HP);
  assert.equal(state.player.money, C.START_MONEY);
  assert.deepEqual(state.player.weapons, { deagle: false, ak: false });
  assert.deepEqual(state.scores, { CT: 0, T: 0 });
  assert.equal(C.aliveBots(state).length, C.BOT_COUNT);
  for (const b of state.bots) assert.equal(b.hp, C.BOT_HP);
});

test('buying: Deagle for $700 works, AK is blocked by money, no shooting in buy phase', () => {
  const state = newState();
  C.startMatch(state);

  const akFail = C.buyWeapon(state, 'ak');
  assert.equal(akFail.ok, false);
  assert.equal(state.player.money, 800);

  const deagle = C.buyWeapon(state, 'deagle');
  assert.equal(deagle.ok, true);
  assert.equal(state.player.money, 100);
  assert.equal(state.player.current, 'deagle');
  assert.deepEqual(state.player.ammo.deagle, { mag: 7, reserve: 21 });

  assert.equal(C.buyWeapon(state, 'deagle').ok, false, 'cannot buy the same weapon twice');
  assert.equal(C.buyWeapon(state, 'ak').ok, false, 'not enough money after Deagle');
  assert.equal(C.selectWeapon(state, 'ak').ok, false, 'AK was not bought');

  assert.equal(C.firePlayer(state), null, 'cannot fire while frozen in buy phase');
  assert.equal(state.player.ammo.deagle.mag, 7);

  assert.equal(C.beginLive(state), true);
  assert.equal(state.phase, 'live');
  const firstShot = C.firePlayer(state);
  assert.ok(firstShot, 'can fire once live starts');
  assert.equal(state.player.ammo.deagle.mag, 6);
});

test('buying both weapons, switching with slots, and round-start ammo refill', () => {
  const state = newState();
  C.startMatch(state);
  state.player.money = 5000;

  assert.equal(C.buyWeapon(state, 'deagle').ok, true);
  assert.equal(C.buyWeapon(state, 'ak').ok, true);
  assert.equal(state.player.money, 5000 - 700 - 2700);
  assert.equal(state.player.current, 'ak');
  assert.deepEqual(state.player.ammo.ak, { mag: 30, reserve: 90 });

  assert.equal(C.selectWeapon(state, 'deagle').ok, true);
  assert.equal(state.player.current, 'deagle');
  assert.equal(C.selectWeapon(state, 'ak').ok, true);
  assert.equal(state.player.current, 'ak');

  C.beginLive(state);
  state.player.ammo.ak.mag = 2;
  state.player.ammo.ak.reserve = 1;
  state.player.hp = 12;

  // End the round instantly, then let the post-round timer start round 2.
  freezeBots(state);
  for (const b of state.bots) b.alive = false;
  C.update(state, 0.016, {});
  assert.equal(state.phase, 'roundEnd');
  for (let i = 0; i < 120 && state.phase === 'roundEnd'; i++) C.update(state, 0.05, {});
  assert.equal(state.phase, 'buy');
  assert.equal(state.round, 2);
  assert.equal(state.player.hp, 100);
  assert.deepEqual(state.player.ammo.ak, { mag: 30, reserve: 90 });
  assert.equal(state.player.current, 'ak');
});

test('player movement: WASD-style forward, strafe, turning, wall collision', () => {
  const state = newState();
  buyAndGoLive(state, []);
  freezeBots(state);
  const p = state.player;
  const startY = p.y;
  for (let i = 0; i < 10; i++) C.update(state, 0.05, { forward: 1 });
  assert.ok(p.y < startY - 1.0, 'forward moves north from spawn');
  assert.equal(p.moving, true);

  const beforeX = p.x;
  for (let i = 0; i < 6; i++) C.update(state, 0.05, { strafe: 1 });
  assert.ok(p.x > beforeX + 0.4, 'strafe right moves east when facing north');

  // Turn right (clockwise) with the keyboard turn input while stationary.
  const a0 = p.angle;
  C.update(state, 0.05, { turn: 1 });
  assert.ok(p.angle > a0, 'turn input rotates the view');

  // Walk into the outer west wall and check that we never enter it.
  p.x = 1.5;
  p.y = 19.5;
  p.angle = Math.PI;
  for (let i = 0; i < 30; i++) C.update(state, 0.05, { forward: 1 });
  assert.ok(p.x >= 1 + C.PLAYER_RADIUS - 0.02, 'player stops at the wall');
  assert.equal(C.circleHitsWall(C.MAP, p.x, p.y, C.PLAYER_RADIUS - 0.01), false);
});

test('Deagle: 2 body hits kill a bot, kill reward, and last bot ends the round', () => {
  const state = newState();
  buyAndGoLive(state, ['deagle']);
  freezeBots(state);
  const p = state.player;

  p.x = 11.5;
  p.y = 21.5;
  p.angle = -Math.PI / 2;
  p.pitch = 0;
  const spots = [
    { x: 11.5, y: 19.5 },
    { x: 11.5, y: 18.0 },
    { x: 11.5, y: 16.5 }
  ];
  state.bots.forEach((b, i) => {
    b.x = spots[i].x;
    b.y = spots[i].y;
    b.hp = C.BOT_HP;
    b.alive = true;
    b.angle = Math.PI / 2;
  });

  let expectedMoney = state.player.money;
  for (let i = 0; i < 3; i++) {
    const bot = state.bots[i];
    p.fireCooldown = 0;
    p.recoil = 0;
    p.reloadTimer = 0;
    C.drainEvents(state);
    const first = C.firePlayer(state);
    assert.equal(first.hit, true, 'first hit on bot ' + i);
    assert.equal(first.killed, false);
    assert.equal(bot.hp, C.BOT_HP - 52);

    p.fireCooldown = 0;
    p.recoil = 0;
    const eventsBefore = state.events.length;
    const second = C.firePlayer(state);
    assert.equal(second.hit, true, 'second hit on bot ' + i);
    assert.equal(second.killed, true, 'second Deagle hit kills bot ' + i);
    assert.equal(bot.alive, false);
    const kill = state.events.slice(eventsBefore).find((e) => e.type === 'kill');
    assert.ok(kill, 'kill event emitted');
    assert.equal(kill.name, bot.name);
    assert.equal(kill.reward, C.KILL_REWARD);
    expectedMoney += C.KILL_REWARD;
    assert.equal(p.money, expectedMoney);

    if (i < 2) {
      C.update(state, 0.016, {});
      assert.equal(state.phase, 'live', 'round continues while bots remain');
    }
  }

  assert.equal(state.stats.kills, 3);
  assert.equal(state.stats.shots, 6);
  assert.equal(state.stats.hits, 6);
  C.drainEvents(state);
  C.update(state, 0.016, {});

  assert.equal(state.phase, 'roundEnd');
  assert.equal(state.scores[state.team], 1);
  assert.equal(state.scores[state.enemyTeam], 0);
  assert.equal(state.lastRoundReason, 'elimination');
  assert.equal(p.money, 100 + 3 * C.KILL_REWARD + C.WIN_REWARD);
  const end = state.events.find((e) => e.type === 'roundEnd');
  assert.ok(end);
  assert.equal(end.playerWon, true);
  assert.equal(end.reward, C.WIN_REWARD);
  assert.equal(end.score.CT + end.score.T, 1);
});

test('AK-47: automatic fire, 3 body hits kill, rate limit and magazine limit', () => {
  const state = newState();
  C.startMatch(state);
  state.player.money = 5000;
  assert.equal(C.buyWeapon(state, 'ak').ok, true);
  C.beginLive(state);
  freezeBots(state);

  const p = state.player;
  p.x = 11.5;
  p.y = 21.5;
  p.angle = -Math.PI / 2;
  p.pitch = 0;
  state.bots.forEach((b, i) => {
    b.alive = i === 0;
    b.x = 11.5;
    b.y = 18.5;
    b.hp = C.BOT_HP;
  });

  const bot = state.bots[0];
  p.fireCooldown = 0;
  p.recoil = 0;
  const s1 = C.firePlayer(state);
  assert.equal(s1.hit, true);
  assert.equal(bot.hp, 66);
  assert.equal(p.ammo.ak.mag, 29);

  // Still cooling down: an immediate second shot is refused.
  assert.equal(C.firePlayer(state), null);
  assert.equal(p.ammo.ak.mag, 29);

  p.fireCooldown = 0;
  p.recoil = 0;
  const s2 = C.firePlayer(state);
  assert.equal(s2.hit, true);
  assert.equal(bot.hp, 32);
  assert.equal(s2.killed, false);

  p.fireCooldown = 0;
  p.recoil = 0;
  const s3 = C.firePlayer(state);
  assert.equal(s3.hit, true);
  assert.equal(s3.killed, true);
  assert.equal(bot.alive, false);

  // Hold-to-fire (auto) fires once per cooldown, not every frame.
  const p2 = newState();
  C.startMatch(p2);
  p2.player.money = 5000;
  assert.equal(C.buyWeapon(p2, 'ak').ok, true);
  C.beginLive(p2);
  freezeBots(p2);
  p2.bots.forEach((b) => (b.alive = false));
  p2.bots[0].alive = true;
  p2.bots[0].x = 11.5;
  p2.bots[0].y = 19.5;
  p2.bots[0].hp = 100000;
  let shots = 0;
  for (let i = 0; i < 30; i++) {
    C.update(p2, 0.05, { fireHeld: true });
    shots += p2.events.filter((e) => e.type === 'shot').length;
    p2.events.length = 0;
  }
  // 1.5 seconds with 0.05s frames and a 0.115s cooldown: about 10 shots (never 30).
  assert.ok(shots >= 9 && shots <= 11, 'auto fire cadence, got ' + shots);
});

test('headshot: aiming at the head deals double damage', () => {
  const state = newState();
  C.startMatch(state);
  state.player.money = 5000;
  C.buyWeapon(state, 'deagle');
  C.beginLive(state);
  freezeBots(state);
  const p = state.player;
  p.x = 11.5;
  p.y = 21.5;
  p.angle = -Math.PI / 2;
  // tan(pitch) * 3.0 = 0.24 -> z = 0.74 (head zone starts at 0.72)
  p.pitch = Math.atan(0.08);
  state.bots.forEach((b, i) => {
    b.alive = i === 0;
    b.x = 11.5;
    b.y = 18.5;
    b.hp = C.BOT_HP;
  });
  p.fireCooldown = 0;
  p.recoil = 0;
  const res = C.firePlayer(state);
  assert.equal(res.hit, true);
  assert.equal(res.headshot, true);
  assert.equal(res.killed, true);
  assert.equal(state.bots[0].hp, 0, '104 damage kills a 100 HP bot and HP floors at zero');
  assert.equal(state.stats.headshots, 1);
  const kill = state.events.find((e) => e.type === 'kill');
  assert.equal(kill.headshot, true);
});

test('reload: R starts reload, ammo moves from reserve to magazine after reload time', () => {
  const state = newState();
  buyAndGoLive(state, ['deagle']);
  freezeBots(state);
  const p = state.player;
  p.x = 11.5;
  p.y = 21.5;
  p.angle = 0; // facing a wall; no bots in the way
  for (const b of state.bots) {
    b.x = 5.5;
    b.y = 3.5;
  }

  for (let i = 0; i < 7; i++) {
    p.fireCooldown = 0;
    p.recoil = 0;
    p.reloadTimer = 0;
    p.autoReloadTimer = 0;
    p.ammo.deagle.mag = Math.max(1, p.ammo.deagle.mag);
    const res = C.firePlayer(state);
    if (res) assert.equal(res.hit, false);
  }
  assert.equal(p.ammo.deagle.mag, 0);
  assert.ok(p.autoReloadTimer > 0, 'empty gun schedules an automatic reload');
  assert.equal(C.startReload(state), true);
  assert.ok(p.reloadTimer > 0);
  assert.equal(C.startReload(state), false, 'already reloading');
  assert.equal(C.selectWeapon(state, 'ak').ok, false);

  // Switching cancels reload cleanly.
  for (let i = 0; i < Math.ceil(C.WEAPONS.deagle.reloadTime / 0.05) + 2; i++) {
    C.update(state, 0.05, {});
  }
  assert.equal(p.reloadTimer, 0);
  assert.deepEqual(p.ammo.deagle, { mag: 7, reserve: 14 });
  assert.ok(state.events.some((e) => e.type === 'reloadEnd'));
});

test('bots shoot the player; losing all HP ends the round for the enemy team', () => {
  const state = newState();
  buyAndGoLive(state, ['deagle']);
  const p = state.player;
  // Open corridor on row 19 so the bot can strafe without losing sight.
  p.x = 7.5;
  p.y = 19.5;
  p.angle = 0;
  state.bots[0].x = 10.5;
  state.bots[0].y = 19.5;
  state.bots[0].angle = Math.PI;
  state.bots[0].fireCooldown = 0;
  state.bots[0].reactionTimer = 0;
  state.bots[1].alive = false;
  state.bots[2].alive = false;
  // RNG 0: every bot shot hits, every decision is deterministic.
  state.rng = () => 0;

  let hitEvents = 0;
  let death = null;
  let guard = 0;
  while (state.phase === 'live' && guard < 800) {
    C.update(state, 0.05, {});
    hitEvents += state.events.filter((e) => e.type === 'playerHit').length;
    death = state.events.find((e) => e.type === 'playerDeath') || death;
    state.events.length = 0;
    guard++;
  }

  assert.equal(state.phase, 'roundEnd');
  assert.equal(p.alive, false);
  assert.equal(p.hp, 0);
  assert.ok(hitEvents >= 7, 'bots landed several hits, got ' + hitEvents);
  assert.equal(state.winner, state.enemyTeam);
  assert.equal(state.lastRoundReason, 'player_down');
  assert.equal(state.scores[state.enemyTeam], 1);
  assert.equal(p.money, 100 + C.LOSS_REWARD);
  assert.ok(death, 'playerDeath event emitted');
  assert.equal(death.by, state.bots[0].name);
});

test('bots actually path towards the player when they have no line of sight', () => {
  const state = newState();
  buyAndGoLive(state, ['deagle']);
  const p = state.player;
  p.x = 11.5;
  p.y = 21.5;
  // Freeze shooting so only movement matters.
  for (const b of state.bots) {
    b.fireCooldown = 9999;
    b.fireRate = 9999;
  }
  state.bots.forEach((b, i) => {
    // Put bots at the far top corners; they must navigate around walls.
    b.x = i === 0 ? 2.5 : i === 1 ? 21.5 : 11.5;
    b.y = i === 0 ? 2.5 : i === 1 ? 2.5 : 10.5;
  });
  const before = state.bots.map((b) => ({ x: b.x, y: b.y }));
  for (let i = 0; i < 400; i++) C.update(state, 0.05, {});
  assert.equal(state.phase, 'live', 'player should still be alive (bots cannot shoot)');
  state.bots.forEach((b, i) => {
    const moved = Math.hypot(b.x - before[i].x, b.y - before[i].y);
    assert.ok(moved > 1.0, b.name + ' moved along a path, moved=' + moved.toFixed(2));
    assert.equal(C.circleHitsWall(C.MAP, b.x, b.y, b.radius - 0.02), false, b.name + ' is not inside a wall');
  });
});

test('timeout: team with more total HP wins the round', () => {
  const s1 = newState();
  buyAndGoLive(s1, ['deagle']);
  freezeBots(s1);
  s1.player.hp = 80;
  s1.bots.forEach((b) => (b.hp = 20));
  s1.roundTimer = 0.01;
  C.update(s1, 0.05, {});
  assert.equal(s1.phase, 'roundEnd');
  assert.equal(s1.winner, s1.team);
  assert.equal(s1.lastRoundReason, 'time');

  const s2 = newState();
  buyAndGoLive(s2, ['deagle']);
  freezeBots(s2);
  s2.player.hp = 30;
  s2.roundTimer = 0.01;
  C.update(s2, 0.05, {});
  assert.equal(s2.phase, 'roundEnd');
  assert.equal(s2.winner, s2.enemyTeam);
  assert.equal(s2.lastRoundReason, 'time');
});

test('full match: first to 7 round wins takes the match; round state resets correctly', () => {
  const state = newState({ team: 'T' });
  C.startMatch(state);
  assert.equal(state.team, 'T');
  assert.equal(state.enemyTeam, 'CT');
  assert.equal(state.bots[0].team, 'CT');
  C.drainEvents(state);

  for (let r = 1; r <= C.ROUNDS_TO_WIN; r++) {
    assert.equal(state.phase, 'buy', 'round ' + r + ' starts in buy phase');
    assert.equal(state.round, r);
    assert.equal(state.player.hp, 100);
    assert.equal(C.aliveBots(state).length, C.BOT_COUNT);
    C.beginLive(state);
    freezeBots(state);
    for (const b of state.bots) b.alive = false;
    C.update(state, 0.016, {});
    assert.equal(state.phase, 'roundEnd', 'round ' + r + ' ends when all bots are down');
    assert.equal(state.scores.T, r);
    assert.equal(state.scores.CT, 0);

    if (r < C.ROUNDS_TO_WIN) {
      assert.equal(state.matchOver, false);
      let guard = 0;
      while (state.phase === 'roundEnd' && guard < 200) {
        C.update(state, 0.05, {});
        guard++;
      }
      assert.equal(state.phase, 'buy', 'next round starts after the banner');
    }
  }

  assert.equal(state.matchOver, true);
  assert.equal(state.matchWinner, 'T');
  let guard = 0;
  while (state.phase === 'roundEnd' && guard < 200) {
    C.update(state, 0.05, {});
    guard++;
  }
  assert.equal(state.phase, 'matchEnd');
  assert.equal(state.round, C.ROUNDS_TO_WIN, 'no extra round after match point');
  const end = state.events.find((e) => e.type === 'matchEnd');
  assert.ok(end);
  assert.equal(end.playerWon, true);
  assert.equal(end.winner, 'T');
  assert.deepEqual(end.score, { CT: 0, T: C.ROUNDS_TO_WIN });
  assert.equal(state.player.money, C.START_MONEY + C.ROUNDS_TO_WIN * C.WIN_REWARD);
});

test('preview state for the menu is harmless: no updates, no round running', () => {
  const state = newState();
  assert.equal(state.phase, 'menu');
  assert.equal(state.round, 0);
  assert.equal(state.player.weapons.deagle, true);
  C.update(state, 0.05, { forward: 1, fireHeld: true, firePressed: true });
  assert.equal(state.phase, 'menu');
  assert.equal(state.player.ammo.deagle.mag, 7);
  assert.equal(state.player.moving, false);
});
