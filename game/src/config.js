// Emberline GP — shared tuning constants. One place for every number the
// track, the cars and the race rules agree on, so a tweak here retunes the
// whole game instead of one corner of it.
export const VIEW = { width: 1280, height: 720 };

export const TRACK = {
  // World size in pixels; the circuit's control points live inside it.
  worldWidth: 2600,
  worldHeight: 1600,
  halfWidth: 62,
  // How many samples the centreline spline is cut into.
  samples: 720,
};

export const CAR = {
  length: 46,
  width: 24,
  // Top speed in world pixels per second, and the acceleration that gets there.
  topSpeed: 560,
  boostTopSpeed: 720,
  accel: 420,
  brake: 760,
  reverseTop: 160,
  // Steering: radians per second at full lock, scaled down as speed rises.
  steerRate: 3.4,
  grip: 8.5,
  offTrackGrip: 4.0,
  offTrackDrag: 0.55,
  wallBounce: 0.35,
};

export const RACE = {
  laps: 3,
  // AI field: five rivals, each with a name, a colour and a skill number.
  rivals: [
    { name: 'VEX', color: '#38bdf8', skill: 0.97 },
    { name: 'JUNO', color: '#f472b6', skill: 0.93 },
    { name: 'ORIN', color: '#a3e635', skill: 0.89 },
    { name: 'MIRA', color: '#fbbf24', skill: 0.85 },
    { name: 'KATO', color: '#c084fc', skill: 0.80 },
  ],
  playerName: 'YOU',
  playerColor: '#fb923c',
  countdownSeconds: 3,
  // Nitro: seconds of boost held, and how fast it refills while racing.
  nitroMax: 3.0,
  nitroRefill: 0.35,
};

export const AUDIO = {
  engineBaseHz: 62,
  engineTopHz: 240,
  masterGain: 0.16,
};
