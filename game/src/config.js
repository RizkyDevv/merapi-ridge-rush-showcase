// Merapi Ridge Rush — shared tuning constants.
// One job: every number the rest of the game agrees on lives here.

export const VIEW_W = 1280;
export const VIEW_H = 720;

export const LAPS = 3;
export const RIVAL_COUNT = 4;

// Track
export const ROAD_HALF_WIDTH = 58;   // half the asphalt width, world px
export const SAMPLES_PER_SEGMENT = 48;

// Car physics (per second units)
export const PLAYER_TOP_SPEED = 520; // world px/s at full throttle
export const GRIP_ASPHALT = 9.0;     // lateral grip: how fast slide dies
export const GRIP_GRAVEL = 2.6;
export const GRIP_GRASS = 1.4;
export const DRAG = 0.22;            // speed decay per second
export const OFFROAD_TOP = 240;      // speed cap once the car leaves the asphalt
export const STEER_RATE = 2.6;       // rad/s at full lock and full speed

// Race feel
export const COUNTDOWN_MS = 3000;    // 3 lights, 1s each
export const RUBBER_BAND = 26;       // px/s the AI gains/loses per 100 px of gap

// v2 feel tuning (playbook A.1-A.3, A.6): every feel number lives here too.
export const DRIFT_SCORE_RATE = 0.5; // points per px/s of slide per second
export const DRIFT_COMBO_MAX = 5;    // combo multiplier cap
export const DRIFT_BANK_MIN = 50;    // smallest slide worth banking
export const TRAUMA_RISE = 0.6;      // trauma gained per second of hard drift
export const TRAUMA_DECAY = 1.8;     // trauma lost per second
export const TRAUMA_OFFROAD = 0.5;   // trauma gained per second off road
export const SHAKE_MAX_PX = 6;       // camera shake amplitude at trauma 1
export const SHAKE_MAX_ROT = 0.005;  // camera shake rotation at trauma 1 (rad)
export const SMOKE_POOL = 120;       // pooled smoke/spark particles
export const SMOKE_LIFE = 0.6;       // seconds a smoke puff lives
export const SPEED_LINES_MIN = 0.8;  // speed fraction where speed lines appear
export const KERB_CURVATURE = 0.0028; // rad/px: corners sharper than this get kerbs
export const ERUPTION_GRIP = 0.6;    // grip multiplier in the ash zone, lap 3
export const ASH_ZONE = [0.47, 0.55]; // lap fraction that turns to ash in lap 3

// Steering follow (A.2 fix): how much of the heading change the velocity
// follows. The velocity does NOT rotate fully with the car — it lags, and
// that lag IS the slide. Asphalt follows almost fully (planted), gravel
// lags (real drift), grass barely follows at all. v1 rotated the velocity
// with the heading, so a slide could never start; this is the fix.
export const FOLLOW_ASPHALT = 0.97;
export const FOLLOW_GRAVEL = 0.72;
export const FOLLOW_GRASS = 0.55;
export const DRIFT_SLIDE_MIN = 25; // px/s of lateral slide that counts as drifting

// The three cars the player can pick on the menu.
// shape: distinct silhouettes (A.8) — 'gt' long and low, 'dart' pointed,
// 'grip' tall and boxy. The shape is drawn, never just the colour.
export const PLAYER_CARS = [
  { name: 'Merapi GT',   desc: 'Balanced ridge runner', top: 520, accel: 430, grip: 9.0, color: '#e5484d', dark: '#8f1d20', shape: 'gt' },
  { name: 'Bromo Dart',  desc: 'Top speed, late braking', top: 565, accel: 360, grip: 8.0, color: '#3a86ff', dark: '#1c3f7d', shape: 'dart' },
  { name: 'Semeru Grip', desc: 'Grips the gravel, quick off the line', top: 480, accel: 520, grip: 11.0, color: '#f5b301', dark: '#8a6400', shape: 'grip' },
];

// The four AI rivals. Same physics as the player, different numbers, paint
// and silhouette.
export const RIVALS = [
  { name: 'Rani',  car: 'Kelud Fox',    top: 505, accel: 420, grip: 8.6, color: '#2ec4b6', dark: '#14665e', skill: 0.96, shape: 'dart' },
  { name: 'Bimo',  car: 'Ijen Storm',   top: 530, accel: 380, grip: 8.2, color: '#9b5de5', dark: '#4d2a7d', skill: 0.92, shape: 'gt' },
  { name: 'Sari',  car: 'Dieng Mist',   top: 490, accel: 460, grip: 9.4, color: '#ff7b00', dark: '#7d3c00', skill: 0.98, shape: 'grip' },
  { name: 'Agus',  car: 'Tangkuban',    top: 470, accel: 500, grip: 9.0, color: '#80ed99', dark: '#2f6b3a', skill: 0.88, shape: 'dart' },
];
