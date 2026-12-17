import {
  clamp,
  mix,
  smooth,
  bridge,
  gravel,
  width,
  fork,
  y0,
  base,
  tangent,
  length,
} from './land.js';
const decay = (a, b, k, t) => mix(a, b, 1 - Math.exp(-t * k));
export const hitLimit = 3;
export const topSpeed = 180 / 3.6; // 700CL-X Adventure de 70 CV. Velocidades internas en m/s.
export function initial() {
  return {
    s: 0,
    x: 2,
    v: 0,
    vx: 0,
    pitch: 0,
    lean: 0,
    head: 0,
    turn: 0,
    rolling: 0,
    time: 0,
    stage: 0,
    gear: 0,
    rpm: 1210,
    dirt: 0,
    stand: 0,
    compression: 0,
    gas: false,
    brake: false,
    peak: 0,
    clean: 0,
    hits: 0,
    broken: false,
    streak: 0,
    combo: 0,
    damage: 0,
    shortcut: 0,
    off: false,
    branch: false,
    warning: 0,
  };
}
export function ride(a, input, dt, events, notify, crash) {
  if (a.broken) return;
  let { s, x, v } = a,
    brake = input.down,
    gas = input.up && !brake;
  let steer = Number(input.right) - Number(input.left);
  let sep = fork(s);
  if (!a.branch && sep > 3.65 && Math.abs(x - sep) < 2.98 && x > Math.max(4.47, sep * 0.52))
    a.branch = true;
  if (a.branch && (sep < 2.4 || (sep < 7.4 && x < Math.min(4.05, sep * 0.51)))) a.branch = false;
  let mid = a.branch ? sep : 0,
    limit = a.branch ? 2.69 : width(s);
  let verge = Math.max(0, Math.abs(x - mid) - limit + 0.13);
  if (sep > 0 && sep < 7.45 && x > 0.1 && x < sep + 2.64) verge = 0;
  a.gas = gas;
  a.brake = brake;
  a.off = verge > 0.03;
  a.dirt = a.branch ? 1 : Math.max(gravel(s), smooth(0, 0.72, verge));
  if (bridge(s)) a.dirt = 0;
  const grip = 1 - 0.405 * a.dirt;
  if (a.time > 0 || gas) a.time += dt;
  const incline = (y0(s + 2) - y0(s - 2)) * 0.25;
  let acc = gas ? 8.78 - 1.85 * a.dirt : 0;
  acc -=
    0.42 +
    v * v * mix(0.00308, 0.0084, a.dirt) +
    (gas ? 0 : 1.72) +
    16 * smooth(0, 0.89, verge) * smooth(0, 8, v) +
    incline * 8;
  if (brake) acc -= grip * 14.65;
  if (v > 30 && a.dirt > 0.8) acc -= 6;
  a.v = clamp(v + acc * dt, 0, topSpeed);
  a.peak = Math.max(a.peak, a.v);

  a.gear = a.v < 0.18 ? 0 : Math.min(6, 1 + [10, 16, 22, 29, 39].filter((m) => a.v > m).length);
  a.rpm = 1210 + a.v * [0, 536, 371, 284, 227, 181, 145][a.gear] + (gas ? 248 : 0);
  a.turn = decay(a.turn, steer, grip * (steer === 0 ? 11.7 : 7.85), dt);
  let bend = (tangent(s + 4) - tangent(s - 4)) / 8;
  let drag = -bend * v * v * (0.125 + 0.065 * smooth(16, 38, v));
  let drift = clamp(drag, -4.17, 4.17) * (a.dirt ? 0.89 : 1);
  let target = a.turn * Math.min(v * 0.583, 4.74 + v * 0.126) * (1 - 0.12 * a.dirt) + drift;
  a.vx = decay(a.vx, target, grip * 7.9, dt);
  if (a.v < 0.2) a.vx = 0;
  let ds = a.v * dt;
  a.s = Math.min(length, s + ds);
  a.x += a.vx * dt + (a.branch ? fork(a.s) - sep : 0);
  if (a.branch) a.shortcut += ds;
  let high = mid + limit + 0.38,
    low = mid - limit - 0.38;
  if (sep > 0 && sep < 7.45) {
    high = Math.max(4.73, sep + 3.17);
    low = -width(s) - 0.38;
  }
  if (bridge(s)) {
    high = 3.67;
    low = -3.67;
  }
  if (a.x > high || a.x < low) {
    a.x = clamp(a.x, low, high);
    a.vx *= -0.19;
    if (a.v > 9 && a.warning <= 0) {
      a.warning = 1.68;
      notify('Banquina · Volvé al camino', 1.62);
    }
  }
  if (verge > 0.43 && a.v > 0.1) {
    a.x -= Math.sign(a.x - mid) * dt * Math.min(3.9, verge * 4.8);
  }
  a.rolling += ds / 0.318;
  a.head = decay(a.head, clamp(a.vx / (a.v + 5), -0.28, 0.28), 8.95, dt);
  a.lean = decay(
    a.lean,
    clamp(
      -(a.turn * 0.454 * (1 - smooth(0, 0.52, verge)) + bend * v * v * 0.028) * smooth(0, 10, v),
      -0.72,
      0.72,
    ),
    6.3,
    dt,
  );
  a.pitch = decay(a.pitch, clamp(acc * 0.0027, -0.043, 0.024) * smooth(0, 4, v), 7.8, dt);
  a.damage = Math.max(0, a.damage - dt);
  a.warning -= dt;
  events.step(a, dt, (e) => {
    a.v = Math.max(0, a.v * 0.27 - 1.7);
    a.hits++;
    a.streak = 0;
    a.damage = 0.73;
    a.vx = a.x > e.x ? 2 : -2;
    if (a.hits >= hitLimit) {
      a.broken = true;
      a.gas = a.brake = false;
      a.v = a.vx = a.rpm = a.gear = a.turn = 0;
    }
    crash(a.broken);
    notify(
      a.hits === 1 ? 'Primer impacto · 1 de 3' : 'Segundo impacto · Uno más y se termina el viaje',
      1.5,
    );
  });
  // El cuerpo absorbe los desniveles locales sin reaccionar a la pendiente de la montaña.
  const weight = a.dirt * smooth(1.5, 7.5, a.v);
  a.stand = decay(a.stand, weight, weight > a.stand ? 4.8 : 5.8, dt);
  const bump = weight ? base(a.s, a.x) - y0(a.s) : 0;
  const bendKnees = clamp(0.6 * bump + 0.055 * a.damage, -0.029, 0.067);
  a.compression = decay(a.compression, weight * bendKnees, 16, dt);
  a.combo = Math.max(a.combo, a.streak);
}
