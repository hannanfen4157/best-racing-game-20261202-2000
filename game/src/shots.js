// The screenshot scenes behind ?shot=start|play|end. Each one plays the
// real rules forward from a fresh race for a fixed number of steps, steered
// by the same autopilot that drives the rivals, so the frame is what a
// short race really looks like and the same seed always gives the same frame.
import { makeRng } from './random.js';
import { drivePlayerAuto } from './ai.js';

const STEP = 1 / 60;
const START_HOLD_SECONDS = 1.2;
const PLAY_SECONDS = 16;
const END_LIMIT_SECONDS = 300;

/**
 * Set `race` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, race) {
  race.reset();
  race.startCountdown();
  if (name !== 'play' && name !== 'end') {
    // Hold the grid just after the lights go out: six cars, the start
    // line under them, the whole field in frame.
    for (let i = 0; i < START_HOLD_SECONDS / STEP; i += 1) race.step(STEP, drivePlayerAuto, true);
    return 'countdown';
  }
  const rng = makeRng(race.seed + 11);
  const limit = name === 'end' ? END_LIMIT_SECONDS : PLAY_SECONDS;
  const skill = name === 'end' ? 0.82 : 0.96;
  for (let i = 0; i < limit / STEP; i += 1) {
    const done = race.step(STEP, (car, track, elapsedMs) => drivePlayerAuto(car, track, skill, elapsedMs, rng), true);
    if (done) break;
  }
  return race.screen;
}
