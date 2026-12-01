// The screenshot scenes behind ?shot=play|action|start|end. Each one plays the real
// rules forward from a fresh world for a fixed number of steps, steered by a simple
// autopilot (flee the nearest threat, chase the nearest prey, fire when in range,
// dash out of a tight spot), so the frame is what a short game really looks like
// and the same seed always gives the same frame.
import { FIELD, STEP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 5;
const PLAY_SECONDS = 6;
const ACTION_SECONDS = 5;
const END_LIMIT_SECONDS = 150;
const SAMPLE = STEP;

/** The autopilot's controls for this frame: flee threats, chase prey, shoot, dash. */
function autopilot(state, skill) {
  const p = state.player;
  if (!p.alive) return { mx: 0, my: 0, ax: p.x, ay: p.y - 100, firing: false, dash: false };

  // Nearest threat: an enemy or plasma orb close enough to matter.
  let threat = null;
  let threatDist = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < threatDist) { threatDist = d; threat = { x: e.x, y: e.y }; }
  }
  for (const o of state.orbs) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d < threatDist) { threatDist = d; threat = { x: o.x, y: o.y }; }
  }

  // Nearest prey to hunt.
  let prey = null;
  let preyDist = Infinity;
  for (const e of state.enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < preyDist) { preyDist = d; prey = e; }
  }

  let mx = 0;
  let my = 0;
  if (threat && threatDist < 200 * skill.flee) {
    // Flee: away from the threat, biased toward the arena centre.
    const awayX = p.x - threat.x;
    const awayY = p.y - threat.y;
    const len = Math.hypot(awayX, awayY) || 1;
    const cx = FIELD.width / 2 - p.x;
    const cy = FIELD.height / 2 - p.y;
    const clen = Math.hypot(cx, cy) || 1;
    mx = awayX / len + (cx / clen) * 0.35;
    my = awayY / len + (cy / clen) * 0.35;
  } else if (prey) {
    // Close in, but hold a firing distance instead of ramming.
    const d = preyDist;
    const dx = prey.x - p.x;
    const dy = prey.y - p.y;
    const len = Math.hypot(dx, dy) || 1;
    const want = d > 260 ? 1 : d < 150 ? -0.6 : 0;
    mx = (dx / len) * want;
    my = (dy / len) * want;
    // Strafe a little so the flight path reads as a dogfight, not a queue.
    const t = state.time;
    mx += -dy / len * Math.sin(t * 1.7) * 0.4;
    my += dx / len * Math.sin(t * 1.7) * 0.4;
  }
  const mlen = Math.hypot(mx, my);
  if (mlen > 1) { mx /= mlen; my /= mlen; }

  const aim = prey ? { x: prey.x, y: prey.y } : { x: p.x, y: p.y - 100 };
  const firing = prey !== null && preyDist < skill.fireRange;
  const dash = skill.dash && threat !== null && threatDist < 95 && p.dashCd <= 0;
  return { mx, my, ax: aim.x, ay: aim.y, firing, dash };
}

const SKILLED = { flee: 1, dash: true, fireRange: 620 };
const CLUMSY = { flee: 0.3, dash: false, fireRange: 380 };

/**
 * Set `world` to the named scene and return the screen to draw over it and the
 * best score to show. Names: start (title), play (mid wave 1), action (wave 3
 * dogfight), end (game over). Any other name is the title.
 */
export function stageShot(name, world) {
  const s = world.state;
  if (name === 'play') {
    world.stageWave(2, 10);
    for (let i = 0; i < PLAY_SECONDS / SAMPLE; i += 1) {
      if (world.step(SAMPLE, autopilot(s, SKILLED)) & EVENT_OVER) break;
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.score };
  }
  if (name === 'action') {
    world.stageWave(4, 14);
    for (let i = 0; i < ACTION_SECONDS / SAMPLE; i += 1) {
      if (world.step(SAMPLE, autopilot(s, SKILLED)) & EVENT_OVER) break;
    }
    return { screen: s.over ? SCREEN_OVER : SCREEN_PLAY, best: s.score };
  }
  if (name === 'end') {
    world.startRun();
    let over = false;
    for (let i = 0; i < END_LIMIT_SECONDS / SAMPLE; i += 1) {
      if (world.step(SAMPLE, autopilot(s, CLUMSY)) & EVENT_OVER) { over = true; break; }
    }
    if (!over) world.forceOver();
    return { screen: SCREEN_OVER, best: s.score };
  }
  // start: the title over a live attract-mode arena.
  world.stageAttract();
  for (let i = 0; i < START_SECONDS / SAMPLE; i += 1) {
    world.step(SAMPLE, { mx: 0, my: 0, ax: s.player.x, ay: s.player.y - 100, firing: false, dash: false });
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
