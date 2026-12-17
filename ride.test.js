import assert from 'node:assert/strict';
import test from 'node:test';
import { ride, initial, hitLimit } from './physics.js';
import { fork, length } from './land.js';
import { course } from './course.js';
const noop = () => {};
for (const spur of [false, true]) {
  test(
    spur
      ? 'Se puede completar el desvío sin choques'
      : 'Se puede terminar el recorrido principal sin choques',
    () => {
      const a = initial(),
        route = course();
      for (let j = 0; j < 8000 && a.s < length && !a.broken; j++) {
        const e = route.events.find((e) => e.branch === a.branch && !e.passed && e.s >= a.s);
        const middle = a.branch ? fork(a.s) : 0;
        let goal = middle + (e && e.x > middle ? -1.66 : 1.66);
        if (spur && a.s > 458 && a.s < 567) goal = a.s < 489 ? 3.92 : Math.max(5.1, fork(a.s));
        if (spur && a.s > 1030 && a.s < 1160) goal = fork(a.s);
        const offset = goal - a.x - a.vx * 0.16;
        const input = { up: true, left: offset < -0.32, right: offset > 0.32, down: false };
        for (let k = 0; k < 5; k++) ride(a, input, 0.01, route, noop, noop);
      }
      assert.equal(a.s, length);
      assert.equal(a.hits, 0);
      assert.equal(a.shortcut > 300, spur);
      assert.equal(
        a.clean,
        route.events.filter((e) => e.branch === spur || (!e.branch && (e.s < 595 || e.s > 1000)))
          .length,
      );
    },
  );
}
test('El tercer impacto bloquea el manejo y el reinicio quita los daños', () => {
  const a = initial(),
    route = course(),
    hits = [];
  for (let n = 0; n < 7000 && !a.broken; n++)
    ride(a, { up: true, left: false, right: false, down: false }, 0.01, route, noop, (broken) =>
      hits.push(broken),
    );
  assert.deepEqual(hits, [false, false, true]);
  assert.equal(a.hits, hitLimit);
  assert.equal(a.v, 0);
  const frozen = { ...a };
  for (let n = 0; n < 500; n++)
    ride(a, { up: true, left: true, right: false, down: false }, 0.01, route, noop, noop);
  assert.deepEqual(a, frozen);
  route.reset();
  assert(route.events.every((e) => !e.passed && !e.hit && e.start === e.s));
  assert.equal(initial().hits, 0);
});
test('Un mismo obstáculo cuenta una sola vez', () => {
  const a = initial(),
    route = course(),
    e = route.events[0];
  a.s = e.s;
  a.x = e.x;
  for (let j = 0; j < 20; j++)
    ride(a, { up: false, left: false, right: false, down: false }, 0.01, route, noop, noop);
  assert.equal(a.hits, 1);
  assert.equal(a.broken, false);
});

const openRoad = { step: noop };
const throttle = { up: true, left: false, right: false, down: false };
function followCentre(a, seconds, input = throttle) {
  for (let j = 0; j < seconds * 100; j++) {
    a.x = a.branch ? fork(a.s) : 0;
    ride(a, input, 0.01, openRoad, noop, noop);
  }
}
test('En sexta alcanza 180 km/h y el descenso no supera ese límite', () => {
  const a = initial();
  followCentre(a, 18);
  assert.equal(a.v * 3.6, 180);
  assert.equal(a.gear, 6);
  assert(a.rpm > 8400 && a.rpm < 9000);
  assert.equal(a.stand, 0);
  followCentre(a, 12);
  assert.equal(a.peak * 3.6, 180);
});

test('Al entrar al ripio baja la velocidad, se levanta y flexiona las piernas según el relieve', () => {
  const a = { ...initial(), s: 1675, v: 50 };
  followCentre(a, 0.55);
  assert(a.stand > 0 && a.stand < 0.7);
  followCentre(a, 6);
  assert(a.stand > 0.99);
  assert(a.v < 30 && a.v > 25);
  let low = 0,
    high = 0;
  for (let j = 0; j < 100; j++) {
    followCentre(a, 0.05);
    low = Math.min(low, a.compression);
    high = Math.max(high, a.compression);
  }
  assert(high - low > 0.04);
  followCentre(a, 6, { ...throttle, down: true });
  assert.equal(a.v, 0);
  assert(a.stand < 0.01);
});

test('Se para en la senda del lago y vuelve a sentarse al retomar la ruta', () => {
  const a = { ...initial(), s: 740, branch: true, v: 24 };
  followCentre(a, 1.5);
  assert(a.stand > 0.99);
  followCentre(a, 14);
  assert(a.s > 1160 && !a.branch);
  assert(a.stand < 0.01);
});
