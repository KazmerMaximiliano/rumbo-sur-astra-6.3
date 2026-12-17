import * as T from 'three';
import { standingHeight } from './vehicle.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { paint, haze } from './scene.js';

// El visor tiene cámara, iluminación y sombras propias. La moto se mueve entre escenas.
export function studio(world, renderer, vehicle, $) {
  const { bike, model, rider, pose, steer, wheels } = vehicle;
  const room = new T.Scene();
  const camera = new T.PerspectiveCamera(32, 1, 0.021, 55);
  const drag = $('orbit'),
    orbit = new OrbitControls(camera, drag);
  orbit.maxPolarAngle = Math.PI * 0.505;
  orbit.minPolarAngle = 0.17;
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.105;
  orbit.rotateSpeed = 0.68;
  orbit.zoomSpeed = 1.14;
  orbit.minDistance = 0.35;
  orbit.maxDistance = 15;
  orbit.autoRotateSpeed = 0.7;
  orbit.maxTargetRadius = 1.2;
  orbit.enabled = false;
  room.background = paint(4, 1024, (g, w, h) => {
    let gradient = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [
      [0, '#adb8bf'],
      [0.26, '#d1d7db'],
      [0.54, '#e3e5e4'],
      [0.72, '#c4cace'],
      [1, '#aab5bc'],
    ])
      gradient.addColorStop(t, c);
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
  });
  room.environment = paint(1024, 512, (g, w, h) => {
    let gradient = g.createLinearGradient(0, 0, 0, h);
    for (const [t, c] of [
      [0, '#ced6de'],
      [0.27, '#69717b'],
      [0.44, '#151921'],
      [0.51, '#353947'],
      [0.55, '#8e9299'],
      [0.67, '#76777c'],
      [1, '#5b6064'],
    ])
      gradient.addColorStop(t, c);
    g.fillStyle = gradient;
    g.fillRect(0, 0, w, h);
    for (const [x, y, l, k] of [
      [92, 28, 208, 116],
      [180, 165, 92, 86],
      [410, 130, 37, 155],
      [493, 103, 23, 155],
      [735, 87, 195, 146],
      [700, 66, 15, 200],
      [950, 125, 16, 130],
    ]) {
      g.fillStyle = '#fff';
      g.fillRect(x, y, l, k);
    }
  });
  room.environment.mapping = T.EquirectangularReflectionMapping;
  room.environmentIntensity = 1.06;
  const key = new T.DirectionalLight(0xfff4e9, 2.45);
  key.position.set(-3.6, 6, -2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, {
    left: -1.7,
    right: 1.7,
    top: 1.7,
    bottom: -1.7,
    near: 0.2,
    far: 16,
  });
  key.shadow.normalBias = 0.0013;
  key.shadow.bias = -0.00017;
  key.shadow.radius = 2;
  const rim = new T.DirectionalLight(0xd7e9ff, 2.9);
  rim.position.set(3, 2.2, 3.2);
  const bounce = new T.DirectionalLight(0xfff7ed, 1.1);
  bounce.position.set(2, 2, -3.1);
  room.add(key, rim, bounce, new T.HemisphereLight(0xe1ecff, 0xe8dbd2, 1.13));
  const floor = new T.Mesh(
    new T.PlaneGeometry(30, 30),
    new T.ShadowMaterial({ opacity: 0.255, color: 0x1c2832, depthWrite: false }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  floor.position.y = -0.003;
  room.add(floor);
  for (const [z, w, d, o] of [
    [0, 1.78, 3.08, 0.21],
    [0, 0.82, 2.72, 0.25],
    [-0.7175, 0.369, 0.61, 0.91],
    [0.7175, 0.402, 0.621, 0.91],
  ]) {
    const a = new T.Mesh(
      new T.PlaneGeometry(w, d),
      new T.MeshBasicMaterial({
        map: haze,
        color: 0x13171f,
        transparent: true,
        opacity: o,
        depthWrite: false,
      }),
    );
    a.position.set(0, -0.001, z);
    a.rotation.x = -Math.PI / 2;
    room.add(a);
  }
  const turntable = new T.Mesh(
    new T.PlaneGeometry(3.38, 3.38),
    new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      map: paint(1536, 1536, (g, w) => {
        g.translate(w / 2, w / 2);
        g.strokeStyle = '#47546163';
        g.lineWidth = 2.1;
        g.beginPath();
        g.arc(0, 0, 686, 0, Math.PI * 2);
        g.stroke();
        for (let k = 0; k < 180; k++) {
          g.rotate(Math.PI / 90);
          g.lineWidth = k % 15 ? 1.7 : 4;
          g.beginPath();
          g.moveTo(0, 694);
          g.lineTo(0, k % 15 ? 702 : 719);
          g.stroke();
        }
        for (let i of [0, Math.PI]) {
          g.strokeStyle = '#d1840b';
          g.lineWidth = 8;
          g.beginPath();
          g.arc(0, 0, 686, i - 0.145, i + 0.145);
          g.stroke();
        }
      }),
    }),
  );
  turntable.position.y = -0.004;
  turntable.rotation.x = -Math.PI / 2;
  room.add(turntable);
  let dirty = true,
    standing = false,
    progress = 0;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.fov = 32;
    camera.updateProjectionMatrix();
    dirty = true;
  }
  function stopSpin() {
    orbit.autoRotate = false;
    $('spin').setAttribute('aria-pressed', 'false');
  }
  function home() {
    stopSpin();
    const h = rider.visible ? 0.907 : 0.71;
    const radius = Math.max(rider.visible ? 4.79 : 4.4, 4.65 / camera.aspect);
    orbit.maxDistance = Math.max(radius * 1.48, 10);
    orbit.target.set(0, h, 0);
    orbit.cursor.copy(orbit.target);
    camera.position.set(-0.823, 0.163, -0.546).normalize().multiplyScalar(radius).add(orbit.target);
    orbit.enableDamping = false;
    orbit.update();
    orbit.enableDamping = true;
    dirty = true;
  }
  function showRider(visible, raised = standing) {
    standing = raised;
    if (!rider.visible || !visible) {
      progress = Number(standing);
      pose(standingHeight * progress);
    }
    rider.visible = visible;
    $('solo').setAttribute('aria-pressed', String(!visible));
    $('rider').setAttribute('aria-pressed', String(visible && !standing));
    $('standing').setAttribute('aria-pressed', String(visible && standing));
    dirty = true;
  }
  function open() {
    room.add(bike);
    bike.position.set(0, 0, 0);
    bike.rotation.set(0, 0, 0);
    model.rotation.z = 0;
    model.position.y = 0;
    wheels.forEach((w) => (w.rotation.x = 0));
    steer.rotation.y = 0;
    standing = false;
    progress = 0;
    pose();
    vehicle.tail.emissiveIntensity = 0.63;
    orbit.enabled = true;
    showRider(true);
    resize();
    home();
  }
  function close() {
    orbit.enabled = false;
    stopSpin();
    showRider(true);
    world.add(bike);
  }
  function zoom(factor) {
    const radius = T.MathUtils.clamp(
      orbit.getDistance() * factor,
      orbit.minDistance,
      orbit.maxDistance,
    );
    camera.position.sub(orbit.target).setLength(radius).add(orbit.target);
    orbit.update();
    dirty = true;
  }
  $('solo').onclick = () => showRider(false);
  $('rider').onclick = () => showRider(true, false);
  $('standing').onclick = () => showRider(true, true);
  $('resetView').onclick = home;
  $('plus').onclick = () => zoom(0.81);
  $('minus').onclick = () => zoom(1 / 0.81);
  $('spin').onclick = () => {
    orbit.autoRotate = !orbit.autoRotate;
    $('spin').setAttribute('aria-pressed', String(orbit.autoRotate));
  };
  orbit.addEventListener('change', () => (dirty = true));
  orbit.addEventListener('start', stopSpin);
  drag.addEventListener('dblclick', home);
  addEventListener('resize', () => {
    if (orbit.enabled) {
      resize();
      home();
    }
  });
  function keypress(k) {
    if (k === 'KeyV') showRider(!rider.visible);
    if (k === 'KeyR') home();
    if (k === 'Equal' || k === 'NumpadAdd') zoom(0.81);
    if (k === 'Minus' || k === 'NumpadSubtract') zoom(1 / 0.81);
    if (k.startsWith('Arrow')) {
      stopSpin();
      const q = new T.Spherical().setFromVector3(camera.position.clone().sub(orbit.target));
      if (k === 'ArrowLeft') q.theta -= 0.21;
      if (k === 'ArrowRight') q.theta += 0.21;
      if (k === 'ArrowUp') q.phi -= 0.13;
      if (k === 'ArrowDown') q.phi += 0.13;
      camera.position.setFromSpherical(q).add(orbit.target);
      orbit.update();
      dirty = true;
    }
  }
  function draw(dt) {
    orbit.update(dt);
    if (progress !== Number(standing)) {
      const step = reducedMotion.matches ? 1 : dt / 0.58;
      progress = T.MathUtils.clamp(progress + (standing ? step : -step), 0, 1);
      pose(standingHeight * T.MathUtils.smoothstep(progress, 0, 1));
      dirty = true;
    }
    $('studioTip').hidden = orbit.getDistance() < 4.04;
    if (dirty) {
      renderer.render(room, camera);
      dirty = false;
    }
  }
  return { open, close, draw, keypress };
}
