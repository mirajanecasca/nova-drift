// NOVA DRIFT — the world: one ship against escalating waves of void creatures in a
// bounded arena. Fixed-step simulation (STEP seconds per call) driven by a seeded
// random stream, so the same seed and the same inputs always replay the same game.
// Controls per step: { mx, my } movement, { ax, ay } aim point, firing, dash.
import { ENEMY, FIELD, ORB, PICKUP, PLAYER, SCORING, STEP, WAVES } from './config.js';

export const EVENT_NONE = 0;
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WAVE_CLEAR = 4;
export const EVENT_KILL = 8;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function createWorld(random) {
  const state = freshState();

  function freshState() {
    return {
      time: 0,
      score: 0,
      lives: PLAYER.lives,
      wave: 0,
      combo: 1,
      chain: 0,
      chainTimer: 0,
      kills: 0,
      shotsFired: 0,
      player: {
        x: FIELD.width / 2, y: FIELD.height / 2,
        vx: 0, vy: 0, angle: -Math.PI / 2,
        invuln: 0, dashCd: 0, dashTime: 0, dashX: 0, dashY: 0,
        shield: false, shieldTime: 0, overdriveTime: 0,
        fireTimer: 0, thrusting: false, alive: true,
      },
      enemies: [],
      bullets: [],
      orbs: [],
      pickups: [],
      particles: [],
      popups: [],
      stars: makeStars(),
      spawnQueue: [],
      spawnTimer: 0,
      waveState: 'idle', // idle | intro | active | clear
      waveTimer: 0,
      banner: null,
      shake: 0,
      flash: 0,
      over: false,
      attract: false, // title-screen demo: nothing can hurt the ship
    };
  }

  function makeStars() {
    const stars = [];
    for (let layer = 0; layer < 3; layer += 1) {
      const count = 46 - layer * 12;
      for (let i = 0; i < count; i += 1) {
        stars.push({
          x: random.range(0, FIELD.width),
          y: random.range(0, FIELD.height),
          layer,
          size: random.range(0.6, 1.8 + layer * 0.5),
          twinkle: random.range(0, TAU),
        });
      }
    }
    return stars;
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const a = random.angle();
      const s = random.range(speed * 0.3, speed);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: random.range(0.35, 0.8), maxLife: 0.8,
        size: random.range(1.5, 3.5), color,
      });
    }
  }

  function popup(x, y, text, color) {
    state.popups.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  function addScore(base, x, y, risk) {
    const gained = base * state.combo * (risk ? 2 : 1);
    state.score += gained;
    popup(x, y, `+${gained}${risk ? ' RISK!' : ''}`, risk ? '#ffd166' : '#eaf2ff');
    state.chain += 1;
    state.chainTimer = SCORING.comboWindow;
    state.combo = Math.min(SCORING.comboMax, 1 + Math.floor(state.chain / SCORING.comboStep));
  }

  function edgeSpawnPoint() {
    for (let tries = 0; tries < 12; tries += 1) {
      const side = random.int(0, 3);
      let x = 0;
      let y = 0;
      if (side === 0) { x = random.range(40, FIELD.width - 40); y = 30; }
      else if (side === 1) { x = random.range(40, FIELD.width - 40); y = FIELD.height - 30; }
      else if (side === 2) { x = 30; y = random.range(40, FIELD.height - 40); }
      else { x = FIELD.width - 30; y = random.range(40, FIELD.height - 40); }
      if (dist(x, y, state.player.x, state.player.y) > 320) return { x, y };
    }
    return { x: 40, y: 40 };
  }

  function spawnEnemy(kind, x = null, y = null) {
    const def = ENEMY[kind];
    const at = x === null ? edgeSpawnPoint() : { x, y };
    state.enemies.push({
      kind, x: at.x, y: at.y,
      vx: 0, vy: 0,
      radius: def.radius, hp: def.hp, maxHp: def.hp,
      speed: def.speed * random.range(0.9, 1.15),
      score: def.score, color: def.color,
      mode: 'chase', modeTimer: random.range(0.5, 1.5),
      angle: random.angle(), fireTimer: random.range(1.2, 2.4),
      flash: 0,
    });
  }

  function queueWave(wave) {
    const comp = WAVES.composition(wave);
    const queue = [];
    for (const [kind, count] of Object.entries(comp)) {
      for (let i = 0; i < count; i += 1) queue.push(kind);
    }
    // Shuffle the queue so the wave arrives mixed, not kind by kind.
    for (let i = queue.length - 1; i > 0; i -= 1) {
      const j = Math.floor(random.next() * (i + 1));
      [queue[i], queue[j]] = [queue[j], queue[i]];
    }
    state.spawnQueue = queue;
  }

  function startWave(wave) {
    state.wave = wave;
    state.waveState = 'intro';
    state.waveTimer = 2.2;
    state.banner = { title: `WAVE ${wave}`, sub: waveDescription(wave), t: 2.2, max: 2.2 };
    queueWave(wave);
    state.spawnTimer = 0.6;
  }

  function waveDescription(wave) {
    if (wave === 1) return 'Motes drift in — blast them all';
    if (wave === 2) return 'Darts join the hunt — watch the flash';
    if (wave === 3) return 'Weavers fire plasma — keep moving';
    if (wave === 4) return 'Splitters break apart — mind the pieces';
    return 'The void sends everything it has';
  }

  function dropPickup(x, y) {
    if (random.next() > PICKUP.dropChance) return;
    let kind = random.pick(['shield', 'overdrive']);
    if (state.lives < PLAYER.maxLives && random.next() < PICKUP.heartChance) kind = 'heart';
    state.pickups.push({ kind, x, y, vx: 0, vy: 0, life: 9, bob: random.angle() });
  }

  function killEnemy(enemy, index, risk) {
    state.enemies.splice(index, 1);
    state.kills += 1;
    addScore(enemy.score, enemy.x, enemy.y, risk);
    burst(enemy.x, enemy.y, enemy.color, enemy.kind === 'splitter' ? 22 : 14, 260);
    if (enemy.kind === 'splitter') {
      for (let i = 0; i < 2; i += 1) {
        const child = ENEMY.moteChild;
        const a = random.angle();
        state.enemies.push({
          kind: 'mote', x: enemy.x, y: enemy.y,
          vx: Math.cos(a) * 160, vy: Math.sin(a) * 160,
          radius: child.radius, hp: child.hp, maxHp: child.hp,
          speed: child.speed, score: child.score, color: child.color,
          mode: 'chase', modeTimer: 0.4, angle: a,
          fireTimer: 0, flash: 0,
        });
      }
    }
    dropPickup(enemy.x, enemy.y);
  }

  function damagePlayer(sourceX, sourceY) {
    const p = state.player;
    if (!p.alive || p.invuln > 0 || p.dashTime > 0 || state.over) return EVENT_NONE;
    if (p.shield) {
      p.shield = false;
      p.shieldTime = 0;
      p.invuln = 1.2;
      burst(p.x, p.y, '#7df9ff', 18, 300);
      popup(p.x, p.y - 24, 'SHIELD DOWN', '#7df9ff');
      return EVENT_HIT;
    }
    state.lives -= 1;
    state.chain = 0;
    state.combo = 1;
    state.chainTimer = 0;
    state.shake = 14;
    state.flash = 0.5;
    burst(p.x, p.y, '#ff4d6a', 26, 340);
    if (state.lives <= 0) {
      p.alive = false;
      state.over = true;
      state.banner = null;
      burst(p.x, p.y, '#7df9ff', 60, 420);
      burst(p.x, p.y, '#ffd166', 30, 300);
      state.shake = 22;
      return EVENT_OVER;
    }
    p.invuln = PLAYER.hitInvuln;
    // Clear breathing room: shove nearby enemies away from the wreck.
    for (const e of state.enemies) {
      const d = dist(e.x, e.y, p.x, p.y);
      if (d < 220 && d > 1) {
        e.x += ((e.x - p.x) / d) * (220 - d);
        e.y += ((e.y - p.y) / d) * (220 - d);
      }
    }
    return EVENT_HIT;
  }

  function updatePlayer(dt, ctl) {
    const p = state.player;
    if (!p.alive) return;
    p.invuln = Math.max(0, p.invuln - dt);
    p.dashCd = Math.max(0, p.dashCd - dt);
    p.shieldTime = Math.max(0, p.shieldTime - dt);
    if (p.shieldTime === 0) p.shield = false;
    p.overdriveTime = Math.max(0, p.overdriveTime - dt);
    p.fireTimer = Math.max(0, p.fireTimer - dt);

    p.angle = Math.atan2(ctl.ay - p.y, ctl.ax - p.x);

    if (ctl.dash && p.dashCd <= 0 && p.dashTime <= 0) {
      const mx = ctl.mx !== 0 || ctl.my !== 0;
      const dx = mx ? ctl.mx : Math.cos(p.angle);
      const dy = mx ? ctl.my : Math.sin(p.angle);
      const len = Math.hypot(dx, dy) || 1;
      p.dashX = dx / len;
      p.dashY = dy / len;
      p.dashTime = PLAYER.dashTime;
      p.dashCd = PLAYER.dashCooldown;
      p.invuln = Math.max(p.invuln, PLAYER.dashInvuln);
      burst(p.x, p.y, '#7df9ff', 10, 200);
    }

    if (p.dashTime > 0) {
      p.dashTime -= dt;
      p.vx = p.dashX * PLAYER.dashSpeed;
      p.vy = p.dashY * PLAYER.dashSpeed;
    } else {
      p.vx += ctl.mx * PLAYER.accel * dt;
      p.vy += ctl.my * PLAYER.accel * dt;
      const damp = Math.pow(PLAYER.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      const speed = Math.hypot(p.vx, p.vy);
      if (speed > PLAYER.maxSpeed) {
        p.vx = (p.vx / speed) * PLAYER.maxSpeed;
        p.vy = (p.vy / speed) * PLAYER.maxSpeed;
      }
    }
    p.x = clamp(p.x + p.vx * dt, PLAYER.radius, FIELD.width - PLAYER.radius);
    p.y = clamp(p.y + p.vy * dt, PLAYER.radius, FIELD.height - PLAYER.radius);
    p.thrusting = ctl.mx !== 0 || ctl.my !== 0;

    if (ctl.firing && p.fireTimer <= 0) {
      p.fireTimer = p.overdriveTime > 0 ? PLAYER.overdriveInterval : PLAYER.fireInterval;
      state.shotsFired += 1;
      for (const offset of (p.overdriveTime > 0 ? [-0.09, 0, 0.09] : [0])) {
        const a = p.angle + offset + random.range(-0.015, 0.015);
        state.bullets.push({
          x: p.x + Math.cos(a) * (PLAYER.radius + 6),
          y: p.y + Math.sin(a) * (PLAYER.radius + 6),
          vx: Math.cos(a) * PLAYER.bulletSpeed + p.vx * 0.4,
          vy: Math.sin(a) * PLAYER.bulletSpeed + p.vy * 0.4,
          radius: PLAYER.bulletRadius, life: PLAYER.bulletLife,
        });
      }
    }

    if (p.thrusting) {
      const back = p.angle + Math.PI;
      state.particles.push({
        x: p.x + Math.cos(back) * PLAYER.radius,
        y: p.y + Math.sin(back) * PLAYER.radius,
        vx: Math.cos(back) * 90 + random.range(-20, 20),
        vy: Math.sin(back) * 90 + random.range(-20, 20),
        life: 0.3, maxLife: 0.3, size: 2.2, color: '#ff9a3d',
      });
    }
  }

  function updateEnemies(dt) {
    const p = state.player;
    for (const e of state.enemies) {
      e.flash = Math.max(0, e.flash - dt);
      e.modeTimer -= dt;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = dx / d;
      const ny = dy / d;

      if (e.kind === 'mote') {
        e.vx += nx * e.speed * 2.2 * dt;
        e.vy += ny * e.speed * 2.2 * dt;
      } else if (e.kind === 'dart') {
        if (e.mode === 'chase') {
          e.vx += nx * e.speed * 1.6 * dt;
          e.vy += ny * e.speed * 1.6 * dt;
          if (e.modeTimer <= 0 && d < 420) { e.mode = 'telegraph'; e.modeTimer = 0.45; e.flash = 0.45; }
        } else if (e.mode === 'telegraph') {
          e.vx *= 0.9;
          e.vy *= 0.9;
          if (e.modeTimer <= 0) {
            e.mode = 'lunge';
            e.modeTimer = 0.5;
            e.vx = nx * 560;
            e.vy = ny * 560;
          }
        } else if (e.mode === 'lunge') {
          if (e.modeTimer <= 0) { e.mode = 'recover'; e.modeTimer = 0.8; }
        } else {
          e.vx *= 0.94;
          e.vy *= 0.94;
          if (e.modeTimer <= 0) { e.mode = 'chase'; e.modeTimer = random.range(0.6, 1.4); }
        }
      } else if (e.kind === 'weaver') {
        // Keep a firing distance and strafe in a sine: hard to corner, easy to read.
        const want = 300;
        const radial = (d - want) / want;
        const strafe = Math.sin(state.time * 2.1 + e.angle) * 0.9;
        const px = -ny;
        const py = nx;
        e.vx += (nx * radial * e.speed * 2 + px * strafe * e.speed) * dt;
        e.vy += (ny * radial * e.speed * 2 + py * strafe * e.speed) * dt;
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && d < 560 && p.alive) {
          e.fireTimer = 2.4;
          state.orbs.push({
            x: e.x, y: e.y,
            vx: nx * ORB.speed, vy: ny * ORB.speed,
            radius: ORB.radius, life: ORB.life,
          });
          burst(e.x, e.y, '#b678ff', 4, 120);
        }
      } else {
        // splitter: slow, steady chase.
        e.vx += nx * e.speed * 2.0 * dt;
        e.vy += ny * e.speed * 2.0 * dt;
      }

      const speed = Math.hypot(e.vx, e.vy);
      const cap = e.kind === 'dart' && e.mode === 'lunge' ? 580 : e.speed * 1.35;
      if (speed > cap) {
        e.vx = (e.vx / speed) * cap;
        e.vy = (e.vy / speed) * cap;
      }
      e.x = clamp(e.x + e.vx * dt, e.radius, FIELD.width - e.radius);
      e.y = clamp(e.y + e.vy * dt, e.radius, FIELD.height - e.radius);
      if (e.kind === 'dart') e.angle = Math.atan2(e.vy, e.vx);
    }
  }

  function updateProjectiles(dt) {
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      if (b.life <= 0 || b.x < -20 || b.x > FIELD.width + 20 || b.y < -20 || b.y > FIELD.height + 20) {
        state.bullets.splice(i, 1);
      }
    }
    for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
      const o = state.orbs[i];
      o.x += o.vx * dt;
      o.y += o.vy * dt;
      o.life -= dt;
      if (o.life <= 0 || o.x < -20 || o.x > FIELD.width + 20 || o.y < -20 || o.y > FIELD.height + 20) {
        state.orbs.splice(i, 1);
      }
    }
  }

  function updatePickups(dt) {
    const p = state.player;
    for (let i = state.pickups.length - 1; i >= 0; i -= 1) {
      const pk = state.pickups[i];
      pk.life -= dt;
      pk.bob += dt * 3;
      if (p.alive) {
        const d = dist(pk.x, pk.y, p.x, p.y);
        if (d < PICKUP.magnetRadius) {
          const pull = 320 * (1 - d / PICKUP.magnetRadius);
          pk.vx += ((p.x - pk.x) / (d || 1)) * pull * dt * 4;
          pk.vy += ((p.y - pk.y) / (d || 1)) * pull * dt * 4;
        }
      }
      pk.vx *= 0.92;
      pk.vy *= 0.92;
      pk.x += pk.vx * dt;
      pk.y += pk.vy * dt;
      if (pk.life <= 0) { state.pickups.splice(i, 1); continue; }
      if (p.alive && dist(pk.x, pk.y, p.x, p.y) < PLAYER.radius + PICKUP.radius) {
        applyPickup(pk.kind);
        burst(pk.x, pk.y, '#ffd166', 12, 200);
        state.pickups.splice(i, 1);
      }
    }
  }

  function applyPickup(kind) {
    const p = state.player;
    if (kind === 'heart') {
      state.lives = Math.min(PLAYER.maxLives, state.lives + 1);
      popup(p.x, p.y - 26, '+1 LIFE', '#ff5d73');
    } else if (kind === 'shield') {
      p.shield = true;
      p.shieldTime = PICKUP.shieldSeconds;
      popup(p.x, p.y - 26, 'SHIELD UP', '#7df9ff');
    } else {
      p.overdriveTime = PICKUP.overdriveSeconds;
      popup(p.x, p.y - 26, 'OVERDRIVE!', '#ffd166');
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.985;
      pt.vy *= 0.985;
      pt.life -= dt;
      if (pt.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.popups.length - 1; i >= 0; i -= 1) {
      const pp = state.popups[i];
      pp.y -= 34 * dt;
      pp.life -= dt;
      if (pp.life <= 0) state.popups.splice(i, 1);
    }
    state.shake = Math.max(0, state.shake - dt * 34);
    state.flash = Math.max(0, state.flash - dt * 1.6);
  }

  function collide() {
    let events = EVENT_NONE;
    const p = state.player;

    // Bullets vs enemies.
    for (let i = state.bullets.length - 1; i >= 0; i -= 1) {
      const b = state.bullets[i];
      let spent = false;
      for (let j = state.enemies.length - 1; j >= 0; j -= 1) {
        const e = state.enemies[j];
        if (dist(b.x, b.y, e.x, e.y) < b.radius + e.radius) {
          spent = true;
          e.hp -= 1;
          e.flash = 0.12;
          burst(b.x, b.y, '#ffe45e', 5, 160);
          if (e.hp <= 0) {
            const risk = p.alive && dist(p.x, p.y, e.x, e.y) < SCORING.riskDistance;
            killEnemy(e, j, risk);
            events |= EVENT_KILL;
          }
          break;
        }
      }
      if (spent) state.bullets.splice(i, 1);
    }

    // Enemies vs player (never in attract mode: the title screen is a demo).
    if (p.alive && !state.attract) {
      for (const e of state.enemies) {
        if (dist(p.x, p.y, e.x, e.y) < PLAYER.radius + e.radius - 2) {
          const ev = damagePlayer(e.x, e.y);
          events |= ev;
          if (ev & EVENT_OVER) return events;
          // A mote that hits the ship is destroyed with it; tougher foes bounce off.
          if (e.kind === 'mote' && e.hp <= 1) {
            const idx = state.enemies.indexOf(e);
            if (idx >= 0) {
              burst(e.x, e.y, e.color, 10, 200);
              state.enemies.splice(idx, 1);
            }
          } else {
            e.vx = -e.vx * 0.6;
            e.vy = -e.vy * 0.6;
          }
          break;
        }
      }
    }

    // Orbs vs player (never in attract mode).
    if (p.alive && !state.attract) {
      for (let i = state.orbs.length - 1; i >= 0; i -= 1) {
        const o = state.orbs[i];
        if (dist(p.x, p.y, o.x, o.y) < PLAYER.radius + o.radius - 1) {
          state.orbs.splice(i, 1);
          const ev = damagePlayer(o.x, o.y);
          events |= ev;
          if (ev & EVENT_OVER) return events;
          break;
        }
      }
    }
    return events;
  }

  function updateWaves(dt) {
    if (state.waveState === 'idle' || state.attract) return;
    if (state.waveState === 'intro') {
      state.waveTimer -= dt;
      if (state.waveTimer <= 0) state.waveState = 'active';
      return;
    }
    if (state.waveState === 'active') {
      state.spawnTimer -= dt;
      if (state.spawnQueue.length > 0 && state.spawnTimer <= 0 && state.enemies.length < WAVES.maxAlive(state.wave)) {
        state.spawnTimer = WAVES.spawnInterval(state.wave);
        spawnEnemy(state.spawnQueue.shift());
      }
      if (state.spawnQueue.length === 0 && state.enemies.length === 0) {
        state.waveState = 'clear';
        state.waveTimer = 2.5;
        state.score += SCORING.waveClearBonus;
        popup(state.player.x, state.player.y - 40, `WAVE CLEAR +${SCORING.waveClearBonus}`, '#ffd166');
        state.banner = { title: `WAVE ${state.wave} CLEAR`, sub: `+${SCORING.waveClearBonus} bonus`, t: 2.5, max: 2.5 };
      }
      return;
    }
    // clear: breather, then the next wave.
    state.waveTimer -= dt;
    if (state.waveTimer <= 0) startWave(state.wave + 1);
  }

  return {
    state,
    reset() {
      const keep = state;
      const fresh = freshState();
      for (const key of Object.keys(keep)) delete keep[key];
      Object.assign(keep, fresh);
    },
    startRun() {
      this.reset();
      startWave(1);
    },
    /** Attract mode for the title screen: a few drifters, no scoring, ship parked. */
    stageAttract() {
      this.reset();
      state.attract = true;
      state.wave = 1;
      state.waveState = 'active';
      for (let i = 0; i < 5; i += 1) spawnEnemy('mote');
    },
    /** Stage a wave mid-fight (used by the action screenshot): wave, enemies on screen. */
    stageWave(wave, initialEnemies) {
      this.reset();
      state.wave = wave;
      state.waveState = 'active';
      queueWave(wave);
      const kinds = wave >= 4 ? ['mote', 'dart', 'weaver', 'splitter'] : wave >= 3 ? ['mote', 'dart', 'weaver'] : ['mote', 'dart'];
      for (let i = 0; i < initialEnemies; i += 1) {
        // Scatter the opening enemies across the arena, not just its edges, so the
        // frame is full of the fight from the first second.
        let x = FIELD.width / 2;
        let y = FIELD.height / 2;
        for (let tries = 0; tries < 10; tries += 1) {
          x = random.range(80, FIELD.width - 80);
          y = random.range(100, FIELD.height - 100);
          if (dist(x, y, state.player.x, state.player.y) > 170) break;
        }
        spawnEnemy(random.pick(kinds), x, y);
      }
      state.player.x = FIELD.width / 2;
      state.player.y = FIELD.height / 2;
    },
    /** Force the run to end (screenshot fallback when the autopilot survives). */
    forceOver() {
      state.lives = 0;
      state.player.alive = false;
      state.player.shield = false;
      state.over = true;
      state.banner = null;
    },
    step(dt, ctl) {
      state.time += dt;
      if (state.banner) {
        state.banner.t -= dt;
        if (state.banner.t <= 0) state.banner = null;
      }
      if (state.chainTimer > 0) {
        state.chainTimer -= dt;
        if (state.chainTimer <= 0) { state.chain = 0; state.combo = 1; }
      }
      if (!state.over) {
        updatePlayer(dt, ctl);
        updateWaves(dt);
        updateEnemies(dt);
        updateProjectiles(dt);
        updatePickups(dt);
        const events = collide();
        updateParticles(dt);
        return events;
      }
      updateParticles(dt);
      return EVENT_NONE;
    },
  };
}
