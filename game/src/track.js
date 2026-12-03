// Emberline Circuit: the track itself. A closed loop cut from a Catmull-Rom
// spline through hand-placed control points, sampled into a centreline with
// a distance along it for every sample, so cars, laps and the minimap all
// speak the same language: "how far along the track are you".
import { TRACK } from './config.js';
import { makeRng, range } from './random.js';

// The circuit's shape, as control points in world pixels. A long main
// straight, a tight hairpin at the far end, a sweeping S through the middle
// and a fast kink back onto the straight: four corners a driver remembers.
const CONTROL = [
  { x: 420, y: 1180 },
  { x: 380, y: 760 },
  { x: 620, y: 420 },
  { x: 1080, y: 300 },
  { x: 1620, y: 330 },
  { x: 2050, y: 520 },
  { x: 2220, y: 900 },
  { x: 1980, y: 1230 },
  { x: 1520, y: 1380 },
  { x: 1080, y: 1300 },
  { x: 760, y: 1380 },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1.x + (-p0.x + p2.x) * t + (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 + (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y: 0.5 * (2 * p1.y + (-p0.y + p2.y) * t + (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 + (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

/** Build the sampled centreline: points, heading and distance along it. */
function buildCentreline() {
  const points = [];
  const count = CONTROL.length;
  const per = Math.floor(TRACK.samples / count);
  for (let i = 0; i < count; i += 1) {
    const p0 = CONTROL[(i - 1 + count) % count];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % count];
    const p3 = CONTROL[(i + 2) % count];
    for (let step = 0; step < per; step += 1) {
      points.push(catmullRom(p0, p1, p2, p3, step / per));
    }
  }
  const n = points.length;
  const dist = new Float64Array(n + 1);
  for (let i = 1; i <= n; i += 1) {
    const a = points[i - 1];
    const b = points[i % n];
    dist[i] = dist[i - 1] + Math.hypot(b.x - a.x, b.y - a.y);
  }
  const heading = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % n];
    heading[i] = Math.atan2(b.y - a.y, b.x - a.x);
  }
  // Curvature at each sample, from the turn between neighbours: the AI
  // reads this to know how much to slow for the corner ahead.
  const curve = new Float64Array(n);
  for (let i = 0; i < n; i += 1) {
    let turn = heading[(i + 2) % n] - heading[i];
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    curve[i] = Math.abs(turn);
  }
  return { points, dist, heading, curve, length: dist[n], count: n };
}

export class Track {
  constructor(seed = 7) {
    const line = buildCentreline();
    this.points = line.points;
    this.dist = line.dist;
    this.heading = line.heading;
    this.curve = line.curve;
    this.length = line.length;
    this.count = line.count;
    this.halfWidth = TRACK.halfWidth;
    // Three checkpoints split the lap into quarters; a lap only counts
    // after the whole circuit is driven, at the start line.
    this.checkpoints = [0.25, 0.5, 0.75].map((f) => f * this.length);
    this.decorations = this.scatterDecor(seed);
  }

  /** Trees, rocks and grandstands placed off the asphalt, never on it. */
  scatterDecor(seed) {
    const rng = makeRng(seed);
    const items = [];
    const kinds = ['pine', 'pine', 'pine', 'rock', 'bush'];
    for (let tries = 0; tries < 900 && items.length < 150; tries += 1) {
      const x = range(rng, 60, TRACK.worldWidth - 60);
      const y = range(rng, 60, TRACK.worldHeight - 60);
      const near = this.nearest(x, y);
      if (near.distance < this.halfWidth + 46) continue;
      let clear = true;
      for (const other of items) {
        if (Math.hypot(other.x - x, other.y - y) < 52) { clear = false; break; }
      }
      if (!clear) continue;
      items.push({ x, y, kind: kinds[Math.floor(rng() * kinds.length)], size: range(rng, 0.8, 1.5), spin: range(rng, 0, Math.PI * 2) });
    }
    // Grandstands along the main straight, outside the fence.
    for (let i = 0; i < 5; i += 1) {
      items.push({ x: 700 + i * 90, y: 1520, kind: 'stand', size: 1, spin: 0 });
    }
    return items;
  }

  /** Closest centreline sample to (x, y), with distance and lateral offset. */
  nearest(x, y, hint = 0) {
    let best = hint;
    let bestD2 = Infinity;
    // A full scan is cheap at this sample count and never loses the car.
    for (let i = 0; i < this.count; i += 1) {
      const p = this.points[i];
      const dx = p.x - x;
      const dy = p.y - y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2) { bestD2 = d2; best = i; }
    }
    const p = this.points[best];
    const h = this.heading[best];
    const lateral = (x - p.x) * -Math.sin(h) + (y - p.y) * Math.cos(h);
    return { index: best, distance: Math.sqrt(bestD2), lateral, s: this.dist[best] };
  }

  /** Centreline point, heading and distance at `s` metres along the track. */
  at(s) {
    let wrapped = ((s % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.dist[mid] < wrapped) lo = mid + 1; else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const seg = this.dist[i + 1] - this.dist[i] || 1;
    const t = (wrapped - this.dist[i]) / seg;
    const a = this.points[i];
    const b = this.points[(i + 1) % this.count];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      heading: this.heading[i],
      curve: this.curve[i],
      s: wrapped,
    };
  }

  /** Sharpest corner in the `ahead` stretch starting at `s`, as a 0..1 bend. */
  bendAhead(s, ahead) {
    let worst = 0;
    const steps = 24;
    for (let i = 0; i <= steps; i += 1) {
      const c = this.at(s + (ahead * i) / steps).curve;
      if (c > worst) worst = c;
    }
    return Math.min(1, worst / 0.22);
  }

  /** Grid slot `row` back from the start line, `side` 0 left / 1 right. */
  gridSlot(row, side) {
    const back = 26 + row * 58;
    const across = side === 0 ? -30 : 30;
    const p = this.at(-back);
    const h = p.heading;
    return {
      x: p.x + Math.cos(h + Math.PI / 2) * across,
      y: p.y + Math.sin(h + Math.PI / 2) * across,
      heading: h,
    };
  }
}
