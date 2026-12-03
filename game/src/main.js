// Emberline GP — the entrypoint. Owns the race: the track, the six cars,
// the countdown, the laps, the standings and the frame loop. The player's
// car answers the keyboard; the five rivals answer the AI; the screenshots
// answer the same rules through an autopilot, so every frame you see is a
// frame the real game produced.
import { VIEW, RACE, CAR } from './config.js';
import { Track } from './track.js';
import { RaceCar } from './car.js';
import { driveAI } from './ai.js';
import { SoundBank } from './audio.js';
import { Input } from './input.js';
import { render } from './render.js';
import { stageShot } from './shots.js';
import { makeRng } from './random.js';

const STEP = 1 / 60;
const FINISH_WAIT_MS = 15000;

class Race {
  constructor(canvas, seed) {
    this.canvas = canvas;
    this.seed = seed;
    this.track = new Track(seed);
    this.input = new Input(canvas);
    this.sound = new SoundBank();
    this.cars = [];
    this.player = null;
    this.screen = 'title';
    this.elapsedMs = 0;
    this.countdownMs = 0;
    this.lastCountSecond = -1;
    this.message = '';
    this.messageColor = '#ffffff';
    this.messageUntil = 0;
    this.skidMarks = [];
    this.particles = [];
    this.rng = makeRng(seed + 3);
    this.finishShownAt = null;
    this.standings = [];
    this.bestLapEver = null;
    this.reset();
  }

  reset() {
    this.track = new Track(this.seed);
    this.cars = [];
    const grid = [];
    for (let row = 0; row < 3; row += 1) {
      for (let side = 0; side < 2; side += 1) grid.push({ row, side });
    }
    const playerSlot = grid[3];
    const rivalSlots = grid.filter((_, i) => i !== 3);
    const player = new RaceCar(RACE.playerName, RACE.playerColor, true);
    const slot = this.track.gridSlot(playerSlot.row, playerSlot.side);
    player.place(slot.x, slot.y, slot.heading);
    player.gridNumber = 4;
    player.nitro = RACE.nitroMax;
    this.cars.push(player);
    this.player = player;
    RACE.rivals.forEach((rival, i) => {
      const car = new RaceCar(rival.name, rival.color, false);
      const s = this.track.gridSlot(rivalSlots[i].row, rivalSlots[i].side);
      car.place(s.x, s.y, s.heading);
      car.gridNumber = i + 1 > 3 ? i + 2 : i + 1;
      car.skill = rival.skill;
      car.lineOffset = (i - 2) * 15;
      car.nitro = RACE.nitroMax;
      this.cars.push(car);
    });
    this.elapsedMs = 0;
    this.countdownMs = RACE.countdownSeconds * 1000;
    this.lastCountSecond = -1;
    this.message = '';
    this.messageUntil = 0;
    this.skidMarks = [];
    this.particles = [];
    this.rng = makeRng(this.seed + 3);
    this.finishShownAt = null;
    // The grid is a starting order, so seed each car's progress from where
    // it actually sits on the track before the standings are first read.
    for (const car of this.cars) {
      const near = this.track.nearest(car.x, car.y);
      car.s = near.s;
      car.prevS = near.s;
      car.hintIndex = near.index;
      car.progress = near.s;
    }
    this.updateStandings();
  }

  startCountdown() {
    this.screen = 'countdown';
    this.elapsedMs = 0;
    this.countdownMs = RACE.countdownSeconds * 1000;
    this.lastCountSecond = RACE.countdownSeconds;
    for (const car of this.cars) {
      car.lapStart = 0;
      car.raceTime = 0;
    }
  }

  showMessage(text, color, ms) {
    this.message = text;
    this.messageColor = color || '#ffffff';
    this.messageUntil = this.elapsedMs + ms;
  }

  updateStandings() {
    this.standings = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishTime || 0) - (b.finishTime || 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  /** Advance the race one fixed step. Returns true when the results are up. */
  step(dt, autoDrive, silent) {
    if (this.screen === 'countdown') {
      this.countdownMs -= dt * 1000;
      const second = Math.ceil(Math.max(0, this.countdownMs) / 1000);
      if (second !== this.lastCountSecond) {
        this.lastCountSecond = second;
        if (!silent) this.sound.countdownTick(second === 0);
      }
      if (this.countdownMs <= 0) {
        this.screen = 'race';
        this.showMessage('GO!', '#a3e635', 1200);
      }
      return false;
    }
    if (this.screen !== 'race') return this.screen === 'results';

    this.elapsedMs += dt * 1000;
    const playerPrevLap = this.player.lap;
    for (const car of this.cars) {
      let drive;
      if (car.isPlayer) {
        drive = autoDrive
          ? autoDrive(car, this.track, this.elapsedMs)
          : this.input.drive();
      } else {
        drive = driveAI(car, this.track, car.skill, this.elapsedMs, this.rng);
      }
      car.step(dt, drive, this.track, this.elapsedMs);
      this.leaveMarks(car, dt);
    }
    this.collideCars();
    this.updateStandings();
    if (this.player.lap === 2 && playerPrevLap === 1) {
      this.showMessage('FINAL LAP', '#fbbf24', 2000);
      if (!silent) this.sound.lapChime();
    } else if (this.player.lap > playerPrevLap && this.player.lap < 2) {
      if (!silent) this.sound.lapChime();
    }
    if (this.player.finished && this.finishShownAt === null) {
      this.finishShownAt = this.elapsedMs;
      this.showMessage('FINISH!', '#a3e635', 3000);
      if (!silent) this.sound.fanfare();
      if (this.player.bestLapMs !== null) {
        this.bestLapEver = this.bestLapEver === null
          ? this.player.bestLapMs
          : Math.min(this.bestLapEver, this.player.bestLapMs);
      }
    }
    if (this.player.finished) {
      const allDone = this.cars.every((c) => c.finished);
      if (allDone || this.elapsedMs - this.finishShownAt > FINISH_WAIT_MS) {
        this.screen = 'results';
        return true;
      }
    }
    return false;
  }

  /** Skid marks and smoke: the trail a hard-driven car leaves behind. */
  leaveMarks(car, dt) {
    if (car.drifting || car.scraping) {
      const backX = car.x - Math.cos(car.heading) * 18;
      const backY = car.y - Math.sin(car.heading) * 18;
      const prevX = car.prevX ?? backX;
      const prevY = car.prevY ?? backY;
      this.skidMarks.push({ x1: prevX, y1: prevY, x2: backX, y2: backY, life: 1 });
      if (this.skidMarks.length > 500) this.skidMarks.shift();
      if (this.rng() < 0.6) {
        this.particles.push({
          x: backX + (this.rng() - 0.5) * 14,
          y: backY + (this.rng() - 0.5) * 14,
          size: 5 + this.rng() * 7,
          life: 1,
        });
      }
      if (this.particles.length > 140) this.particles.shift();
    }
    car.prevX = car.x - Math.cos(car.heading) * 18;
    car.prevY = car.y - Math.sin(car.heading) * 18;
    for (const mark of this.skidMarks) mark.life -= dt * 0.12;
    this.skidMarks = this.skidMarks.filter((m) => m.life > 0);
    for (const puff of this.particles) puff.life -= dt * 1.4;
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** Soft circle push-apart so cars can rub without passing through. */
  collideCars() {
    for (let i = 0; i < this.cars.length; i += 1) {
      for (let j = i + 1; j < this.cars.length; j += 1) {
        const a = this.cars[i];
        const b = this.cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = 40;
        if (dist >= min || dist === 0) continue;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const swap = (a.speed + b.speed) / 2;
        a.speed = a.speed * 0.9 + swap * 0.1;
        b.speed = b.speed * 0.9 + swap * 0.1;
      }
    }
  }

  frame() {
    const input = this.input;
    if (input.wasPressed('KeyM')) {
      this.sound.ensure();
      this.sound.setMuted(!this.sound.muted);
    }
    if (this.screen === 'title') {
      this.input.hotspot('start', VIEW.width / 2 - 300, 640, 600, 56);
      const clicked = this.input.clicked();
      if (input.wasPressed('Enter', 'Space') || clicked === 'start') {
        this.sound.ensure();
        this.startCountdown();
      }
    } else if (this.screen === 'race' || this.screen === 'countdown') {
      if (input.wasPressed('KeyP')) this.screen = 'paused';
      if (input.wasPressed('KeyR')) {
        this.reset();
        this.screen = 'title';
      }
    } else if (this.screen === 'paused') {
      if (input.wasPressed('KeyP', 'Enter')) this.screen = 'race';
    } else if (this.screen === 'results') {
      this.input.hotspot('again', VIEW.width / 2 - 200, 516, 400, 40);
      const clicked = this.input.clicked();
      if (input.wasPressed('KeyR', 'Enter') || clicked === 'again') {
        this.reset();
        this.screen = 'title';
      }
    }
    if (this.screen === 'race' || this.screen === 'countdown') {
      this.step(STEP, null, false);
    }
    this.sound.update(this.player.speed, CAR.topSpeed, this.player.drifting, this.player.offTrack, this.screen === 'race');
    const ctx = this.canvas.getContext('2d');
    render(ctx, this);
    input.endFrame();
  }
}

function boot() {
  const canvas = document.getElementById('game');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const params = new URLSearchParams(window.location.search);
  const seed = Number(params.get('seed') || 7);
  const race = new Race(canvas, seed);
  window.__emberline = race;
  const shot = params.get('shot');
  if (shot) {
    // A staged scene: play the real rules forward, draw one frame, stop.
    race.screen = stageShot(shot, race);
    if (race.screen === 'countdown') race.countdownMs = 0;
    const ctx = canvas.getContext('2d');
    render(ctx, race);
    window.__shotReady = true;
    document.title = `Emberline GP — ${shot}`;
    return;
  }
  const loop = () => {
    race.frame();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot();
