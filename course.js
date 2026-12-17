import { fork, randGen } from './land.js';

export function course() {
  const events = [],
    random = randGen(5932);
  // Las distancias cortas se alternan con zonas de recuperación. Cada obstáculo deja un paso libre.
  function put(s, k, x, branch = false) {
    const v = k === 'Camioneta' ? -15 : k === 'Vehículo' ? 11 : 0;

    events.push({
      start: s,
      s,
      x,
      v,
      k,
      branch,
      hit: false,
      active: false,
      radius: v ? 1.34 : k === 'Rocas' ? 1.21 : 1.46,
      extent: v ? 2.98 : 1.129,
    });
  }
  put(121, 'Obras', 1.45);
  put(266, 'Camioneta', -1.94);
  put(349, 'Rocas', 0.94);
  put(609, 'Rocas', -1.12);
  put(722, 'Obras', 1.31);
  put(831, 'Rocas', -0.82);
  put(944, 'Obras', 1.59);
  put(656, 'Tronco', fork(656) + 1.17, true);
  put(877, 'Rocas', fork(877) - 0.87, true);
  function section(start, end, minGap, variation, dirt) {
    let x = random() > 0.5 ? 1 : -1,
      consecutive = 0,
      afterCar = false;
    for (let s = start; s <= end;) {
      const car = !afterCar && !dirt && random() < 0.36;
      if (consecutive || random() < 0.74) {
        x = -x;
        consecutive = 0;
      } else consecutive++;
      let kind = car
        ? x > 0
          ? 'Vehículo'
          : 'Camioneta'
        : dirt
          ? random() < 0.45
            ? 'Rocas'
            : 'Tronco'
          : random() < 0.58
            ? 'Obras'
            : 'Rocas';
      const where = car ? 1.93 : (dirt ? 0.69 : 1.01) + random() * (dirt ? 0.86 : 0.97);
      put(s, kind, x * where);
      s += Math.round(minGap + random() * variation + (car ? 41 : 0));
      afterCar = car;
    }
  }
  section(1235, 1590, 96, 32, false);
  section(1786, 2404, 74, 31, true);
  section(2613, 3718, 69, 34, true);
  section(3908, 5950, 84, 30, false);
  section(6181, 8268, 62, 31, true);
  events.sort((a, b) => a.s - b.s);
  function reset() {
    for (let e of events) {
      e.s = e.start;
      e.hit = e.passed = e.active = false;
    }
  }
  function step(state, dt, hit) {
    for (let [idx, e] of events.entries()) {
      if (e.passed || e.start - state.s > 211) continue;
      const ahead = e.s - state.s;
      if (ahead < -e.extent) {
        if (!e.hit && e.active && e.branch === state.branch) {
          state.clean++;
          state.streak++;
        }
        e.passed = true;
        continue;
      }
      e.active = true;
      if (e.v && state.time > 0) {
        let next = events[idx + (e.v > 0 ? 1 : -1)];
        if ((!next || Math.abs(e.s - next.s) > 69) && !(e.v > 0 && e.s >= 6060)) e.s += e.v * dt;
      }
      if (!e.hit && Math.abs(e.s - state.s) < e.extent && Math.abs(e.x - state.x) < e.radius) {
        e.hit = true;
        hit(e);
        break;
      }
    }
  }

  return { events, step, reset };
}
