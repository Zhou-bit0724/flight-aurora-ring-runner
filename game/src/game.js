"use strict";
/* Aurora Ring Runner
   A chase-view arcade flight game drawn entirely in code on one canvas.
   Fly a large, banking jet through glowing rings over a sunset coast, an
   aurora night sea and a dawn canyon. No images, fonts, libraries or network:
   every mountain, cloud, contrail and instrument is painted or synthesized here.

   Controls: WASD / arrow keys or mouse to steer, Shift or Space to boost,
   Q / E for throttle, P pause, R restart course, M mute, Enter to launch. */

const W = 1280, H = 720;
const canvas = document.getElementById("game");
const ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
if (!ctx) {
  const fb = document.getElementById("fallback");
  if (fb) fb.hidden = false;
  throw new Error("canvas unavailable");
}

/* ---------------- deterministic helpers ---------------- */
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function hash(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function fmt(n) { return Math.round(n).toLocaleString("en-US"); }
function pad(n, w) { return String(Math.max(0, Math.round(n))).padStart(w, "0"); }

/* ---------------- courses / biomes ---------------- */
const COURSES = [
  {
    name: "SUNSET COAST", sub: "Course 1 · golden hour over the bay",
    rings: 12, ringR: 0.46, time: 75, obstacleEvery: 3,
    sky: ["#1b0f4b", "#5b2a86", "#c94f7c", "#ff8c5a", "#ffd166"],
    sun: "#ffe9a8", sunX: 0.72, sunY: 0.46, sunR: 86,
    far: "#4a2a72", mid: "#33205e", sea: ["#ff9e6b", "#7c3f8c", "#241452"],
    land: "#2e1a52", landLit: "#ff9e6b", aurora: 0.25, stars: 0.35,
    ring: "#ffd166", ring2: "#4de8ff", cloud: "rgba(255,214,190,",
  },
  {
    name: "AURORA NIGHT", sub: "Course 2 · ribbons over a frozen sea",
    rings: 14, ringR: 0.42, time: 80, obstacleEvery: 2,
    sky: ["#020617", "#071b3a", "#0b3556", "#14532d", "#1d6f5f"],
    sun: "#e8fbff", sunX: 0.18, sunY: 0.20, sunR: 44,
    far: "#0d2b45", mid: "#081c30", sea: ["#155e63", "#0b3556", "#04101f"],
    land: "#0a2438", landLit: "#7ffce0", aurora: 1, stars: 1,
    ring: "#7ffce0", ring2: "#ff7ad9", cloud: "rgba(190,240,255,",
  },
  {
    name: "CANYON DAWN", sub: "Course 3 · thread the red-rock gates",
    rings: 16, ringR: 0.38, time: 85, obstacleEvery: 2,
    sky: ["#2b0a3d", "#7c2d5e", "#d95d43", "#ffb35c", "#ffe8a3"],
    sun: "#fff3c4", sunX: 0.50, sunY: 0.40, sunR: 70,
    far: "#8c3b34", mid: "#5e2430", sea: ["#ffb35c", "#a34a3a", "#3d1428"],
    land: "#4a1e2e", landLit: "#ffb35c", aurora: 0.12, stars: 0.2,
    ring: "#ffe066", ring2: "#ff6b9d", cloud: "rgba(255,224,196,",
  },
];

/* ---------------- state ---------------- */
const S = {
  mode: "start",            // start | play | pause | clear | over | win
  course: 0, t: 0, last: 0,
  dist: 0, px: 0, py: 0, vx: 0, vy: 0, bank: 0, pitch: 0,
  throttle: 0.62, boost: 0, energy: 100, heading: 42,
  hull: 100, score: 0, courseScore0: 0, combo: 1, bestCombo: 1,
  ringsHit: 0, ringsTotalHit: 0, starsGot: 0, timeLeft: 75,
  rings: [], stars: [], hazards: [], particles: [], floaters: [],
  banner: "", bannerT: 0, shake: 0, flash: 0, muted: false,
  mouseOn: false, mouseX: 0, mouseY: 0, shot: null, message: "",
};
const keys = Object.create(null);

function buildCourse(idx) {
  const c = COURSES[idx];
  S.rings = []; S.stars = []; S.hazards = []; S.particles = []; S.floaters = [];
  for (let i = 0; i < c.rings; i++) {
    const z = 1050 + i * 680;
    const x = clamp(Math.sin(i * 1.35 + idx * 2.1) * 0.62 + (hash(i * 7 + idx) - 0.5) * 0.35, -0.82, 0.82);
    const y = clamp(Math.cos(i * 1.05 + idx * 1.4) * 0.42 + (hash(i * 13 + idx) - 0.5) * 0.25, -0.55, 0.55);
    S.rings.push({ i, z, x, y, state: "wait", pop: 0 });
    // a collectible star arc midway to the next ring, slightly off the racing line
    if (i < c.rings - 1) {
      const nx = clamp(Math.sin((i + 1) * 1.35 + idx * 2.1) * 0.62, -0.82, 0.82);
      S.stars.push({ z: z + 340, x: (x + nx) / 2 + 0.18, y: y - 0.22, got: false, spin: hash(i + idx) * 6.28 });
    }
    // floating hazard spires beside (never on) the ideal line
    if (i > 1 && i % c.obstacleEvery === 0) {
      const side = x > 0 ? -1 : 1;
      S.hazards.push({ z: z + 300, x: clamp(x + side * 0.78, -0.95, 0.95), y: y + 0.30, hit: false, seed: i * 3 + idx });
    }
  }
  S.finishZ = 1050 + c.rings * 680 + 500;
}

function resetCourse(idx, keepScore) {
  S.course = idx;
  buildCourse(idx);
  S.dist = 0; S.px = 0; S.py = 0.05; S.vx = 0; S.vy = 0; S.bank = 0; S.pitch = 0;
  S.throttle = 0.62; S.boost = 0; S.energy = 100; S.heading = 42 + idx * 37;
  S.hull = 100; S.combo = 1; S.ringsHit = 0;
  S.timeLeft = COURSES[idx].time;
  if (!keepScore) { S.score = 0; S.ringsTotalHit = 0; S.starsGot = 0; S.bestCombo = 1; }
  S.courseScore0 = S.score;
  S.banner = COURSES[idx].name; S.bannerT = 2.6; S.shake = 0; S.flash = 0;
  S.message = "";
}

function nextRing() { return S.rings.find(r => r.state === "wait") || null; }
function speedKmh() { return Math.round(150 + S.throttle * 290 + S.boost * 190); }
function altitudeM() { return Math.round(420 + (0.75 - S.py) * 780 + Math.sin(S.t * 0.7) * 6); }

/* ---------------- audio (synthesized, gesture-started) ---------------- */
let AC = null, engineOsc = null, engineGain = null;
function initAudio() {
  if (AC || S.muted) return;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    engineOsc = AC.createOscillator(); engineOsc.type = "sawtooth"; engineOsc.frequency.value = 62;
    const filt = AC.createBiquadFilter(); filt.type = "lowpass"; filt.frequency.value = 420;
    engineGain = AC.createGain(); engineGain.gain.value = 0.0;
    engineOsc.connect(filt); filt.connect(engineGain); engineGain.connect(AC.destination);
    engineOsc.start();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type, vol, slideTo) {
  if (!AC || S.muted) return;
  const o = AC.createOscillator(), g = AC.createGain(), now = AC.currentTime;
  o.type = type || "sine"; o.frequency.setValueAtTime(freq, now);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
  g.gain.setValueAtTime(vol || 0.12, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
  o.connect(g); g.connect(AC.destination); o.start(now); o.stop(now + dur + 0.02);
}
function sfx(name) {
  if (!AC || S.muted) return;
  if (name === "ring") { tone(880, 0.22, "sine", 0.16); tone(1318, 0.34, "sine", 0.13); }
  else if (name === "perfect") { tone(1046, 0.2, "triangle", 0.18); tone(1568, 0.3, "triangle", 0.16); tone(2093, 0.42, "sine", 0.12); }
  else if (name === "star") tone(1760, 0.16, "sine", 0.10, 2349);
  else if (name === "miss") tone(220, 0.28, "triangle", 0.10, 146);
  else if (name === "hit") { tone(110, 0.4, "sawtooth", 0.18, 46); tone(64, 0.5, "square", 0.10, 38); }
  else if (name === "clear") [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.4, "triangle", 0.15), i * 130));
  else if (name === "launch") tone(196, 0.7, "sawtooth", 0.07, 587);
}

/* ---------------- input ---------------- */
window.addEventListener("keydown", (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true; keys[e.key] = true;
  if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(k)) e.preventDefault();
  initAudio(); if (AC && AC.state === "suspended") AC.resume();
  if (k === "m") { S.muted = !S.muted; if (engineGain) engineGain.gain.value = 0; }
  if (k === "p" && (S.mode === "play" || S.mode === "pause")) S.mode = S.mode === "play" ? "pause" : "play";
  if (k === "r" && S.mode !== "start") { resetCourse(S.course, true); S.score = S.courseScore0; S.mode = "play"; }
  if (k === "enter" || k === " ") primaryAction();
});
window.addEventListener("keyup", (e) => { keys[e.key.toLowerCase()] = false; keys[e.key] = false; });
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener("pointermove", (e) => {
  const p = canvasPos(e);
  S.mouseOn = true;
  S.mouseX = clamp((p.x / W - 0.5) * 2.1, -1, 1);
  S.mouseY = clamp((p.y / H - 0.62) * 1.9, -0.8, 0.8);
});
canvas.addEventListener("pointerdown", (e) => {
  initAudio(); if (AC && AC.state === "suspended") AC.resume();
  const p = canvasPos(e);
  S.mouseOn = true;
  S.mouseX = clamp((p.x / W - 0.5) * 2.1, -1, 1);
  S.mouseY = clamp((p.y / H - 0.62) * 1.9, -0.8, 0.8);
  if (S.mode !== "play") primaryAction();
});
function primaryAction() {
  initAudio(); if (AC && AC.state === "suspended") AC.resume();
  if (S.mode === "start") { resetCourse(0, false); S.mode = "play"; sfx("launch"); }
  else if (S.mode === "clear") {
    if (S.course < COURSES.length - 1) { resetCourse(S.course + 1, true); S.mode = "play"; sfx("launch"); }
    else S.mode = "win";
  } else if (S.mode === "over") { const sc = S.courseScore0; resetCourse(S.course, true); S.score = sc; S.courseScore0 = sc; S.mode = "play"; sfx("launch"); }
  else if (S.mode === "win") { resetCourse(0, false); S.mode = "play"; sfx("launch"); }
  else if (S.mode === "pause") S.mode = "play";
}

/* ---------------- simulation ---------------- */
function burst(x, y, color, n, power) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, v = (0.25 + Math.random()) * (power || 260);
    S.particles.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, life: 0.9, max: 0.9, color, r: 2 + Math.random() * 4 });
  }
}
function floater(text, x, y, color, size) {
  S.floaters.push({ text, x, y, color, size: size || 34, life: 1.5 });
}

function passRing(ring) {
  const c = COURSES[S.course];
  const err = Math.hypot(S.px - ring.x, (S.py - ring.y) * 1.12);
  const plane = planeScreen();
  if (err <= c.ringR) {
    const perfect = err <= 0.17;
    ring.state = "hit"; ring.pop = 1;
    S.ringsHit++; S.ringsTotalHit++;
    const gained = Math.round((perfect ? 500 : 300) * S.combo);
    S.score += gained;
    S.timeLeft += perfect ? 3 : 2;
    S.energy = clamp(S.energy + (perfect ? 26 : 16), 0, 100);
    floater(perfect ? "PERFECT +" + gained : "+" + gained, plane.x, plane.y - 150, perfect ? "#ffe066" : "#aef7ff", perfect ? 44 : 34);
    if (S.combo > 1) floater("COMBO ×" + S.combo, plane.x, plane.y - 104, "#ff9de2", 26);
    S.combo = Math.min(8, S.combo + 1); S.bestCombo = Math.max(S.bestCombo, S.combo);
    burst(plane.x, plane.y - 60, perfect ? "#ffe066" : c.ring2, perfect ? 46 : 30, 320);
    sfx(perfect ? "perfect" : "ring");
  } else if (err <= c.ringR * 1.45) {
    // Forgiving graze: the ring's magnet field catches a near miss for partial credit.
    ring.state = "graze"; ring.pop = 0.6;
    S.ringsHit++; S.ringsTotalHit++;
    const gained = 120; S.score += gained; S.timeLeft += 1;
    floater("GRAZE +" + gained, plane.x, plane.y - 150, "#ffd6a5", 30);
    S.combo = 1;
    burst(plane.x, plane.y - 60, "#ffd6a5", 16, 200);
    sfx("star");
  } else {
    ring.state = "miss"; ring.pop = 0.3;
    S.combo = 1; S.timeLeft = Math.max(0, S.timeLeft - 2);
    floater("MISSED −2s", plane.x, plane.y - 150, "#ff8fa3", 32);
    sfx("miss");
  }
}

function update(dt) {
  S.t += dt;
  if (S.bannerT > 0) S.bannerT -= dt;
  if (S.shake > 0) S.shake = Math.max(0, S.shake - dt * 2.2);
  if (S.flash > 0) S.flash = Math.max(0, S.flash - dt * 2.6);
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 130 * dt; p.life -= dt; }
  S.particles = S.particles.filter(p => p.life > 0);
  for (const f of S.floaters) { f.y -= 46 * dt; f.life -= dt; }
  S.floaters = S.floaters.filter(f => f.life > 0);
  for (const r of S.rings) if (r.pop > 0) r.pop = Math.max(0, r.pop - dt * 1.6);

  if (S.mode === "start") {
    // Attract mode: the jet cruises on autopilot behind the title.
    S.dist += 300 * dt;
    S.px = Math.sin(S.t * 0.45) * 0.34;
    S.py = Math.sin(S.t * 0.8) * 0.16;
    S.bank = Math.cos(S.t * 0.45) * 0.38;
    S.heading = 42 + Math.sin(S.t * 0.2) * 18;
    if (S.dist > 5200) { S.dist = 0; buildCourse(0); }
    emitContrail(dt);
    return;
  }
  if (S.mode !== "play") return;

  /* steering: keys give velocity, mouse gives a target; both feel like banking */
  let ax = 0, ay = 0;
  if (keys["a"] || keys["arrowleft"]) ax -= 1;
  if (keys["d"] || keys["arrowright"]) ax += 1;
  if (keys["w"] || keys["arrowup"]) ay -= 1;
  if (keys["s"] || keys["arrowdown"]) ay += 1;
  if (ax || ay) S.mouseOn = false;
  if (S.mouseOn) {
    S.vx += ((S.mouseX - S.px) * 4.6 - S.vx) * Math.min(1, dt * 5);
    S.vy += ((S.mouseY - S.py) * 4.2 - S.vy) * Math.min(1, dt * 5);
  } else {
    S.vx += ax * dt * 3.4; S.vy += ay * dt * 3.0;
    S.vx *= Math.pow(0.12, dt); S.vy *= Math.pow(0.12, dt);
  }
  S.vx = clamp(S.vx, -1.5, 1.5); S.vy = clamp(S.vy, -1.2, 1.2);
  S.px = clamp(S.px + S.vx * dt, -1.02, 1.02);
  S.py = clamp(S.py + S.vy * dt, -0.78, 0.78);
  S.bank = lerp(S.bank, clamp(S.vx * 0.85, -1.05, 1.05), Math.min(1, dt * 7));
  S.pitch = lerp(S.pitch, clamp(-S.vy * 0.55, -0.5, 0.5), Math.min(1, dt * 7));
  S.heading = (S.heading + S.vx * dt * 26 + 360) % 360;

  /* throttle + boost */
  if (keys["q"]) S.throttle = clamp(S.throttle - dt * 0.55, 0.25, 1);
  if (keys["e"]) S.throttle = clamp(S.throttle + dt * 0.55, 0.25, 1);
  const wantBoost = (keys["shift"] || keys[" "]) && S.energy > 1;
  S.boost = lerp(S.boost, wantBoost ? 1 : 0, Math.min(1, dt * 4));
  if (wantBoost) S.energy = Math.max(0, S.energy - dt * 30);
  else S.energy = Math.min(100, S.energy + dt * 5);

  const prev = S.dist;
  S.dist += (260 + S.throttle * 430 + S.boost * 380) * dt;
  S.timeLeft -= dt;
  emitContrail(dt);

  for (const ring of S.rings) {
    if (ring.state === "wait" && prev < ring.z && S.dist >= ring.z) passRing(ring);
  }
  for (const st of S.stars) {
    if (!st.got && prev < st.z && S.dist >= st.z) {
      if (Math.hypot(S.px - st.x, (S.py - st.y) * 1.12) < 0.34) {
        st.got = true; S.starsGot++; S.score += 150; S.energy = clamp(S.energy + 18, 0, 100);
        const p = planeScreen();
        floater("★ +150", p.x, p.y - 190, "#fff3a3", 30);
        burst(p.x, p.y - 90, "#fff3a3", 20, 220); sfx("star");
      }
    }
  }
  for (const hz of S.hazards) {
    if (!hz.hit && prev < hz.z && S.dist >= hz.z) {
      if (Math.hypot(S.px - hz.x, (S.py - hz.y) * 1.12) < 0.30) {
        hz.hit = true; S.hull -= 22; S.combo = 1; S.shake = 1; S.flash = 0.8;
        const p = planeScreen();
        floater("HULL −22", p.x, p.y - 160, "#ff6b6b", 38);
        burst(p.x, p.y - 40, "#ff9f43", 42, 340); sfx("hit");
      }
    }
  }

  if (engineOsc && !S.muted) {
    engineOsc.frequency.value = 54 + S.throttle * 46 + S.boost * 38;
    engineGain.gain.value = 0.028 + S.throttle * 0.02 + S.boost * 0.03;
  }

  if (S.hull <= 0) { S.hull = 0; S.mode = "over"; S.message = "The hull gave out over " + COURSES[S.course].name + "."; sfx("hit"); }
  else if (S.timeLeft <= 0) { S.timeLeft = 0; S.mode = "over"; S.message = "Out of time — the rings fade into the dusk."; sfx("miss"); }
  else if (S.dist >= S.finishZ) {
    const timeBonus = Math.round(S.timeLeft) * 25;
    const hullBonus = Math.round(S.hull) * 4;
    S.score += timeBonus + hullBonus;
    S.message = "Touchdown! Time bonus +" + fmt(timeBonus) + " · hull bonus +" + fmt(hullBonus);
    S.mode = "clear"; sfx("clear");
    const p = planeScreen(); burst(p.x, p.y - 120, "#ffe066", 70, 420);
  }
}

function planeScreen() {
  return { x: W / 2 + S.px * 315, y: H * 0.665 + S.py * 185 };
}
function emitContrail(dt) {
  const p = planeScreen();
  const n = S.boost > 0.4 ? 3 : 2;
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    S.particles.push({
      x: p.x + side * 118 + (Math.random() - 0.5) * 14,
      y: p.y + 34 + Math.random() * 10,
      vx: side * (26 + Math.random() * 30) - S.vx * 60,
      vy: 95 + Math.random() * 55 + S.boost * 90,
      life: 0.85, max: 0.85,
      color: S.boost > 0.4 ? "#8be9ff" : "rgba(255,255,255,0.85)",
      r: 3 + Math.random() * 5 + S.boost * 3, trail: true,
    });
  }
  if (S.particles.length > 420) S.particles.splice(0, S.particles.length - 420);
}

/* ---------------- rendering ---------------- */
function project(x, y, z) {
  const dz = z - S.dist;
  const scale = 920 / (dz + 190);
  const p = planeScreen();
  return {
    dz, scale,
    x: p.x + (x - S.px) * 540 * scale,
    y: p.y + (y - S.py) * 385 * scale - 46 * scale,
  };
}

function drawSky(c) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  const stops = [0, 0.34, 0.58, 0.78, 1];
  c.sky.forEach((col, i) => g.addColorStop(stops[i], col));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // stars
  if (c.stars > 0) {
    for (let i = 0; i < 150; i++) {
      const sx = hash(i * 3.1) * W, sy = hash(i * 7.7) * H * 0.55;
      const tw = 0.35 + 0.65 * Math.abs(Math.sin(S.t * (0.6 + hash(i)) + i));
      ctx.globalAlpha = c.stars * tw * (1 - sy / (H * 0.62));
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(sx, sy, hash(i * 5) > 0.85 ? 2.4 : 1.4, hash(i * 5) > 0.85 ? 2.4 : 1.4);
    }
    ctx.globalAlpha = 1;
  }

  // aurora ribbons
  if (c.aurora > 0) {
    for (let band = 0; band < 3; band++) {
      ctx.beginPath();
      for (let x = -40; x <= W + 40; x += 32) {
        const y = 58 + band * 44 + Math.sin(x * 0.004 + S.t * 0.35 + band * 1.7) * 34
          + Math.sin(x * 0.011 - S.t * 0.2) * 12;
        if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      for (let x = W + 40; x >= -40; x -= 32) {
        const y = 150 + band * 44 + Math.sin(x * 0.004 + S.t * 0.35 + band * 1.7) * 34;
        ctx.lineTo(x, y);
      }
      ctx.closePath();
      const ag = ctx.createLinearGradient(0, 30 + band * 40, 0, 210 + band * 40);
      const cols = [["rgba(64,255,190,", "rgba(64,180,255,"], ["rgba(140,255,170,", "rgba(190,90,255,"], ["rgba(64,224,255,", "rgba(64,255,190,"]][band];
      ag.addColorStop(0, cols[0] + (0.44 * c.aurora) + ")");
      ag.addColorStop(1, cols[1] + "0)");
      ctx.fillStyle = ag; ctx.fill();
    }
  }

  // sun / moon with halo
  const sx = c.sunX * W - S.px * 26, sy = c.sunY * H - S.py * 14;
  const halo = ctx.createRadialGradient(sx, sy, c.sunR * 0.2, sx, sy, c.sunR * 4.2);
  halo.addColorStop(0, "rgba(255,236,180,0.85)");
  halo.addColorStop(0.25, "rgba(255,180,110,0.38)");
  halo.addColorStop(1, "rgba(255,140,90,0)");
  ctx.fillStyle = halo; ctx.fillRect(sx - c.sunR * 4.2, sy - c.sunR * 4.2, c.sunR * 8.4, c.sunR * 8.4);
  ctx.beginPath(); ctx.arc(sx, sy, c.sunR, 0, Math.PI * 2);
  ctx.fillStyle = c.sun; ctx.fill();
  if (S.course === 1) { // moon craters
    ctx.fillStyle = "rgba(160,190,210,0.5)";
    [[-14, -8, 9], [12, 10, 7], [4, -20, 5]].forEach(([dx, dy, r]) => {
      ctx.beginPath(); ctx.arc(sx + dx, sy + dy, r, 0, Math.PI * 2); ctx.fill();
    });
  }
}

function ridge(baseY, amp, color, seed, parallax) {
  ctx.beginPath(); ctx.moveTo(-60, H);
  const off = (S.dist * parallax + S.heading * 2.2) % 320;
  for (let x = -60; x <= W + 60; x += 40) {
    const i = Math.floor((x + off) / 40);
    const y = baseY - (hash(i * 1.37 + seed) * amp + Math.sin((x + off) * 0.008 + seed) * amp * 0.35);
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + 60, H); ctx.closePath();
  ctx.fillStyle = color; ctx.fill();
}

function drawTerrain(c) {
  const horizon = H * 0.585 - S.py * 26;
  ridge(horizon + 30, 158, c.far, 11, 0.012);
  ridge(horizon + 62, 104, c.mid, 47, 0.03);

  // sea / canyon floor with moving perspective bands
  const g = ctx.createLinearGradient(0, horizon, 0, H);
  g.addColorStop(0, c.sea[0]); g.addColorStop(0.35, c.sea[1]); g.addColorStop(1, c.sea[2]);
  ctx.fillStyle = g; ctx.fillRect(0, horizon + 34, W, H - horizon);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, horizon + 34, W, H); ctx.clip();
  for (let i = 0; i < 16; i++) {
    const f = ((i / 16) + ((S.dist * 0.0016) % (1 / 16))) % 1;
    const y = horizon + 40 + Math.pow(f, 2.1) * (H - horizon - 20);
    ctx.globalAlpha = 0.10 + f * 0.30;
    ctx.strokeStyle = c.landLit; ctx.lineWidth = 1 + f * 4;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 64) {
      const yy = y + Math.sin(x * 0.012 + i * 2.4 + S.t * 1.3) * (2 + f * 7);
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  // sun glitter path
  const gx = c.sunX * W - S.px * 120;
  const gg = ctx.createLinearGradient(gx - 130, 0, gx + 130, 0);
  gg.addColorStop(0, "rgba(255,220,150,0)");
  gg.addColorStop(0.5, "rgba(255,220,150,0.34)");
  gg.addColorStop(1, "rgba(255,220,150,0)");
  ctx.globalAlpha = 1; ctx.fillStyle = gg;
  ctx.beginPath();
  ctx.moveTo(gx - 26, horizon + 36); ctx.lineTo(gx + 26, horizon + 36);
  ctx.lineTo(gx + 190, H); ctx.lineTo(gx - 190, H); ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.globalAlpha = 1;

  // islands / mesas sliding past on both sides
  for (let i = 0; i < 14; i++) {
    const spacing = 620;
    let dz = ((i * spacing - S.dist) % (spacing * 14) + spacing * 14) % (spacing * 14);
    if (dz < 60 || dz > 5200) continue;
    const side = hash(i * 9.3) > 0.5 ? 1 : -1;
    const scale = 920 / (dz + 190);
    const ix = W / 2 + side * (560 + hash(i * 4.1) * 420) * scale - S.px * 200 * scale;
    const iy = horizon + 46 + Math.pow(1 - dz / 5400, 2) * 250;
    const iw = (190 + hash(i * 6.7) * 260) * scale, ih = iw * (S.course === 2 ? 0.42 : 0.30);
    if (ix < -iw || ix > W + iw) continue;
    ctx.beginPath();
    ctx.moveTo(ix - iw / 2, iy);
    ctx.quadraticCurveTo(ix - iw * 0.28, iy - ih, ix, iy - ih * (S.course === 2 ? 0.82 : 1));
    ctx.quadraticCurveTo(ix + iw * 0.30, iy - ih, ix + iw / 2, iy);
    ctx.closePath(); ctx.fillStyle = c.land; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(ix - iw * 0.30, iy - ih * 0.62);
    ctx.quadraticCurveTo(ix, iy - ih * 1.02, ix + iw * 0.30, iy - ih * 0.62);
    ctx.strokeStyle = c.landLit; ctx.globalAlpha = 0.55; ctx.lineWidth = Math.max(1, 3 * scale);
    ctx.stroke(); ctx.globalAlpha = 1;
    if (S.course !== 2) { // lighthouse / pine dots on near islands
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(ix, iy - ih - 4 * scale, Math.max(1.4, 4 * scale), 0, Math.PI * 2); ctx.fill();
    }
  }

  // canyon walls squeeze the frame on course 3
  if (S.course === 2) {
    for (const side of [-1, 1]) {
      ctx.beginPath();
      const bx = side < 0 ? 0 : W;
      ctx.moveTo(bx, H * 0.30);
      for (let i = 0; i <= 6; i++) {
        const f = i / 6;
        const inset = (0.05 + f * f * 0.30) * W + Math.sin(f * 9 + S.dist * 0.004 + side) * 16;
        ctx.lineTo(bx + (side < 0 ? inset : -inset), H * (0.30 + f * 0.72));
      }
      ctx.lineTo(bx, H); ctx.closePath();
      const wg = ctx.createLinearGradient(bx, 0, bx + (side < 0 ? 360 : -360), 0);
      wg.addColorStop(0, "#2c0f22"); wg.addColorStop(1, "rgba(140,59,52,0.88)");
      ctx.fillStyle = wg; ctx.fill();
    }
  }
  drawRunway(c, horizon);
}

function drawRunway(c, horizon) {
  // Departure strip falls away at launch; the landing strip grows at the finish.
  const nearStart = S.dist < 700, nearFinish = S.finishZ - S.dist < 1500 && S.dist > 1000;
  if (!nearStart && !nearFinish) return;
  const f = nearStart ? 1 - S.dist / 700 : 1 - (S.finishZ - S.dist) / 1500;
  const cx = W / 2 - S.px * 160, topY = horizon + 52, botY = H + 30;
  const topW = 26 + f * 40, botW = 240 + f * 520;
  ctx.beginPath();
  ctx.moveTo(cx - topW, topY); ctx.lineTo(cx + topW, topY);
  ctx.lineTo(cx + botW, botY); ctx.lineTo(cx - botW, botY); ctx.closePath();
  ctx.fillStyle = "rgba(18,16,38,0.92)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 3; ctx.stroke();
  // centreline dashes + edge lights
  for (let i = 0; i < 9; i++) {
    const t = ((i / 9) + ((S.dist * 0.002) % (1 / 9))) % 1;
    const y = lerp(topY, botY, Math.pow(t, 1.7));
    const wHalf = lerp(topW, botW, Math.pow(t, 1.7));
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.fillRect(cx - 3 - t * 7, y, 6 + t * 14, 4 + t * 22);
    ctx.fillStyle = "#ffd166";
    ctx.beginPath(); ctx.arc(cx - wHalf + 8, y, 2 + t * 5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + wHalf - 8, y, 2 + t * 5, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "800 " + Math.round(15 + f * 22) + "px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(nearFinish ? "LANDING" : "RWY 09", cx, topY + 30 + f * 26);
}

function drawClouds(c) {
  for (let i = 0; i < 22; i++) {
    const spacing = 480;
    let dz = ((i * spacing - S.dist * 0.92) % (spacing * 22) + spacing * 22) % (spacing * 22);
    if (dz < 90 || dz > 6000) continue;
    const scale = 920 / (dz + 190);
    const cx = W / 2 + (hash(i * 3.3) - 0.5) * 2400 * scale - S.px * 260 * scale;
    const cy = 70 + hash(i * 8.9) * 330 - S.py * 60 * scale + (1 - scale) * 60;
    const cw = (170 + hash(i * 5.1) * 260) * scale;
    if (cx < -cw || cx > W + cw || cw < 26) continue;
    const alpha = clamp(scale * 0.5, 0.10, 0.5);
    for (let puff = 0; puff < 5; puff++) {
      const px2 = cx + (puff - 2) * cw * 0.24;
      const py2 = cy + Math.sin(puff * 1.7 + i) * cw * 0.045;
      const pr = cw * (0.20 - Math.abs(puff - 2) * 0.028);
      const g = ctx.createRadialGradient(px2, py2 - pr * 0.3, pr * 0.1, px2, py2, pr);
      g.addColorStop(0, c.cloud + alpha + ")");
      g.addColorStop(1, c.cloud + "0)");
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.ellipse(px2, py2, pr * 1.5, pr * 0.62, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawRing(ring, c, isNext) {
  const pr = project(ring.x, ring.y, ring.z);
  if (pr.dz < -160 || pr.dz > 3400) return;
  const popScale = 1 + ring.pop * 0.45;
  const R = Math.max(6, 168 * pr.scale) * popScale;
  if (pr.x < -R * 1.6 || pr.x > W + R * 1.6 || pr.y < -R * 1.6 || pr.y > H + R * 1.6) return;
  const done = ring.state !== "wait";
  const col = ring.state === "miss" ? "#ff6b81" : ring.state === "graze" ? "#ffb35c"
    : isNext ? c.ring : c.ring2;
  const alpha = done ? clamp(0.25 + ring.pop, 0, 0.9)
    : clamp(1.15 - pr.dz / 3400, 0.28, 1);

  ctx.save();
  ctx.globalAlpha = alpha;
  // halo
  const halo = ctx.createRadialGradient(pr.x, pr.y, R * 0.55, pr.x, pr.y, R * 1.55);
  halo.addColorStop(0, "rgba(255,255,255,0)");
  halo.addColorStop(0.72, isNext ? "rgba(255,209,102,0.34)" : "rgba(120,220,255,0.20)");
  halo.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(pr.x, pr.y, R * 1.55, 0, Math.PI * 2); ctx.fill();
  // main torus: dark rim, glowing core, white hot centre line
  ctx.lineCap = "round";
  ctx.beginPath(); ctx.arc(pr.x, pr.y, R, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(10,8,40,0.55)"; ctx.lineWidth = Math.max(3, R * 0.17); ctx.stroke();
  ctx.beginPath(); ctx.arc(pr.x, pr.y, R, 0, Math.PI * 2);
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2.4, R * 0.115);
  ctx.shadowColor = col; ctx.shadowBlur = isNext ? 34 : 16; ctx.stroke();
  ctx.shadowBlur = 0;
  ctx.beginPath(); ctx.arc(pr.x, pr.y, R, 0, Math.PI * 2);
  ctx.strokeStyle = "rgba(255,255,255,0.92)"; ctx.lineWidth = Math.max(1.2, R * 0.035); ctx.stroke();
  // rotating gate ticks
  const rot = S.t * (isNext ? 0.9 : 0.4) + ring.i;
  ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, R * 0.05);
  for (let k = 0; k < 4; k++) {
    const a = rot + k * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(pr.x + Math.cos(a) * R * 1.10, pr.y + Math.sin(a) * R * 1.10);
    ctx.lineTo(pr.x + Math.cos(a) * R * 1.30, pr.y + Math.sin(a) * R * 1.30);
    ctx.stroke();
  }
  // chevron + number on the next gate so the goal reads at thumbnail size
  if (isNext && R > 34) {
    ctx.fillStyle = col;
    const bob = Math.sin(S.t * 4) * R * 0.05;
    ctx.beginPath();
    ctx.moveTo(pr.x - R * 0.20, pr.y - R * 1.52 + bob);
    ctx.lineTo(pr.x + R * 0.20, pr.y - R * 1.52 + bob);
    ctx.lineTo(pr.x, pr.y - R * 1.24 + bob);
    ctx.closePath(); ctx.fill();
    ctx.font = "900 " + Math.round(clamp(R * 0.42, 16, 54)) + "px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.shadowColor = col; ctx.shadowBlur = 14;
    ctx.fillText(String(ring.i + 1), pr.x, pr.y - R * 1.02 + bob);
    ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawStar(st) {
  const pr = project(st.x, st.y, st.z);
  if (st.got || pr.dz < -80 || pr.dz > 2600) return;
  const R = Math.max(4, 34 * pr.scale) * (1 + Math.sin(S.t * 5 + st.spin) * 0.14);
  ctx.save();
  ctx.translate(pr.x, pr.y); ctx.rotate(S.t * 1.6 + st.spin);
  ctx.shadowColor = "#ffe066"; ctx.shadowBlur = 22;
  ctx.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = k * Math.PI / 5 - Math.PI / 2;
    const rr = k % 2 === 0 ? R : R * 0.45;
    if (k === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(0, -R, 0, R);
  g.addColorStop(0, "#fff7ae"); g.addColorStop(1, "#ffb703");
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.9)"; ctx.lineWidth = Math.max(1, R * 0.08); ctx.stroke();
  ctx.restore();
}

function drawHazard(hz, c) {
  const pr = project(hz.x, hz.y, hz.z);
  if (pr.dz < -120 || pr.dz > 3000) return;
  const s = Math.max(6, 92 * pr.scale);
  ctx.save(); ctx.translate(pr.x, pr.y);
  // warning beacon halo
  const pulse = 0.5 + 0.5 * Math.sin(S.t * 6 + hz.seed);
  ctx.globalAlpha = 0.20 + pulse * 0.22;
  ctx.fillStyle = "#ff4757";
  ctx.beginPath(); ctx.arc(0, 0, s * 1.05, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 1;
  // jagged rock spire / mine
  ctx.beginPath();
  const pts = 9;
  for (let k = 0; k <= pts; k++) {
    const a = k / pts * Math.PI * 2;
    const rr = s * (0.55 + hash(hz.seed * 10 + k) * 0.55);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * 1.25;
    if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
  const g = ctx.createLinearGradient(-s, -s, s, s);
  g.addColorStop(0, "#5b4a68"); g.addColorStop(0.5, "#2c2138"); g.addColorStop(1, "#150e24");
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = c.landLit; ctx.globalAlpha = 0.65; ctx.lineWidth = Math.max(1.4, s * 0.045); ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.fillStyle = pulse > 0.5 ? "#ff4757" : "#ffb3ba";
  ctx.shadowColor = "#ff4757"; ctx.shadowBlur = 16;
  ctx.beginPath(); ctx.arc(0, -s * 0.15, Math.max(2.5, s * 0.13), 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawWorldObjects(c) {
  const items = [];
  const nr = nextRing();
  for (const r of S.rings) items.push({ z: r.z, fn: () => drawRing(r, c, r === nr) });
  for (const st of S.stars) items.push({ z: st.z, fn: () => drawStar(st) });
  for (const hz of S.hazards) items.push({ z: hz.z, fn: () => drawHazard(hz, c) });
  items.sort((a, b) => b.z - a.z);
  for (const it of items) it.fn();

  // guide beam from the jet toward the next ring when it is far off-axis
  if (nr && S.mode === "play") {
    const pr = project(nr.x, nr.y, nr.z);
    const p = planeScreen();
    const off = Math.hypot(nr.x - S.px, nr.y - S.py);
    if (off > 0.34 && pr.dz > 0) {
      ctx.save();
      ctx.setLineDash([4, 14]); ctx.lineDashOffset = -S.t * 90;
      ctx.strokeStyle = "rgba(255,255,255,0.45)"; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - 70);
      ctx.quadraticCurveTo((p.x + pr.x) / 2, Math.min(p.y, pr.y) - 90, pr.x, pr.y);
      ctx.stroke(); ctx.restore();
    }
  }
}

/* The hero: a big, detailed chase-view jet, banked and lit by the sky. */
function drawPlane(c) {
  const p = planeScreen();
  const bob = Math.sin(S.t * 2.1) * 4;
  const shakeX = S.shake ? (Math.random() - 0.5) * 16 * S.shake : 0;
  const shakeY = S.shake ? (Math.random() - 0.5) * 12 * S.shake : 0;
  const scale = 1.12 + S.boost * 0.05 - S.py * 0.05;

  // soft shadow-glow beneath the airframe
  ctx.save();
  ctx.globalAlpha = 0.30;
  const sg = ctx.createRadialGradient(p.x, p.y + 96, 10, p.x, p.y + 96, 250);
  sg.addColorStop(0, "rgba(8,4,30,0.9)"); sg.addColorStop(1, "rgba(8,4,30,0)");
  ctx.fillStyle = sg;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 96, 250, 46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(p.x + shakeX, p.y + bob + shakeY);
  ctx.rotate(S.bank * 0.62);
  ctx.scale(scale, scale * (1 - Math.abs(S.pitch) * 0.10));
  ctx.translate(0, S.pitch * -26);

  const body = ctx.createLinearGradient(-70, -90, 70, 90);
  body.addColorStop(0, "#fdfdff"); body.addColorStop(0.38, "#cfd8ff");
  body.addColorStop(0.72, "#7f8fd0"); body.addColorStop(1, "#46539c");
  const wingGrad = ctx.createLinearGradient(-230, 0, 230, 0);
  wingGrad.addColorStop(0, "#39477f"); wingGrad.addColorStop(0.28, "#aebdf2");
  wingGrad.addColorStop(0.5, "#f4f6ff"); wingGrad.addColorStop(0.72, "#aebdf2");
  wingGrad.addColorStop(1, "#39477f");

  // engine glow + exhaust cones (behind everything)
  for (const side of [-1, 1]) {
    const ex = side * 52, ey = 58;
    const flame = 46 + S.throttle * 46 + S.boost * 95 + Math.sin(S.t * 42 + side) * 8;
    const fg = ctx.createLinearGradient(ex, ey, ex, ey + flame);
    fg.addColorStop(0, "rgba(255,255,255,0.95)");
    fg.addColorStop(0.25, S.boost > 0.4 ? "rgba(110,230,255,0.9)" : "rgba(255,190,90,0.9)");
    fg.addColorStop(1, "rgba(255,110,60,0)");
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(ex - 15, ey); ctx.lineTo(ex + 15, ey); ctx.lineTo(ex, ey + flame);
    ctx.closePath(); ctx.fill();
    const glow = ctx.createRadialGradient(ex, ey, 2, ex, ey, 58 + S.boost * 40);
    glow.addColorStop(0, S.boost > 0.4 ? "rgba(140,235,255,0.85)" : "rgba(255,205,120,0.8)");
    glow.addColorStop(1, "rgba(255,160,80,0)");
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(ex, ey, 58 + S.boost * 40, 0, Math.PI * 2); ctx.fill();
  }

  // main swept wings with sunset stripes and lit tips
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 26, -6);
    ctx.quadraticCurveTo(side * 150, 6, side * 238, 58);
    ctx.quadraticCurveTo(side * 244, 70, side * 228, 74);
    ctx.quadraticCurveTo(side * 140, 66, side * 34, 52);
    ctx.closePath();
    ctx.fillStyle = wingGrad; ctx.fill();
    ctx.strokeStyle = "rgba(20,24,64,0.65)"; ctx.lineWidth = 2.4; ctx.stroke();
    // accent stripe along the wing
    ctx.beginPath();
    ctx.moveTo(side * 40, 22);
    ctx.quadraticCurveTo(side * 150, 30, side * 228, 66);
    ctx.strokeStyle = c.ring; ctx.lineWidth = 7; ctx.globalAlpha = 0.92; ctx.stroke();
    ctx.globalAlpha = 1;
    // aileron line + navigation light
    ctx.beginPath();
    ctx.moveTo(side * 120, 40); ctx.quadraticCurveTo(side * 185, 52, side * 226, 70);
    ctx.strokeStyle = "rgba(30,36,86,0.55)"; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = side < 0 ? "#ff4757" : "#2ee66b";
    ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 18;
    ctx.beginPath(); ctx.arc(side * 234, 64, 6.5, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    // underwing pod
    ctx.beginPath(); ctx.ellipse(side * 132, 52, 30, 11, side * 0.18, 0, Math.PI * 2);
    ctx.fillStyle = "#5a6bb3"; ctx.fill();
    ctx.strokeStyle = "rgba(20,24,64,0.6)"; ctx.lineWidth = 1.8; ctx.stroke();
  }

  // tailplanes
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 18, 52);
    ctx.quadraticCurveTo(side * 82, 58, side * 112, 88);
    ctx.quadraticCurveTo(side * 70, 92, side * 20, 80);
    ctx.closePath(); ctx.fillStyle = wingGrad; ctx.fill();
    ctx.strokeStyle = "rgba(20,24,64,0.6)"; ctx.lineWidth = 2; ctx.stroke();
  }

  // fuselage: nose away from camera, wide lit tail toward us
  ctx.beginPath();
  ctx.moveTo(0, -118);
  ctx.bezierCurveTo(30, -96, 44, -40, 46, 8);
  ctx.bezierCurveTo(47, 44, 38, 74, 24, 88);
  ctx.quadraticCurveTo(0, 98, -24, 88);
  ctx.bezierCurveTo(-38, 74, -47, 44, -46, 8);
  ctx.bezierCurveTo(-44, -40, -30, -96, 0, -118);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = "rgba(24,28,72,0.7)"; ctx.lineWidth = 2.6; ctx.stroke();
  // spine highlight + sunset cheatline
  ctx.beginPath();
  ctx.moveTo(-9, -104); ctx.quadraticCurveTo(-16, -20, -11, 74);
  ctx.strokeStyle = "rgba(255,255,255,0.95)"; ctx.lineWidth = 7; ctx.lineCap = "round"; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(16, -92); ctx.quadraticCurveTo(28, -10, 20, 76);
  ctx.strokeStyle = c.ring; ctx.lineWidth = 5; ctx.globalAlpha = 0.9; ctx.stroke(); ctx.globalAlpha = 1;

  // vertical tail fin with aurora flash
  ctx.beginPath();
  ctx.moveTo(-4, 30); ctx.quadraticCurveTo(2, -34, 16, -58);
  ctx.quadraticCurveTo(26, -30, 24, 44); ctx.quadraticCurveTo(8, 56, -4, 30);
  ctx.closePath();
  const fin = ctx.createLinearGradient(0, -60, 0, 55);
  fin.addColorStop(0, "#ff8c5a"); fin.addColorStop(0.55, "#c94f7c"); fin.addColorStop(1, "#5b2a86");
  ctx.fillStyle = fin; ctx.fill();
  ctx.strokeStyle = "rgba(24,28,72,0.65)"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 17px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = "center";
  ctx.fillText("✦", 11, 6);

  // glass canopy with sky reflection
  ctx.beginPath(); ctx.ellipse(0, -58, 21, 40, 0, 0, Math.PI * 2);
  const glass = ctx.createLinearGradient(-20, -96, 20, -20);
  glass.addColorStop(0, "#bffbff"); glass.addColorStop(0.35, "#2e7fd9");
  glass.addColorStop(0.75, "#173a7d"); glass.addColorStop(1, "#0b1e4b");
  ctx.fillStyle = glass; ctx.fill();
  ctx.strokeStyle = "rgba(230,250,255,0.9)"; ctx.lineWidth = 2.2; ctx.stroke();
  ctx.beginPath(); ctx.ellipse(-7, -76, 6, 17, -0.35, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,0.85)"; ctx.fill();
  ctx.beginPath(); ctx.moveTo(-20, -48); ctx.quadraticCurveTo(0, -40, 20, -48);
  ctx.strokeStyle = "rgba(10,20,60,0.7)"; ctx.lineWidth = 3; ctx.stroke();

  // twin engine nacelles + intakes
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * 52, 44, 21, 30, 0, 0, Math.PI * 2);
    const nac = ctx.createLinearGradient(side * 32, 14, side * 72, 74);
    nac.addColorStop(0, "#eef1ff"); nac.addColorStop(0.6, "#8b9ad8"); nac.addColorStop(1, "#3d4a8c");
    ctx.fillStyle = nac; ctx.fill();
    ctx.strokeStyle = "rgba(24,28,72,0.7)"; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.beginPath(); ctx.ellipse(side * 52, 62, 14.5, 11, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#101736"; ctx.fill();
    ctx.beginPath(); ctx.ellipse(side * 52, 62, 8.5, 6, 0, 0, Math.PI * 2);
    ctx.fillStyle = S.boost > 0.4 ? "#aef4ff" : "#ffd9a0"; ctx.fill();
  }
  // strobe
  if (Math.sin(S.t * 7) > 0.86) {
    ctx.fillStyle = "rgba(255,255,255,0.95)"; ctx.shadowColor = "#fff"; ctx.shadowBlur = 26;
    ctx.beginPath(); ctx.arc(0, 88, 5, 0, Math.PI * 2); ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.restore();
}

function drawParticles() {
  for (const p of S.particles) {
    const a = clamp(p.life / p.max, 0, 1);
    ctx.save();
    ctx.globalAlpha = p.trail ? a * 0.34 : a;
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (p.trail ? (1.7 - a) : a), 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // boost speed lines at the frame edges
  if (S.boost > 0.25 && S.mode === "play") {
    ctx.save(); ctx.strokeStyle = "rgba(255,255,255,0.5)"; ctx.lineCap = "round";
    for (let i = 0; i < 26; i++) {
      const a = hash(i * 3.7) * Math.PI * 2;
      const r0 = 330 + ((S.t * 900 + i * 137) % 420);
      const cx = W / 2 + Math.cos(a) * r0 * 1.25, cy = H / 2 + Math.sin(a) * r0 * 0.72;
      ctx.lineWidth = 2 + S.boost * 2;
      ctx.beginPath(); ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 54 * S.boost, cy + Math.sin(a) * 34 * S.boost);
      ctx.stroke();
    }
    ctx.restore();
  }
}

/* ---------------- HUD ---------------- */
function panel(x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r || 14);
  ctx.fillStyle = "rgba(8,6,34,0.62)"; ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.34)"; ctx.lineWidth = 1.4; ctx.stroke();
}
function hudLabel(text, x, y, color, size, align) {
  ctx.font = "800 " + (size || 13) + "px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = align || "left"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color || "rgba(210,225,255,0.92)";
  ctx.fillText(text, x, y);
}
function hudValue(text, x, y, size, align) {
  ctx.font = "900 " + size + "px 'Segoe UI', Arial, sans-serif";
  ctx.textAlign = align || "left";
  ctx.fillStyle = "#ffffff";
  ctx.shadowColor = "rgba(80,200,255,0.8)"; ctx.shadowBlur = 10;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0;
}

function drawHUD(c) {
  if (S.mode === "start") return;
  // instrument cluster, top-left: altitude / speed / heading (the required trio)
  panel(22, 20, 332, 86);
  hudLabel("ALTITUDE", 40, 46, "#8be9ff");
  hudValue(fmt(altitudeM()) + " m", 40, 84, 31);
  hudLabel("SPEED", 172, 46, "#ffd166");
  hudValue(fmt(speedKmh()) + "", 172, 84, 31);
  hudLabel("km/h", 252, 84, "rgba(255,255,255,0.75)", 14);
  hudLabel("HEADING", 292, 46, "#ff9de2");
  hudValue(pad(S.heading % 360, 3) + "°", 290, 84, 27);

  // compass strip, top-centre
  panel(W / 2 - 190, 20, 380, 44);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(W / 2 - 182, 26, 364, 32, 10); ctx.clip();
  const dirs = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  ctx.font = "800 15px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = "center";
  for (let d = -180; d <= 180; d += 15) {
    const rel = ((d - S.heading + 540) % 360) - 180;
    if (Math.abs(rel) > 72) continue;
    const x = W / 2 + rel * 2.45;
    ctx.fillStyle = d % 45 === 0 ? "#ffffff" : "rgba(255,255,255,0.45)";
    if (d % 45 === 0) ctx.fillText(dirs[((d % 360) + 360) % 360 / 45], x, 48);
    else ctx.fillRect(x - 1, 40, 2, 10);
  }
  ctx.restore();
  ctx.fillStyle = c.ring;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 64); ctx.lineTo(W / 2 + 8, 64); ctx.lineTo(W / 2, 76);
  ctx.closePath(); ctx.fill();

  // score + ring progress, top-right
  panel(W - 354, 20, 332, 86);
  hudLabel("SCORE", W - 336, 46, "#ffe066");
  hudValue(fmt(S.score), W - 336, 84, 31);
  hudLabel("RINGS", W - 196, 46, "#8be9ff");
  hudValue(S.ringsHit + "/" + COURSES[S.course].rings, W - 196, 84, 31);
  hudLabel("TIME", W - 106, 46, S.timeLeft < 12 ? "#ff8fa3" : "#a7f3c9");
  hudValue(Math.ceil(S.timeLeft) + "s", W - 106, 84, 31);
  // ring pips
  S.rings.forEach((r, i) => {
    const x = W - 336 + i * 20.5, y = 96;
    ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2);
    ctx.fillStyle = r.state === "hit" ? "#2ee66b" : r.state === "graze" ? "#ffb35c"
      : r.state === "miss" ? "#ff4757" : "rgba(255,255,255,0.28)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.75)"; ctx.lineWidth = 1.2; ctx.stroke();
  });

  // hull + boost, bottom-left
  panel(22, H - 92, 292, 70);
  hudLabel("HULL", 40, H - 64, S.hull < 35 ? "#ff8fa3" : "#a7f3c9");
  ctx.fillStyle = "rgba(255,255,255,0.20)";
  ctx.beginPath(); ctx.roundRect(96, H - 78, 196, 15, 7); ctx.fill();
  ctx.fillStyle = S.hull < 35 ? "#ff4757" : "#2ee66b";
  ctx.beginPath(); ctx.roundRect(96, H - 78, 196 * clamp(S.hull / 100, 0, 1), 15, 7); ctx.fill();
  hudLabel("BOOST", 40, H - 36, "#8be9ff");
  ctx.fillStyle = "rgba(255,255,255,0.20)";
  ctx.beginPath(); ctx.roundRect(96, H - 50, 196, 15, 7); ctx.fill();
  const bg = ctx.createLinearGradient(96, 0, 292, 0);
  bg.addColorStop(0, "#4de8ff"); bg.addColorStop(1, "#ff7ad9");
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.roundRect(96, H - 50, 196 * clamp(S.energy / 100, 0, 1), 15, 7); ctx.fill();

  // throttle + combo, bottom-centre
  if (S.combo > 1 && S.mode === "play") {
    ctx.font = "900 30px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = "center";
    ctx.fillStyle = "#ff9de2"; ctx.shadowColor = "#ff7ad9"; ctx.shadowBlur = 16;
    ctx.fillText("COMBO ×" + S.combo, W / 2, H - 34);
    ctx.shadowBlur = 0;
  }
  hudLabel("THR " + Math.round(S.throttle * 100) + "%" + (S.muted ? "   ·   MUTED (M)" : ""),
    W / 2, H - 10, "rgba(255,255,255,0.72)", 13, "center");

  drawMinimap(c);

  // course banner
  if (S.bannerT > 0 && S.mode === "play") {
    const a = clamp(Math.min(S.bannerT, 2.6 - S.bannerT + 0.4), 0, 1);
    ctx.save(); ctx.globalAlpha = a; ctx.textAlign = "center";
    ctx.font = "900 58px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#ffffff"; ctx.shadowColor = c.ring; ctx.shadowBlur = 28;
    ctx.fillText(c.name, W / 2, 168);
    ctx.shadowBlur = 0;
    ctx.font = "700 21px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillText(c.sub + "  ·  " + c.rings + " rings", W / 2, 200);
    ctx.restore();
  }

  // floaters
  for (const f of S.floaters) {
    ctx.save();
    ctx.globalAlpha = clamp(f.life / 1.1, 0, 1);
    ctx.font = "900 " + f.size + "px 'Segoe UI', Arial, sans-serif";
    ctx.textAlign = "center";
    ctx.fillStyle = f.color; ctx.shadowColor = "rgba(0,0,0,0.65)"; ctx.shadowBlur = 8;
    ctx.fillText(f.text, f.x, f.y);
    ctx.restore();
  }
  if (S.flash > 0) {
    ctx.fillStyle = "rgba(255,60,80," + (S.flash * 0.22) + ")";
    ctx.fillRect(0, 0, W, H);
  }
  // vignette for cinema feel
  const vg = ctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.95);
  vg.addColorStop(0, "rgba(0,0,0,0)"); vg.addColorStop(1, "rgba(5,2,24,0.42)");
  ctx.fillStyle = vg; ctx.fillRect(0, 0, W, H);
}

function drawMinimap(c) {
  const x = W - 214, y = H - 196, w = 192, h = 172;
  panel(x, y, w, h);
  hudLabel("COURSE MAP", x + 16, y + 26, "#8be9ff", 12);
  const mx = (wx) => x + w / 2 + wx * (w / 2 - 18);
  const my = (wz) => y + h - 18 - (wz / S.finishZ) * (h - 58);
  // racing line
  ctx.beginPath();
  S.rings.forEach((r, i) => { if (i === 0) ctx.moveTo(mx(r.x), my(r.z)); else ctx.lineTo(mx(r.x), my(r.z)); });
  ctx.strokeStyle = "rgba(255,255,255,0.4)"; ctx.lineWidth = 2; ctx.stroke();
  for (const r of S.rings) {
    ctx.beginPath(); ctx.arc(mx(r.x), my(r.z), 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = r.state === "hit" ? "#2ee66b" : r.state === "miss" ? "#ff4757"
      : r.state === "graze" ? "#ffb35c" : c.ring;
    ctx.lineWidth = 2.4; ctx.stroke();
  }
  for (const hz of S.hazards) {
    ctx.fillStyle = "#ff8fa3";
    ctx.beginPath(); ctx.arc(mx(hz.x), my(hz.z), 3, 0, Math.PI * 2); ctx.fill();
  }
  // runway + jet marker
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.fillRect(x + w / 2 - 9, y + h - 14, 18, 4);
  const jx = mx(S.px), jy = my(clamp(S.dist, 0, S.finishZ));
  ctx.save(); ctx.translate(jx, jy); ctx.rotate(S.bank * 0.5);
  ctx.fillStyle = "#ffffff"; ctx.shadowColor = c.ring; ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(8, 8); ctx.lineTo(0, 4); ctx.lineTo(-8, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

/* ---------------- overlays ---------------- */
function bigTitle(lines, y, size) {
  ctx.textAlign = "center";
  lines.forEach((line, i) => {
    const g = ctx.createLinearGradient(0, y + i * size * 1.02 - size, 0, y + i * size * 1.02 + 10);
    g.addColorStop(0, "#ffffff"); g.addColorStop(0.55, "#ffe9a8"); g.addColorStop(1, "#ff8c5a");
    ctx.font = "900 " + size + "px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(16,6,48,0.55)";
    ctx.fillText(line, W / 2 + 4, y + i * size * 1.02 + 5);
    ctx.fillStyle = g;
    ctx.shadowColor = "rgba(255,150,80,0.75)"; ctx.shadowBlur = 30;
    ctx.fillText(line, W / 2, y + i * size * 1.02);
    ctx.shadowBlur = 0;
  });
}
function promptButton(text, y) {
  const w = 430, h = 58, x = W / 2 - w / 2;
  const pulse = 0.5 + 0.5 * Math.sin(S.t * 3.4);
  ctx.save();
  ctx.shadowColor = "rgba(255,170,80," + (0.45 + pulse * 0.4) + ")"; ctx.shadowBlur = 26;
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0, "#ff8c5a"); g.addColorStop(0.55, "#ff5e8a"); g.addColorStop(1, "#8b5cf6");
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 29); ctx.fillStyle = g; ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 29); ctx.stroke();
  ctx.font = "900 25px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.fillText(text, W / 2, y + 38);
}
function controlsPanel(y) {
  panel(W / 2 - 430, y, 860, 118, 18);
  ctx.textAlign = "center";
  ctx.font = "800 19px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffffff";
  ctx.fillText("STEER  WASD / ← ↑ ↓ → / mouse        BOOST  Shift or Space        THROTTLE  Q / E", W / 2, y + 38);
  ctx.font = "700 17px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "rgba(226,234,255,0.92)";
  ctx.fillText("Thread each glowing ring in order · grab ★ stars · dodge the red spires · land before time runs out", W / 2, y + 70);
  ctx.fillStyle = "rgba(190,210,255,0.85)";
  ctx.fillText("P pause · R restart course · M mute · three courses: Sunset Coast → Aurora Night → Canyon Dawn", W / 2, y + 98);
}
function dim(alpha) { ctx.fillStyle = "rgba(6,3,28," + alpha + ")"; ctx.fillRect(0, 0, W, H); }

function drawOverlay(c) {
  if (S.mode === "start") {
    dim(0.16);
    ctx.textAlign = "center";
    ctx.font = "800 21px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "#aef7ff"; ctx.shadowColor = "rgba(80,220,255,0.9)"; ctx.shadowBlur = 14;
    ctx.fillText("✦  T H R E E   S K I E S  ·  F O R T Y - T W O   R I N G S  ·  O N E   J E T  ✦", W / 2, 74);
    ctx.shadowBlur = 0;
    bigTitle(["AURORA", "RING RUNNER"], 168, 104);
    ctx.font = "700 23px 'Segoe UI', Arial, sans-serif";
    ctx.fillStyle = "rgba(255,255,255,0.96)";
    ctx.shadowColor = "rgba(0,0,0,0.6)"; ctx.shadowBlur = 8;
    ctx.fillText("Chase the sunset. Thread the rings. Land under the aurora.", W / 2, 300);
    ctx.shadowBlur = 0;
    promptButton("▶  PRESS ENTER TO FLY", 540);
    controlsPanel(612);
  } else if (S.mode === "pause") {
    dim(0.45);
    bigTitle(["PAUSED"], 300, 84);
    ctx.font = "700 22px 'Segoe UI', Arial, sans-serif"; ctx.textAlign = "center"; ctx.fillStyle = "#fff";
    ctx.fillText("P or Enter to resume · R restarts the course · M " + (S.muted ? "unmutes" : "mutes"), W / 2, 356);
    promptButton("▶  RESUME FLIGHT", 420);
  } else if (S.mode === "clear") {
    dim(0.34);
    const last = S.course === COURSES.length - 1;
    bigTitle([last ? "FINAL LANDING!" : "COURSE CLEAR!"], 238, 78);
    ctx.textAlign = "center";
    ctx.font = "800 26px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffffff";
    ctx.fillText(c.name + " · rings " + S.ringsHit + "/" + c.rings + " · hull " + Math.round(S.hull) + "%", W / 2, 306);
    ctx.font = "700 21px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffe9a8";
    ctx.fillText(S.message, W / 2, 344);
    ctx.font = "900 40px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffffff";
    ctx.fillText("SCORE  " + fmt(S.score), W / 2, 404);
    promptButton(last ? "★  CLAIM THE AURORA" : "▶  NEXT: " + COURSES[S.course + 1].name, 452);
  } else if (S.mode === "over") {
    dim(0.48);
    bigTitle(["FLIGHT DOWN"], 258, 82);
    ctx.textAlign = "center";
    ctx.font = "700 23px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffffff";
    ctx.fillText(S.message, W / 2, 322);
    ctx.font = "800 24px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffe9a8";
    ctx.fillText("Rings " + S.ringsHit + "/" + c.rings + "  ·  Score " + fmt(S.score), W / 2, 366);
    promptButton("↻  PRESS ENTER TO RETRY", 424);
  } else if (S.mode === "win") {
    dim(0.30);
    bigTitle(["AURORA", "CHAMPION"], 196, 92);
    ctx.textAlign = "center";
    ctx.font = "800 26px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffffff";
    ctx.fillText("All three skies cleared · rings " + S.ringsTotalHit + "/42 · stars ★ " + S.starsGot + " · best combo ×" + S.bestCombo, W / 2, 330);
    ctx.font = "900 52px 'Segoe UI', Arial, sans-serif"; ctx.fillStyle = "#ffe066";
    ctx.shadowColor = "rgba(255,190,60,0.8)"; ctx.shadowBlur = 22;
    ctx.fillText("FINAL SCORE  " + fmt(S.score), W / 2, 402);
    ctx.shadowBlur = 0;
    promptButton("↻  FLY IT ALL AGAIN", 456);
    controlsPanel(540);
  }
}

function render() {
  const c = COURSES[S.course];
  ctx.clearRect(0, 0, W, H);
  drawSky(c);
  drawTerrain(c);
  drawClouds(c);
  drawWorldObjects(c);
  drawParticles();
  drawPlane(c);
  drawHUD(c);
  drawOverlay(c);
}

/* ---------------- screenshot staging + test hook ----------------
   ?shot=cover|aurora|canyon|start stages a deterministic real frame of the
   game (same code paths, no compositing) so screenshots are honest renders. */
function stageShot(name) {
  S.shot = name;
  if (name === "start") {
    resetCourse(0, false); S.mode = "start"; S.t = 3.2;
    S.dist = 1500; S.px = 0.10; S.py = 0.02; S.bank = 0.24; S.heading = 48;
  } else if (name === "cover") {
    resetCourse(0, false); S.mode = "play"; S.t = 6.4;
    const r = S.rings[2];
    S.rings[0].state = "hit"; S.rings[1].state = "hit";
    S.dist = r.z - 640; S.px = r.x - 0.16; S.py = r.y + 0.10;
    S.bank = 0.42; S.vx = 0.5; S.throttle = 0.82; S.boost = 0.55; S.energy = 76;
    S.score = 1750; S.combo = 3; S.ringsHit = 2; S.timeLeft = 63; S.hull = 100;
    S.heading = 57; S.bannerT = 0;
    for (let i = 0; i < 26; i++) emitContrail(0.016);
  } else if (name === "aurora") {
    resetCourse(1, false); S.mode = "play"; S.t = 9.1;
    const r = S.rings[4];
    S.rings.slice(0, 4).forEach(x => { x.state = "hit"; });
    S.dist = r.z - 560; S.px = r.x + 0.13; S.py = r.y - 0.06;
    S.bank = -0.46; S.vx = -0.55; S.throttle = 0.9; S.boost = 0.8; S.energy = 64;
    S.score = 6420; S.combo = 5; S.ringsHit = 4; S.timeLeft = 52; S.hull = 86;
    S.heading = 318; S.bannerT = 0;
    for (let i = 0; i < 26; i++) emitContrail(0.016);
  } else if (name === "canyon") {
    resetCourse(2, false); S.mode = "play"; S.t = 12.7;
    const r = S.rings[6];
    S.rings.slice(0, 6).forEach(x => { x.state = "hit"; });
    S.dist = r.z - 700; S.px = r.x - 0.10; S.py = r.y + 0.14;
    S.bank = 0.34; S.vx = 0.4; S.throttle = 0.76; S.boost = 0.35; S.energy = 58;
    S.score = 11840; S.combo = 4; S.ringsHit = 6; S.timeLeft = 44; S.hull = 78;
    S.heading = 104; S.bannerT = 0;
    for (let i = 0; i < 26; i++) emitContrail(0.016);
  }
}

const params = new URLSearchParams(window.location.search);
resetCourse(0, false);
S.mode = "start";
if (params.get("shot")) stageShot(params.get("shot"));

window.__aurora = {
  state: S,
  start: () => { resetCourse(0, false); S.mode = "play"; },
  snapshot: () => ({
    mode: S.mode, course: S.course, dist: Math.round(S.dist), px: +S.px.toFixed(3),
    py: +S.py.toFixed(3), score: S.score, ringsHit: S.ringsHit, hull: S.hull,
    timeLeft: Math.round(S.timeLeft), speed: speedKmh(), heading: Math.round(S.heading),
    nextRingZ: nextRing() ? nextRing().z : null,
  }),
};

function frame(now) {
  const dt = Math.min(0.05, S.last ? (now - S.last) / 1000 : 0.016);
  S.last = now;
  if (!S.shot) update(dt);
  else { S.t += dt * 0.25; } // staged shots keep a gentle shimmer, state stays put
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
