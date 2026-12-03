// cars.js — the three cars: stats, silhouettes and liveries.
export const CARS = {
  bulldog: {
    name: 'Bulldog', top: 560, accel: 300, brake: 620, grip: 900,
    rearGrip: 0.85, steerRate: 2.4, mass: 1.4, grassKeep: 0.55,
    len: 46, wid: 24,
    // Long, wide, boxy muscle coupe with twin stripes.
    outline: [
      [-23, -12], [-14, -12], [-10, -10], [10, -10], [18, -12], [23, -8],
      [23, 8], [18, 12], [10, 10], [-10, 10], [-14, 12], [-23, 12],
    ],
    details: 'stripes',
  },
  wasp: {
    name: 'Wasp', top: 480, accel: 400, brake: 700, grip: 1250,
    rearGrip: 1.0, steerRate: 3.0, mass: 0.8, grassKeep: 0.50,
    len: 40, wid: 20,
    // Needle nose, exposed wheels, rear wing.
    outline: [
      [-20, -4], [-8, -6], [6, -8], [18, -3], [20, 0], [18, 3],
      [6, 8], [-8, 6], [-20, 4],
    ],
    details: 'wing',
  },
  moth: {
    name: 'Moth', top: 520, accel: 330, brake: 640, grip: 1000,
    rearGrip: 0.70, steerRate: 2.8, mass: 1.0, grassKeep: 0.70,
    len: 34, wid: 22,
    // Short, round rally hatch with a roof scoop.
    outline: [
      [-17, -9], [-6, -11], [6, -11], [14, -8], [17, -2], [17, 2],
      [14, 8], [6, 11], [-6, 11], [-17, 9],
    ],
    details: 'scoop',
  },
};

export const PLAYER_LIVERY = {
  bulldog: '#ff7a1a', // orange muscle coupe
  wasp: '#ffd21a', // yellow open-wheeler
  moth: '#1ad1c1', // teal rally hatch
};

export const RIVAL_LIVERIES = ['#e53238', '#8b5cf6', '#f2f2f2']; // red, violet, white

export const MODEL_ORDER = ['bulldog', 'wasp', 'moth'];

export function makeCar(model, livery, pose) {
  const spec = CARS[model];
  return {
    model, livery, spec,
    x: pose.x, y: pose.y, heading: pose.heading,
    vx: 0, vy: 0,
    lap: 0, s: pose.s, idx: pose.index, armed: false,
    progress: pose.s, finished: false, finishTime: 0,
    bestLap: 0, lapStart: 0, drifting: false, surface: 0,
    prevS: pose.s, boost: 0, padContact: null,
  };
}

// px/s to the km/h shown on the gauge.
export function kmh(speedPxS) {
  return Math.round(speedPxS * 0.42);
}
