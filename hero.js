// Simon, the hero in the background. Purely decoration: the game only calls
// calm(), wow(), cheer(), watch(), lose() and reset(), and works the same without him.
const hero = (() => {
  const canvas = document.getElementById("scene");
  const g = canvas.getContext("2d");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const INK = "#050b14";
  const SUIT = "#2272e0";
  const SUIT_DARK = "#144a9c";
  const CREAM = "#fef2bf";
  const SCARF = "#e5291f";
  const ROPES = ["#7dff8d", "#ff8c80", "#fff56e", "#74d0ff"];
  const TAU = Math.PI * 2;

  let W, H, device, headerBottom, spot;
  let mode = "away"; // away, swing, arrive, sit, leave
  let clock = 0; // seconds since the page opened
  let t = 0; // seconds in the current mode
  let staying = false; // true from score 20 until the game ends
  let isCalm = false; // no new swings, so a visit can begin
  let sitFor = 0;
  let nextEvent = 2.5;
  let ride = null;
  let bubble = null;
  let crimes = [];
  let shots = [];
  let bursts = [];
  let onSound = () => {};

  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- Layout ----------

  function measure() {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    W = innerWidth;
    H = innerHeight;
    canvas.width = W * ratio;
    canvas.height = H * ratio;
    g.setTransform(ratio, 0, 0, ratio, 0, 0);

    const stage = document.querySelector(".stage").getBoundingClientRect();
    device = { x: stage.left + stage.width / 2, y: stage.top + stage.height / 2, d: stage.width, left: stage.left, top: stage.top };
    headerBottom = document.querySelector("header").getBoundingClientRect().bottom;

    // Where he sits to watch: beside the toy, or behind its top edge on narrow screens
    if (device.left >= 170) {
      const s = clamp(Math.min(device.left / 120, device.d / 210), 1, 2.6);
      spot = { side: true, s, x: device.left - Math.max(38 * s, device.left * 0.3), y: Math.max(device.y - 12 * s, headerBottom + 45 * s) };
      if (H < 520) spot.y = device.y - 10 * s;
    } else {
      const s = clamp((device.top - headerBottom) / 62, 0.9, 2);
      spot = { side: false, s, x: device.x - device.d * 0.13, y: device.top - 17 * s };
    }
  }

  // ---------- Drawing helpers ----------

  function stroke(points, width, color) {
    g.lineCap = g.lineJoin = "round";
    for (const [w, c] of [[width + 5, INK], [width, color]]) {
      g.lineWidth = w;
      g.strokeStyle = c;
      g.beginPath();
      points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.stroke();
    }
  }

  function shape(fill, draw, line = 2.5) {
    g.beginPath();
    draw();
    g.fillStyle = fill;
    g.fill();
    if (line) {
      g.lineWidth = line;
      g.strokeStyle = INK;
      g.stroke();
    }
  }

  const disc = (x, y, r, fill, line) => shape(fill, () => g.arc(x, y, r, 0, TAU), line);

  // Two-part limb: finds the elbow or knee between a joint and where the hand or foot goes
  function limb(from, to, size, bend, width, color, tip) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const far = Math.hypot(dx, dy) || 1;
    const reach = Math.min(far, size * 1.98);
    const end = [from[0] + (dx / far) * reach, from[1] + (dy / far) * reach];
    const out = Math.sqrt(size * size - (reach / 2) ** 2) * bend;
    const joint = [(from[0] + end[0]) / 2 - (dy / far) * out, (from[1] + end[1]) / 2 + (dx / far) * out];
    stroke([from, joint, end], width, color);
    disc(end[0], end[1], width * 0.72, tip);
    return end;
  }

  function rope(a, b, color, width = 2.5) {
    g.lineCap = "round";
    for (const [w, alpha] of [[width * 3.2, 0.25], [width, 1]]) {
      g.globalAlpha = alpha;
      g.lineWidth = w;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(...a);
      g.lineTo(...b);
      g.stroke();
    }
    g.globalAlpha = 1;
  }

  // ---------- Simon ----------

  // Local point on his body -> screen point, and back
  function toScreen(body, [x, y]) {
    const c = Math.cos(body.turn);
    const n = Math.sin(body.turn);
    x *= body.flip;
    return [body.x + (x * c - y * n) * body.s, body.y + (x * n + y * c) * body.s];
  }

  function toLocal(body, [x, y]) {
    const dx = (x - body.x) / body.s;
    const dy = (y - body.y) / body.s;
    const c = Math.cos(body.turn);
    const n = Math.sin(body.turn);
    return [(dx * c + dy * n) * body.flip, -dx * n + dy * c];
  }

  // Origin is between the shoulders; one unit is about 1% of his height
  function drawHero(body, pose, look) {
    g.save();
    g.translate(body.x, body.y);
    g.rotate(body.turn);
    g.scale(body.s * body.flip, body.s);

    // Scarf tail
    const wave = still ? 0 : Math.sin(clock * 9) * 4;
    const blow = pose.sitting ? 16 : 34;
    shape(SCARF, () => {
      g.moveTo(-3, -5);
      g.quadraticCurveTo(-blow * 0.6, -12 + wave, -blow, -3 - wave);
      g.lineTo(-blow + 2, 7 - wave);
      g.quadraticCurveTo(-blow * 0.5, 2 + wave, -3, 4);
      g.closePath();
    });

    limb([-9, 4], pose.hands[0], 21, pose.elbows[0], 7, SUIT_DARK, CREAM);
    limb([-5, 30], pose.feet[0], 19, pose.knees[0], 9, SUIT_DARK, CREAM);
    limb([5, 30], pose.feet[1], 19, pose.knees[1], 9, SUIT, CREAM);

    // Body, with the four-colour disc from the game on his chest
    shape(SUIT, () => {
      g.moveTo(-12, 0);
      g.quadraticCurveTo(0, -5, 12, 0);
      g.lineTo(9, 31);
      g.quadraticCurveTo(0, 36, -9, 31);
      g.closePath();
    });
    ["#1478cc", "#e2b91c", "#2f9a42", "#d92d24"].forEach((color, i) => {
      shape(color, () => {
        g.moveTo(0, 13);
        g.arc(0, 13, 7, (i * TAU) / 4, ((i + 1) * TAU) / 4);
        g.closePath();
      }, 1.5);
    });
    shape(SCARF, () => g.rect(-10, 25, 20, 4), 1.5);

    limb([9, 4], pose.hands[1], 21, pose.elbows[1], 7, SUIT, CREAM);
    shape(SCARF, () => g.ellipse(0, -2, 11, 5, 0, 0, TAU));

    // Head: helmet, headphones, and a visor whose eyes show where he looks
    const [lx, ly] = look;
    g.translate(lx * 1.5, ly);
    disc(0, -20, 17, SUIT);
    shape(SUIT_DARK, () => {
      g.arc(0, -20, 15.5, 0.25, Math.PI - 0.25);
      g.quadraticCurveTo(0, -12, 15, -16);
    }, 0);
    g.beginPath();
    g.arc(0, -20, 19, Math.PI * 1.05, Math.PI * 1.95);
    g.lineWidth = 6;
    g.strokeStyle = INK;
    g.stroke();
    g.lineWidth = 2.5;
    g.strokeStyle = CREAM;
    g.stroke();
    for (const side of [-1, 1]) shape(SCARF, () => g.ellipse(side * 18 - lx * 2, -19, 4.5, 7.5, 0, 0, TAU));
    shape("#0b1b2b", () => g.roundRect(-13 + lx * 2, -28 + ly * 2, 26, 15, 7.5), 2);
    const blink = !still && clock % 3.7 < 0.12 ? 0.15 : 1;
    for (const side of [-1, 1]) {
      shape(CREAM, () => g.ellipse(side * 6 + lx * 5, -20.5 + ly * 5, 3, 4.6 * blink, 0, 0, TAU), 0);
    }
    g.restore();
  }

  // ---------- Crooks ----------

  function addCrime() {
    // Crooks need open space, so skip the right side when the toy fills it
    const crowded = spot.side && W - device.left - device.d < 130;
    const flying = Math.random() < 0.4;
    // Nor should a drone get lost behind Simon while he sits on the left
    const blocked = flying && staying && spot.side;
    const fromLeft = crowded || (!blocked && Math.random() < 0.5);
    const s = clamp(H / 520, 0.8, 1.7);
    const depth = rand(0.1, 0.24) * W;
    crimes.push({
      flying,
      s,
      dir: fromLeft ? 1 : -1,
      x: fromLeft ? -50 : W + 50,
      stop: fromLeft ? depth : W - depth,
      y: flying ? (spot.side ? H * rand(0.3, 0.5) : headerBottom + 45) : H * 0.955,
      state: "run",
      t: 0,
      color: pick(ROPES),
    });
    return crimes[crimes.length - 1];
  }

  const middle = (c) => [c.x, c.y - (c.flying ? 0 : 26 * c.s)];

  function shoot(crime) {
    crime.state = "aimed";
    crime.t = 0;
    shots.push({ crime, t: 0 });
    onSound("zip");
  }

  function updateCrimes(dt) {
    for (const c of crimes) {
      c.t += dt;
      if (c.state === "run") {
        const arrived = (c.stop - c.x) * c.dir <= 0;
        if (!arrived) c.x += c.dir * (c.flying ? 90 : 80) * c.s * dt;
        else if (staying && mode === "sit") shoot(c);
      } else if (c.state === "caught" && c.t > 0.45) {
        c.y -= (c.t - 0.45) * 900 * dt;
      }
    }
    for (const s of shots) {
      s.t += dt;
      if (s.t > 0.13 && s.crime.state === "aimed") {
        s.crime.state = "caught";
        s.crime.t = 0;
        const [x, y] = middle(s.crime);
        bursts.push({ x: clamp(x, 60, W - 60), y: y - 48 * s.crime.s, t: 0, word: pick(["Zip!", "Gotcha!", "Bonk!", "Nope!"]) });
        onSound("caught");
      }
    }
    for (const b of bursts) b.t += dt;
    shots = shots.filter((s) => s.t < 0.4);
    bursts = bursts.filter((b) => b.t < 0.8);
    crimes = crimes.filter((c) => c.y > -80 && c.x > -90 && c.x < W + 90);
  }

  function drawCrime(c) {
    const caught = c.state === "caught";
    const [mx, my] = middle(c);
    if (caught) rope([mx, my], [mx, -20], c.color);
    g.save();
    g.translate(c.x, c.y);
    g.scale(c.s * c.dir, c.s);

    if (c.flying) {
      // A thieving drone with a gem in its claw
      g.rotate(caught ? Math.sin(c.t * 22) * 0.35 : Math.sin(clock * 5) * 0.08);
      const spin = caught ? 6 : 24 * Math.abs(Math.sin(clock * 40)) + 4;
      stroke([[0, -14], [0, -24]], 3, "#8aa3b1");
      stroke([[-spin, -24], [spin, -24]], 2, CREAM);
      stroke([[-7, 12], [-6, 22]], 2.5, "#8aa3b1");
      stroke([[7, 12], [6, 22]], 2.5, "#8aa3b1");
      shape("#74d0ff", () => {
        [[-9, 21], [9, 21], [13, 27], [0, 40], [-13, 27]].forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
        g.closePath();
      });
      shape("#7a4fa3", () => g.ellipse(0, 0, 23, 15, 0, 0, TAU));
      disc(8, -1, 7, "#fff");
      disc(caught ? 8 : 10, -1, 3, "#e5291f", 0);
    } else {
      // A burglar with a sack
      const moving = c.state === "run" && (c.stop - c.x) * c.dir > 0;
      const step = moving ? Math.sin(clock * 15) * 11 : 4;
      if (caught) g.translate(0, Math.sin(c.t * 25) * 2);
      stroke([[-3, -18], [-3 - step, -2]], 6, "#33475a");
      stroke([[3, -18], [3 + step, -2]], 6, "#33475a");
      shape("#c99b5b", () => g.ellipse(-17, -31, 13, 15, 0.3, 0, TAU));
      shape(CREAM, () => g.roundRect(-10, -42, 20, 26, 7));
      for (const y of [-36, -29, -22]) shape("#33475a", () => g.rect(-8.5, y, 17, 3.2), 0);
      stroke([[6, -36], [-7, -40]], 5, CREAM);
      disc(2, -51, 11, "#f0b98d");
      shape("#33475a", () => {
        g.arc(2, -53, 11.5, Math.PI, 0);
        g.closePath();
      });
      shape(INK, () => g.roundRect(-5, -53, 18, 6, 3), 0);
      disc(4, -50, 1.7, "#fff", 0);
      disc(10, -50, 1.7, "#fff", 0);
    }

    // Tied up
    if (caught) {
      const y = c.flying ? 0 : -29;
      for (const k of [-8, 0, 8]) rope([c.flying ? -21 : -13, y + k], [c.flying ? 21 : 13, y + k + 3], c.color, 3);
    }
    g.restore();
  }

  // ---------- Swinging through ----------

  function startRide(wow = false) {
    let s = clamp(H / 620, 0.9, 1.35);
    // Lowest point of the hand holding the rope
    let low = spot.side ? H * 0.2 : Math.max(headerBottom - 10, device.top - 70 * s);
    // When he has something to say, pass above the toy instead of behind it
    // (or, on a phone held sideways, through the gap to its left)
    let length = Math.min(H * 0.6, W * 0.4 + 170);
    let angle = 0.72;
    const sideways = H < 520 && spot.side;
    const wide = wow && (spot.side || W > 600);
    if (wide) {
      // One long, shallow arc across the whole screen
      s = Math.min(s, 1.05);
      low = sideways ? H * 0.42 : Math.max(50, device.top - 62 * s);
      const half = (W + 180) / 2;
      const rise = 35;
      length = (half * half + rise * rise) / (2 * rise);
      angle = Math.asin(half / length);
    }
    const arc = 2 * length * Math.sin(angle);
    const hop = arc * 0.28;
    ride = { wow, talkTo: sideways ? (device.left - 20) / W : 0.84, s, low, length, angle, arc, hop, dir: wow && sideways ? 1 : pick([1, -1]), gone: 0, speed: clamp(W * 0.36, 230, 520) * (wow ? 0.62 : 1), index: -1 };
    mode = "swing";
    t = 0;
  }

  // The path alternates rope arcs and free leaps, joined so the slope never jumps
  function ridePoint() {
    const { length, angle, arc, hop, low, gone, dir } = ride;
    const lap = arc + hop;
    const index = Math.floor(gone / lap);
    const along = gone - index * lap;
    const flat = (x) => (dir > 0 ? x - 90 : W + 90 - x);
    if (along < arc) {
      const dx = along - arc / 2;
      const pivot = [flat(index * lap + arc / 2), low - length];
      return { x: flat(gone), y: low - length + Math.sqrt(length ** 2 - dx ** 2), turn: -Math.asin(dx / length) * dir, pivot, index };
    }
    const u = (along - arc) / hop;
    const edge = low - length + length * Math.cos(angle);
    return { x: flat(gone), y: edge - hop * Math.tan(angle) * u * (1 - u), turn: -angle * (1 - 2 * u) * dir, index };
  }

  function drawRide() {
    const p = ridePoint();
    const grip = [13, -36];
    const body = { x: 0, y: 0, turn: p.turn, flip: ride.dir, s: ride.s };
    const offset = toScreen(body, grip);
    body.x = p.x - offset[0];
    body.y = p.y - offset[1];

    // "Wow!": he looks at you and throws his free arm up
    const along = ride.dir > 0 ? p.x : W - p.x;
    const talking = ride.wow && along > Math.max(W * 0.16, 180) && along < W * ride.talkTo; // leaves room for the bubble
    let free = talking ? [-30, -18 + Math.sin(clock * 14) * 5] : [-20, 24];
    const shot = shots[0];
    if (shot) free = aim(body, middle(shot.crime), [-9, 4]);
    if (p.pivot) rope([p.x, p.y], p.pivot, ROPES[p.index % 4]);
    if (shot) drawShot(shot, toScreen(body, free));
    drawHero(body, {
      hands: [free, p.pivot ? grip : [28, -14]],
      elbows: [1, 1],
      feet: p.pivot ? [[-20, 54], [6, 62]] : [[-12, 46], [14, 48]],
      knees: [1, -1],
    }, talking ? [0, 0.15] : [0.9, 0.2]);
    if (talking) {
      ride.talkStart = ride.talkStart || clock;
      drawBubble(body, { text: "Wow!", t: clock - ride.talkStart }, ride.dir > 0 ? "left" : "right");
    }
  }

  // ---------- Visiting the player ----------

  // Hand position at the end of an arm stretched towards a target
  function aim(body, target, shoulder) {
    const [x, y] = toLocal(body, target);
    const far = Math.hypot(x - shoulder[0], y - shoulder[1]) || 1;
    return [shoulder[0] + ((x - shoulder[0]) / far) * 40, shoulder[1] + ((y - shoulder[1]) / far) * 40];
  }

  function drawShot(shot, hand) {
    const [x, y] = middle(shot.crime);
    const u = Math.min(shot.t / 0.13, 1);
    rope(hand, [hand[0] + (x - hand[0]) * u, hand[1] + (y - hand[1]) * u], shot.crime.color, 3);
  }

  // He watches whichever pad is lit, and otherwise glances between the game and you
  function gaze(body) {
    const lit = document.body.dataset.lit;
    const atPlayer = !staying || bubble || (!lit && clock % 5 < 2);
    if (atPlayer) return [0, 0.15];
    const pad = lit ? document.getElementById(lit).getBoundingClientRect() : null;
    const x = pad ? pad.left + pad.width / 2 : device.x;
    const y = pad ? pad.top + pad.height / 2 : device.y;
    const dx = x - body.x;
    const dy = y - (body.y - 20 * body.s);
    const far = Math.hypot(dx, dy) || 1;
    return [dx / far, dy / far];
  }

  function drawVisit() {
    const length = spot.y + 160;
    let swing = still ? 0 : Math.sin(clock * 1.3) * 0.02;
    if (mode === "arrive") swing = -1.25 * (1 - t / 0.9) ** 2;
    if (mode === "leave") swing = 1.35 * (t / 0.9) ** 2;
    const body = {
      x: spot.x + Math.sin(swing) * length,
      y: spot.y - length + Math.cos(swing) * length,
      turn: -swing,
      flip: 1,
      s: spot.s,
    };

    const color = ROPES[3];
    for (const side of [-1, 1]) rope(toScreen(body, [side * 20, 37]), toScreen(body, [side * 20, -(length + 60) / spot.s]), color, 3);
    rope(toScreen(body, [-20, 37]), toScreen(body, [20, 37]), color, 5);

    const hands = [[-20, -4], [20, -4]];
    if (bubble && !shots.length) hands[0] = [-33 + (still ? 0 : Math.sin(clock * 11) * 6), -22]; // wave
    for (const shot of shots) {
      const target = middle(shot.crime);
      const arm = target[0] < body.x ? 0 : 1;
      hands[arm] = aim(body, target, [arm ? 9 : -9, 4]);
      drawShot(shot, toScreen(body, hands[arm]));
    }
    const kick = still ? 0 : Math.sin(clock * 2.6) * 3;
    drawHero(body, {
      sitting: true,
      hands,
      elbows: [-1, 1],
      feet: [[-9 + kick, 62], [9 + kick, 61]],
      knees: [1, -1],
    }, gaze(body));
    if (bubble && mode !== "leave") drawBubble(body, bubble);
  }

  // Sits beside his head on the given side, or wherever there is room
  function drawBubble(body, bubble, side) {
    const size = clamp(13 * (side ? 2 : spot.s), 19, 30);
    const lines = bubble.text.split("\n");
    g.font = `${size}px Bangers, Impact, sans-serif`;
    const w = Math.max(...lines.map((l) => g.measureText(l).width)) + size * 1.4;
    const h = lines.length * size * 1.1 + size * 0.8;
    const head = toScreen(body, [0, -20]);

    const above = head[1] - 26 * body.s - h - 10 > headerBottom;
    side = side || (!spot.side ? "right" : above ? "above" : "left");
    let x, y, tail;
    if (side === "right") {
      x = head[0] + (ride && mode === "swing" ? 44 : 30) * body.s;
      y = head[1] - h * 0.7;
      tail = [head[0] + 24 * body.s, head[1] + 2];
    } else if (side === "above") {
      x = head[0] - w / 2;
      y = head[1] - 30 * body.s - h;
      tail = [head[0], head[1] - 22 * body.s];
    } else {
      x = head[0] - 44 * body.s - w;
      y = head[1] - h * 0.5;
      tail = [head[0] - 25 * body.s, head[1]];
    }
    x = clamp(x, 10, W - w - 10);
    y = Math.max(y, 8);

    g.save();
    const grow = still ? 1 : Math.min(1, 0.4 + bubble.t * 5);
    g.translate(...tail);
    g.scale(grow, grow);
    g.translate(-tail[0], -tail[1]);
    const cx = x + w / 2;
    const cy = y + h / 2;
    const box = () => g.roundRect(x, y, w, h, size * 0.7);
    const point = () => {
      const across = Math.abs(tail[1] - cy) > h / 2;
      const px = across ? clamp(tail[0], x + 24, x + w - 24) : cx;
      g.moveTo(px - (across ? 9 : 0), cy - (across ? 0 : 9));
      g.lineTo(...tail);
      g.lineTo(px + (across ? 9 : 0), cy + (across ? 0 : 9));
      g.closePath();
    };
    shape("#fff", point, 6);
    shape("#fff", box, 6);
    shape("#fff", point, 0);
    shape("#fff", box, 0);
    g.fillStyle = INK;
    g.textAlign = "center";
    g.textBaseline = "middle";
    lines.forEach((l, i) => g.fillText(l, cx, y + size * 0.98 + i * size * 1.1));
    g.restore();
  }

  function drawBurst(b) {
    g.save();
    g.translate(b.x, b.y);
    const grow = Math.min(1, 0.3 + b.t * 7);
    g.scale(grow, grow);
    g.rotate(-0.12);
    g.globalAlpha = clamp((0.8 - b.t) * 5, 0, 1);
    shape("#ffd91f", () => {
      for (let i = 0; i < 20; i++) {
        const r = i % 2 ? 0.68 : 1;
        g.lineTo(Math.cos((i / 20) * TAU) * 52 * r, Math.sin((i / 20) * TAU) * 34 * r);
      }
      g.closePath();
    }, 4);
    g.font = "24px Bangers, Impact, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = INK;
    g.fillText(b.word, 0, 1);
    g.restore();
  }

  // ---------- Loop ----------

  function go(next) {
    mode = next;
    t = 0;
  }

  function update(dt) {
    clock += dt;
    t += dt;
    updateCrimes(dt);

    if (bubble) {
      bubble.t += dt;
      if (bubble.t > bubble.time) bubble = null;
    }

    if (mode === "swing") {
      ride.gone += ride.speed * dt;
      const p = ridePoint();
      if (p.pivot && p.index !== ride.index) {
        ride.index = p.index;
        onSound("swing");
      }
      const target = crimes.find((c) => c.state === "run" && Math.abs(c.x - p.x) < 130);
      if (target && !shots.length) shoot(target);
      if (ride.gone > W + 180) {
        nextEvent = rand(3, 7);
        if (ride.wow) isCalm = false;
        go("away");
      }
    } else if (mode === "arrive" && t > 0.9) {
      go("sit");
      nextEvent = 3;
    } else if (mode === "sit" && !staying && t > sitFor) {
      go("leave");
      onSound("swing");
    } else if (mode === "leave" && t > 0.9) {
      isCalm = false;
      nextEvent = rand(3, 6);
      go("away");
    }

    // Something happens in the city every few seconds
    const watching = mode === "sit" && staying;
    if (!still && (watching || (mode === "away" && !isCalm))) {
      nextEvent -= dt;
      if (nextEvent <= 0) {
        const waiting = crimes.some((c) => c.state === "run");
        if (watching) {
          addCrime();
          nextEvent = rand(3, 6);
        } else if (!waiting && Math.random() < 0.7) {
          addCrime();
          nextEvent = 2; // time for the crook to show up before Simon does
        } else {
          startRide();
        }
      }
    }
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    crimes.forEach(drawCrime);
    if (mode === "swing") drawRide();
    else if (mode !== "away") drawVisit();
    bursts.forEach(drawBurst);
  }

  let last = 0;
  let blank = false;

  function frame(now) {
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    update(dt);
    const empty = mode === "away" && !crimes.length && !bursts.length;
    if (!empty || !blank) draw();
    blank = empty;
    requestAnimationFrame(frame);
  }

  function visit(text, seconds) {
    shots = [];
    crimes = crimes.filter((c) => c.state === "caught");
    bubble = { text, t: still ? 0 : -0.9, time: seconds };
    onSound("swing");
    go(still ? "sit" : "arrive");
  }

  measure();
  addEventListener("resize", () => {
    measure();
    blank = false;
  });
  requestAnimationFrame(frame);

  return {
    set onSound(play) {
      onSound = play;
    },
    // Finish what he is doing, so he is free for a visit
    calm() {
      isCalm = true;
    },
    // Score 5: swing past with a shout
    wow() {
      if (still) return;
      startRide(true);
      ride.gone = 60;
    },
    // Score 10: drop by, say well done, swing off again
    cheer() {
      staying = false;
      sitFor = 1.8;
      visit("Good job!", 1.8);
    },
    // Score 20: pull up a seat and stay
    watch() {
      staying = true;
      visit("This is getting\ninteresting!", 2.6);
    },
    lose() {
      isCalm = false;
      if (!staying) return;
      staying = false;
      sitFor = 2.2;
      bubble = { text: "So close!", t: 0, time: 2.2 };
      go("sit");
    },
    reset() {
      isCalm = false;
      if (staying || mode === "sit" || mode === "arrive") {
        staying = false;
        bubble = null;
        go("leave");
      }
    },
    get state() {
      return { mode, staying, crimes: crimes.length, caught: crimes.filter((c) => c.state === "caught").length };
    },
  };
})();
