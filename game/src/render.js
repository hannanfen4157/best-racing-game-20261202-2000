// Everything the eye sees: the circuit, the cars, the smoke and skid marks,
// the HUD with its lap counter and speed readout, and the title, countdown
// and results screens. All art is drawn in code — no image files.
import { VIEW } from './config.js';

/** Format milliseconds as M:SS.mmm. */
export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const minutes = Math.floor(total / 60000);
  const seconds = Math.floor((total % 60000) / 1000);
  const millis = total % 1000;
  return `${minutes}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function edgePoint(track, i, side) {
  const p = track.points[i];
  const h = track.heading[i];
  const nx = -Math.sin(h) * side;
  const ny = Math.cos(h) * side;
  return { x: p.x + nx * track.halfWidth, y: p.y + ny * track.halfWidth };
}

function drawTrack(ctx, track) {
  const n = track.count;
  const trace = (width, color) => {
    ctx.beginPath();
    ctx.moveTo(track.points[0].x, track.points[0].y);
    for (let i = 1; i < n; i += 1) ctx.lineTo(track.points[i].x, track.points[i].y);
    ctx.closePath();
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.lineJoin = 'round';
    ctx.stroke();
  };
  // Fence, white edge, asphalt: three strokes of one line.
  trace(track.halfWidth * 2 + 16, '#22262e');
  trace(track.halfWidth * 2 + 4, '#e8e6df');
  trace(track.halfWidth * 2 - 4, '#3b3f47');
  // Centre dashes, faint, so the road reads as a road.
  ctx.beginPath();
  ctx.moveTo(track.points[0].x, track.points[0].y);
  for (let i = 1; i < n; i += 1) ctx.lineTo(track.points[i].x, track.points[i].y);
  ctx.closePath();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(232, 230, 223, 0.35)';
  ctx.setLineDash([26, 34]);
  ctx.stroke();
  ctx.setLineDash([]);
  // Red-and-white curbs where the track bends hardest.
  for (let i = 0; i < n; i += 2) {
    if (track.curve[i] < 0.07) continue;
    for (const side of [-1, 1]) {
      const a = edgePoint(track, i, side);
      const b = edgePoint(track, (i + 2) % n, side);
      const red = Math.floor(i / 2) % 2 === 0;
      ctx.strokeStyle = red ? '#d43d2a' : '#f2f0ea';
      ctx.lineWidth = 9;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }
  // The chequered start line across the track at s = 0.
  const p0 = track.at(0);
  const nx = -Math.sin(p0.heading);
  const ny = Math.cos(p0.heading);
  const fx = Math.cos(p0.heading);
  const fy = Math.sin(p0.heading);
  const cell = 15;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const across = -track.halfWidth + col * (track.halfWidth * 2) / 8;
      const along = row * cell;
      const x = p0.x + nx * across + fx * along;
      const y = p0.y + ny * across + fy * along;
      ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(x - cell / 2, y - cell / 2, cell + 1, cell + 1);
    }
  }
}

function drawDecor(ctx, track, camera) {
  for (const item of track.decorations) {
    if (item.x < camera.x - 80 || item.x > camera.x + VIEW.width / camera.zoom + 80) continue;
    if (item.y < camera.y - 80 || item.y > camera.y + VIEW.height / camera.zoom + 80) continue;
    ctx.save();
    ctx.translate(item.x, item.y);
    if (item.kind === 'pine') {
      ctx.rotate(item.spin);
      const s = item.size;
      ctx.fillStyle = '#2c5d2e';
      ctx.beginPath();
      ctx.moveTo(0, -26 * s);
      ctx.lineTo(16 * s, 10 * s);
      ctx.lineTo(-16 * s, 10 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#37703a';
      ctx.beginPath();
      ctx.moveTo(0, -18 * s);
      ctx.lineTo(13 * s, 14 * s);
      ctx.lineTo(-13 * s, 14 * s);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#6b4a2f';
      ctx.fillRect(-3 * s, 10 * s, 6 * s, 8 * s);
    } else if (item.kind === 'rock') {
      ctx.fillStyle = '#8d9299';
      ctx.beginPath();
      ctx.ellipse(0, 0, 14 * item.size, 10 * item.size, item.spin, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#a9adb3';
      ctx.beginPath();
      ctx.ellipse(-3 * item.size, -3 * item.size, 7 * item.size, 5 * item.size, item.spin, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'bush') {
      ctx.fillStyle = '#3f7a37';
      ctx.beginPath();
      ctx.arc(0, 0, 12 * item.size, 0, Math.PI * 2);
      ctx.arc(9 * item.size, 4 * item.size, 8 * item.size, 0, Math.PI * 2);
      ctx.arc(-9 * item.size, 4 * item.size, 8 * item.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (item.kind === 'stand') {
      ctx.fillStyle = '#7c5a3a';
      ctx.fillRect(-34, -16, 68, 32);
      ctx.fillStyle = '#e8e6df';
      for (let i = 0; i < 4; i += 1) ctx.fillRect(-30 + i * 17, -12, 12, 24);
      ctx.fillStyle = '#d43d2a';
      ctx.fillRect(-34, -16, 68, 6);
    }
    ctx.restore();
  }
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.heading);
  const halfL = 23;
  const halfW = 12;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
  roundRect(ctx, -halfL + 3, -halfW + 4, halfL * 2, halfW * 2, 7);
  ctx.fill();
  // Rear wing, body, nose stripe.
  ctx.fillStyle = '#1c1e24';
  ctx.fillRect(-halfL - 3, -halfW - 1, 6, halfW * 2 + 2);
  ctx.fillStyle = car.color;
  roundRect(ctx, -halfL, -halfW, halfL * 2, halfW * 2, 7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.fillRect(-4, -halfW + 2, 8, halfW * 2 - 4);
  // Windshield and cockpit.
  ctx.fillStyle = '#17202e';
  roundRect(ctx, 2, -halfW + 4, 12, halfW * 2 - 8, 3);
  ctx.fill();
  ctx.fillStyle = '#e8e6df';
  ctx.beginPath();
  ctx.arc(-8, 0, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1c1e24';
  ctx.font = 'bold 7px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.gridNumber || ''), -8, 0.5);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    roundRect(ctx, -halfL - 4, -halfW - 4, halfL * 2 + 8, halfW * 2 + 8, 9);
    ctx.stroke();
  }
  ctx.restore();
  // Name tag above the car.
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillText(car.name, car.x + 1, car.y - 19);
  ctx.fillStyle = isPlayer ? '#ffffff' : '#e8e6df';
  ctx.fillText(car.name, car.x, car.y - 20);
}

function drawSkidsAndSmoke(ctx, race) {
  for (const mark of race.skidMarks) {
    ctx.strokeStyle = `rgba(15, 15, 18, ${0.4 * mark.life})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(mark.x1, mark.y1);
    ctx.lineTo(mark.x2, mark.y2);
    ctx.stroke();
  }
  for (const puff of race.particles) {
    ctx.fillStyle = `rgba(220, 220, 220, ${0.35 * puff.life})`;
    ctx.beginPath();
    ctx.arc(puff.x, puff.y, puff.size * (1.6 - puff.life * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(12, 14, 20, 0.72)';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, race) {
  const player = race.player;
  const pos = race.standings.findIndex((c) => c.isPlayer) + 1;
  // Top left: lap, position, times.
  panel(ctx, 16, 14, 250, 108);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap + 1, 3)}/3`, 30, 46);
  ctx.fillStyle = '#fbbf24';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(`${pos}${pos === 1 ? 'st' : pos === 2 ? 'nd' : pos === 3 ? 'rd' : 'th'} / 6`, 150, 46);
  ctx.fillStyle = '#c9cdd6';
  ctx.font = '16px sans-serif';
  ctx.fillText(`TIME ${formatTime(player.raceTime)}`, 30, 74);
  ctx.fillText(`BEST ${formatTime(player.bestLapMs)}`, 30, 98);
  // Top right: speed, big enough to read at a glance.
  panel(ctx, VIEW.width - 216, 14, 200, 108);
  const kmh = Math.round(Math.abs(player.speed) * 0.36);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 44px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(String(kmh), VIEW.width - 62, 62);
  ctx.fillStyle = '#c9cdd6';
  ctx.font = '16px sans-serif';
  ctx.fillText('km/h', VIEW.width - 30, 62);
  // Nitro bar.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
  roundRect(ctx, VIEW.width - 200, 84, 168, 12, 6);
  ctx.fill();
  ctx.fillStyle = player.nitro > 0.05 ? '#38bdf8' : '#5b6470';
  roundRect(ctx, VIEW.width - 200, 84, 168 * (player.nitro / 3), 12, 6);
  ctx.fill();
  ctx.fillStyle = '#c9cdd6';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(player.boosting ? 'NITRO!' : 'NITRO [SPACE]', VIEW.width - 200, 112);
  // Centre messages.
  ctx.textAlign = 'center';
  if (race.screen === 'countdown') {
    const n = Math.ceil(race.countdownMs / 1000);
    ctx.fillStyle = n === 0 ? '#a3e635' : '#ffffff';
    ctx.font = 'bold 120px sans-serif';
    ctx.fillText(n === 0 ? 'GO!' : String(n), VIEW.width / 2, VIEW.height / 2 - 40);
  } else if (race.message && race.elapsedMs < race.messageUntil) {
    ctx.fillStyle = race.messageColor || '#ffffff';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillText(race.message, VIEW.width / 2, 150);
  }
  if (player.wrongWay && race.screen === 'race') {
    ctx.fillStyle = '#f87171';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('WRONG WAY!', VIEW.width / 2, 190);
  }
  // Bottom left: controls, small and out of the road.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.font = '13px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Arrows / WASD drive · SPACE nitro · P pause · M mute · R restart', 16, VIEW.height - 16);
  drawMinimap(ctx, race, VIEW.width - 216, VIEW.height - 146, 200, 130);
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const track = race.track;
  const scale = Math.min((w - 24) / 2600, (h - 24) / 1600);
  const ox = x + 12 + ((w - 24) - 2600 * scale) / 2;
  const oy = y + 12 + ((h - 24) - 1600 * scale) / 2;
  ctx.beginPath();
  ctx.moveTo(ox + track.points[0].x * scale, oy + track.points[0].y * scale);
  for (let i = 1; i < track.count; i += 1) ctx.lineTo(ox + track.points[i].x * scale, oy + track.points[i].y * scale);
  ctx.closePath();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#5b6470';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e8e6df';
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * scale, oy + car.y * scale, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawTitle(ctx, race) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.62)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fb923c';
  ctx.font = 'bold 84px sans-serif';
  ctx.fillText('EMBERLINE GP', VIEW.width / 2, 190);
  ctx.fillStyle = '#ffffff';
  ctx.font = '24px sans-serif';
  ctx.fillText('Three laps. Five rivals. One chequered flag.', VIEW.width / 2, 232);
  ctx.fillStyle = '#c9cdd6';
  ctx.font = '18px sans-serif';
  ctx.fillText('Emberline Circuit — a 5.4 km club circuit with a hairpin, an S-bend and a flat-out kink.', VIEW.width / 2, 268);
  // The circuit itself, drawn large so the shape is memorable.
  const track = race.track;
  const scale = Math.min(560 / 2600, 300 / 1600);
  const ox = VIEW.width / 2 - (2600 * scale) / 2;
  const oy = 300;
  ctx.beginPath();
  ctx.moveTo(ox + track.points[0].x * scale, oy + track.points[0].y * scale);
  for (let i = 1; i < track.count; i += 1) ctx.lineTo(ox + track.points[i].x * scale, oy + track.points[i].y * scale);
  ctx.closePath();
  ctx.lineWidth = 10;
  ctx.strokeStyle = '#3b3f47';
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e8e6df';
  ctx.stroke();
  ctx.fillStyle = '#f5f5f5';
  ctx.font = 'bold 16px sans-serif';
  ctx.fillText('START', ox + track.points[0].x * scale, oy + track.points[0].y * scale - 14);
  panel(ctx, VIEW.width / 2 - 300, 640, 600, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('Press ENTER or click START to race', VIEW.width / 2, 676);
  ctx.fillStyle = '#c9cdd6';
  ctx.font = '15px sans-serif';
  ctx.fillText('Arrows / WASD to drive · SPACE for nitro · brake early, the hairpin bites', VIEW.width / 2, 700 - 8);
}

function drawResults(ctx, race) {
  ctx.fillStyle = 'rgba(10, 12, 18, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  panel(ctx, VIEW.width / 2 - 320, 110, 640, 480);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#a3e635';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('RACE COMPLETE', VIEW.width / 2, 175);
  const playerPos = race.standings.findIndex((c) => c.isPlayer) + 1;
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(`You finished ${playerPos}${playerPos === 1 ? 'st' : playerPos === 2 ? 'nd' : playerPos === 3 ? 'rd' : 'th'} of 6`, VIEW.width / 2, 212);
  ctx.textAlign = 'left';
  ctx.font = '18px sans-serif';
  let y = 258;
  race.standings.forEach((car, i) => {
    const time = car.finishTime !== null ? formatTime(car.finishTime) : '—';
    ctx.fillStyle = car.isPlayer ? '#fb923c' : '#e8e6df';
    ctx.font = `bold 18px sans-serif`;
    ctx.fillText(`${i + 1}.`, VIEW.width / 2 - 280, y);
    ctx.fillText(car.name, VIEW.width / 2 - 240, y);
    ctx.fillStyle = '#c9cdd6';
    ctx.font = '18px sans-serif';
    ctx.fillText(`best lap ${formatTime(car.bestLapMs)}`, VIEW.width / 2 - 60, y);
    ctx.fillText(time, VIEW.width / 2 + 170, y);
    y += 34;
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Press R or click RACE AGAIN to go again', VIEW.width / 2, 540);
}

/** Camera: follow the player, pulled back a little as speed rises. */
export function cameraFor(race) {
  const player = race.player;
  const zoom = 0.92 - Math.min(0.16, Math.abs(player.speed) / 560 * 0.16);
  const lookX = player.x + Math.cos(player.heading) * 70;
  const lookY = player.y + Math.sin(player.heading) * 70;
  return {
    zoom,
    x: lookX - VIEW.width / 2 / zoom,
    y: lookY - VIEW.height / 2 / zoom,
  };
}

/** Draw one frame: world, then HUD, then the screen on top. */
export function render(ctx, race) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  // Grass with mow stripes, drawn in screen space so it never runs out.
  ctx.fillStyle = '#4a7c3a';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const camera = cameraFor(race);
  ctx.save();
  ctx.scale(camera.zoom, camera.zoom);
  ctx.translate(-camera.x, -camera.y);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
  for (let stripe = -4; stripe < 12; stripe += 1) {
    if (stripe % 2 === 0) ctx.fillRect(stripe * 320, -400, 320, 2600);
  }
  drawTrack(ctx, race.track);
  drawDecor(ctx, race.track, camera);
  drawSkidsAndSmoke(ctx, race);
  const ordered = [...race.cars].sort((a, b) => a.y - b.y);
  for (const car of ordered) drawCar(ctx, car, car.isPlayer);
  ctx.restore();

  if (race.screen === 'title') {
    drawTitle(ctx, race);
    return;
  }
  drawHUD(ctx, race);
  if (race.screen === 'results') drawResults(ctx, race);
  else if (race.screen === 'paused') {
    ctx.fillStyle = 'rgba(10, 12, 18, 0.6)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2);
    ctx.font = '20px sans-serif';
    ctx.fillText('Press P to keep racing', VIEW.width / 2, VIEW.height / 2 + 44);
  }
}

export const SCREEN_TITLE = 'title';
export const SCREEN_COUNTDOWN = 'countdown';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';
