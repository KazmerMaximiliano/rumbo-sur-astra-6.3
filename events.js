import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { course } from './course.js';
import { cx, base, tangent } from './land.js';
import { paint, haze } from './scene.js';
const pi = Math.PI;
function place(p, geo, m, x, y, z, shadow = true) {
  let a = new T.Mesh(
    geo,
    typeof m === 'object' ? m : new T.MeshStandardMaterial({ color: m, roughness: 0.62 }),
  );
  p.add(a);
  a.position.set(x, y, z);
  a.castShadow = shadow;
  a.receiveShadow = true;
  return a;
}
function box(p, m, x, y, z, w, h, d, r = 0) {
  return place(p, r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d), m, x, y, z);
}
function spot(g, x, z, w, d) {
  const shadow = place(
    g,
    new T.PlaneGeometry(w, d),
    new T.MeshBasicMaterial({
      map: haze,
      color: 0x170b04,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    }),
    x,
    0.046,
    z,
    false,
  );
  shadow.rotation.x = -pi / 2;
}
function van(color, tall) {
  let p = new T.Group(),
    tire = 0x111214,
    chrome = 0x928f83,
    trim = 0x252722,
    glass = new T.MeshStandardMaterial({ color: 0x13232a, metalness: 0.55, roughness: 0.15 }),
    lamp = new T.MeshBasicMaterial({ color: 0xfffcdd }),
    tail = new T.MeshBasicMaterial({ color: 0xf0461a });
  spot(p, 0, 0, 3.64, 7.7);
  box(p, tire, 0, 0.43, 0, 1.7, 0.37, 4.31, 0.13);
  box(p, color, 0, 0.772, 0, 1.91, 0.83, 4.58, 0.17);
  box(p, color, 0, 1.28, 0.345, 1.806, 0.75, 3.7, 0.22);
  box(p, glass, 0, 1.366, 0.325, 1.82, 0.54, 3.718, 0.19);
  box(p, color, 0, 1.63, 0.37, 1.78, 0.186, 3.43, 0.086);
  box(p, color, 0, 1.357, -1.501, 1.79, 0.073, 0.31, 0.022);
  box(p, trim, 0, 0.817, -2.289, 1.1, 0.43, 0.056, 0.045);
  for (let j = 0; j < 4; j++) box(p, chrome, 0, 0.688 + 0.091 * j, -2.321, 0.976, 0.023, 0.02);
  for (let a of [-1, 1]) {
    box(p, color, 0.888 * a, 1.36, 0.055, 0.068, 0.588, 0.095);
    box(p, trim, 0, 0.415, 2.268 * a, 1.884, 0.21, 0.179, 0.051);
    box(p, 0xf1ecd7, 0, 0.627, 2.307 * a, 0.449, 0.134, 0.022);
    box(p, lamp, 0.7 * a, 0.907, -2.278, 0.383, 0.176, 0.06, 0.042);
    box(p, tail, 0.699 * a, 0.893, 2.277, 0.344, 0.181, 0.076, 0.038);
    box(p, trim, a * 0.996, 1.24, -1.208, 0.231, 0.162, 0.165, 0.048);
    box(p, trim, a * 0.647, 1.747, 0.392, 0.06, 0.08, 3.02);
    for (let j of [-1, 1]) {
      let z = 1.465 * j;
      place(p, new T.CylinderGeometry(0.369, 0.369, 0.33, 18), tire, a * 0.83, 0.366, z).rotation.z =
        pi / 2;
      place(
        p,
        new T.CylinderGeometry(0.226, 0.226, 0.352, 12),
        chrome,
        a * 0.836,
        0.366,
        z,
      ).rotation.z = pi / 2;
      place(
        p,
        new T.CylinderGeometry(0.136, 0.136, 0.364, 12),
        trim,
        a * 0.841,
        0.366,
        z,
      ).rotation.z = pi / 2;
      box(p, trim, a * 0.963, 0.974, z * 0.52, 0.03, 0.054, 0.204, 0.011);
    }
  }
  if (tall) {
    box(p, color, 0, 1.873, 0.881, 1.914, 0.81, 2.938, 0.089);
    box(p, glass, 0, 1.57, 0.915, 1.926, 0.496, 2.395, 0.062);
    box(p, trim, 0, 2.19, 0.792, 1.924, 0.071, 2.852);
  } else box(p, 0x333637, 0, 1.916, 0.469, 1.234, 0.343, 2.475, 0.139);
  return p;
}
const warning = new T.MeshLambertMaterial({
  map: paint(512, 96, (g, w, h) => {
    g.fillStyle = '#fff4dd';
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#fc5414';
    for (let j = -1; j < 6; j++) {
      let x = j * 99;
      g.beginPath();
      g.moveTo(x, h);
      g.lineTo(x + 48, h);
      g.lineTo(x + 112, 0);
      g.lineTo(x + 64, 0);
      g.fill();
    }
  }),
});
function obstacle(k) {
  let g = new T.Group();
  if (k === 'Obras') {
    for (let a of [-1, 1]) {
      box(g, 0x2b2521, a * 0.693, 0.069, 0, 0.231, 0.125, 0.733);
      box(g, 0xd24c09, a * 0.693, 0.5, 0, 0.081, 1, 0.081);
      place(g, new T.SphereGeometry(0.084, 10, 8), 0xff9800, a * 0.693, 1.04, 0);
      const cone = new T.Group();
      g.add(cone);
      cone.position.set(a * 1.075, 0, 0.45);
      box(cone, 0x24201b, 0, 0.043, 0, 0.36, 0.075, 0.36);
      place(cone, new T.CylinderGeometry(0.042, 0.16, 0.49, 10), 0xff5100, 0, 0.317, 0);
      place(cone, new T.CylinderGeometry(0.077, 0.099, 0.092, 10), 0xfffae1, 0, 0.432, 0);
    }
    for (let h of [0.416, 0.81]) box(g, warning, 0, h, 0, 1.983, 0.263, 0.125);
  } else if (k === 'Rocas') {
    for (let [x, z, r] of [
      [0, 0, 0.737],
      [-0.604, 0.25, 0.36],
      [0.641, -0.457, 0.41],
      [0.738, 0.272, 0.168],
      [-0.929, 0.401, 0.112],
    ]) {
      let rock = place(g, new T.DodecahedronGeometry(r), 0x786353, x, r * 0.42, z);
      rock.rotation.set(r, 0.7, r * 0.4);
      rock.scale.set(1, 0.827, 1.051);
    }
  } else {
    let log = place(
      g,
      new T.CylinderGeometry(0.218, 0.303, 2.27, 11),
      [
        new T.MeshLambertMaterial({ color: 0x532f1a }),
        ...Array.from({ length: 2 }, () => new T.MeshLambertMaterial({ color: 0xd49856 })),
      ],
      0,
      0.234,
      0,
    );
    log.rotation.set(0, 0.32, pi / 2);
    for (let j = -1; j <= 1; j++) {
      place(
        g,
        new T.CylinderGeometry(0.045, 0.087, 0.459, 8),
        0x593619,
        0.586 * j,
        0.463,
        -0.12 * j,
      ).rotation.z = 0.67 * j;
    }
  }
  spot(g, 0, 0, 3.69, 2.236);
  return g;
}

export function encounters(scene) {
  const prototypes = {
    Tronco: obstacle('Tronco'),
    Rocas: obstacle('Rocas'),
    Obras: obstacle('Obras'),
    Vehículo: van(0x9b3f1d, false),
    Camioneta: van(0xe0dbbf, true),
  };
  const data = course();
  const { events, step } = data;
  for (const e of events) {
    e.obj = prototypes[e.k].clone();
    e.obj.visible = false;
    scene.add(e.obj);
  }
  function reset() {
    data.reset();
    for (const e of events) e.obj.visible = false;
  }
  function view(s, branch = false) {
    let near = null;
    for (let e of events) {
      let d = e.s - s,
        vis = d < 265 && d > -13;
      if (vis && (e.v !== 0 || !e.obj.visible)) {
        const pitch = Math.atan2(base(e.s + 1, e.x) - base(e.s - 1, e.x), 2);
        e.obj.position.set(cx(e.s) + e.x, base(e.s, e.x) - 0.015, -e.s);
        e.obj.rotation.set(e.v < 0 ? -pitch : pitch, -tangent(e.s) + (e.v < 0 ? pi : 0), 0, 'YXZ');
      }
      e.obj.visible = vis && !e.hit;
      if (vis && !e.hit && d > 0 && !near && e.branch === branch) near = e;
    }
    return near;
  }
  return { events, step, view, reset };
}
