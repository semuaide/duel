import {
  AfterImage,
  ArenaDef,
  FighterState,
  FloatingText,
  Particle,
  Projectile,
  SkinDef,
} from '../types';

export const CANVAS_W = 384;
export const CANVAS_H = 216;
export const GROUND_Y = 184;

function rect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawSkyGradient(ctx: CanvasRenderingContext2D, top: string, mid: string, bot: string, horizonY: number): void {
  const bands = 12;
  const bandH = Math.ceil(horizonY / bands);
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    ctx.fillStyle = t < 0.5 ? lerpHex(top, mid, t * 2) : lerpHex(mid, bot, (t - 0.5) * 2);
    ctx.fillRect(0, i * bandH, CANVAS_W, bandH + 1);
  }
}

function lerpHex(a: string, b: string, t: number): string {
  const ca = parseInt(a.slice(1), 16);
  const cb = parseInt(b.slice(1), 16);
  const r = Math.round(((ca >> 16) & 255) * (1 - t) + ((cb >> 16) & 255) * t);
  const g = Math.round(((ca >> 8) & 255) * (1 - t) + ((cb >> 8) & 255) * t);
  const bl = Math.round((ca & 255) * (1 - t) + (cb & 255) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + bl).toString(16).slice(1)}`;
}

export function drawArena(ctx: CanvasRenderingContext2D, arena: ArenaDef, tick: number): void {
  const horizonY = 152;
  drawSkyGradient(ctx, arena.skyTop, arena.skyMid, arena.skyBot, horizonY);

  switch (arena.id) {
    case 'monas':
      drawMonasBg(ctx, tick);
      break;
    case 'pasar-malam':
      drawPasarMalamBg(ctx, tick);
      break;
    case 'sunda-kelapa':
      drawSundaKelapaBg(ctx, tick);
      break;
    case 'stasiun-malam':
      drawStasiunBg(ctx, tick);
      break;
    case 'candi-merapi':
      drawCandiMerapiBg(ctx, tick);
      break;
    case 'ampera':
      drawAmperaBg(ctx, tick);
      break;
    case 'raja-ampat':
      drawRajaAmpatBg(ctx, tick);
      break;
    case 'bromo':
      drawBromoBg(ctx, tick);
      break;
  }

  // Ground plane
  rect(ctx, 0, horizonY, CANVAS_W, CANVAS_H - horizonY, arena.groundTop);
  rect(ctx, 0, horizonY, CANVAS_W, 3, arena.accent);
  rect(ctx, 0, GROUND_Y + 6, CANVAS_W, CANVAS_H - (GROUND_Y + 6), arena.groundBot);

  // Perspective floor tiles / planks
  for (let i = -2; i < 16; i++) {
    const gx = i * 28;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.fillRect(gx, horizonY + 4, 2, CANVAS_H - horizonY - 4);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(0, horizonY + 14, CANVAS_W, 2);
  ctx.fillRect(0, GROUND_Y + 4, CANVAS_W, 2);
}

function drawMonasBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Sunset sun
  rect(ctx, 290, 56, 36, 36, '#ffb84d');
  rect(ctx, 294, 60, 28, 28, '#ffe066');

  // Drifting dusk clouds
  const cx = Math.floor((tick * 0.15) % (CANVAS_W + 80)) - 60;
  rect(ctx, cx, 32, 46, 8, '#c94c5b');
  rect(ctx, cx + 8, 27, 28, 6, '#e86f5c');
  const cx2 = Math.floor(((tick * 0.1 + 190) % (CANVAS_W + 80))) - 60;
  rect(ctx, cx2, 48, 38, 7, '#b53d56');

  // Distant Jakarta skyline
  const towers = [
    [10, 96, 26, 56], [42, 82, 22, 70], [70, 102, 30, 50],
    [108, 90, 20, 62], [248, 86, 28, 66], [282, 96, 24, 56],
    [314, 78, 26, 74], [346, 94, 32, 58],
  ];
  for (const [x, y, w, h] of towers) {
    rect(ctx, x, y, w, h, '#2c1338');
    for (let wy = y + 6; wy < y + h - 8; wy += 8) {
      for (let wx = x + 4; wx < x + w - 4; wx += 6) {
        if ((wx + wy) % 3 !== 0) {
          rect(ctx, wx, wy, 3, 4, '#ffd166');
        }
      }
    }
  }

  // Monas Obelisk center
  rect(ctx, 168, 134, 48, 18, '#dcd0c0');
  rect(ctx, 174, 126, 36, 8, '#b5a397');
  rect(ctx, 186, 54, 12, 74, '#f2e8dc');
  rect(ctx, 189, 54, 6, 74, '#ffffff');
  rect(ctx, 182, 50, 20, 5, '#d9c7b8');
  // Golden flickering Monas flame
  const flick = Math.floor(tick / 8) % 2;
  rect(ctx, 189, 36 - flick, 6, 14 + flick, '#ff9f1c');
  rect(ctx, 190, 39 - flick, 4, 9, '#fff07c');

  // Red-white flags
  for (const fx of [56, 324]) {
    rect(ctx, fx, 108, 2, 44, '#d9d9d9');
    const wave = Math.sin(tick * 0.14 + fx) > 0 ? 1 : 0;
    rect(ctx, fx + 2, 110 + wave, 14, 5, '#c8102e');
    rect(ctx, fx + 2, 115 + wave, 14, 5, '#ffffff');
  }
}

function drawPasarMalamBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Ferris wheel (Komidi Putar)
  const fx = 286;
  const fy = 84;
  const r = 42;
  ctx.strokeStyle = '#ff4da6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(fx, fy, r, 0, Math.PI * 2);
  ctx.stroke();

  // Support A-frame
  rect(ctx, fx - 2, fy, 4, 68, '#7a2c7a');
  rect(ctx, fx - 18, fy + 40, 36, 4, '#591e59');

  // Rotating gondolas
  const colors = ['#ffc93c', '#36f5ff', '#ff4da6', '#72efdd', '#ff6b6b', '#a3ff33'];
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4 + tick * 0.015;
    const gx = Math.round(fx + Math.cos(ang) * r);
    const gy = Math.round(fy + Math.sin(ang) * r);
    ctx.strokeStyle = 'rgba(255,201,60,0.4)';
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(gx, gy);
    ctx.stroke();
    rect(ctx, gx - 4, gy - 3, 8, 7, colors[i % colors.length]);
  }

  // Night market stalls
  const stalls = [
    { x: 18, w: 66, c: '#c8102e', trim: '#ffc93c' },
    { x: 102, w: 72, c: '#1d6fa5', trim: '#36f5ff' },
    { x: 190, w: 64, c: '#8f2d56', trim: '#ff9f1c' },
  ];
  for (const s of stalls) {
    rect(ctx, s.x, 112, s.w, 40, '#221436');
    rect(ctx, s.x - 3, 104, s.w + 6, 10, s.c);
    for (let sx = s.x; sx < s.x + s.w; sx += 10) {
      rect(ctx, sx, 104, 5, 10, '#fff4dc');
    }
    rect(ctx, s.x + 8, 122, s.w - 16, 14, '#3b2459');
    rect(ctx, s.x + 12, 116, s.w - 24, 4, s.trim);
  }

  // String bunting lights
  for (let lx = 8; lx < CANVAS_W; lx += 16) {
    const ly = 54 + Math.round(Math.sin(lx * 0.05) * 6);
    const lit = (Math.floor(tick / 12) + lx) % 3;
    const bulbColor = lit === 0 ? '#ffc93c' : lit === 1 ? '#36f5ff' : '#ff4da6';
    rect(ctx, lx, ly, 4, 4, bulbColor);
  }
}

function drawSundaKelapaBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Distant horizon sea
  rect(ctx, 0, 118, CANVAS_W, 34, '#1b4965');
  // Animated waves
  for (let wx = 0; wx < CANVAS_W; wx += 18) {
    const off = Math.round(Math.sin(tick * 0.08 + wx * 0.1) * 2);
    rect(ctx, wx, 124 + off, 12, 2, '#5ce1e6');
    rect(ctx, (wx + 9) % CANVAS_W, 136 - off, 10, 2, '#90e0ef');
  }

  // Two Pinisi schooners bobbing
  const drawPinisi = (bx: number, scale: number, phase: number) => {
    const bob = Math.round(Math.sin(tick * 0.06 + phase) * 2);
    const by = 118 + bob;
    // Hull
    rect(ctx, bx, by, 54 * scale, 12 * scale, '#59331c');
    rect(ctx, bx + 4, by - 3, 46 * scale, 4, '#8c532e');
    // Masts
    rect(ctx, bx + 16 * scale, by - 46 * scale, 3, 46 * scale, '#3b2112');
    rect(ctx, bx + 36 * scale, by - 38 * scale, 2, 38 * scale, '#3b2112');
    // Sails
    rect(ctx, bx + 19 * scale, by - 42 * scale, 14 * scale, 26 * scale, '#fff4dc');
    rect(ctx, bx + 38 * scale, by - 34 * scale, 11 * scale, 20 * scale, '#f5e1be');
    // Red flag top
    rect(ctx, bx + 16 * scale, by - 49 * scale, 8, 3, '#c8102e');
  };
  drawPinisi(52, 1, 0);
  drawPinisi(248, 0.85, 2.2);

  // Wooden harbor bollards
  for (const px of [24, 130, 250, 354]) {
    rect(ctx, px, 140, 8, 14, '#4a2b17');
    rect(ctx, px - 1, 138, 10, 3, '#7a4b2a');
  }
}

function drawStasiunBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Arched station canopy
  rect(ctx, 0, 28, CANVAS_W, 12, '#1f293d');
  for (let px = 28; px < CANVAS_W; px += 86) {
    rect(ctx, px, 40, 8, 112, '#2d3a54');
    // Platform hanging lamp
    rect(ctx, px + 36, 40, 2, 14, '#6b7a99');
    rect(ctx, px + 30, 54, 14, 5, '#ffe066');
    ctx.fillStyle = 'rgba(255,224,102,0.12)';
    ctx.fillRect(px + 20, 59, 34, 48);
  }

  // Station clock
  rect(ctx, 180, 44, 24, 24, '#e6e8f0');
  rect(ctx, 183, 47, 18, 18, '#1a202c');
  rect(ctx, 191, 50, 2, 7, '#ffc93c');
  rect(ctx, 191, 55, 6, 2, '#ff595e');

  // Passing commuter train periodically
  const cycle = tick % 340;
  if (cycle < 180) {
    const tx = -220 + cycle * 4.2;
    for (let car = 0; car < 3; car++) {
      const cx = Math.round(tx + car * 94);
      rect(ctx, cx, 104, 88, 38, '#d9dce6');
      rect(ctx, cx, 124, 88, 6, '#c8102e');
      rect(ctx, cx, 130, 88, 4, '#ffc93c');
      for (let w = 0; w < 4; w++) {
        rect(ctx, cx + 8 + w * 20, 110, 14, 11, '#ffe899');
      }
    }
  }

  // Yellow safety line on platform
  rect(ctx, 0, 152, CANVAS_W, 3, '#ffe066');
}

function drawCandiMerapiBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Merapi volcano silhouette
  ctx.fillStyle = '#331015';
  ctx.beginPath();
  ctx.moveTo(80, 152);
  ctx.lineTo(192, 42);
  ctx.lineTo(310, 152);
  ctx.closePath();
  ctx.fill();

  // Glowing lava crater & veins
  const pulse = Math.floor(Math.sin(tick * 0.1) * 2);
  rect(ctx, 184, 40, 16, 6 + pulse, '#ffae33');
  rect(ctx, 188, 44, 8, 18, '#ff5722');
  rect(ctx, 196, 56, 6, 24, '#ff6b2b');
  rect(ctx, 180, 62, 5, 20, '#ff5722');

  // Rising volcanic embers
  for (let i = 0; i < 14; i++) {
    const ex = (160 + i * 17 + Math.round(Math.sin(tick * 0.05 + i) * 18)) % CANVAS_W;
    const ey = (140 - ((tick + i * 29) % 130));
    rect(ctx, ex, ey, 2, 2, i % 2 === 0 ? '#ffc93c' : '#ff5722');
  }

  // Stepped Candi temples left & right
  const drawCandi = (cx: number) => {
    rect(ctx, cx, 118, 52, 34, '#3d353a');
    rect(ctx, cx + 6, 102, 40, 16, '#4f454b');
    rect(ctx, cx + 14, 86, 24, 16, '#61555c');
    rect(ctx, cx + 21, 74, 10, 12, '#73666d');
    rect(ctx, cx + 24, 68, 4, 6, '#ffc93c');
    // Doorway glow
    rect(ctx, cx + 20, 128, 12, 24, '#1a0a0d');
  };
  drawCandi(20);
  drawCandi(312);
}

function drawAmperaBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Stars
  for (let i = 0; i < 16; i++) {
    const sx = (i * 47 + 19) % CANVAS_W;
    const sy = (i * 23 + 11) % 60;
    if ((Math.floor(tick / 15) + i) % 3 !== 0) {
      rect(ctx, sx, sy, 2, 2, '#fff4dc');
    }
  }

  // Musi river
  rect(ctx, 0, 116, CANVAS_W, 36, '#122240');

  // Ampera Bridge crimson twin towers
  rect(ctx, 0, 106, CANVAS_W, 7, '#a81c2b');
  rect(ctx, 116, 46, 14, 70, '#c8102e');
  rect(ctx, 254, 46, 14, 70, '#c8102e');
  rect(ctx, 116, 56, 152, 6, '#e63946');
  rect(ctx, 114, 44, 18, 4, '#ffc93c');
  rect(ctx, 252, 44, 18, 4, '#ffc93c');

  // Bridge lamps & reflections on water
  for (let lx = 20; lx < CANVAS_W; lx += 24) {
    rect(ctx, lx, 103, 3, 3, '#ffc93c');
    const shimmer = Math.round(Math.sin(tick * 0.1 + lx) * 2);
    rect(ctx, lx + shimmer, 122, 6, 2, 'rgba(255,201,60,0.65)');
    rect(ctx, lx - shimmer, 134, 8, 2, 'rgba(230,57,70,0.45)');
  }

  // Passing perahu lantern
  const bx = Math.floor((tick * 0.35) % (CANVAS_W + 40)) - 20;
  rect(ctx, bx, 138, 18, 5, '#4a2b17');
  rect(ctx, bx + 12, 134, 3, 4, '#ffc93c');
}

function drawRajaAmpatBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Tropical sun
  rect(ctx, 174, 58, 36, 36, '#ff9f1c');
  rect(ctx, 180, 64, 24, 24, '#fff07c');

  // Turquoise sea
  rect(ctx, 0, 112, CANVAS_W, 40, '#138a8a');
  for (let wx = 0; wx < CANVAS_W; wx += 22) {
    const off = Math.round(Math.sin(tick * 0.08 + wx) * 2);
    rect(ctx, wx + off, 122, 14, 2, '#5ce1e6');
    rect(ctx, (wx + 11) % CANVAS_W, 136, 10, 2, '#ffd166');
  }

  // Emerald Karst islands
  const karsts = [
    [26, 86, 54, 34], [96, 94, 42, 26], [244, 88, 56, 32], [312, 78, 58, 42],
  ];
  for (const [kx, ky, kw, kh] of karsts) {
    rect(ctx, kx + 6, ky, kw - 12, kh, '#1b5e4a');
    rect(ctx, kx, ky + 8, kw, kh - 8, '#144a3a');
    rect(ctx, kx + 8, ky, kw - 16, 6, '#2d8a68');
  }

  // Swaying palm tree silhouette left
  const sway = Math.round(Math.sin(tick * 0.05) * 2);
  rect(ctx, 16, 84, 5, 68, '#3b2416');
  rect(ctx, 4 + sway, 80, 28, 5, '#194d33');
  rect(ctx, 10 + sway, 75, 22, 5, '#256b48');
}

function drawBromoBg(ctx: CanvasRenderingContext2D, tick: number): void {
  // Twinkling stars
  for (let i = 0; i < 24; i++) {
    const sx = (i * 53 + 11) % CANVAS_W;
    const sy = (i * 19 + 7) % 72;
    const bright = (Math.floor(tick / 14) + i) % 4 !== 0;
    if (bright) rect(ctx, sx, sy, 2, 2, i % 3 === 0 ? '#b8f2e6' : '#ffffff');
  }

  // Caldera mountain range & Bromo cone
  ctx.fillStyle = '#1f2342';
  ctx.beginPath();
  ctx.moveTo(0, 152);
  ctx.lineTo(75, 76);
  ctx.lineTo(148, 120);
  ctx.lineTo(192, 68);
  ctx.lineTo(246, 118);
  ctx.lineTo(318, 70);
  ctx.lineTo(CANVAS_W, 118);
  ctx.lineTo(CANVAS_W, 152);
  ctx.closePath();
  ctx.fill();

  // Crater sulfur glow & drifting mist
  rect(ctx, 180, 68, 24, 5, '#ffc93c');
  for (let m = 0; m < 4; m++) {
    const mx = Math.floor((tick * 0.25 + m * 105) % (CANVAS_W + 90)) - 70;
    ctx.fillStyle = 'rgba(184, 242, 230, 0.22)';
    ctx.fillRect(mx, 114 + (m % 2) * 14, 72, 9);
  }

  // Pura Luhur Poten silhouette
  rect(ctx, 54, 124, 24, 28, '#2b2438');
  rect(ctx, 50, 120, 32, 5, '#3f3552');
  rect(ctx, 56, 112, 20, 8, '#3f3552');
  rect(ctx, 62, 104, 8, 8, '#584b70');
}

export function drawFighter(ctx: CanvasRenderingContext2D, f: FighterState, tick: number): void {
  const cx = Math.round(f.x);
  const footY = Math.round(f.y);
  const dir = f.facing;
  const p = f.palette;

  // Ground shadow
  const shadowScale = Math.max(0.45, 1 - (GROUND_Y - footY) / 110);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fillRect(Math.round(cx - 14 * shadowScale), GROUND_Y + 1, Math.round(28 * shadowScale), 5);

  // Buff aura ring
  if (f.attackBuffTimer > 0 || f.speedBuffTimer > 0 || f.armorBuffTimer > 0 || f.action === 'ulti' || f.action === 'skin-special') {
    const auraColor = f.action === 'ulti' ? '#ffc93c' : f.attackBuffTimer > 0 ? '#ff5722' : f.armorBuffTimer > 0 ? '#36f5ff' : p.aura;
    const pulse = (tick % 10) < 5 ? 1 : 0;
    ctx.fillStyle = auraColor;
    ctx.globalAlpha = 0.28;
    ctx.fillRect(cx - 17 - pulse, footY - 46 - pulse, 34 + pulse * 2, 46 + pulse * 2);
    ctx.globalAlpha = 1;
  }

  ctx.save();
  ctx.translate(cx, footY);
  ctx.scale(dir, 1);

  const bulky = f.bodyType === 'bulky' ? 3 : f.bodyType === 'agile' ? -2 : 0;
  const tall = f.bodyType === 'tall' ? 3 : 0;
  const bob = f.action === 'idle' ? (Math.floor(tick / 12) % 2) : 0;
  const walkPhase = f.action === 'walk' ? Math.sin(tick * 0.35) * 5 : 0;

  const isHitFlash = f.flashTimer > 0 && Math.floor(f.flashTimer * 20) % 2 === 0;
  const outline = '#14060a';
  const cSkin = isHitFlash ? '#ffffff' : p.skin;
  const cSkinShade = isHitFlash ? '#ffe0e0' : p.skinShade;
  const cMain = isHitFlash ? '#ffffff' : p.outfitMain;
  const cShade = isHitFlash ? '#ffd6d6' : p.outfitShade;
  const cTrim = isHitFlash ? '#ffffff' : p.outfitTrim;
  const cPants = isHitFlash ? '#ffe0e0' : p.pants;
  const cBelt = isHitFlash ? '#ffffff' : p.belt;

  if (f.action === 'ko') {
    // Knocked out flat on ground
    rect(ctx, -22, -11, 44, 11, outline);
    rect(ctx, -20, -10, 14, 9, cPants);
    rect(ctx, -6, -10, 16, 9, cMain);
    rect(ctx, 10, -10, 10, 9, cSkin);
    rect(ctx, 12, -11, 8, 3, p.hair);
    ctx.restore();
    return;
  }

  const bodyW = 16 + bulky;
  const torsoH = 16 + tall;
  const hipY = -16 + bob;
  const torsoY = hipY - torsoH;
  const headY = torsoY - 13;

  // --- LEGS ---
  if (f.action === 'kick' || f.action === 'silat') {
    // Standing leg
    rect(ctx, -7, hipY, 7, 16 - bob, outline);
    rect(ctx, -6, hipY, 5, 14 - bob, cPants);
    rect(ctx, -6, -3, 7, 3, '#1a1216');
    // Extended kicking leg!
    const kickLen = f.action === 'silat' ? 22 : 19;
    rect(ctx, 1, hipY - 5, kickLen, 8, outline);
    rect(ctx, 2, hipY - 4, kickLen - 3, 6, cPants);
    rect(ctx, kickLen - 4, hipY - 5, 6, 7, cTrim);
    // Motion streak
    ctx.fillStyle = p.aura;
    ctx.fillRect(kickLen - 2, hipY - 6, 7, 2);
  } else if (f.action === 'jump') {
    // Tucked jump legs
    rect(ctx, -8, hipY, 7, 12, outline);
    rect(ctx, -7, hipY + 1, 5, 10, cPants);
    rect(ctx, 2, hipY - 2, 7, 11, outline);
    rect(ctx, 3, hipY - 1, 5, 9, cPants);
  } else {
    // Back leg
    rect(ctx, -8 - walkPhase * 0.6, hipY, 7, 16 - bob, outline);
    rect(ctx, -7 - walkPhase * 0.6, hipY, 5, 13 - bob, cPants);
    rect(ctx, -7 - walkPhase * 0.6, -3, 7, 3, '#1a1216');
    // Front leg
    rect(ctx, 1 + walkPhase * 0.6, hipY, 7, 16 - bob, outline);
    rect(ctx, 2 + walkPhase * 0.6, hipY, 5, 13 - bob, cPants);
    rect(ctx, 2 + walkPhase * 0.6, -3, 7, 3, '#1a1216');
  }

  // --- TORSO ---
  const leanX = f.action === 'hit' ? -4 : f.action === 'punch' || f.action === 'garuda' ? 3 : 0;
  rect(ctx, -bodyW / 2 - 1 + leanX, torsoY - 1, bodyW + 2, torsoH + 2, outline);
  rect(ctx, -bodyW / 2 + leanX, torsoY, bodyW, torsoH, cMain);
  // Shading on back side of torso
  rect(ctx, -bodyW / 2 + leanX, torsoY, Math.floor(bodyW * 0.35), torsoH, cShade);
  // Trim / V-neck / sash
  rect(ctx, -2 + leanX, torsoY + 1, 6, torsoH - 4, cTrim);
  // Belt
  rect(ctx, -bodyW / 2 + leanX, hipY - 3, bodyW, 3, cBelt);

  // --- HEAD ---
  const hx = -6 + leanX;
  rect(ctx, hx - 1, headY - 1, 14, 14, outline);
  rect(ctx, hx, headY, 12, 12, cSkin);
  rect(ctx, hx, headY, 4, 12, cSkinShade);
  // Eyes
  rect(ctx, hx + 7, headY + 4, 2, 2, '#14060a');
  rect(ctx, hx + 10, headY + 4, 2, 2, '#14060a');
  // Hair base
  rect(ctx, hx - 1, headY - 2, 13, 4, p.hair);

  // --- HEADGEAR / ACCESSORIES ---
  drawHeadgear(ctx, f.headgear, hx, headY, p, tick);

  // --- ARMS & ACTION POSES ---
  if (f.action === 'punch') {
    // Extended front punching arm
    rect(ctx, 2 + leanX, torsoY + 2, 21, 7, outline);
    rect(ctx, 3 + leanX, torsoY + 3, 14, 5, cSkin);
    rect(ctx, 16 + leanX, torsoY + 2, 7, 7, cTrim);
    // Punch spark streak
    rect(ctx, 23 + leanX, torsoY + 4, 5, 3, p.auraCore);
  } else if (f.action === 'block') {
    // Crossed guard arms + pixel shield glint
    rect(ctx, 2, torsoY + 1, 9, 13, outline);
    rect(ctx, 3, torsoY + 2, 7, 11, cSkin);
    rect(ctx, 11, torsoY - 2, 3, 18, '#36f5ff');
    rect(ctx, 13, torsoY + 2, 2, 10, '#ffffff');
  } else if (f.action === 'garuda' || f.action === 'skin-special' || f.action === 'ulti') {
    // Thrusting energy palms
    rect(ctx, 2 + leanX, torsoY + 1, 18, 8, outline);
    rect(ctx, 3 + leanX, torsoY + 2, 13, 6, cSkin);
    rect(ctx, 15 + leanX, torsoY, 7, 10, p.aura);
    rect(ctx, 17 + leanX, torsoY + 2, 4, 6, p.auraCore);
  } else if (f.action === 'victory') {
    // Raised victory fist
    rect(ctx, 3, torsoY - 12, 7, 16, outline);
    rect(ctx, 4, torsoY - 11, 5, 14, cSkin);
    rect(ctx, 3, torsoY - 14, 7, 5, cTrim);
  } else {
    // Fighting guard fists
    const armBob = Math.floor(tick / 10) % 2;
    // Back arm
    rect(ctx, -bodyW / 2 - 4 + leanX, torsoY + 3 + armBob, 6, 10, outline);
    rect(ctx, -bodyW / 2 - 3 + leanX, torsoY + 4 + armBob, 4, 8, cSkinShade);
    // Front arm guard
    rect(ctx, 4 + leanX, torsoY + 3 - armBob, 9, 6, outline);
    rect(ctx, 5 + leanX, torsoY + 4 - armBob, 7, 4, cSkin);
    rect(ctx, 10 + leanX, torsoY + 3 - armBob, 4, 5, cTrim);
  }

  ctx.restore();
}

function drawHeadgear(
  ctx: CanvasRenderingContext2D,
  gear: string,
  hx: number,
  hy: number,
  p: FighterState['palette'],
  tick: number
): void {
  const flutter = Math.floor(tick / 8) % 2;
  switch (gear) {
    case 'headband':
      rect(ctx, hx - 1, hy + 1, 14, 3, '#c8102e');
      rect(ctx, hx + 5, hy + 1, 4, 3, '#ffc93c');
      // Fluttering headband tails
      rect(ctx, hx - 6, hy + 2 + flutter, 5, 2, '#c8102e');
      rect(ctx, hx - 9, hy + 4 - flutter, 4, 2, '#ffc93c');
      break;
    case 'peci':
      rect(ctx, hx - 1, hy - 5, 14, 6, '#141418');
      rect(ctx, hx, hy - 4, 12, 2, '#2d2d36');
      break;
    case 'crown':
      rect(ctx, hx - 1, hy - 5, 14, 5, '#ffc93c');
      rect(ctx, hx + 1, hy - 8, 3, 3, '#ffc93c');
      rect(ctx, hx + 5, hy - 9, 3, 4, '#fff0a8');
      rect(ctx, hx + 9, hy - 8, 3, 3, '#ffc93c');
      rect(ctx, hx + 5, hy - 4, 3, 2, '#c8102e');
      break;
    case 'visor':
      rect(ctx, hx + 5, hy + 3, 9, 4, '#00f5ff');
      rect(ctx, hx + 7, hy + 4, 5, 2, '#ffffff');
      break;
    case 'pirate':
    case 'tricorn':
      rect(ctx, hx - 4, hy - 4, 20, 4, '#1c1824');
      rect(ctx, hx, hy - 8, 12, 5, '#2b2438');
      rect(ctx, hx + 5, hy - 6, 3, 3, '#ffc93c');
      break;
    case 'hood':
    case 'mist-hood':
      rect(ctx, hx - 3, hy - 4, 16, 6, p.outfitMain);
      rect(ctx, hx - 3, hy + 1, 5, 11, p.outfitShade);
      break;
    case 'bandana':
      rect(ctx, hx - 1, hy, 14, 3, p.outfitTrim);
      rect(ctx, hx - 5, hy + 1 + flutter, 4, 2, p.outfitTrim);
      break;
    case 'wayang':
      rect(ctx, hx + 3, hy + 1, 10, 10, '#ffc93c');
      rect(ctx, hx + 6, hy + 4, 2, 2, '#14060a');
      rect(ctx, hx + 10, hy + 4, 2, 2, '#14060a');
      rect(ctx, hx + 2, hy - 6, 8, 6, '#c8102e');
      break;
    case 'hardhat':
      rect(ctx, hx - 2, hy - 4, 16, 5, '#ffe066');
      rect(ctx, hx + 1, hy - 7, 10, 4, '#ffc93c');
      break;
    case 'fedora':
      rect(ctx, hx - 3, hy - 2, 18, 2, '#241a24');
      rect(ctx, hx, hy - 7, 12, 5, '#3d0d2b');
      rect(ctx, hx, hy - 3, 12, 1, '#ffc93c');
      break;
    case 'jester':
      rect(ctx, hx - 3, hy - 6, 6, 6, '#ff2e63');
      rect(ctx, hx + 8, hy - 6, 6, 6, '#36f5ff');
      rect(ctx, hx - 4, hy - 7, 3, 3, '#ffe066');
      rect(ctx, hx + 12, hy - 7, 3, 3, '#ffe066');
      break;
    case 'cap':
      rect(ctx, hx - 1, hy - 4, 14, 4, '#131d30');
      rect(ctx, hx + 6, hy - 1, 9, 2, '#131d30');
      rect(ctx, hx + 5, hy - 3, 3, 2, '#ffe066');
      break;
    case 'goggles':
      rect(ctx, hx + 5, hy + 2, 8, 4, '#ff6b2b');
      rect(ctx, hx + 6, hy + 3, 2, 2, '#fff4dc');
      rect(ctx, hx + 10, hy + 3, 2, 2, '#fff4dc');
      break;
    case 'stone-helm':
      rect(ctx, hx - 2, hy - 5, 16, 7, '#635b57');
      rect(ctx, hx + 4, hy - 8, 4, 4, '#ffc93c');
      break;
    case 'horns':
      rect(ctx, hx - 2, hy - 7, 3, 6, '#ffae33');
      rect(ctx, hx + 10, hy - 7, 3, 6, '#ffae33');
      break;
    case 'antenna':
      rect(ctx, hx + 4, hy - 9, 2, 7, '#00f5ff');
      rect(ctx, hx + 3, hy - 11, 4, 3, '#ff2e63');
      rect(ctx, hx + 6, hy + 3, 7, 3, '#ff2e63');
      break;
    case 'dark-crown':
      rect(ctx, hx - 2, hy - 6, 16, 6, '#14030d');
      rect(ctx, hx, hy - 10, 3, 4, '#ffc93c');
      rect(ctx, hx + 5, hy - 12, 3, 6, '#c8102e');
      rect(ctx, hx + 10, hy - 10, 3, 4, '#ffc93c');
      break;
    case 'shark-helm':
      rect(ctx, hx - 2, hy - 5, 15, 6, '#1b7a78');
      rect(ctx, hx + 4, hy - 9, 4, 4, '#ffd166');
      break;
    case 'gold-suit':
      rect(ctx, hx + 5, hy + 3, 8, 3, '#14060a');
      rect(ctx, hx + 6, hy + 4, 6, 1, '#ffc93c');
      break;
  }
}

export function drawAfterImages(ctx: CanvasRenderingContext2D, list: AfterImage[]): void {
  for (const a of list) {
    const alpha = (a.life / a.maxLife) * 0.45;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = a.color;
    ctx.fillRect(Math.round(a.x - 10), Math.round(a.y - 42), 20, 42);
    ctx.restore();
  }
}

export function drawProjectiles(ctx: CanvasRenderingContext2D, list: Projectile[], tick: number): void {
  for (const p of list) {
    const x = Math.round(p.x - p.w / 2);
    const y = Math.round(p.y - p.h / 2);

    if (p.kind === 'lightning') {
      // Sky-striking jagged lightning pillar
      rect(ctx, x, 20, p.w, GROUND_Y - 20, p.color);
      const zig = (tick % 4) < 2 ? 3 : -3;
      rect(ctx, x + 4 + zig, 20, Math.max(4, p.w - 8), GROUND_Y - 20, p.coreColor);
      continue;
    }

    if (p.kind === 'beam') {
      rect(ctx, x, y, p.w, p.h, p.color);
      rect(ctx, x + 2, y + 3, p.w - 4, Math.max(2, p.h - 6), p.coreColor);
      continue;
    }

    // Standard wave / orb / tidal / ulti-wave
    rect(ctx, x - 2, y - 2, p.w + 4, p.h + 4, '#14060a');
    rect(ctx, x, y, p.w, p.h, p.color);
    rect(ctx, x + 3, y + 3, Math.max(4, p.w - 6), Math.max(4, p.h - 6), p.coreColor);
  }
}

export function drawParticles(ctx: CanvasRenderingContext2D, list: Particle[]): void {
  for (const pt of list) {
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.round(pt.x), Math.round(pt.y), Math.round(pt.size), Math.round(pt.size));
  }
}

export function drawFloatingTexts(ctx: CanvasRenderingContext2D, list: FloatingText[]): void {
  ctx.textAlign = 'center';
  for (const ft of list) {
    const size = ft.big ? 11 : 8;
    ctx.font = `bold ${size}px "Press Start 2P", monospace`;
    ctx.fillStyle = '#14060a';
    ctx.fillText(ft.text, Math.round(ft.x) + 1, Math.round(ft.y) + 1);
    ctx.fillStyle = ft.color;
    ctx.fillText(ft.text, Math.round(ft.x), Math.round(ft.y));
  }
}

export function drawKoFlash(ctx: CanvasRenderingContext2D, intensity: number): void {
  if (intensity <= 0) return;
  ctx.save();
  ctx.fillStyle = `rgba(255, 244, 220, ${Math.min(0.65, intensity)})`;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.restore();
}

export function renderSkinPreview(canvas: HTMLCanvasElement, skin: SkinDef): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#22040b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#3a0d19';
  ctx.fillRect(0, canvas.height - 14, canvas.width, 14);
  ctx.fillStyle = '#ffc93c';
  ctx.fillRect(0, canvas.height - 14, canvas.width, 2);

  const dummy: FighterState = {
    isPlayer: true,
    name: skin.name,
    x: Math.floor(canvas.width / 2),
    y: canvas.height - 12,
    vx: 0,
    vy: 0,
    facing: 1,
    hp: 100,
    maxHp: 100,
    ghostHp: 100,
    energy: 0,
    action: 'idle',
    actionTimer: 0,
    actionDuration: 0,
    attackHitDone: false,
    comboStep: 0,
    comboCount: 0,
    comboResetTimer: 0,
    blockCount: 0,
    invulnTimer: 0,
    flashTimer: 0,
    animTick: 0,
    speedBuffTimer: 0,
    attackBuffTimer: 0,
    armorBuffTimer: 0,
    palette: skin.palette,
    headgear: skin.headgear,
    bodyType: 'normal',
    skinId: skin.id,
    jurusType: skin.jurusType,
  };
  drawFighter(ctx, dummy, 6);
}
