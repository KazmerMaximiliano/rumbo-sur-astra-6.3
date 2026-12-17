import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { unzlibSync } from 'three/addons/libs/fflate.module.js';
import spec from './moto.json';
export const standingHeight = 0.255;
const V = (...v) => new T.Vector3(...v),
  pi = Math.PI;
function add(parent, child, x = 0, y = 0, z = 0) {
  parent.add(child);
  child.position.set(x, y, z);
  return child;
}
function group(parent, ...xyz) {
  return add(parent, new T.Group(), ...xyz);
}
function surface(p, geo, m, ...xyz) {
  const a = add(p, new T.Mesh(geo, m), ...xyz);
  a.castShadow = a.receiveShadow = true;
  return a;
}
function box(p, m, x, y, z, w, h, d, r = 0.004, ...rot) {
  const a = surface(
    p,
    new RoundedBoxGeometry(w, h, d, 2, Math.min(w * 0.5, h * 0.5, d * 0.5, r)),
    m,
    x,
    y,
    z,
  );
  if (rot.length) a.rotation.set(...rot);
  return a;
}
function oval(p, m, x, y, z, w, h, d, ...rot) {
  let a = surface(p, new T.SphereGeometry(1, 20, 14), m, x, y, z);
  a.scale.set(w, h, d);
  if (rot.length) a.rotation.set(...rot);
  return a;
}
function cord(p, m, r, pts) {
  return surface(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(pts.map((a) => V(...a))),
      pts.length * 3,
      r,
      6,
      false,
    ),
    m,
  );
}
// Secciones del traje medidas desde el eje delantero de la R7.
function loft(p, m, rows, lo = -pi, hi = pi, steps = 32) {
  let pos = [],
    index = [];
  for (let i = 0; i < rows.length; i++) {
    const [y, x, z, w, d, fall = 0, exp = 1] = rows[i];
    for (let j = 0; j <= steps; j++) {
      let a = lo + ((hi - lo) * j) / steps,
        pow = (t) => Math.sign(t) * Math.pow(Math.abs(t), exp);
      pos.push(x + w * pow(Math.sin(a)), y + fall * Math.cos(a), z + d * pow(Math.cos(a)));
      if (j && i) {
        let u = i * (steps + 1) + j;
        index.push(u - steps - 2, u - steps - 1, u, u - steps - 2, u, u - 1);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return surface(p, geo, m);
}
function batch(g) {
  const m = new Map();
  g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert();
  g.traverse((o) => {
    if (o.isMesh) {
      const a = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      if (!o.material.map) a.deleteAttribute('uv');
      a.applyMatrix4(new T.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      if (!m.has(o.material)) m.set(o.material, []);
      m.get(o.material).push(a);
    }
  });
  g.clear();
  for (let [mat, arr] of m) surface(g, mergeGeometries(arr), mat);
}
// Secciones de prendas y carcasa. El parámetro angular cero coincide con la espalda.
function shellGrid(g, m, fn, ny = 26, nx = 48) {
  const pos = [],
    idx = [];
  for (let i = 0; i <= ny; i++)
    for (let j = 0; j <= nx; j++) {
      const pt = fn(i / ny, j / nx);
      pos.push(pt.x, pt.y, pt.z);
      if (i && j) {
        const v = i * (nx + 1) + j;
        idx.push(v - nx - 2, v - nx - 1, v, v - nx - 2, v, v - 1);
      }
    }
  const mesh = new T.BufferGeometry();
  mesh.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  mesh.setIndex(idx);
  mesh.computeVertexNormals();
  return surface(g, mesh, m);
}
function profile(rows) {
  return (y) => {
    let j = 1;
    while (j < rows.length - 1 && rows[j][0] < y) j++;
    const a = rows[j - 1],
      b = rows[j],
      p = rows[Math.max(0, j - 2)],
      q = rows[Math.min(rows.length - 1, j + 1)];
    let d = b[0] - a[0],
      t = Math.max(0, Math.min(1, (y - a[0]) / d));
    return a.slice(1).map((v, i) => {
      i++;
      return (
        v +
        (b[i] - v) * t * t * (3 - 2 * t) +
        t *
          (1 - t) *
          d *
          (((1 - t) * (b[i] - p[i])) / (b[0] - p[0]) - (t * (q[i] - v)) / (q[0] - a[0]))
      );
    });
  };
}
function stitch(g, mat, rad, at, n = 20) {
  const pts = Array.from({ length: n + 1 }, (_, i) => at(i / n).toArray());
  cord(g, mat, rad, pts);
}
const { sin, cos, abs, exp } = Math;
const bell = (t) => exp(-t * t),
  lerp = (a, b, t) => a + (b - a) * t;
// Miembros en reposo a lo largo de +Y. El hueso intermedio reparte el giro de
// la articulación y mantiene el volumen de la tela en el interior del pliegue.
function rig(g, lower, upper, pole, radius) {
  batch(g);
  const bones = [new T.Bone(), new T.Bone(), new T.Bone()];
  const skeleton = new T.Skeleton(bones, [
    new T.Matrix4(),
    new T.Matrix4().makeTranslation(0, -lower, 0),
    new T.Matrix4().makeTranslation(0, -lower, 0),
  ]);
  const meshes = g.children.slice();
  g.clear();
  g.add(...bones);
  for (const src of meshes) {
    const geo = src.geometry,
      pos = geo.attributes.position;
    const indices = new Uint16Array(pos.count * 4);
    const weights = new Float32Array(pos.count * 4);
    for (let j = 0; j < pos.count; j++) {
      const d = (pos.getY(j) - lower) / radius;
      const amount = T.MathUtils.smoothstep(abs(d), 0, 1);
      indices[4 * j] = 1;
      indices[4 * j + 1] = d < 0 ? 0 : 2;
      weights[4 * j] = 1 - amount;
      weights[4 * j + 1] = amount;
    }
    geo.setAttribute('skinIndex', new T.BufferAttribute(indices, 4));
    geo.setAttribute('skinWeight', new T.BufferAttribute(weights, 4));
    const mesh = new T.SkinnedMesh(geo, src.material);
    mesh.bind(skeleton, new T.Matrix4());
    mesh.frustumCulled = false;
    mesh.castShadow = mesh.receiveShadow = true;
    g.add(mesh);
  }
  // Cinemática inversa de dos segmentos. El polo dirige la rodilla hacia
  // adelante y el codo hacia afuera, sin estirar antebrazos ni pantorrillas.
  const axis = V(),
    bend = V(),
    x = V(),
    y = V(),
    z = V(),
    frame = new T.Matrix4();
  function orient(bone, from, to) {
    y.subVectors(to, from).normalize();
    x.set(1, 0, 0).addScaledVector(y, -y.x).normalize();
    z.crossVectors(x, y);
    bone.quaternion.setFromRotationMatrix(frame.makeBasis(x, y, z));
    bone.position.copy(from);
  }
  return (from, to) => {
    axis.subVectors(to, from);
    const d = axis.length();
    axis.normalize();
    const along = (lower * lower - upper * upper + d * d) / (2 * d);
    const height = Math.sqrt(Math.max(0, lower * lower - along * along));
    bend
      .copy(pole)
      .addScaledVector(axis, -axis.dot(pole))
      .normalize()
      .multiplyScalar(height)
      .addScaledVector(axis, along)
      .add(from);
    orient(bones[0], from, bend);
    orient(bones[2], bend, to);
    bones[1].position.copy(bend);
    bones[1].quaternion.slerpQuaternions(bones[0].quaternion, bones[2].quaternion, 0.5);
  };
}

// Puños de 36 mm. Todo el guante se mueve con la dirección, incluso los dedos.
function glove(p, i, { liner, armor, hard, st, rubber, twill, gray }) {
  const hand = group(p, i * 0.35, 1.141, 0.544);
  hand.rotation.set(0, -i * 0.374, -i * 0.072, 'YXZ');
  const wrist = V(0.012 * i, 0.023, 0.073);
  const palm = profile([
    [-0.021, 0.028, 0.001, 0.002, 0.041],
    [-0.012, 0.032, 0.001, 0.014, 0.047],
    [0.009, 0.032, 0, 0.018, 0.05],
    [0.033, 0.024, 0.001, 0.023, 0.049],
    [0.057, 0.021, 0.006, 0.03, 0.043],
    [0.079, 0.022, 0.012, 0.033, 0.039],
    [0.097, 0.022, 0.014, 0.028, 0.035],
  ]);
  function back(z, t, r = 0) {
    const [h, mid, d, w] = palm(z);
    return V(i * mid + (w + r) * sin(t), h - (d + r) * cos(t), z);
  }
  function pad(m, z0, z1, t0, t1, r) {
    shellGrid(hand, m, (v, u) => back(lerp(z0, z1, v), lerp(t0, t1, u), r), 14, 30);
  }
  pad(liner, -0.021, 0.097, 0, 2 * pi, 0);
  pad(twill, 0.018, 0.074, pi - 1.22, pi + 1.22, 0.0014);
  pad(rubber, -0.008, 0.022, pi - 1.24, pi + 1.24, 0.002);
  pad(hard, 0.059, 0.077, 0, 2 * pi, 0.002);
  for (const dir of [-1, 1])
    stitch(hand, st, 0.00072, (u) => back(0.025 + u * 0.035, pi + dir * 0.99, 0.002), 10);
  for (let j = 0; j < 4; j++) {
    const center = i * [-0.033, -0.0105, 0.0123, 0.0335][j];
    const r = [0.0117, 0.0119, 0.0113, 0.0099][j];
    const knuckleHeight = 0.048 - [0.004, 0, 0.001, 0.006][j];
    const shift = [0, -0.002, 0.001, 0.007][j];
    oval(hand, armor, center, knuckleHeight, 0.008 + shift, r * 1.06, 0.009, 0.014, 0.16, 0, 0);
    // Inserto rígido de perfil bajo sobre cada nudillo.
    oval(
      hand,
      hard,
      center,
      knuckleHeight + 0.004,
      0.007 + shift,
      r * 0.91,
      0.0064,
      0.0125,
      0.14,
      0,
      0,
    );
    for (const dz of [-0.003, 0.002])
      oval(
        hand,
        armor,
        center,
        knuckleHeight + 0.0101,
        0.006 + shift + dz,
        r * 0.57,
        0.001,
        0.0011,
      );
    // Falanges siguiendo el arco del manillar. El meñique es algo más corto.
    const finger = new T.CatmullRomCurve3([
      V(center, knuckleHeight - 0.011, 0.009 + shift),
      V(center, 0.031, -0.012 + shift * 0.48),
      V(center, 0.021, -0.025),
      V(center, 0.002, -0.031),
      V(center, -0.016, -0.026),
      V(center, -0.026, -0.012),
      V(center, -0.028, j === 3 ? -0.007 : 0.003),
    ]);
    const fingerAt = (t, a, rim) => {
      const tangent = finger.getTangent(t);
      const width = r * (1 - 0.17 * t) + rim;
      return finger
        .getPoint(t)
        .add(V(width * sin(a), -tangent.z * width * cos(a), tangent.y * width * cos(a)));
    };
    const piece = (mat, b, t, span, raised) =>
      shellGrid(
        hand,
        mat,
        (v, u) => fingerAt(lerp(b, t, v), (u * 2 - 1) * span, raised),
        mat === liner ? 24 : 5,
        16,
      );
    piece(liner, 0, 1, pi, 0);
    piece(armor, 0.12, 0.32, 1.12, 0.0018);
    piece(twill, 0.4, 0.59, 1.26, 0.0012);
    for (const k of [0.329, 0.372, 0.62]) piece(rubber, k, k + 0.023, 1.47, 0.0016);
    piece(gray, 0.172, 0.193, 0.71, 0.0021);
    const tip = finger.getPoint(1);
    oval(hand, liner, tip.x, tip.y, tip.z, r * 0.83, r * 0.83, r * 0.8);
    stitch(hand, armor, 0.0007, (u) => fingerAt(0.12 + 0.71 * u, 1.53, 0.00025), 12);
  }
  const thumb = [
    [-0.021, 0.018, 0.055],
    [-0.037, 0.011, 0.038],
    [-0.043, -0.005, 0.025],
    [-0.035, -0.022, 0.019],
    [-0.017, -0.029, 0.014],
  ].map(([x, y, z]) => [x * i, y, z]);
  cord(hand, liner, 0.0145, thumb);
  oval(hand, armor, -0.041 * i, 0.005, 0.035, 0.009, 0.018, 0.015, 0.67, 0, 0);
  oval(hand, liner, -0.017 * i, -0.029, 0.014, 0.0143, 0.014, 0.014);
  batch(hand);
  hand.updateMatrix();
  return wrist.applyMatrix4(hand.matrix);
}

function suit(p, steer) {
  const mat = (color, roughness = 0.7, metalness = 0.07) =>
    new T.MeshStandardMaterial({ color, roughness, metalness, side: T.DoubleSide });
  // El patrón queda adherido a las piezas aunque cambie la postura del piloto.
  const fabric = (color, roughness = 0.79) => {
    const m = mat(color, roughness, 0.025);
    m.onBeforeCompile = (sh) => {
      sh.vertexShader =
        'varying vec3 clothPoint;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nclothPoint=position;',
        );
      sh.fragmentShader =
        'varying vec3 clothPoint;\n' +
        sh.fragmentShader.replace(
          '#include <color_fragment>',
          `#include <color_fragment>
      vec2 u=vec2(clothPoint.x+clothPoint.z*.67,clothPoint.y+clothPoint.z*.44);
      float w=sin(dot(u,vec2(3251.,737.)))*sin(dot(u,vec2(771.,-3100.)));
      float t=fract(52.982*fract(dot(floor(u*450.),vec2(.06711056,.00583715))))-.5;
      float d=length(vViewPosition);
      diffuseColor.rgb*=1.+(t*.37+w*.16)*(1.-smoothstep(1.,5.,d));`,
        );
    };
    return m;
  };
  const dark = fabric(0x171a23),
    liner = mat(0x0c1016, 0.52),
    gray = fabric(0x434951),
    armor = mat(0x242831, 0.63),
    sil = mat(0xd1d4d8, 0.43, 0.41),
    hard = mat(0x10141d, 0.32, 0.32),
    shell = mat(0x151b24, 0.24, 0.28),
    stripe = mat(0x9098a7, 0.33, 0.38),
    st = mat(0x555969, 0.74),
    twill = fabric(0x252a35),
    rubber = mat(0x090b0e, 0.83, 0.02),
    visor = mat(0x0e1629, 0.115, 0.77);
  const body = group(p, 0, 0, -0.7175);
  const legs = group(body),
    hands = group(body),
    torso = group(body);
  const joints = [];
  oval(torso, dark, 0, 0.907, 1.013, 0.169, 0.105, 0.148, 0.09, 0, 0);
  // El fuelle de la cintura y las costuras siguen el volumen de la campera.
  const coat = profile([
    [0.864, 1.02, 0.152, 0.122],
    [0.883, 1.019, 0.178, 0.144],
    [0.928, 1.016, 0.184, 0.147],
    [0.994, 1.006, 0.172, 0.136],
    [1.028, 0.997, 0.168, 0.131],
    [1.071, 0.981, 0.173, 0.135],
    [1.133, 0.961, 0.181, 0.139],
    [1.221, 0.936, 0.197, 0.146],
    [1.282, 0.922, 0.207, 0.14],
    [1.323, 0.911, 0.209, 0.129],
    [1.359, 0.899, 0.195, 0.117],
    [1.392, 0.888, 0.141, 0.094],
    [1.41, 0.884, 0.087, 0.07],
  ]);
  function jacket(y, t, pad = 0) {
    const [z, w, d] = coat(y);
    const front = cos(t),
      x = sin(t);
    const ripple = 0.0026 * sin(82 * y + 3 * cos(t * 3)) + 0.0018 * cos(111 * y + cos(6 * t));
    const bulge =
      pad +
      (1 - 0.61 * abs(front)) *
        ripple *
        (bell((y - 1.081) / 0.063) + 0.55 * bell((y - 0.945) / 0.042));
    const sq = (v) => Math.sign(v) * abs(v) ** 0.9;
    return V(sq(x) * (w + bulge), y, sq(front) * (d + bulge) + z);
  }
  function panel(m, l, r, y0, y1, pad = 0.002, ny = 12, nx = 18) {
    shellGrid(
      torso,
      m,
      (v, u) => {
        const ang = lerp(l, r, u);
        return jacket(
          lerp(typeof y0 === 'number' ? y0 : y0(ang), typeof y1 === 'number' ? y1 : y1(ang), v),
          ang,
          pad,
        );
      },
      ny,
      nx,
    );
  }
  panel(dark, -pi, pi, 0.864, 1.41, 0, 82, 76);
  panel(liner, -pi, pi, 0.867, 0.887, 0.002, 6, 64);
  panel(twill, -pi, pi, 0.883, 0.996, 0.003, 18, 64);
  panel(liner, -pi, pi, 0.994, 1.031, 0.006, 8, 64);
  panel(armor, -pi, pi, 0.997, 1.008, 0.008, 4, 64);
  panel(twill, -pi, pi, (t) => 1.262 + 0.058 * abs(sin(t)), 1.388, 0.003, 18, 64);
  panel(
    gray,
    -1.17,
    1.17,
    (t) => 1.254 + 0.053 * abs(sin(t)),
    (t) => 1.269 + 0.056 * abs(sin(t)),
    0.005,
    4,
    32,
  );
  panel(
    sil,
    -1.16,
    1.16,
    (t) => 1.256 + 0.053 * abs(sin(t)),
    (t) => 1.262 + 0.055 * abs(sin(t)),
    0.007,
    3,
    32,
  );
  for (let j = 0; j < 7; j++) {
    let y = 1.046 + j * 0.012;
    panel(
      armor,
      -0.47,
      0.47,
      (t) => y + 0.031 * t * t,
      (t) => y + 0.0065 + 0.031 * t * t,
      0.004,
      3,
    );
  }
  panel(liner, -0.37, 0.37, 1.284, 1.318, 0.005);
  panel(st, -0.28, 0.28, 1.297, 1.3, 0.007, 2);
  loft(torso, liner, [
    [1.345, 0, 0.887, 0.137, 0.123],
    [1.395, 0, 0.884, 0.125, 0.113],
    [1.433, 0, 0.877, 0.117, 0.106],
    [1.436, 0, 0.876, 0.101, 0.092],
    [1.426, 0, 0.879, 0.079, 0.08],
  ]);
  loft(torso, armor, [
    [1.393, 0, 0.884, 0.126, 0.114],
    [1.401, 0, 0.882, 0.124, 0.114],
  ]);
  oval(torso, dark, 0, 1.437, 0.865, 0.093, 0.097, 0.084);
  panel(liner, pi - 0.061, pi + 0.061, 1.03, 1.403, 0.007, 40, 4);
  panel(st, pi - 0.011, pi + 0.011, 1.03, 1.395, 0.009, 40, 3);
  box(torso, stripe, 0.001, 1.34, 0.775, 0.012, 0.036, 0.007, 0.003, -0.17, 0, 0);
  box(torso, hard, 0, 1.011, 0.858, 0.085, 0.043, 0.014, 0.003, -0.2, 0, 0);
  for (let i of [-1, 1]) {
    function strip(m, l, r, y0, y1, pad, ny, nx) {
      panel(m, ...(i === 1 ? [l, r] : [-r, -l]), y0, y1, pad, ny, nx);
    }
    strip(twill, 0.62, 1.15, 1.041, 1.276, 0.003, 34);
    strip(liner, 1.16, 1.94, 1.036, 1.26, 0.003, 32);
    strip(armor, 0.82, 1.63, 0.994, 1.03, 0.011);
    for (let ang of [0.605, 0.647, 1.14, 1.97, 2.995]) {
      stitch(
        torso,
        ang === 0.647 ? st : liner,
        ang === 0.647 ? 0.00093 : 0.002,
        (u) => jacket(1.036 + 0.232 * u, i * (ang + 0.06 * sin(pi * u)), 0.005),
        32,
      );
    }
    // Bolsillos termosellados, tiradores y reflectantes.
    strip(twill, 2.09, 2.96, 1.138, 1.281, 0.006, 18);
    strip(
      liner,
      2.13,
      2.955,
      (t) => 1.241 - 0.023 * abs(abs(t) - 2.6),
      (t) => 1.268 - 0.023 * abs(abs(t) - 2.6),
      0.009,
    );
    strip(sil, 2.21, 2.94, 1.245, 1.253, 0.012);
    strip(armor, 2.09, 2.89, 1.056, 1.112, 0.005);
    strip(liner, 2.1, 2.91, 1.094, 1.104, 0.009);
    for (let y of [1.244, 1.1]) {
      let at = jacket(y, 2.84 * i, 0.015);
      box(torso, stripe, at.x, y - 0.012, at.z, 0.009, 0.027, 0.004, 0.002, -0.18, -i * 0.26, 0);
    }
    strip(armor, 0.82, 1.1, 1.072, 1.201, 0.007);
    strip(liner, 0.945, 1.001, 1.077, 1.202, 0.009);
    let clasp = jacket(1.012, i * 0.88, 0.021);
    box(torso, hard, clasp.x, clasp.y, clasp.z, 0.057, 0.043, 0.016, 0.005, 0, i * 0.85, 0);
    box(
      torso,
      gray,
      clasp.x + 0.009 * i,
      clasp.y,
      clasp.z + 0.006,
      0.038,
      0.026,
      0.012,
      0.004,
      0,
      i * 0.85,
      0,
    );
    // Bolsillos de ajuste a ambos lados de la espalda.
    strip(
      liner,
      0.485,
      1.32,
      (t) => 0.933 - 0.035 * abs(t - 0.75 * i),
      (t) => 0.951 - 0.035 * abs(t - 0.75 * i),
      0.006,
      5,
    );
    stitch(
      torso,
      st,
      0.0009,
      (t) => jacket(0.94 - 0.035 * abs(0.8 * t - 0.25), i * (0.5 + 0.8 * t), 0.008),
      18,
    );
    const outside = (i * pi) / 2;
    // Secciones del corte recto del traje. Los fuelles quedan en la cara interna
    // de cada articulación. Las protecciones se asientan sobre la tela.
    const arm = group(body);
    const armShape = profile([
      [-0.015, 0.036, 0.034],
      [0.009, 0.044, 0.04],
      [0.075, 0.049, 0.046],
      [0.168, 0.061, 0.059],
      [0.232, 0.063, 0.062],
      [0.272, 0.064, 0.065],
      [0.321, 0.066, 0.065],
      [0.401, 0.072, 0.073],
      [0.478, 0.075, 0.077],
      [0.521, 0.084, 0.083],
      [0.549, 0.082, 0.081],
      [0.581, 0.067, 0.064],
      [0.606, 0.038, 0.037],
      [0.617, 0.001, 0.001],
    ]);
    function tailored(shape, joint, front) {
      return (y, t, extra = 0) => {
        const [w, d] = shape(y);
        const crease = bell((y - joint) / 0.079) * (0.67 + front * 0.23 * cos(t));
        const r =
          extra +
          0.00125 * cos(3 * t + 7 * y) +
          crease *
            (0.0028 * sin(123 * y + 2.7 * cos(2 * t)) + 0.0022 * sin(83 * y + 1.8 * sin(3 * t)));
        return V((w + r) * sin(t), y, (d + r) * cos(t));
      };
    }
    function pieces(mesh, at) {
      return (m, b, t, angle = 0, half = pi, r = 0, ny = 9, nx = half === pi ? 36 : 18) =>
        shellGrid(mesh, m, (v, u) => at(lerp(b, t, v), angle + (2 * u - 1) * half, r), ny, nx);
    }
    const sleeve = tailored(armShape, 0.274, -1);
    const sleevePart = pieces(arm, sleeve);
    sleevePart(dark, -0.015, 0.617, 0, pi, 0, 88);
    sleevePart(liner, -0.013, 0.061, 0, pi, 0.0025);
    sleevePart(armor, 0.012, 0.038, 0, pi, 0.005);
    sleevePart(st, 0.039, 0.042, 0, pi, 0.004, 2);
    sleevePart(twill, 0.064, 0.205, outside, 1.04, 0.0026, 22);
    sleevePart(liner, 0.078, 0.19, outside + 0.27 * i, 0.084, 0.0045);
    sleevePart(gray, 0.118, 0.184, outside - 0.36 * i, 0.062, 0.004);
    sleevePart(twill, 0.194, 0.356, outside * 0.46, 1.31, 0.003, 32);
    sleevePart(armor, 0.227, 0.319, outside * 0.37, 0.995, 0.005, 23);
    sleevePart(liner, 0.399, 0.44, 0, pi, 0.0027);
    sleevePart(stripe, 0.428, 0.437, 0, pi, 0.0045, 3);
    sleevePart(twill, 0.447, 0.568, outside, 1.15, 0.0025, 20);
    sleevePart(armor, 0.477, 0.559, outside, 0.84, 0.005, 16);
    for (let angle of [-1.02, 1.02]) {
      stitch(arm, st, 0.00086, (t) => sleeve(0.068 + 0.135 * t, outside + angle, 0.003));
      stitch(arm, liner, 0.0014, (t) => sleeve(0.456 + 0.105 * t, outside + angle, 0.0035));
    }
    const wrist = glove(hands, i, { liner, armor, hard, st, rubber, twill, gray });
    const bendArm = rig(arm, 0.269, 0.271, V(0.34 * i, -0.26, 1), 0.116);

    const leg = group(body);
    const legShape = profile([
      [0.187, 0.064, 0.063],
      [0.26, 0.068, 0.067],
      [0.335, 0.071, 0.069],
      [0.412, 0.074, 0.075],
      [0.47, 0.075, 0.076],
      [0.55, 0.078, 0.084],
      [0.655, 0.087, 0.097],
      [0.762, 0.092, 0.104],
      [0.82, 0.094, 0.101],
      [0.86, 0.081, 0.093],
      [0.899, 0.049, 0.059],
      [0.912, 0.002, 0.002],
    ]);
    const pantPt = tailored(legShape, 0.423, 1);
    const pantSeg = pieces(leg, pantPt);
    pantSeg(dark, 0.187, 0.912, 0, pi, 0, 90);
    pantSeg(twill, 0.29, 0.537, pi, 1.56, 0.0025, 34);
    pantSeg(armor, 0.349, 0.472, pi, 1.15, 0.0048, 22);
    for (let j = 0; j < 4; j++)
      pantSeg(liner, 0.488 + j * 0.013, 0.495 + j * 0.013, pi, 0.98, 0.004, 3);
    pantSeg(twill, 0.558, 0.747, outside, 0.61, 0.003, 24);
    pantSeg(liner, 0.577, 0.728, outside - 0.34 * i, 0.075, 0.005, 15);
    pantSeg(armor, 0.686, 0.716, outside, 0.54, 0.005);
    stitch(leg, st, 0.001, (t) => pantPt(0.551 + t * 0.213, outside + 0.59 * i, 0.0035), 24);
    stitch(leg, liner, 0.0014, (t) => pantPt(0.279 + t * 0.264, outside + 0.27 * i, 0.004), 28);
    loft(leg, liner, [
      [-0.044, 0, 0, 0.045, 0.04],
      [0, 0, 0, 0.055, 0.058],
      [0.073, 0, 0, 0.055, 0.062],
      [0.158, 0, 0, 0.066, 0.069],
      [0.229, 0, 0, 0.074, 0.075],
      [0.263, 0, 0, 0.076, 0.076],
      [0.27, 0, 0, 0.063, 0.063],
    ]);
    for (const [z, r] of [
      [0.039, 0.059],
      [0.117, 0.065],
      [0.203, 0.075],
      [0.244, 0.079],
    ]) {
      loft(leg, armor, [
        [z, 0, 0, r - 0.001, r + 0.002],
        [z + 0.018, 0, 0, r + 0.001, r + 0.003],
      ]);
      if (z < 0.232) {
        box(leg, hard, i * r, z + 0.009, 0, 0.016, 0.028, 0.052);
        box(leg, stripe, i * (r + 0.008), z + 0.009, 0, 0.005, 0.016, 0.032, 0.002);
        box(leg, liner, i * (r + 0.011), z + 0.009, -0.002, 0.004, 0.009, 0.023, 0.002);
      }
    }
    const bendLeg = rig(leg, 0.416, 0.407, V(i * 0.303, 0, -1), 0.124);
    const ankle = V(i * 0.232, 0.439, 0.985);
    const grip = V(),
      hip = V(),
      shoulder = V();
    joints.push(() => {
      grip.copy(wrist).applyMatrix4(hands.matrix);
      shoulder.set(0.19 * i, 1.314, 0.923).applyMatrix4(torso.matrix);
      hip.set(0.106 * i, 0.903, 1.02).applyMatrix4(torso.matrix);
      bendArm(grip, shoulder);
      bendLeg(ankle, hip);
    });
    // Horma, suela antideslizante y refuerzos del talón y la puntera.
    const foot = profile([
      [0.756, 0.402, 0.004, 0.004],
      [0.77, 0.404, 0.04, 0.027],
      [0.802, 0.409, 0.063, 0.043],
      [0.86, 0.413, 0.065, 0.051],
      [0.919, 0.431, 0.058, 0.068],
      [0.98, 0.435, 0.062, 0.076],
      [1.025, 0.432, 0.059, 0.066],
      [1.046, 0.425, 0.052, 0.051],
      [1.061, 0.413, 0.027, 0.028],
      [1.065, 0.412, 0.001, 0.001],
    ]);
    const pow = (v) => Math.sign(v) * abs(v) ** 0.79;
    function shoePt(z, t, r = 0) {
      const [y, w, h] = foot(z);
      return V(
        i * (0.232 + 0.028 * (0.97 - z)) + pow(sin(t)) * (w + r),
        y - pow(cos(t)) * (h + r),
        z,
      );
    }
    function shoeBand(m, b, t, l, h, r) {
      shellGrid(legs, m, (v, u) => shoePt(lerp(b, t, v), lerp(l, h, u), r), 25, 30);
    }
    shoeBand(liner, 0.756, 1.065, -pi, pi, 0);
    shoeBand(rubber, 0.76, 1.064, -1.28, 1.28, 0.006);
    shoeBand(armor, 0.762, 0.816, 1.28, 5.003, 0.003);
    shoeBand(armor, 0.994, 1.06, 1.28, 5.003, 0.004);
    for (let j = 0; j < 6; j++)
      shoeBand(hard, 0.83 + 0.013 * j, 0.837 + 0.013 * j, pi - 0.89, pi + 0.89, 0.003);
    for (let j = 0; j < 10; j++)
      shoeBand(rubber, 0.788 + 0.027 * j, 0.804 + 0.027 * j, -0.88, 0.88, 0.011);
    for (let j of [-1, 1])
      stitch(legs, armor, 0.0029, (y) => shoePt(0.797 + 0.24 * y, j * 1.3, 0.006));
  }
  // La gráfica va pintada sobre una sola calota. La cúpula cierra con
  // tangente horizontal y normales comunes en el meridiano y en el polo.
  const helmet = group(body);
  const low = -0.014,
    top = 0.2 + (0.086 * pi) / 2;
  const crown = profile([
    [low, -0.035, 0.087, 0.135, 0.033],
    [-0.003, -0.032, 0.101, 0.147, 0.029],
    [0.025, -0.029, 0.113, 0.16, 0.023],
    [0.06, -0.019, 0.121, 0.165, 0.015],
    [0.098, -0.008, 0.126, 0.159, 0.006],
    [0.145, 0, 0.128, 0.154, 0],
    [0.189, 0, 0.125, 0.148, 0],
    [0.225, -0.001, 0.114, 0.132, 0],
    [0.263, -0.002, 0.086, 0.101, 0],
    [0.299, -0.002, 0.046, 0.055, 0],
    [top, -0.002, 0, 0, 0],
  ]);
  function cap(q, a, r = 0) {
    const [z, w, d, f] = crown(q);
    const h = q <= 0.2 ? q : 0.2 + 0.086 * sin((q - 0.2) / 0.086);
    return V((w + r) * sin(a), h + f * cos(a), z + (d + r) * cos(a));
  }
  function paintShell() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048;
    canvas.height = 1024;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#151b24';
    ctx.fillRect(0, 0, 2048, 1024);
    // Cada mitad se pinta desde la nuca (0) hasta el mentón (1).
    for (const sign of [-1, 1]) {
      ctx.setTransform(1024 * sign, 0, 0, 1024, 1024, 0);
      function band(color, path) {
        ctx.fillStyle = color;
        ctx.fill(new Path2D(path));
      }
      band('#717c8b', 'M.065 .182 Q.35 .261 .714 .183 L.69 .218 Q.35 .278 .065 .182Z');
      band(
        '#d0d6dd',
        'M.105 .267 C.285 .46 .216 .824 .463 .824 Q.785 .824 .956 .53 L.851 .514 C.7 .704 .486 .736 .506 .593 Q.505 .341 .66 .239 Q.352 .35 .105 .267Z',
      );
      band('#939cab', 'M.602 .824 Q.839 .786 .97 .524 L.991 .527 Q.81 .82 .602 .824Z');
      band('#9da5b1', 'M.619 .116 Q.758 .192 .86 .346 L.957 .292 Q.873 .231 .81 .126Z');
      band('#313a48', 'M.72 .13 Q.8 .19 .851 .257 Q.782 .192 .72 .13Z');
      // Extracción de aire enrasada en la nuca.
      ctx.save();
      ctx.translate(0.112, 0.479);
      ctx.rotate(0.135);
      for (const y of [-0.026, 0]) {
        ctx.fillStyle = '#363d45';
        ctx.fillRect(-0.052, y - 0.004, 0.104, 0.017);
        ctx.fillStyle = '#080c12';
        ctx.fillRect(-0.052, y, 0.104, 0.013);
      }
      ctx.restore();
    }
    const texture = new T.CanvasTexture(canvas);
    texture.flipY = false;
    texture.anisotropy = 8;
    texture.colorSpace = T.SRGBColorSpace;
    return texture;
  }
  shell.color.set(0xffffff);
  shell.map = paintShell();
  const rows = 88,
    cols = 128;
  const skin = shellGrid(
    helmet,
    shell,
    (v, u) => cap(lerp(low, top, v), lerp(-pi, pi, u)),
    rows,
    cols,
  ).geometry;
  const normals = skin.attributes.normal,
    uv = [];
  for (let y = 0; y <= rows; y++) {
    const start = y * (cols + 1);
    const seam = V()
      .fromBufferAttribute(normals, start)
      .add(V().fromBufferAttribute(normals, start + cols))
      .normalize();
    for (let x = 0; x <= cols; x++) {
      uv.push(x / cols, y / rows);
      if (y === rows) normals.setXYZ(start + x, 0, 1, 0);
      else if (x === 0 || x === cols) normals.setXYZ(start + x, seam.x, seam.y, seam.z);
    }
  }
  skin.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  // Goma perimetral y forro interno.
  shellGrid(
    helmet,
    rubber,
    (v, u) => {
      const t = lerp(-pi, pi, u);
      const pt = cap(lerp(low, 0.001, v), t, 0.0015 + 0.001 * sin(pi * v));
      if (v < 0.16) pt.lerp(V(0, -0.002, 0), 1 - v / 0.16);
      return pt;
    },
    18,
    96,
  );
  function shield(t, v, extra = 0) {
    const front = -cos(t);
    const q = lerp(0.113 - 0.042 * front, 0.17 + 0.021 * front, v);
    const pt = cap(q, t, 0.0038 + extra + 0.003 * sin(pi * v));
    pt.z -= 0.008 * front * front;
    return pt;
  }
  shellGrid(
    helmet,
    liner,
    (v, u) => shield(lerp(1.729, 2 * pi - 1.729, u), lerp(-0.066, 1.054, v)),
    26,
    96,
  );
  shellGrid(helmet, visor, (v, u) => shield(lerp(1.783, 2 * pi - 1.783, u), v, 0.0026), 26, 96);
  for (const h of [0, 1])
    stitch(helmet, hard, 0.0025, (u) => shield(lerp(1.774, 2 * pi - 1.774, u), h, 0.0026), 42);
  for (const i of [-1, 1]) {
    oval(helmet, liner, i * 0.126, 0.138, -0.029, 0.01, 0.031, 0.031);
    oval(helmet, armor, i * 0.134, 0.138, -0.029, 0.005, 0.022, 0.022);
    oval(helmet, stripe, i * 0.138, 0.138, -0.029, 0.002, 0.015, 0.015);
    oval(helmet, hard, i * 0.139, 0.138, -0.029, 0.003, 0.012, 0.012);
  }
  // Rejilla de mentón curvada, sin cajas sobresalientes.
  shellGrid(
    helmet,
    armor,
    (v, u) => cap(0.016 + v * 0.04, pi + (u - 0.5) * (0.46 + 0.19 * v), 0.002),
    15,
    26,
  );
  for (let j = 0; j < 3; j++)
    shellGrid(
      helmet,
      rubber,
      (v, u) => cap(0.022 + 0.01 * j + v * 0.004, pi + (u - 0.5) * (0.36 + j * 0.038), 0.0032),
      4,
      25,
    );
  batch(legs);
  batch(torso);
  batch(helmet);
  // La cadera pivota sobre el asiento. El origen del manillar coincide con el eje de dirección.
  const pivot = V(0, 0.903, 1.02),
    bar = V(0, 0.91, 0.31),
    neck = V();
  function pose(lift = 0, roll = 0, pitch = 0, now = 0, jump = 0) {
    const up = lift / standingHeight;
    const breathe = 0.0022 * sin(now * 2.35);
    torso.rotation.set(-0.29 * up + pitch * 0.35, 0, 0.074 * roll, 'ZXY');
    torso.position.copy(pivot).applyQuaternion(torso.quaternion).negate().add(pivot);
    torso.position.y += lift + breathe;
    torso.position.z -= 0.028 * up;
    torso.updateMatrix();
    hands.rotation.y = steer.rotation.y;
    hands.position.copy(bar).applyQuaternion(hands.quaternion).negate().add(bar);
    hands.updateMatrix();
    for (const update of joints) update();
    neck.set(0, 1.43, 0.853).applyMatrix4(torso.matrix);
    helmet.position.copy(neck);
    helmet.position.x -= roll * 0.028;
    helmet.rotation.set(
      -0.044 + pitch + sin(now * 1.86) * 0.012 + jump * 0.45 + 0.065 * up,
      roll * 0.43 + sin(now * 0.86) * 0.031,
      -roll * 0.51,
      'YXZ',
    );
  }
  pose();
  return { helmet, pose };
}
export function assemble(scene) {
  const bike = group(scene),
    model = group(bike),
    steer = group(model, 0, 0.91, -0.4075);
  const wheels = [group(steer, 0, 0.317 - 0.91, -0.31), group(model, 0, 0.318, 0.7175)];
  const buffer = unzlibSync(Uint8Array.from(atob('__BIKE__'), (v) => v.charCodeAt(0))).buffer;
  const mats = [
    [0.51, 0.23],
    [0.12, 0.18],
    [0.22, 0.43],
    [0.21, 0.5],
    [0.27, 0.78],
    [0.29, 0.48],
    [0.09, 0.03],
  ].map(
    ([roughness, metalness], i) =>
      new T.MeshStandardMaterial({
        roughness,
        metalness,
        vertexColors: true,
        side: T.DoubleSide,
        transparent: i === 1 || i === 6,
        depthWrite: i !== 1 && i !== 6,
        opacity: i === 1 ? 0.21 : i === 6 ? 0.085 : 1,
        emissive: i === 2 ? 0x980709 : i === 3 ? 0xfffddf : 0,
      }),
  );
  let off = 0;
  for (let [g, m, n, count] of spec) {
    const v = new DataView(buffer, off, 12 * n),
      pos = new Float32Array(n * 3),
      nor = pos.slice(),
      col = pos.slice();
    for (let j = 0; j < n; j++)
      for (let i = 0; i < 3; i++) {
        pos[j * 3 + i] = v.getInt16(j * 12 + i * 2, true) / 21500;
        nor[j * 3 + i] = v.getInt8(j * 12 + i + 6) / 127;
        col[j * 3 + i] = (v.getUint8(j * 12 + i + 9) / 255) ** 2;
      }
    off += 12 * n;
    let geo = new T.BufferGeometry();
    for (let [k, attr] of Object.entries({ position: pos, normal: nor, color: col }))
      geo.setAttribute(k, new T.BufferAttribute(attr, 3));
    geo.setIndex(new T.BufferAttribute(new Uint32Array(buffer, off, count), 1));
    off += 4 * count;
    const xyz = [
      [0, 0, 0],
      [0, -0.317, 0.7175],
      [0, -0.318, -0.7175],
      [0, -0.91, 0.4075],
    ][g];
    geo.translate(...xyz);
    surface([model, ...wheels, steer][g], geo, mats[m]);
  }
  const rider = group(model);
  const { helmet, pose } = suit(rider, steer);
  return { bike, model, rider, wheels, helmet, pose, steer, tail: mats[2] };
}
