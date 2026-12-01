// NOVA DRIFT — the renderer: one canvas, neon vector art drawn fresh every frame.
// The HUD is drawn in-canvas so every screenshot shows it: score at the top,
// lives in the top-left corner, wave in the top-right, dash at the bottom-left.
import { FIELD, PALETTE, PLAYER } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = FIELD.width;
  canvas.height = FIELD.height;

  // The nebula is painted once, offscreen, from a fixed seed: same sky every run.
  const nebula = document.createElement('canvas');
  nebula.width = FIELD.width;
  nebula.height = FIELD.height;
  {
    const nctx = nebula.getContext('2d');
    const rnd = mulberry32(20261201);
    nctx.fillStyle = PALETTE.background;
    nctx.fillRect(0, 0, FIELD.width, FIELD.height);
    for (let i = 0; i < 7; i += 1) {
      const x = rnd() * FIELD.width;
      const y = rnd() * FIELD.height;
      const r = 180 + rnd() * 260;
      const color = PALETTE.nebula[i % PALETTE.nebula.length];
      const grad = nctx.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `${color}66`);
      grad.addColorStop(1, `${color}00`);
      nctx.fillStyle = grad;
      nctx.fillRect(x - r, y - r, r * 2, r * 2);
    }
  }

  function drawShip(x, y, angle, scale, color, flame) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    if (flame) {
      ctx.beginPath();
      ctx.moveTo(-12, 5);
      ctx.lineTo(-22 - flame * 8, 0);
      ctx.lineTo(-12, -5);
      ctx.closePath();
      ctx.fillStyle = '#ff9a3d';
      ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, -10);
    ctx.lineTo(-7, 0);
    ctx.lineTo(-12, 10);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(4, 0, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = PALETTE.playerCore;
    ctx.fill();
    ctx.restore();
  }

  function drawMote(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle + e.modeTimer);
    ctx.beginPath();
    for (let i = 0; i < 6; i += 1) {
      const a = (i / 6) * Math.PI * 2;
      const r = i % 2 === 0 ? e.radius : e.radius * 0.62;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 12;
    ctx.fill();
    ctx.restore();
  }

  function drawDart(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    ctx.beginPath();
    ctx.moveTo(e.radius + 6, 0);
    ctx.lineTo(-e.radius, -e.radius * 0.8);
    ctx.lineTo(-e.radius * 0.4, 0);
    ctx.lineTo(-e.radius, e.radius * 0.8);
    ctx.closePath();
    ctx.fillStyle = e.mode === 'telegraph' ? '#ffffff' : e.color;
    ctx.shadowColor = e.color;
    ctx.shadowBlur = e.mode === 'telegraph' ? 22 : 12;
    ctx.fill();
    ctx.restore();
  }

  function drawWeaver(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(Math.sin(e.modeTimer * 2) * 0.3);
    ctx.beginPath();
    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.55, 0, Math.PI * 2);
    ctx.fillStyle = '#2a0a4a';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.28, 0, Math.PI * 2);
    ctx.fillStyle = '#f3e8ff';
    ctx.fill();
    ctx.restore();
    // Health pips above a weaver that has taken a hit.
    if (e.hp < e.maxHp) {
      ctx.fillStyle = '#eaf2ff';
      for (let i = 0; i < e.maxHp; i += 1) {
        ctx.globalAlpha = i < e.hp ? 0.9 : 0.25;
        ctx.fillRect(e.x - 12 + i * 9, e.y - e.radius - 12, 7, 3);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawSplitter(e) {
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.rotate(e.angle);
    ctx.beginPath();
    for (let i = 0; i < 8; i += 1) {
      const a = (i / 8) * Math.PI * 2;
      const r = i % 2 === 0 ? e.radius : e.radius * 0.7;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = e.flash > 0 ? '#ffffff' : e.color;
    ctx.shadowColor = e.color;
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.45, 0, Math.PI * 2);
    ctx.fillStyle = '#06231d';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, 0, e.radius * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = '#c8fff2';
    ctx.fill();
    ctx.restore();
  }

  function drawEnemy(e) {
    if (e.kind === 'mote') drawMote(e);
    else if (e.kind === 'dart') drawDart(e);
    else if (e.kind === 'weaver') drawWeaver(e);
    else drawSplitter(e);
  }

  function drawPickup(pk) {
    const bob = Math.sin(pk.bob) * 3;
    const blink = pk.life < 3 ? (Math.floor(pk.life * 6) % 2 === 0 ? 0.35 : 1) : 1;
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.translate(pk.x, pk.y + bob);
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(7,10,26,0.85)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = pk.kind === 'heart' ? '#ff5d73' : pk.kind === 'shield' ? '#7df9ff' : '#ffd166';
    ctx.shadowColor = ctx.strokeStyle;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(pk.kind === 'heart' ? '♥' : pk.kind === 'shield' ? '◈' : '»', 0, 1);
    ctx.restore();
  }

  function drawHud(s, best) {
    ctx.textBaseline = 'alphabetic';
    // Score, top centre.
    ctx.textAlign = 'center';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('SCORE', FIELD.width / 2, 30);
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = '#4d7dff';
    ctx.shadowBlur = 12;
    ctx.fillText(String(s.score).padStart(6, '0'), FIELD.width / 2, 64);
    ctx.shadowBlur = 0;
    if (s.combo > 1) {
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`COMBO x${s.combo}`, FIELD.width / 2, 88);
    }

    // Lives, top-left corner.
    ctx.textAlign = 'left';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('LIVES', 24, 30);
    for (let i = 0; i < Math.max(s.lives, 0); i += 1) {
      drawShip(36 + i * 30, 52, 0, 0.85, PALETTE.player, false);
    }
    if (s.player.shield) {
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillStyle = '#7df9ff';
      ctx.fillText('◈ SHIELD', 24, 82);
    }

    // Wave, top-right corner.
    ctx.textAlign = 'right';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('WAVE', FIELD.width - 24, 30);
    ctx.font = '800 34px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(String(Math.max(s.wave, 1)), FIELD.width - 24, 64);
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    const left = s.enemies.length + s.spawnQueue.length;
    ctx.fillText(left > 0 ? `${left} HOSTILE${left === 1 ? '' : 'S'}` : 'CLEAR', FIELD.width - 24, 88);

    // Dash cooldown, bottom-left.
    const p = s.player;
    const dashReady = p.dashCd <= 0;
    ctx.textAlign = 'left';
    ctx.font = '800 12px system-ui, sans-serif';
    ctx.fillStyle = dashReady ? '#7df9ff' : PALETTE.dimText;
    ctx.fillText(dashReady ? 'DASH READY  [SHIFT / RIGHT-CLICK]' : 'DASH …', 24, FIELD.height - 44);
    ctx.fillStyle = 'rgba(143,163,200,0.35)';
    ctx.fillRect(24, FIELD.height - 36, 150, 6);
    ctx.fillStyle = dashReady ? '#7df9ff' : '#4d7dff';
    const frac = 1 - p.dashCd / PLAYER.dashCooldown;
    ctx.fillRect(24, FIELD.height - 36, 150 * Math.max(0, Math.min(1, frac)), 6);

    // Overdrive timer, bottom-left above the dash bar.
    if (p.overdriveTime > 0) {
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`OVERDRIVE ${p.overdriveTime.toFixed(1)}s`, 24, FIELD.height - 58);
    }

    // Hints, bottom-right.
    ctx.textAlign = 'right';
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('P pause · M sound · WASD move · mouse aim + fire', FIELD.width - 24, FIELD.height - 24);
    void best;
  }

  function drawBanner(s) {
    if (!s.banner) return;
    const alpha = Math.min(1, s.banner.t / 0.5, (s.banner.max - s.banner.t) / 0.25 + 0.6);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    ctx.textAlign = 'center';
    ctx.font = '800 52px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.shadowColor = '#4d7dff';
    ctx.shadowBlur = 24;
    ctx.fillText(s.banner.title, FIELD.width / 2, FIELD.height / 2 - 60);
    ctx.shadowBlur = 0;
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(s.banner.sub, FIELD.width / 2, FIELD.height / 2 - 26);
    ctx.restore();
  }

  function drawTitle(s, best) {
    ctx.fillStyle = 'rgba(7,10,26,0.55)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillStyle = '#eaf2ff';
    ctx.shadowColor = '#4d7dff';
    ctx.shadowBlur = 34;
    ctx.fillText('NOVA DRIFT', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.font = '600 24px system-ui, sans-serif';
    ctx.fillStyle = '#7df9ff';
    ctx.fillText('One ship. Endless void. How long can you drift?', FIELD.width / 2, 296);
    ctx.font = '18px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('WASD / arrows to fly  ·  mouse to aim  ·  hold click or SPACE to fire', FIELD.width / 2, 360);
    ctx.fillText('SHIFT or right-click to dash  ·  close-range kills pay double  ·  grab ◈ shields and » overdrive', FIELD.width / 2, 390);
    if (best > 0) {
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillStyle = PALETTE.gold;
      ctx.fillText(`BEST  ${best.toLocaleString('en-US')}`, FIELD.width / 2, 448);
    }
    const pulse = 0.65 + 0.35 * Math.sin(s.time * 4);
    ctx.globalAlpha = pulse;
    ctx.font = '800 26px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('CLICK OR PRESS SPACE TO FLY', FIELD.width / 2, 520);
    ctx.globalAlpha = 1;
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(7,10,26,0.6)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = '800 56px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 10);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('Press P or click to keep flying', FIELD.width / 2, FIELD.height / 2 + 30);
  }

  function drawOver(s, best) {
    ctx.fillStyle = 'rgba(7,10,26,0.62)';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.textAlign = 'center';
    ctx.font = '800 72px system-ui, sans-serif';
    ctx.fillStyle = '#ff5d73';
    ctx.shadowColor = '#ff4d6a';
    ctx.shadowBlur = 28;
    ctx.fillText('GAME OVER', FIELD.width / 2, 250);
    ctx.shadowBlur = 0;
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.dimText;
    ctx.fillText('FINAL SCORE', FIELD.width / 2, 310);
    ctx.font = '800 64px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(s.score).padStart(6, '0'), FIELD.width / 2, 380);
    ctx.font = '20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`Reached wave ${Math.max(s.wave, 1)}  ·  ${s.kills} void creatures destroyed`, FIELD.width / 2, 428);
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillStyle = PALETTE.gold;
    ctx.fillText(`BEST  ${Math.max(best, s.score).toLocaleString('en-US')}`, FIELD.width / 2, 468);
    const pulse = 0.65 + 0.35 * Math.sin(s.time * 4);
    ctx.globalAlpha = pulse;
    ctx.font = '800 24px system-ui, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.fillText('PRESS R OR CLICK TO FLY AGAIN', FIELD.width / 2, 540);
    ctx.globalAlpha = 1;
  }

  return {
    draw(s, screen, best) {
      ctx.save();
      // Screen shake on hits.
      if (s.shake > 0.2) {
        ctx.translate((Math.random() - 0.5) * s.shake, (Math.random() - 0.5) * s.shake);
      }
      ctx.drawImage(nebula, 0, 0);

      // Parallax starfield, drifting slowly with the ship.
      const px = s.player.x - FIELD.width / 2;
      const py = s.player.y - FIELD.height / 2;
      for (const star of s.stars) {
        const depth = 0.02 + star.layer * 0.03;
        let x = (star.x - px * depth) % FIELD.width;
        let y = (star.y - py * depth) % FIELD.height;
        if (x < 0) x += FIELD.width;
        if (y < 0) y += FIELD.height;
        const tw = 0.55 + 0.45 * Math.sin(s.time * 2 + star.twinkle);
        ctx.globalAlpha = tw * (0.5 + star.layer * 0.25);
        ctx.fillStyle = PALETTE.star;
        ctx.fillRect(x, y, star.size, star.size);
      }
      ctx.globalAlpha = 1;

      for (const pk of s.pickups) drawPickup(pk);
      for (const b of s.bullets) {
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#ffe45e';
        ctx.shadowColor = '#ffe45e';
        ctx.shadowBlur = 10;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      for (const o of s.orbs) {
        ctx.beginPath();
        ctx.arc(o.x, o.y, o.radius, 0, Math.PI * 2);
        ctx.fillStyle = '#d9a7ff';
        ctx.shadowColor = '#b678ff';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }
      for (const e of s.enemies) drawEnemy(e);

      const p = s.player;
      if (p.alive && screen !== SCREEN_TITLE) {
        if (p.invuln > 0 && Math.floor(s.time * 14) % 2 === 0) {
          // Blinking while invulnerable: the player can see they are safe.
        } else {
          drawShip(p.x, p.y, p.angle, 1, PALETTE.player, p.thrusting ? 1 : 0);
        }
        if (p.shield) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, PLAYER.radius + 9, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(125,249,255,0.7)';
          ctx.lineWidth = 2;
          ctx.stroke();
        }
      }
      for (const pt of s.particles) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
      }
      ctx.globalAlpha = 1;
      for (const pp of s.popups) {
        ctx.globalAlpha = Math.max(0, pp.life / pp.maxLife);
        ctx.font = '800 16px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = pp.color;
        ctx.fillText(pp.text, pp.x, pp.y);
      }
      ctx.globalAlpha = 1;

      drawHud(s, best);
      if (screen === SCREEN_PLAY) drawBanner(s);

      // Low-lives danger vignette.
      if (s.lives === 1 && p.alive && screen === SCREEN_PLAY) {
        const pulse = 0.1 + 0.08 * Math.sin(s.time * 5);
        ctx.strokeStyle = `rgba(255,77,106,${pulse})`;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, FIELD.width - 10, FIELD.height - 10);
      }
      // Red flash on a hit.
      if (s.flash > 0) {
        ctx.fillStyle = `rgba(255,77,106,${s.flash * 0.35})`;
        ctx.fillRect(0, 0, FIELD.width, FIELD.height);
      }

      if (screen === SCREEN_TITLE) drawTitle(s, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(s, best);
      ctx.restore();
    },
  };
}
