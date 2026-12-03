// The rival drivers and the screenshot autopilot. A rival reads the track
// ahead like a driver reads a corner: it aims at a point down the road,
// brakes when the bend ahead is sharp, and holds its own line so the five
// cars spread across the track instead of queuing nose to tail.
import { CAR } from './config.js';
import { wrapAngle } from './car.js';

/**
 * Drive one car for a step: return { throttle, brake, steer, boost }.
 * `skill` 0..1 scales the corner speed and the racing line's nerve.
 */
export function driveAI(car, track, skill, elapsedMs, rng) {
  const look = 90 + Math.min(260, Math.abs(car.speed) * 0.55);
  const bend = track.bendAhead(car.s, look + 120);
  // Corner speed: a hairpin wants about half pace, a kink nearly full.
  const cornerSpeed = CAR.topSpeed * (1 - 0.52 * bend) * (0.86 + 0.14 * skill);
  const target = track.at(car.s + look);
  // Each driver holds their own line across the road, so the field spreads
  // out instead of queuing nose to tail on the same ribbon.
  const line = car.lineOffset || 0;
  const wobble = Math.sin(elapsedMs / 1400 + car.name.charCodeAt(0)) * 14 * (1 - skill);
  const across = line + wobble;
  const aimX = target.x + Math.cos(target.heading + Math.PI / 2) * across;
  const aimY = target.y + Math.sin(target.heading + Math.PI / 2) * across;
  const want = Math.atan2(aimY - car.y, aimX - car.x);
  const steer = Math.max(-1, Math.min(1, wrapAngle(want - car.heading) * 2.2));
  const speed = Math.abs(car.speed);
  const brake = speed > cornerSpeed + 12 ? 1 : 0;
  const throttle = brake ? 0 : 1;
  // A little slipstream courage: boost on the straight when bunched up.
  const boost = bend < 0.12 && speed > 300 && car.nitro > 1.2 && rng() < 0.02;
  return { throttle, brake, steer, boost };
}

/**
 * The screenshot autopilot: the same racing brain, driving the player's
 * car for the staged scenes, so a screenshot shows a real race and not a
 * car parked on the grass.
 */
export function drivePlayerAuto(car, track, skill, elapsedMs, rng) {
  return driveAI(car, track, skill, elapsedMs, rng);
}
