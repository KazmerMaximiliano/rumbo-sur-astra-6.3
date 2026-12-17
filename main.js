import { studio } from './studio.js';
import { paint, haze } from './scene.js';
import {
  sin,
  cos,
  clamp,
  mix,
  smooth,
  bridge,
  zone,
  stages,
  names,
  length,
  fork,
  y0,
} from './land.js';
import { encounters } from './events.js';
import { initial, ride, hitLimit, topSpeed } from './physics.js';
import { Engine } from './audio.js';
import { scenery } from './scene.js';
import * as T from 'three';
import { assemble, standingHeight } from './vehicle.js';
import { backdrop, base, cx, tangent } from './land.js';
// El terreno avanza hacia -Z. La coordenada X sigue el trazado del camino.
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(40, innerWidth / innerHeight, 0.065, 2800),
  renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
scene.background = new T.Color(0x83afc9);
scene.fog = new T.FogExp2(0xc9d7d7, 0.0042);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
const sun = new T.DirectionalLight(0xffe0b1, 2.47),
  hemi = new T.HemisphereLight(0xc3e1ff, 0xac8a76, 1.52);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  near: 0.1,
  far: 110,
  top: 15,
  bottom: -15,
  left: -15,
  right: 15,
});
sun.shadow.bias = -0.00021;
sun.shadow.normalBias = 0.013;
sun.position.set(24, 27, -31);
scene.add(sun, sun.target, hemi);
const bg = backdrop(scene),
  vehicle = assemble(scene);
const sc = scenery(scene);
sc(0);
const engine = new Engine(),
  events = encounters(scene);
const { bike, wheels, model, helmet, tail, steer, pose } = vehicle;
const $ = (id) => document.getElementById(id);
const garage = studio(scene, renderer, vehicle, $);
function displayBike() {
  state('studio');
  garage.open();
}
function leaveStudio() {
  garage.close();
  reset(false);
}
$('openStudio').onclick = displayBike;
$('leave').onclick = leaveStudio;
const keys = new Set(),
  taps = new Map(),
  angles = [4.92, 6.13, 3.55];
const keyMap = [
  'ArrowLeft',
  'ArrowRight',
  'ArrowUp',
  'ArrowDown',
  'KeyW',
  'KeyA',
  'KeyD',
  'KeyS',
  'Space',
];
const nav = $('nav').getContext('2d'),
  rev = Array.from({ length: 22 }, () => $('rev').appendChild(document.createElement('i')));
const V = (...a) => new T.Vector3(...a),
  decay = (k, dt) => 1 - Math.exp(-k * dt);
const num = (n) => n.toFixed(2).replace('.', ','),
  pad = (n) => String(Math.floor(n)).padStart(2, '0');
const timer = (t) => pad(t / 60) + ':' + pad(t % 60) + ',' + Math.floor((t * 10) % 10);
let a = initial(),
  mode = 'title',
  cam = 0,
  now = 0,
  message = '',
  messageTime = 0,
  icon = 'alert',
  prev = 0,
  navTime = 0,
  frames = 0,
  lastRes = 0,
  failureTime = 0;
let heading = 0,
  pitch = 0,
  zoom = 0,
  bob = 0,
  side = 0,
  transit = 0,
  camY = 0,
  scale = 1;
const tex = paint(350, 350, (g) => {
  g.fillStyle = '#000';
  for (let j = 0; j < 5000; j++) {
    let x = Math.random() * 350,
      y = Math.random() * 350;
    g.globalAlpha = Math.random() * 0.36;
    g.fillRect(x, y, Math.random() * 2, Math.random() * 1.46);
  }
});
for (let h of document.querySelectorAll('h1 span')) {
  h.style.setProperty('--grit', 'url(' + tex.image.toDataURL() + ')');
  h.style.maskImage = 'linear-gradient(black,black), var(--grit)';
  h.style.maskComposite = 'subtract';
}
const ao = [];
for (let i = 0; i < 3; i++) {
  const mat = new T.MeshBasicMaterial({
    map: haze,
    transparent: true,
    color: 0x0a0908,
    opacity: i ? 0.95 : 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3,
  });
  const o = new T.Mesh(new T.PlaneGeometry(i ? 0.389 : 1.09, i ? 0.53 : 2.7), mat);
  scene.add(o);
  ao.push(o);
}
const dust = [];
for (let j = 0; j < 52; j++) {
  let o = new T.Sprite(
    new T.SpriteMaterial({
      map: haze,
      color: j % 2 ? 0xedcd96 : 0xd8b078,
      depthWrite: false,
      transparent: true,
    }),
  );
  o.visible = false;
  dust.push(o);
  scene.add(o);
}
let particle = 0,
  spawn = 0;
function updateFX(dt) {
  if (a.dirt > 0.14 && a.v > 3 && mode === 'ride') {
    spawn += dt * Math.min(55, a.v * 2);
    while (spawn > 1) {
      spawn--;
      let d = dust[particle++ % dust.length];
      d.position.copy(bike.localToWorld(V((Math.random() - 0.5) * 0.21, 0.067, 0.826)));
      d.userData = {
        life: 1,
        x: (Math.random() - 0.5) * 2.3 - a.vx * 0.19,
        y: 0.35 + Math.random() * 0.72,
        size: 0.65 + Math.random(),
      };
      d.visible = true;
    }
  }
  for (let d of dust)
    if (d.visible) {
      let p = d.userData;
      p.life -= dt * 1.31;
      if (p.life <= 0) {
        d.visible = false;
        continue;
      }
      d.position.x += p.x * dt;
      d.position.y += p.y * dt;
      d.position.z += dt * 0.72;
      d.scale.setScalar((1.98 - p.life * 1.72) * p.size);
      d.material.opacity = p.life ** 1.5 * 0.45;
    }
}
function resize() {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  let density =
    Math.min(devicePixelRatio, 1.65, Math.sqrt(2270000 / (innerWidth * innerHeight))) * scale;
  renderer.setPixelRatio(density);
  renderer.setSize(innerWidth, innerHeight);
  prev = 0;
}
addEventListener('resize', resize);
resize();
function notify(str, t = 1.98, sym = 'alert') {
  message = str;
  messageTime = t;
  icon = sym;
}
// Alinear la moto con ambos puntos de contacto y amortiguar la cámara.
function position(dt) {
  let { s, x, v } = a;
  sc(s);
  const rough = a.dirt * clamp(v / 19),
    jump = (sin(s * 1.32) + sin(s * 0.511) + cos(s * 2.83)) * 0.009 * rough;
  const h = base(s, x),
    yaw = tangent(s) + (a.branch ? Math.atan((fork(s + 1) - fork(s - 1)) * 0.5) : 0);
  const front = base(s + 0.716 * cos(yaw), x),
    back = base(s - 0.716 * cos(yaw), x),
    ang = Math.atan2(front - back, 1.435);
  let roll = a.lean + sin(now * 44) * a.damage * 0.079;
  bike.position.set(cx(s) + x, (front + back) / 2 + 0.002, -s);
  bike.rotation.set(ang, -yaw - a.head, 0, 'YXZ');
  model.rotation.z = roll;
  model.position.y = 0.05 * (1 - cos(roll)) + jump;
  for (let o of wheels) o.rotation.x = -a.rolling;
  steer.rotation.y = -a.turn * 0.06;
  const lift = a.stand * (standingHeight - a.compression - 0.63 * jump);
  pose(lift, roll, a.pitch, now, jump);
  tail.emissiveIntensity = a.brake ? 3.52 : 0.68;
  let i = 0;
  for (let o of ao) {
    let l = i === 1 ? -0.7175 : i === 2 ? 0.7175 : 0;
    o.position.set(
      bike.position.x - sin(yaw + a.head) * l,
      bike.position.y + 0.011 - l * sin(ang),
      bike.position.z + cos(yaw + a.head) * l,
    );
    o.rotation.set(-Math.PI / 2 + ang, -yaw - a.head, 0, 'YXZ');
    i++;
  }
  const title = mode === 'title',
    portrait = camera.aspect <= 1;
  let rad = angles[cam],
    speed = clamp(v / topSpeed);
  const path = tangent(s + 3.1) + (a.branch ? (fork(s + 4) - fork(s - 2)) / 6 : 0);
  heading = mix(heading, path + a.head * 0.333, decay(6.75, dt));
  side = mix(side, a.vx * 0.052, decay(6, dt));
  bob = mix(bob, rough, decay(7, dt));
  pitch = mix(pitch, Math.atan((y0(s + 9) - y0(s - 3)) / 12), decay(5.7, dt));
  zoom = mix(zoom, rad, decay(6.25, dt));
  camY = mix(camY, h, decay(14, dt));
  const dist = zoom + 0.56 * speed,
    mag = clamp(camera.aspect / 1.57, 0.68, 1.13),
    shake = (Math.random() - 0.5) * (a.damage * 0.225 + 0.034 * rough);
  const chase = V(
    bike.position.x - sin(heading) * dist - side + shake,
    camY + 2.52 + 0.28 * a.stand + (zoom - 4.92) * 0.36 - dist * pitch + shake + speed * 0.18,
    bike.position.z + cos(heading) * dist,
  );
  const target = V(
    bike.position.x + sin(heading) * 2.62 + side * 0.46,
    camY + 0.917 + 0.09 * a.stand + pitch * 2.6 + 0.04 * speed + shake * 0.2,
    bike.position.z - cos(heading) * 2.62,
  );
  const drift = sin(now * 0.23) * 0.033;
  let scaleIntro = portrait
    ? clamp(0.74 / camera.aspect, 1.19, 1.82)
    : Math.max(1, 1.53 / camera.aspect);
  const startPos = portrait
    ? V(2 - 2.72 * scaleIntro, 1.16 + 0.342 * scaleIntro, 2.55 * scaleIntro)
    : V(2 - 3.06 * scaleIntro + drift, 1.12 + 0.26 * (scaleIntro - 1), 2.71 * scaleIntro + drift);
  const center = portrait
    ? V(2, 1.223, 0)
    : V(2 - 0.472 * scaleIntro * mag, 1.061 + 0.01 * sin(now * 0.5), -0.842 * scaleIntro * mag);
  const blend = title ? 0 : smooth(0, 0.77, transit);
  camera.position.copy(startPos.lerp(chase, blend));
  camera.lookAt(center.lerp(target, blend));
  camera.rotateZ((roll * 0.063 + shake * 0.052) * blend);
  camera.fov = mix(portrait ? 46 : 44, 51 + speed * 7.7 + (portrait ? 6 : 0), blend);
  camera.updateProjectionMatrix();
  sun.target.position.set(bike.position.x, h, -s - 3);
  sun.position.copy(sun.target.position).add(V(24, 27 - 8 * smooth(5000, 8000, s), -31));
  sun.updateMatrixWorld();
  sun.target.updateMatrixWorld();
  const forest = zone(1770, 3640, 320, s),
    alpine = zone(4180, 6030, 520, s),
    eve = smooth(5500, 8060, s);
  scene.fog.density = 0.0042 + forest * 0.0032 - alpine * 0.00074;
  scene.fog.color
    .set(0xc9d7d7)
    .lerp(new T.Color(0xaebfba), forest)
    .lerp(new T.Color(0xffc996), eve);
  sun.color.set(0xffe0b1).lerp(new T.Color(0xffac69), eve);
  sun.intensity = 2.47 - forest * 0.58;
  hemi.intensity = 1.52 - forest * 0.13 - eve * 0.23;
  bg(camera, now, s);
  updateFX(dt);
}
function minimap() {
  let ctx = nav,
    s = a.s;
  ctx.clearRect(0, 0, 520, 440);
  let dist = 171,
    fx = cx(s) + a.x;
  function project(q, x = 0) {
    let y = q - s;
    return [254 + 1.878 * (cx(q) + x - fx), 337 - 1.74 * y];
  }
  ctx.save();
  let grad = ctx.createRadialGradient(250, 273, 12, 250, 273, 226);
  grad.addColorStop(0, '#0a151fb3');
  grad.addColorStop(1, '#0a151f00');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 520, 440);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  function route(spur) {
    ctx.beginPath();
    for (let i = -48; i <= dist; i += 2) {
      let q = Math.min(length, s + i);
      let [x, y] = project(q, spur ? fork(q) : 0);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#141e21ae';
    ctx.lineWidth = spur ? 12 : 21;
    ctx.stroke();
    ctx.strokeStyle = spur ? '#ffb944' : '#fff8df';
    ctx.lineWidth = spur ? 6 : 11;
    ctx.stroke();
  }
  if (s > 280 && s < 1215) route(true);
  route(false);
  const dot = (x, y, c, r) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.strokeStyle = '#16202a';
    ctx.lineWidth = 4;
    ctx.stroke();
  };
  for (let e of events.events) {
    if (e.s < s - 2 || e.s > s + dist || e.hit) continue;
    if ((e.branch || fork(e.s) > 4) && e.branch !== a.branch) continue;
    let [x, y] = project(e.s, e.branch ? fork(e.s) : 0);
    dot(x + Math.sign(e.x - (e.branch ? fork(e.s) : 0)) * 14, y, '#ff7247', 10);
  }
  if (length - s < dist) dot(...project(length), '#edad13', 14);
  let mask = ctx.createLinearGradient(0, 0, 0, 440);
  mask.addColorStop(0, '#0000');
  mask.addColorStop(0.26, '#000');
  mask.addColorStop(0.85, '#000');
  mask.addColorStop(1, '#0000');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = mask;
  ctx.fillRect(0, 0, 520, 440);
  ctx.globalCompositeOperation = 'source-over';
  ctx.translate(254, 337);
  ctx.rotate(tangent(s) + a.head);
  ctx.beginPath();
  ctx.moveTo(0, -32);
  ctx.lineTo(22, 22);
  ctx.lineTo(0, 12);
  ctx.lineTo(-22, 22);
  ctx.closePath();
  ctx.strokeStyle = '#13242f';
  ctx.lineWidth = 9;
  ctx.stroke();
  ctx.fillStyle = '#ffb522';
  ctx.fill();
  ctx.restore();
}
function label(k, s) {
  if ($(k).textContent !== String(s)) $(k).textContent = s;
}
function instruments(near) {
  label('speed', Math.round(a.v * 3.6));
  label('gear', a.gear || 'N');
  label('timer', timer(a.time));
  label('km', num(a.s / 1000) + ' KM');
  label(
    'surface',
    bridge(a.s) ? 'Madera' : a.off ? 'Banquina' : a.dirt > 0.49 ? 'Ripio' : 'Asfalto',
  );
  $('advance').style.width = (100 * a.s) / length + '%';
  label('counter', a.stage + 1 + ' / 4');
  label('name', names[a.stage]);
  let lit = Math.ceil((a.rpm / 8450) * 22);
  rev.forEach((el, j) => {
    if ((el.className === 'lit') !== j < lit) el.className = j < lit ? 'lit' : '';
  });
  label('numHits', a.hits + ' / ' + hitLimit);
  $('health').dataset.risk = a.hits;
  const warn = near && near.s - a.s < Math.max(44, (a.v - near.v) * 2.24);
  let text = '',
    sym = 'alert';
  if (messageTime > 0 && (a.damage > 0 || !warn || near.s - a.s > 34)) {
    text = message;
    sym = icon;
  } else if (a.s > 375 && a.s < 499 && !warn) {
    text = 'Desvío de ripio a la derecha';
    sym = 'road';
  } else if (warn) {
    text = near.k + '  ·  ' + Math.ceil(near.s - a.s) + ' m';
  } else if (a.s >= 2450 && a.s < 2484) {
    text = 'Puente del Bosque';
    sym = 'road';
  } else if (a.s > length - 156) {
    text = 'Llegada a ' + Math.ceil(length - a.s) + ' m';
    sym = 'flag';
  }
  $('notice').hidden = !text;
  if (text) {
    label('note', text);
    $('symbol').setAttribute('href', '#' + sym);
  }
  $('tip').hidden = a.s > 4 || a.gas;
  if (now > navTime) {
    minimap();
    navTime = now + 0.038;
  }
  $('flash').style.opacity = a.damage > 0.52 ? 0.61 : 0;
}
const touch = document.querySelectorAll('.touch');
function clearKeys() {
  keys.clear();
  taps.clear();
  for (let b of touch) b.classList.remove('on');
}
function overlay(id) {
  $('modal').hidden = !id;
  for (let key of ['manual', 'stopped', 'finish']) $(key).hidden = key !== id;
  document.activeElement?.blur();
}
function state(m) {
  mode = m;
  $('breakdown').hidden = m !== 'broken';
  document.body.classList.toggle('lost', m === 'broken');
  $('studio').hidden = m !== 'studio';
  $('help').hidden = m !== 'title';
  $('intro').hidden = mode !== 'title';
  $('hud').hidden = m !== 'ride';
  $('pause').hidden = m !== 'ride';
  $('tools').hidden = m !== 'ride' && m !== 'title';
  if (m !== 'ride') {
    clearKeys();
    engine.tick(false, 0, 1100, 0, 0, 0);
    $('flash').style.opacity = 0;
  }
  if (m === 'pause') label('where', names[a.stage] + '   /   ' + num(a.s / 1000) + ' KM');
  overlay(m === 'pause' ? 'stopped' : m === 'end' ? 'finish' : null);
  prev = 0;
  lastRes = performance.now();
  frames = 0;
}
function reset(play) {
  engine.clearBreakdown();
  failureTime = 0;
  a = initial();
  events.reset();
  clearKeys();
  for (let p of dust) p.visible = false;
  messageTime = 0;
  transit = 0;
  heading = pitch = side = camY = 0;
  zoom = angles[cam];
  navTime = 0;
  if (play) engine.init();
  state(play ? 'ride' : 'title');
  position(0);
}
function finish() {
  let best = 0;
  try {
    best = Number(localStorage.getItem('rumbo-sur-2:mejor'));
    if (!best || a.time < best) localStorage.setItem('rumbo-sur-2:mejor', a.time);
  } catch {}
  const list = [
    ['Tiempo de viaje', timer(a.time)],
    ['Mejor tiempo', timer(Math.min(best || a.time, a.time))],
    ['Velocidad máxima', Math.round(a.peak * 3.6) + ' km/h'],
    ['Obstáculos esquivados', a.clean],
    ['Mejor racha', a.combo],
    ['Impactos', a.hits],
    ['Desvío del lago', a.shortcut > 300 ? 'Recorrido' : 'Sin recorrer'],
  ];
  $('stats').replaceChildren();
  for (let [name, value] of list) {
    let row = document.createElement('div'),
      b = document.createElement('b');
    row.textContent = name;
    b.textContent = value;
    row.appendChild(b);
    $('stats').appendChild(row);
  }
  state('end');
}
function pause() {
  if (!$('manual').hidden) {
    overlay(mode === 'pause' ? 'stopped' : null);
    return;
  }
  if (mode === 'ride') state('pause');
  else if (mode === 'pause') {
    engine.init();
    state('ride');
  }
}
function sound() {
  engine.init();
  engine.enabled = !engine.enabled;
  $('speaker').setAttribute('href', engine.enabled ? '#audio' : '#mute');
  $('sound').setAttribute('aria-label', engine.enabled ? 'Silenciar' : 'Activar sonido');
}
function full() {
  try {
    const p = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen();
    p?.catch(() => {});
  } catch {}
}
if (!document.fullscreenEnabled) $('fullscreen').hidden = true;
for (let b of ['start', 'again', 'restart', 'retry']) $(b).onclick = () => reset(true);
for (let b of ['menu', 'quit', 'exitRide']) $(b).onclick = () => reset(false);
$('pause').onclick = $('continue').onclick = $('back').onclick = pause;
$('help').onclick = $('pauseHelp').onclick = () => overlay('manual');
$('sound').onclick = () => {
  sound();
  $('sound').blur();
};
$('fullscreen').onclick = () => {
  full();
  $('fullscreen').blur();
};
for (let b of touch) {
  const off = (e) => {
    taps.delete(e.pointerId);
    b.classList.remove('on');
  };
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    taps.set(e.pointerId, b.dataset.key);
    b.classList.add('on');
  };
  b.onpointerup = b.onpointercancel = b.onlostpointercapture = off;
  b.oncontextmenu = (e) => e.preventDefault();
}
addEventListener('keydown', (e) => {
  let k = e.code;
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if ((k === 'Enter' || k === 'Space') && e.target.tagName === 'BUTTON') return;
  if (keyMap.includes(k)) e.preventDefault();
  if (mode === 'broken') {
    if (!e.repeat && failureTime > 0.8) {
      if (k === 'Enter') reset(true);
      if (k === 'Escape') reset(false);
      if (k === 'KeyM') {
        sound();
        if (!engine.enabled) engine.clearBreakdown();
      }
    }
    return;
  }
  if (mode === 'studio') {
    if (k === 'Escape') leaveStudio();
    else if (!e.repeat || k.startsWith('Arrow')) garage.keypress(k);
    return;
  }
  if (e.repeat) return;
  if (k === 'Escape' || k === 'KeyP') {
    pause();
    return;
  }
  if (k === 'KeyM') {
    sound();
    return;
  }
  if (k === 'KeyF') {
    full();
    return;
  }
  if (!$('manual').hidden) {
    if (k === 'Enter') pause();
    return;
  }
  if (mode === 'title' && k === 'KeyV') {
    displayBike();
    return;
  }
  if (mode === 'title' && ['Enter', 'Space', 'KeyW', 'ArrowUp'].includes(k)) reset(true);
  if (mode === 'end' && k === 'Enter') reset(true);
  if (mode === 'pause' && k === 'Enter') pause();
  if (mode !== 'ride') return;
  if (k === 'KeyC') {
    cam = (cam + 1) % angles.length;
    notify(['Cámara normal', 'Cámara lejana', 'Cámara cercana'][cam], 1.3, 'road');
  }
  if (k === 'KeyR') {
    a.x = a.branch ? fork(a.s) : 1.73;
    a.stand = a.compression = a.lean = a.vx = a.turn = a.head = a.v = 0;
    a.damage = 0;
    camY = base(a.s, a.x);
    notify('De vuelta en el camino', 1.3, 'road');
  }
  keys.add(k);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => {
  if (mode === 'ride') pause();
  clearKeys();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && mode === 'ride') pause();
});
// Integrar el manejo en pasos de hasta 10 ms, incluso en pantallas lentas.
function update(dt) {
  const down = (...list) => list.some((k) => keys.has(k) || [...taps.values()].includes(k));
  const input = {
    up: down('ArrowUp', 'KeyW'),
    down: down('Space', 'KeyS', 'ArrowDown'),
    left: down('ArrowLeft', 'KeyA'),
    right: down('ArrowRight', 'KeyD'),
  };
  messageTime -= dt;
  transit += dt;
  let branch = a.branch;
  for (let t = 0; t < dt && !a.broken; t += 0.01) {
    ride(a, input, Math.min(dt - t, 0.01), events, notify, (broken) => {
      engine.impact();
      if (broken) engine.breakdown();
    });
  }
  if (a.broken) {
    failureTime = 0;
    label(
      'failurePlace',
      names[a.stage] + '   /   ' + num(a.s / 1000) + ' km   /   ' + timer(a.time),
    );
    state('broken');
    return;
  }
  if (!branch && a.branch) notify('Senda del lago  ·  Ripio', 2.16, 'peak');
  if (a.stage < 3 && a.s >= stages[a.stage + 1]) {
    a.stage++;
    notify(names[a.stage] + '  ·  ' + (a.stage % 2 ? 'Ripio' : 'Asfalto'), 2.55, 'flag');
  }
  if (a.s >= length) finish();
}
function draw(t) {
  requestAnimationFrame(draw);
  if (document.hidden) return;
  if (mode === 'broken' && failureTime > 3.1 && prev > 0) return;
  if ((mode === 'pause' || mode === 'end') && prev > 0) return;
  if (mode === 'title' && t - prev < 40) return;
  let dt = prev ? Math.min((t - prev) * 0.001, 0.096) : 0.016;
  prev = t;
  now += dt;
  if (mode === 'studio') {
    garage.draw(dt);
    return;
  }
  if (mode === 'ride') update(dt);
  position(dt);
  const near = events.view(a.s, a.branch);
  if (mode === 'broken') {
    failureTime += dt;
    const f = smooth(0, 2.65, failureTime),
      side = a.x > 0 ? -1 : 1;
    const orbitY = tangent(a.s) + side * f * 0.9;
    const rad = 4.85 - 1.49 * f;
    const aim = bike.position.clone().add(V(0, 0.89, 0));
    const pull = V(
      bike.position.x - sin(orbitY) * rad,
      bike.position.y + 2.19 - f * 0.87,
      bike.position.z + cos(orbitY) * rad,
    );
    const k = smooth(0, 0.84, failureTime);
    camera.position.lerp(pull, k);
    const forward = camera.getWorldDirection(V()).multiplyScalar(4.42).add(camera.position);
    camera.lookAt(forward.lerp(aim, k));
    camera.rotateZ(-side * 0.086 * f);
    model.rotation.z = a.lean * (1 - k) + side * 0.092 * k;
    pose(a.stand * (standingHeight - a.compression) * (1 - k), model.rotation.z, 0, now);
    helmet.rotation.x = -0.043 - 0.24 * k;
    a.damage = Math.max(0, a.damage - dt);
  }
  if (mode === 'ride') {
    instruments(near);
    engine.tick(true, a.v, a.rpm, a.gas, a.dirt, near?.v ? clamp(1 - (near.s - a.s) / 21) : 0);
  }
  renderer.render(scene, camera);
  if (!window.ready) {
    window.ready = true;
    $('load').hidden = true;
  }
  if (mode === 'ride' && ++frames > 4 && t - lastRes > 2380) {
    const rate = (frames * 1000) / (t - lastRes);
    if (rate < 38 && scale > 0.71) {
      scale *= 0.85;
      resize();
    }
    lastRes = t;
    frames = 0;
  }
}
reset(false);
requestAnimationFrame(draw);
