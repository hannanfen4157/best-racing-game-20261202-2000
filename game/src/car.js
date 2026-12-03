// One racing car: position, heading and speed, driven by an arcade model
// with real feel — acceleration, braking, steering that bites less the
// faster you go, grip that holds you to the asphalt and lets go on the
// grass, and a wall that pushes back instead of stopping you dead.
import { CAR } from './config.js';

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a <= -Math.PI) a += 2 * Math.PI;
  return a;
}

export class RaceCar {
  constructor(name, color, isPlayer) {
    this.name = name;
    this.color = color;
    this.isPlayer = isPlayer;
    this.x = 0;
    this.y = 0;
    this.heading = 0;
    // Forward speed along the heading; lateral slide is modelled, then
    // damped away by grip, which is what makes a drift feel like a drift.
    this.speed = 0;
    this.slideX = 0;
    this.slideY = 0;
    this.steer = 0;
    this.offTrack = false;
    this.drifting = false;
    this.nitro = 0;
    this.boosting = false;
    // Race progress: lap (0-based while racing), distance along the track,
    // next checkpoint index, and the running total the standings sort by.
    this.lap = 0;
    this.s = 0;
    this.prevS = 0;
    this.nextCheckpoint = 0;
    this.progress = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapStart = 0;
    this.lastLapMs = null;
    this.bestLapMs = null;
    this.raceTime = 0;
    this.wrongWay = false;
    this.scraping = false;
    this.hintIndex = 0;
  }

  place(x, y, heading) {
    this.x = x;
    this.y = y;
    this.heading = heading;
    this.speed = 0;
    this.slideX = 0;
    this.slideY = 0;
    this.lap = 0;
    this.s = 0;
    this.prevS = 0;
    this.nextCheckpoint = 0;
    this.progress = 0;
    this.finished = false;
    this.finishTime = null;
    this.lapStart = 0;
    this.lastLapMs = null;
    this.bestLapMs = null;
    this.raceTime = 0;
    this.wrongWay = false;
  }

  /** One physics step. `drive` is { throttle, brake, steer, boost }. */
  step(dt, drive, track, elapsedMs) {
    const near = track.nearest(this.x, this.y, this.hintIndex);
    this.hintIndex = near.index;
    this.s = near.s;
    this.offTrack = Math.abs(near.lateral) > track.halfWidth - 6;
    this.scraping = Math.abs(near.lateral) > track.halfWidth + 4;

    const top = drive.boost && this.nitro > 0 ? CAR.boostTopSpeed : CAR.topSpeed;
    this.boosting = drive.boost && this.nitro > 0 && this.speed > 60;
    if (this.boosting) this.nitro = Math.max(0, this.nitro - dt);
    else this.nitro = Math.min(3, this.nitro + 0.35 * dt);

    if (drive.throttle > 0) this.speed += CAR.accel * drive.throttle * dt * (this.offTrack ? CAR.offTrackDrag : 1);
    if (drive.brake > 0) this.speed -= CAR.brake * drive.brake * dt;
    if (drive.throttle <= 0 && drive.brake <= 0) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 90 * dt);
    if (this.offTrack) this.speed -= Math.sign(this.speed) * Math.min(Math.abs(this.speed), 260 * dt);
    if (this.speed > top) this.speed = Math.max(top, this.speed - 500 * dt);
    if (this.speed < -CAR.reverseTop) this.speed = -CAR.reverseTop;
    if (Math.abs(this.speed) < 4 && drive.throttle <= 0 && drive.brake <= 0) this.speed = 0;

    // Steering bites hardest at low speed and washes out near the top.
    const steerAuthority = CAR.steerRate * (1 - Math.min(0.62, Math.abs(this.speed) / CAR.topSpeed * 0.62));
    const targetSteer = drive.steer * steerAuthority * Math.sign(this.speed || 1);
    this.steer += (targetSteer - this.steer) * Math.min(1, dt * 10);
    this.heading = wrapAngle(this.heading + this.steer * dt * Math.min(1, Math.abs(this.speed) / 90 + 0.25));

    const forwardX = Math.cos(this.heading);
    const forwardY = Math.sin(this.heading);
    const grip = this.offTrack ? CAR.offTrackGrip : CAR.grip;
    const forwardSpeed = this.slideX * forwardX + this.slideY * forwardY;
    const sideX = this.slideX - forwardSpeed * forwardX;
    const sideY = this.slideY - forwardSpeed * forwardY;
    const keep = Math.exp(-grip * dt);
    this.slideX = forwardSpeed * forwardX + sideX * keep;
    this.slideY = forwardSpeed * forwardY + sideY * keep;
    this.slideX += forwardX * (this.speed - forwardSpeed);
    this.slideY += forwardY * (this.speed - forwardSpeed);
    this.drifting = Math.hypot(sideX, sideY) > 130 && Math.abs(this.speed) > 200;

    this.x += this.slideX * dt;
    this.y += this.slideY * dt;

    // The wall: push the car back inside the fence and bleed its speed.
    const after = track.nearest(this.x, this.y, this.hintIndex);
    this.hintIndex = after.index;
    const limit = track.halfWidth + 14;
    if (Math.abs(after.lateral) > limit) {
      const p = track.points[after.index];
      const h = track.heading[after.index];
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const over = Math.abs(after.lateral) - limit;
      const sign = Math.sign(after.lateral);
      this.x -= nx * sign * over;
      this.y -= ny * sign * over;
      const intoWall = this.slideX * nx * sign + this.slideY * ny * sign;
      if (intoWall > 0) {
        this.slideX -= nx * sign * intoWall * (1 + CAR.wallBounce);
        this.slideY -= ny * sign * intoWall * (1 + CAR.wallBounce);
        this.speed *= 0.82;
      }
    }

    const prevS = this.prevS ?? this.s;
    this.s = track.nearest(this.x, this.y, this.hintIndex).s;
    // Wrong way: the car's nose points against the track's own direction.
    const trackH = track.heading[track.nearest(this.x, this.y, this.hintIndex).index];
    const along = Math.cos(this.heading) * Math.cos(trackH) + Math.sin(this.heading) * Math.sin(trackH);
    this.wrongWay = along < -0.25 && Math.abs(this.speed) > 60 && !this.finished;
    this.progress = this.lap * track.length + this.s;

    // Lap bookkeeping: checkpoints in order, then the start line.
    if (!this.finished) {
      if (this.nextCheckpoint < 3) {
        const cp = track.checkpoints[this.nextCheckpoint];
        if (prevS < cp && this.s >= cp) this.nextCheckpoint += 1;
      } else if (prevS > track.length - 150 && this.s < 150) {
        // Crossed the start line with every checkpoint behind us: a lap.
        this.lap += 1;
        const lapMs = elapsedMs - this.lapStart;
        this.lastLapMs = lapMs;
        if (this.bestLapMs === null || lapMs < this.bestLapMs) this.bestLapMs = lapMs;
        this.lapStart = elapsedMs;
        if (this.lap >= 3) {
          this.finished = true;
          this.finishTime = elapsedMs;
        }
        this.nextCheckpoint = 0;
      }
    }
    this.raceTime = elapsedMs;
    // Remember where this step ended, so the next step can tell whether a
    // checkpoint or the start line was crossed in between.
    this.prevS = this.s;
  }
}
