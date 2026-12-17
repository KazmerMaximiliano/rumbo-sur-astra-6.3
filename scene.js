import * as T from 'three';
import {
  base,
  cx,
  y0,
  tangent,
  bridge,
  groundMat,
  ground,
  cos,
  sin,
  pi,
  randGen,
  noise,
  clamp,
  smooth,
  zone,
  gravel,
  width,
  fork,
  map,
  length,
  stages,
  names,
} from './land.js';
const C = (c) => new T.Color(c),
  V = (...a) => new T.Vector3(...a);
const rng = randGen(55257);
export function paint(w, h, fn) {
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  fn(el.getContext('2d'), w, h);
  const tex = new T.CanvasTexture(el);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function pine(g, w, h) {
  g.lineCap = 'round';
  function branch(x, y, a, l, sz, n, level) {
    let xx = x + Math.cos(a) * l,
      yy = y + Math.sin(a) * l;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(xx, yy);
    g.strokeStyle =
      n > 1
        ? '#283129'
        : (level < 0.29
            ? ['#1c332c', '#2e4132', '#344839']
            : ['#3e5a43', '#2f503e', '#3a4f36', '#657342', '#274433', '#748049'])[
            Math.floor(rng() * (level < 0.29 ? 3 : 6))
          ];
    g.lineWidth = sz * (0.84 + rng() * 0.41);
    g.stroke();
    if (n > 0)
      for (let i = 0; i < 8; i++) {
        let t = i / 9 + rng() * 0.18;
        branch(
          x + (xx - x) * t,
          y + (yy - y) * t,
          a + (i % 2 ? 1 : -1) * (0.4 + rng() * 0.81),
          l * (0.24 + rng() * 0.23) * (1 - t * 0.52),
          Math.max(1.9, sz * 0.57),
          n - 1,
          level,
        );
      }
  }
  g.fillStyle = '#4c392b';
  g.beginPath();
  g.moveTo(w * 0.478, h);
  g.lineTo(w * 0.5, 15);
  g.lineTo(w * 0.522, h);
  g.fill();
  for (let j = 0; j < 136; j++) {
    let t = j / 136,
      a = j % 2 ? 1 : -1,
      k = 0.053 + 0.919 * (1 - t) ** 0.8;
    let x = w / 2,
      y = h * (0.887 - t * 0.872),
      l = w * 0.5 * k * (0.4 + 0.6 * rng());
    branch(x, y, (a === 1 ? 0 : pi) + a * (0.02 + 0.58 * rng() - 0.85 * t), l, 5 - 3 * t, 2, t);
    if (j % 3 === 0) branch(x, y, (a === 1 ? 0 : pi) - a * 0.7, l * 0.46, 4, 2, t);
  }
}
function grass(g, w, h) {
  for (let i = 0; i < 220; i++) {
    let x = (0.5 + (rng() - 0.5) * 0.85) * w,
      y = h * 0.99,
      dx = (rng() - 0.5) * w * 0.42,
      l = (0.17 + 0.78 * rng()) * h * (1 - Math.abs(x / w - 0.5));
    g.beginPath();
    g.moveTo(x - 3, y);
    g.quadraticCurveTo(x, y - l * 0.8, x + dx, y - l);
    g.quadraticCurveTo(x + 4, y - l * 0.75, x + 3, y);
    let gr = g.createLinearGradient(x, y, x, y - l);
    gr.addColorStop(0, '#3e3b17');
    gr.addColorStop(0.67, ['#ad8239', '#b89a46', '#a58235', '#ebbd66', '#878137'][i % 5]);
    gr.addColorStop(1, '#ffe7a6');
    g.fillStyle = gr;
    g.fill();
  }
}
function cross(k) {
  let pos = [],
    uv = [],
    idx = [];
  for (let j = 0; j < k; j++) {
    let x = cos((j * pi) / k) * 0.5,
      z = sin((j * pi) / k) * 0.5,
      i = j * 4;
    pos.push(-x, 0, -z, x, 0, z, x, 1, z, -x, 1, -z);
    uv.push(0, 0, 1, 0, 1, 1, 0, 1);
    idx.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }
  let geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}
function rock() {
  let geo = new T.IcosahedronGeometry(1, 2),
    pos = geo.getAttribute('position'),
    cols = [];
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i),
      a = noise(x * 3.31 + z, y * 2.83),
      r = 0.74 + 0.31 * a + 0.17 * noise(y * 7.7, x * 7.3 + z);
    pos.setXYZ(i, (x + y * 0.21) * r, (y + 0.074 * x) * r, z * r);
    let b = 0.58 + 0.52 * noise(x * 4, y * 5.7) + 0.19 * y;
    cols.push(b, b, b);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  return geo;
}
export const haze = paint(128, 128, (g, w) => {
  let a = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  a.addColorStop(0, '#ffffffff');
  a.addColorStop(0.34, '#ffffffb0');
  a.addColorStop(0.65, '#ffffff4a');
  a.addColorStop(1, '#ffffff00');
  g.fillStyle = a;
  g.fillRect(0, 0, w, w);
});
const sheet = new T.PlaneGeometry(1, 1),
  box = new T.BoxGeometry(1, 1, 1),
  flat = new T.MeshLambertMaterial(),
  fol = (tx, a) =>
    new T.MeshBasicMaterial({ map: tx, side: T.DoubleSide, alphaTest: a, alphaToCoverage: true });
const types = {
  tree: [cross(3), fol(paint(384, 768, pine), 0.37)],
  grass: [cross(3), fol(paint(288, 180, grass), 0.32)],
  rock: [rock(), new T.MeshLambertMaterial({ vertexColors: true })],
  box: [box, flat],
  shadow: [
    sheet,
    new T.MeshBasicMaterial({
      map: haze,
      color: 0x1c0f03,
      transparent: true,
      opacity: 0.49,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  ],
};
function signTex(key, dir = '') {
  if (types[key]) return key;
  const large = key.startsWith('stage') || key === 'spur',
    w = large ? 768 : 384,
    h = 384;
  let tex = paint(w, h, (g) => {
    g.textAlign = 'center';
    g.fillStyle = '#e8e6d6';
    g.strokeStyle = '#171d1f';
    g.lineWidth = 13;
    g.lineJoin = 'round';
    if (key === 'rn') {
      g.beginPath();
      g.moveTo(24, 12);
      g.lineTo(360, 12);
      g.lineTo(345, 263);
      g.quadraticCurveTo(315, 341, 192, 372);
      g.quadraticCurveTo(69, 341, 39, 263);
      g.closePath();
      g.fill();
      g.stroke();
      g.fillStyle = '#192225';
      g.font = 'bold 47px Arial';
      g.fillText('ARGENTINA', 192, 74);
      g.fillRect(31, 91, 320, 10);
      g.font = '900 197px Arial';
      g.fillText('40', 192, 285);
    } else if (key === 'arrow' || key === 'right') {
      g.fillStyle = '#ffbd20';
      g.fillRect(0, 0, w, h);
      g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#161916';
      if (key === 'right') {
        g.translate(384, 0);
        g.scale(-1, 1);
      }
      g.beginPath();
      g.moveTo(198, 26);
      g.lineTo(332, 26);
      g.lineTo(191, 192);
      g.lineTo(332, 358);
      g.lineTo(198, 358);
      g.lineTo(55, 192);
      g.fill();
    } else if (large) {
      g.fillStyle = key === 'spur' ? '#84502d' : '#195344';
      g.fillRect(0, 0, w, h);
      g.strokeStyle = g.fillStyle = '#fff7dc';
      g.strokeRect(16, 16, w - 32, h - 32);
      g.font = 'bold 55px Arial';
      g.fillText(key === 'spur' ? 'DESVÍO   ↗' : 'RUTA  40     ↑', w / 2, 118);
      g.fillRect(54, 156, w - 108, 5);
      g.font = 'bold 74px Arial';
      g.fillText(dir, w / 2, 277, w - 83);
    } else {
      g.translate(192, 192);
      g.rotate(pi / 4);
      g.fillStyle = '#ffbc1c';
      g.fillRect(-127, -127, 254, 254);
      g.strokeRect(-127, -127, 254, 254);
      g.rotate(-pi / 4);
      g.lineWidth = 27;
      g.beginPath();
      g.moveTo(15, 95);
      g.bezierCurveTo(20, 52, 62, 26, 12, -8);
      g.lineTo(-44, -46);
      g.stroke();
      g.fillStyle = '#171d1f';
      g.beginPath();
      g.moveTo(-70, -73);
      g.lineTo(17, -66);
      g.lineTo(-53, 6);
      g.fill();
    }
  });
  types[key] = [sheet, fol(tex, 0.5)];
  return key;
}
types.rock[1].onBeforeCompile = (sh) => {
  sh.uniforms.rockTex = { value: map };
  sh.vertexShader =
    'varying vec3 stonePos;\n' +
    sh.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\nstonePos=(instanceMatrix*vec4(position,1.)).xyz;',
    );
  sh.fragmentShader =
    'varying vec3 stonePos;uniform sampler2D rockTex;\n' +
    sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
 vec2 u=stonePos.xz+vec2(.46,.813)*stonePos.y;
 vec4 f=texture2D(rockTex,u*.168),n=texture2D(rockTex,u*.043);
 float vein=sin(stonePos.y*20.+n.g*18.+f.a*2.2);
 diffuseColor.rgb*=.49+.59*n.r+.53*f.g+.37*(f.a-.5)+.083*vein;`,
    );
};
function section(i, mat) {
  let g = new T.Group(),
    start = i * 80,
    end = start + 80,
    random = randGen(i * 223 + 6873),
    r = (l, h) => l + random() * (h - l);
  g.add(ground(start, end, mat));
  const batches = {},
    o = new T.Object3D();
  function add(k, x, y, z, w, h, d, ry = 0, c = 0xffffff, rx = 0, rz = 0) {
    o.rotation.set(rx, ry, rz, 'YXZ');
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.updateMatrix();
    (batches[k] ??= []).push([o.matrix.clone(), C(c)]);
  }
  function rect(s, x, y, w, h, d, c) {
    add('box', cx(s) + x, base(s, x) + y, -s, w, h, d, -tangent(s), c);
  }
  function sign(s, x, key, w, h, y, text) {
    let t = base(s, x),
      hd = -tangent(s);
    rect(s, x, y * 0.5 - 0.09, 0.089, y + 0.33, 0.092, 0x60645f);
    add(signTex(key, text), cx(s) + x + sin(hd) * 0.06, t + y, -s + cos(hd) * 0.06, w, h, 1, hd);
  }
  function place(s, x, k, size, c) {
    let y = base(s, x);
    if (y < -13 || (s > 2461 && s < 2560 && Math.abs(x) < 100)) return;
    if (s > -4 && s < 7 && x > 0 && k === 'rock' && size > 0.2) return;
    if (k === 'rock') {
      let dist = Math.abs(x) - width(s);
      if (fork(s) > 0) dist = Math.min(dist, Math.abs(x - fork(s)) - 2.6);
      size = Math.min(size, Math.max(0.056, dist * 0.48));
    }
    const z = -s,
      l = cx(s) + x,
      dir = r(0, 6.28);
    if (k === 'tree') {
      add(
        k,
        l,
        y - 0.53,
        z,
        size * r(0.36, 0.53),
        size,
        1 * size * 0.45,
        dir,
        c,
        0,
        r(-0.063, 0.063),
      );
      if (Math.abs(x) < 13)
        add('shadow', l, y + 0.05, z, 0.51 * size, 0.44 * size, 1, 0, 0xffffff, -pi / 2);
    } else if (k === 'grass') add(k, l, y - 0.086, z, size * r(1.14, 2.2), size, size * 1.58, dir, c);
    else
      add(
        k,
        l,
        y - 0.13 * size,
        z,
        size * r(0.7, 1.6),
        size * r(0.53, 1.26),
        size,
        dir,
        c,
        0,
        r(-0.3, 0.3),
      );
  }
  for (let j = 0; j < 680; j++) {
    let s = r(start, end),
      a = j % 2 ? -1 : 1,
      wood = zone(1570, 3990, 300, s),
      high = zone(3990, 6140, 240, s);
    let edge = width(s),
      x = a * (edge + r(0.72, 5.8) + Math.pow(random(), 2) * 8);
    if (j < 196) {
      x = a * (edge + r(3.8, 53));
      if (a > 0 && fork(s) > 0 && x < fork(s) + 3.8) continue;
      if (a > 0 && s < 38 && s > -6) continue;
      if (a > 0 && wood < 0.6 && random() < 0.79) continue;
      if (noise(s / 48, x / 23) < 0.295 || random() < 0.71 * high) continue;
      if (j % 4 === 0)
        place(s, x, 'rock', r(1.15, 5.2), [0x635750, 0x968478, 0x756559, 0x595349][j % 3]);
      else
        place(
          s,
          x,
          'tree',
          r(4.9, 16.8) * (1 + 0.28 * wood),
          [0x9eb3ba, 0x849699, 0xc4c2ac, 0x72888a, 0xd5bc8b][j % 5],
        );
    } else {
      if (a > 0 && fork(s) > 0 && Math.abs(x - fork(s)) < 3.24) continue;
      if (j % 6 === 0)
        place(
          s,
          x,
          'rock',
          r(0.18, 1.7) * (a > 0 ? 0.54 : 1.34),
          [0xae977f, 0x806f63, 0x716257, 0x988679][Math.floor(r(0, 4))],
        );
      else
        place(
          s,
          x,
          'grass',
          r(0.3, 0.91),
          random() < wood ? 0x789451 : [0xf3c270, 0xefe08d, 0xf9f5ca, 0xc6d295][j % 4],
        );
    }
  }
  for (let j = 0; j < 175; j++) {
    let s = r(start, end),
      a = j % 2 ? -1 : 1,
      x = (width(s) + r(-0.05, 1.41)) * a;
    place(s, x, 'rock', r(0.018, 0.115), [0xab9178, 0x6b6259, 0x9d8c73][j % 3]);
  }
  for (let s = start; s < end; s += 4) {
    const side = width(s) + 0.69;
    if (bridge(s)) {
      const strut = (a, b, w, h, c) => {
        let d = b.clone().sub(a),
          len = d.length(),
          mid = a.clone().lerp(b, 0.5);
        add('box', ...mid.toArray(), w, h, len, Math.atan2(d.x, d.z), c, -Math.asin(d.y / len));
      };
      const point = (step, side, h) => V(cx(s + step) + side * 4.24, y0(s + step) + h, -s - step);
      const rust = 0x993e25,
        edge = 0xb64925;
      if (s % 8 === 0) {
        strut(point(0, -1, 5.78), point(0, 1, 5.78), 0.29, 0.38, rust);
        if (s < 2544) {
          for (let dir of [-1, 1]) {
            strut(point(0, dir, 5.75), point(8, -dir, 5.75), 0.156, 0.17, rust);
            strut(point(0, dir, 0.25), point(8, dir, 5.71), 0.204, 0.23, edge);
            strut(point(0, dir, 5.71), point(8, dir, 0.25), 0.204, 0.23, edge);
          }
        }
      }
      for (let dir of [-1, 1]) {
        let x = dir * 4.24;
        add('box', cx(s) + x, y0(s) + 2.72, -s, 0.294, 6.17, 0.33, 0, rust);
        if (s <= 2480 || s >= 2544) {
          for (let ix = 0; ix < 7; ix++)
            add(
              'box',
              cx(s) + x,
              y0(s) + 0.22 + ix * 0.236,
              -s,
              0.34,
              0.238,
              0.369,
              0,
              ix % 2 ? 0x231f19 : 0xf2b825,
            );
        }
        if (s < 2544) {
          for (let h of [0.57, 1, 5.763, -0.12])
            strut(
              point(0, dir, h),
              point(4, dir, h),
              0.272,
              h > 5 ? 0.345 : 0.19,
              h > 5 ? edge : 0x753720,
            );
          for (let j = 0; j < 4; j++)
            add('box', ...point(j, dir, 0.52).toArray(), 0.095, 1.02, 0.112, 0, 0x8d4326);
        }
      }
      continue;
    }
    if (s % 16 === 0 && s !== 0 && !fork(s))
      for (let a of [-1, 1]) {
        rect(s, side * a, 0.349, 0.117, 0.877, 0.124, 0xf6f0db);
        rect(s, side * a, 0.656, 0.123, 0.153, 0.129, 0x22231f);
        rect(s, side * a, 0.667, 0.078, 0.063, 0.135, a > 0 ? 0xff6308 : 0xffefc0);
      }
    if (!fork(s) && gravel(s) < 0.05 && s > 27 && sin(s / 62) > 0.18) {
      let next = width(s + 4) + 0.79;
      let v = V(cx(s) + side + 0.1, base(s, side + 0.1) + 0.53, -s),
        u = V(cx(s + 4) + next, base(s + 4, next) + 0.53, -s - 4),
        mid = u.clone().lerp(v, 0.5);
      rect(s, side + 0.1, 0.267, 0.1, 0.66, 0.12, 0x78756b);
      add(
        'box',
        ...mid.toArray(),
        0.088,
        0.214,
        u.distanceTo(v) + 0.06,
        Math.atan2(v.x - u.x, 4),
        0xabb0a8,
        Math.atan2(u.y - v.y, 4),
      );
    }
    if (s % 32 === 0 && s > 64 && s < 8350 && !fork(s)) {
      let turn = tangent(s + 18) - tangent(s - 13);
      if (Math.abs(turn) > 0.33)
        sign(s, (side + 0.42) * (turn < 0 ? 1 : -1), turn < 0 ? 'arrow' : 'right', 0.82, 0.84, 1.42);
    }
    if (s % 160 === 0 && gravel(s) < 0.05 && !fork(s) && s > 83)
      sign(s, side + 0.85, 'rn', 0.76, 0.84, 1.59);
  }
  if (i === 0) {
    sign(7.8, 5.77, 'bend', 1.025, 1.025, 1.62);
    sign(42, 5.78, 'rn', 1.01, 1.06, 1.8);
    for (let k = 0; k < 3; k++) sign(73 + k * 14, -5.1, 'right', 0.86, 0.86, 1.5);
    for (let k = 0; k < 7; k++) place(26 + k * 2, 9 + r(0, 8), 'tree', r(5, 9), 0x9daf9e);
  }
  if (i === 5) sign(451, 6.24, 'spur', 3.07, 1.51, 2.39, 'Senda de ripio');
  for (let j = 1; j <= 4; j++) {
    let s = stages[j] - 24;
    if (s >= start && s < end) sign(s, 6.4, 'stage' + j, 3.2, 1.6, 2.36, names[j] || 'Fin de ruta');
  }
  if (i === 105) {
    for (let x of [-4.5, 4.5]) rect(length, x, 2.85, 0.38, 5.85, 0.38, 0x303434);
    add('box', cx(length), y0(length) + 5.33, -length, 9.4, 1.26, 0.35, -tangent(length), 0x171d22);
    types.meta ??= [
      sheet,
      fol(
        paint(1024, 128, (g, w, h) => {
          g.fillStyle = '#f3ac1d';
          g.fillRect(0, 0, w, h);
          g.fillStyle = '#1a2020';
          g.font = 'italic 900 91px Arial';
          g.textAlign = 'center';
          g.fillText('LLEGADA', w / 2, 97);
          for (let a of [0, 800])
            for (let k = 0; k < 28; k++)
              if (((k % 4) + Math.floor(k / 4)) % 2 === 0)
                g.fillRect(a + Math.floor(k / 4) * 32, (k % 4) * 32, 32, 32);
        }),
        0.5,
      ),
    ];
    add(
      'meta',
      cx(length) - sin(tangent(length)) * 0.22,
      y0(length) + 5.33,
      -length + cos(tangent(length)) * 0.22,
      9.35,
      1.24,
      1,
      -tangent(length),
    );
  }
  for (let [key, arr] of Object.entries(batches)) {
    let obj = new T.InstancedMesh(...types[key], arr.length);
    for (let j = 0; j < arr.length; j++) {
      obj.setMatrixAt(j, arr[j][0]);
      obj.setColorAt(j, arr[j][1]);
    }
    obj.castShadow = key !== 'shadow' && key !== 'grass';
    obj.receiveShadow = true;
    obj.name = key;
    g.add(obj);
  }
  return g;
}
// Mantener ocho sectores de 80 m en memoria y liberar los que quedan atrás.
export function scenery(scene) {
  const mat = groundMat(),
    sections = new Map();
  let last = -999;
  return (s) => {
    let i = Math.floor(s / 80);
    if (i === last) return;
    last = i;
    for (let [k, obj] of sections)
      if (k < i - 1 || k > i + 6) {
        scene.remove(obj);
        for (let o of obj.children) {
          if (o.isInstancedMesh) o.dispose();
          else o.geometry.dispose();
        }
        sections.delete(k);
      }
    for (let k = i - 1; k <= i + 6; k++) {
      if (!sections.has(k)) {
        const obj = section(k, mat);
        scene.add(obj);
        sections.set(k, obj);
      }
      for (let obj of sections.get(k).children)
        obj.visible = !['shadow', 'grass'].includes(obj.name) || k <= i + 2;
    }
  };
}
