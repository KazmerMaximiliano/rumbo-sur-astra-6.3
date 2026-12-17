import * as T from 'three';
export const pi = Math.PI,
  sin = Math.sin,
  cos = Math.cos,
  abs = Math.abs,
  max = Math.max,
  min = Math.min,
  clamp = (x, l = 0, h = 1) => max(l, min(h, x)),
  mix = (a, b, t) => a + (b - a) * t,
  smooth = (l, h, v) => {
    let x = clamp((v - l) / (h - l));
    return x * x * (3 - 2 * x);
  },
  zone = (a, b, w, s) => smooth(a - w, a + w, s) * (1 - smooth(b - w, b + w, s));
export const randGen = (n) => () => {
  n = (Math.imul(1664525, n) + 1013904223) | 0;
  return (n >>> 0) / 4294967296;
};
const random = randGen(17873),
  arr = Float32Array.from({ length: 65536 }, random);
export function noise(x, y, mask = 255) {
  let i = Math.floor(x),
    j = Math.floor(y);
  x -= i;
  y -= j;
  x *= x * (3 - 2 * x);
  y *= y * (3 - 2 * y);
  const u = i & mask,
    v = (i + 1) & mask,
    l = (j & mask) * 256,
    h = ((j + 1) & mask) * 256;
  return mix(mix(arr[l + u], arr[l + v], x), mix(arr[h + u], arr[h + v], x), y);
}
function texture() {
  const w = 512,
    data = new Uint8Array(w * w * 4);
  for (let y = 0, i = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      let a = 0,
        b = 0;
      for (let n = 4, k = 0; n <= 256; n *= 2, k++) {
        let f = noise((x * n) / w, (y * n) / w, n - 1);
        a += f * (0.481 * 0.535 ** k);
        b += abs(f - 0.5) * (0.67 * 0.69 ** k);
      }
      data[i++] = 255 * clamp(a);
      data[i++] = 255 * clamp(b);
      data[i++] = 255 * random();
      data[i++] = 255 * noise(x / 4, y / 4, 127);
    }
  let t = new T.DataTexture(data, w, w);
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.generateMipmaps = true;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}
export const map = texture();
const sun = new T.Vector3(0.56, 0.267, -0.935).normalize(),
  common = { tex: { value: map }, light: { value: sun }, time: { value: 0 }, late: { value: 0 } };
const glbase = `
 uniform vec3 light;uniform sampler2D tex; uniform float time,late;
 varying vec3 p;
 vec4 N(vec2 q){return texture2D(tex,q);}
 vec3 mist(vec3 dir){
 float towards=pow(max(dot(dir,light),0.),5.);
 return mix(vec3(.71,.814,.84),vec3(1.,.82,.65),towards*.97+late*.22);
 }
`;
function sky(scene) {
  let mesh = new T.Mesh(
    new T.SphereGeometry(2400, 42, 28),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: common,
      vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
      fragmentShader:
        glbase +
        `
 void main(){
 vec3 ray=normalize(p);vec3 source=normalize(light-vec3(0.,late*.155,0.));
 float h=max(ray.y,0.),a=max(dot(ray,source),0.),r=distance(ray,source);
 vec3 horizon=mist(ray);
 vec3 col=mix(horizon,mix(vec3(.079,.357,.575),vec3(.14,.255,.443),late),pow(smoothstep(-.075,.83,h),.53));
 col+=vec3(.92,.59,.28)*pow(a,9.)*.32;
 vec2 u=ray.xz/(h+.035)*.072+vec2(time*.00032,.671);
 float f=N(u).r*.74+N(u*vec2(1.1,3.3)).r*.26;
 float g=N(u*.28+vec2(.23)).r;
 float cl=smoothstep(.395,.67,f*.72+g*.28)*smoothstep(.003,.13,h);
 vec3 cloud=mix(vec3(1.,.966,.862),vec3(.48,.625,.717),smoothstep(.49,.79,f)*.86);
 cloud+=vec3(.35,.205,.077)*pow(a,7.);cloud.gb-=late*vec2(.106,.158);
 col=mix(col,cloud,cl); col+=vec3(1.,.67,.32)*(.12*pow(a,29.)+.41*pow(a,260.)+.16*pow(a,1340.));
 col=mix(col,vec3(1.,1.,.938),1.-smoothstep(.022,.023,r));gl_FragColor=vec4(col,1.);
 }`,
    }),
  );
  mesh.renderOrder = -100;
  scene.add(mesh);
  return mesh;
}
function range(scene, layer) {
  const geo = new T.BufferGeometry(),
    n = 1110,
    d = 72,
    verts = [],
    idx = [];
  for (let j = 0; j <= d; j++)
    for (let i = 0; i <= n; i++) {
      let a = (2 * pi * i) / n,
        t = j / d,
        r = 430 + layer * 607 + t * 540,
        u = sin(a),
        v = -cos(a);
      let x = r * u,
        y = r * v;
      let peak = layer
        ? 0.166 + 0.135 * noise(u * 6, v * 6)
        : 0.089 + 0.087 * noise(u * 5 + 2, v * 5);
      if (layer) {
        for (let [bearing, h, w] of [
          [-0.66, 0.151, 0.3],
          [-0.29, 0.19, 0.22],
          [-0.12, 0.067, 0.12],
          [0.55, 0.136, 0.145],
          [0.737, 0.216, 0.21],
          [0.84, 0.164, 0.157],
          [1.15, 0.096, 0.2],
          [1.62, 0.12, 0.21],
        ])
          peak += h * max(0, 1 - abs(Math.atan2(sin(a - bearing), cos(a - bearing))) / w);
        peak -= 0.086 * smooth(0, 0.22, u) * (1 - smooth(0.26, 0.52, u));
      }
      let crest = 0.53 + 0.13 * sin(8 * a) + 0.12 * cos(11 * a);
      let dist = abs(t - crest);
      let z = peak * r * (1.0 - 2.32 * dist);
      let amp = layer ? 93 : 42;
      for (let f of [1 / 146, 1 / 71, 1 / 34, 1 / 16, 1 / 8, 1 / 4]) {
        z += amp * (0.415 - abs(noise((x + 50 * layer) * f, y * f) - 0.5) * 1.82);
        amp *= 0.53;
      }
      if (!layer) z *= 0.83;
      verts.push(x, j === 0 ? -65 : z * 0.629, y);
      if (j && i) {
        let k = j * (n + 1) + i;
        idx.push(k - n - 2, k - 1, k, k - n - 2, k, k - n - 1);
      }
    }
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  let mat = new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: common,
    vertexShader: `varying vec3 p;varying vec3 nor;void main(){p=position;nor=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`,
    fragmentShader:
      glbase +
      `
 varying vec3 nor;
 void main(){
 vec3 dir=normalize(p);
 vec2 q=(p.xz+vec2(.47,-.93)*p.y);
 vec4 broad=N(q*.005),rid=N(q*.029),fine=N(q*.217);
 vec3 nn=normalize(nor)*sign(nor.y);
 vec3 n=normalize(mix(normalize(cross(dFdx(p),dFdy(p))),nn,.73)+.28*vec3(rid.a-.5,fine.a-.5,broad.a-.5));
 float rock=(rid.g*.5+fine.g*.41+broad.r*.61);
 float shade=clamp(dot(n,normalize(vec3(-.75,.45,.34)))*.9+.1,0.,1.);
 float ice=smoothstep(.138,.18,p.y/length(p.xz)+.16*(broad.g-.45)+.25*(rid.r-.52)+.085*(fine.g-.4)+.134*(n.y-.537));
 vec3 stone=mix(vec3(.148,.214,.265),vec3(.6,.49,.431),shade)*(.53+.56*rock);
 vec3 snow=mix(vec3(.609,.748,.83),vec3(1.149,1.056,.939),shade*.97);
 vec3 forest=mix(vec3(.056,.164,.185),vec3(.34,.377,.235),shade)*(.40+.65*rock);
 vec3 col=mix(mix(forest,stone,smoothstep(.03,.129,dir.y+(rock-.79)*.16)),snow,ice);
 float haze=.14+smoothstep(650.,1200.,length(p))*.11+.36*exp(-dir.y*9.);
 col=mix(col,mist(dir),clamp(haze,0.,.86));col+=vec3(.173,.111,.056)*pow(max(0.,dot(dir,light)),26.);
 gl_FragColor=vec4(col,1.);
 }`,
  });
  let mesh = new T.Mesh(geo, mat);
  scene.add(mesh);
  return mesh;
}
export function backdrop(scene) {
  const bg = [sky(scene), range(scene, 0), range(scene, 1)];
  const water = new T.Mesh(
    new T.PlaneGeometry(2800, 2800),
    new T.ShaderMaterial({
      uniforms: common,
      vertexShader: `varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
      fragmentShader:
        glbase +
        `
 void main(){vec3 d=normalize(p-cameraPosition);
 float f=N(p.xz*vec2(.01,.105)+time*.003).a;
 float s=pow(max(dot(normalize(d.xz),normalize(light.xz)),0.),32.);
 vec3 c=mix(vec3(.031,.419,.477),vec3(.47,.715,.779),.58+f*.4+d.y);
 c+=vec3(1.,.78,.41)*s*pow(f,4.)*.97;
 gl_FragColor=vec4(mix(c,mist(d),smoothstep(40.,820.,distance(cameraPosition,p))*.68),1.);}`,
    }),
  );
  water.rotation.x = -pi / 2;
  scene.add(water);
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  let g = c.getContext('2d'),
    gr = g.createLinearGradient(0, 0, 0, 256);
  for (let [a, b] of [
    [0, '#3e8bd8'],
    [0.32, '#aacbef'],
    [0.45, '#ffefcb'],
    [0.48, '#fefcf7'],
    [0.485, '#585752'],
    [0.55, '#2b3636'],
    [0.63, '#a08062'],
    [1, '#454545'],
  ])
    gr.addColorStop(a, b);
  g.fillStyle = gr;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffffff';
  g.fillRect(260, 42, 72, 76);
  g.fillRect(70, 40, 30, 72);
  let env = new T.CanvasTexture(c);
  env.colorSpace = T.SRGBColorSpace;
  env.mapping = T.EquirectangularReflectionMapping;
  scene.environment = env;
  scene.environmentIntensity = 0.94;
  return (cam, t, s) => {
    common.time.value = t;
    common.late.value = smooth(4900, 7800, s);
    for (let [j, m] of bg.entries()) {
      m.position.copy(cam.position);
      if (j) {
        m.position.y = 0;
        m.position.x *= 0.87;
        m.position.z += sin(s / 1310) * 47;
      }
    }
    water.position.set(cam.position.x, -14, cam.position.z);
  };
}
export const length = 8400,
  stages = [0, 1700, 3800, 6100, length],
  names = ['Ruta del Lago', 'Bosque Andino', 'Paso del Viento', 'Valle del Cóndor'];
const trail = (s) =>
  18 * (cos(s / 55) - 1) +
  22 * (1 - cos(s / 105)) +
  7 * (cos(s / 33) - 1) +
  21 * sin(s / 183) * (1 - Math.exp((-s * s) / 19000));
const height = (s) =>
  2.85 * (cos(s / 78) - 1) +
  2.6 * sin(s / 105) +
  0.64 * sin(s / 32) +
  0.69 * sin(s / 59) +
  zone(4240, 6730, 700, s) * 42 +
  zone(2070, 3060, 360, s) * 7;
const straight = (f, s) => mix(f(s), mix(f(2480), f(2544), (s - 2480) / 64), zone(2464, 2560, 16, s));
export const cx = (s) => (s > 2448 && s < 2576 ? straight(trail, s) : trail(s));
export const y0 = (s) => (s > 2448 && s < 2576 ? straight(height, s) : height(s));
export const bridge = (s) => s >= 2480 && s <= 2544;
export const slope = (s) => (cx(s + 0.2) - cx(s - 0.2)) * 2.5;
export const tangent = (s) => Math.atan(slope(s));
export const gravel = (s) => zone(1700, 3800, 16, s) + smooth(6084, 6116, s);
export const width = (s) => 4.35 - gravel(s) * 1.08;
export const fork = (s) =>
  s < 460 || s > 1160 ? 0 : 12.5 * smooth(460, 625, s) * (1 - smooth(990, 1160, s));

export function base(s, x) {
  const u = abs(x),
    d = max(0, u - width(s)),
    f = fork(s);
  let edge = smooth(0, 2.4, d) * (f ? smooth(2.55, 6, abs(x - f)) : 1);
  let shade = zone(1550, 4010, 260, s),
    peak = zone(4000, 6150, 330, s);
  let h = noise(s / 107, x / 70) * 1.4 + 0.36;
  let mound = (x < 0 ? 0.37 : 0.61 * shade - 0.64 * (1 - shade)) * h * min(78, d) * smooth(1, 18, d);
  let rough =
    (noise(x * 0.11, s * 0.088) - 0.5) * min(4, d * 0.31) + (noise(x * 0.51, s * 0.45) - 0.5) * 0.48;
  if (s > 2430 && s < 2594) {
    let canyon = zone(2477, 2547, 10, s),
      bank = zone(2460, 2564, 28, s);
    let falloff = mix(1, 1 - smooth(69, 136, u), 0.93);
    edge *= 1 - bank * falloff;
    mound -= 3 * canyon;
    if (bridge(s) && u <= 4.3) return y0(s);
    if (u >= 4.3 && bank > 0) {
      return mix(y0(s) + edge * (mound + rough), -21 + rough, bank * falloff * smooth(4.3, 10, u));
    }
  }
  let beach = x > 0 ? -peak * smooth(40, 145, d) * 50 : 0;
  return (
    y0(s) +
    edge * (mound + rough + beach - 0.24) +
    (0.045 * sin(s * 0.81) + 0.065 * sin(s * 0.41 + x * 0.26) + 0.023 * sin(s * 2.1 + x * 0.62)) *
      max(gravel(s), smooth(0, 1.2, d))
  );
}
export function groundMat() {
  const m = new T.MeshLambertMaterial({ side: T.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tex = { value: map };
    sh.vertexShader =
      'varying vec3 vPos;varying vec3 vPath;attribute vec3 path;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nvPos=position;vPath=path;',
      );
    sh.fragmentShader =
      `varying vec3 vPos;varying vec3 vPath;uniform sampler2D tex;
  vec4 N(vec2 p){return texture2D(tex,p);}
  float edge(float v,float e){float w=min(.6,fwidth(v)*.65)+.001;return smoothstep(e-w,e+w,v);}\n` +
      sh.fragmentShader.replace(
        '#include <color_fragment>',
        `
   vec2 q=vPos.xz;
   float x=vPath.x, a=abs(x),s=-q.y,off=vPath.y,road=4.35-off*1.08, track=abs(x-vPath.z);
   vec4 rr=N(q*.108),grnd=N(q*.022),soil=N(q*.37),grain=N(q*.61),longs=N(q*vec2(.55,.035));
   float lineN=(rr.a-.5)*.024+(soil.a-.5)*.036;
   float margin=a-road+(.16*(rr.r-.5)+.14*(soil.a-.5))*(1.+off*4.);
   float roadMix=max(off,smoothstep(-.085,.09,margin));
   float spur=smoothstep(.4,3.,vPath.z)*(1.-smoothstep(2.35,3.5,track+rr.r-.5));
   float verge=smoothstep(.26,1.58,margin+rr.r*.42+(grnd.a-.6)*.69)*(1.-spur);
   float ribs=abs(abs(x)-2.04);
   float wheel=1.-smoothstep(.1,.68,abs(ribs-.8));
   float stones=soil.b-.5;
   float crack=1.-smoothstep(.0,.019,abs(soil.g*.12+rr.r+rr.a*.09-.606));
   vec3 tar=vec3(.132,.144,.156)*(.61+rr.r*.34+grnd.a*.082+soil.a*.236+stones*.58+(grain.b-.5)*.47+longs.a*.136-wheel*.096-crack*.18);
   float split=abs(a-.117+lineN*.55);
   float yellow=(1.-edge(split,.05))*(1.-smoothstep(60.,117.,distance(cameraPosition,vPos)));
   float white=(1.-edge(abs(margin+.237+lineN),.064))*(1.-smoothstep(56.,119.,distance(cameraPosition,vPos)));
   float wear=clamp(.74+.54*soil.a+stones*.47-.43*crack,.14,1.);
   tar=mix(tar,vec3(1.,.506,.043),yellow*wear);
   tar=mix(tar,vec3(.92,.904,.76),white*wear);
   float rye=abs(min(abs(x-1.51),abs(x+1.51))-.77);
   float rut=1.-smoothstep(.18,.61,min(rye,abs(track-.81))+rr.r*.28-.14);
   vec3 dirt=mix(vec3(.214,.12,.062),vec3(.55,.36,.197),grnd.r*.63+rr.r*.47);
   dirt*=.32+soil.r*.42+grain.a*.27+rr.g*.34+longs.a*.33+rut*.31+stones*.59;
   vec3 grass=mix(vec3(.068,.12,.038),vec3(.59,.338,.09),smoothstep(.29,.7,grnd.r*.6+rr.r*.3+soil.a*.1));
   grass*=.39+soil.a*.52+rr.g*.72+stones*.59;
   vec3 rock=vec3(.32,.222,.171)*(.3+rr.g+soil.g*.7+grnd.a*.21+stones*.59);
   vec3 land=mix(grass,rock,smoothstep(.53,.78,grnd.a*.53+rr.r*.47+.43*(1.-abs(normalize(cross(dFdx(vPos),dFdy(vPos))).y))));
   diffuseColor.rgb=mix(mix(tar,dirt,roadMix),land,verge);
   if(s>=2480.&&s<=2544.&&a<4.38){
    float plank=fract(s*3.);
    float joint=smoothstep(.37,.5,abs(plank-.5))*(1.-smoothstep(8.,33.,distance(cameraPosition,vPos)));
    float grainW=N(vec2(x*.026,s*.77)).a;
    diffuseColor.rgb=vec3(.283,.169,.096)*(.56+grainW*.44+rr.a*.27+grain.b*.17-.64*joint);
   }
  `,
      );
  };
  return m;
}
export function ground(start, end, mat) {
  let v = [],
    uv = [],
    idx = [];
  const xs = [
    -210, -142, -95, -72, -58, -48, -40, -34, -29, -25, -21, -18, -15, -13, -11, -9, -7.8, -6.7, -5.8,
    -5, -4.38, -4, -2, 0, 2, 4, 4.38, 5, 5.8, 6.7, 7.8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 21,
    23, 26, 30, 35, 42, 52, 65, 82, 108, 164, 220,
  ];
  for (let s = start; s <= end; s += 1) {
    let z = cx(s),
      k = gravel(s),
      f = fork(s);
    for (let i = 0; i < xs.length; i++) {
      let x = xs[i];
      v.push(z + x, base(s, x), -s);
      uv.push(x, k, f);
      let j = v.length / 3 - 1,
        l = xs.length;
      if (s > start && i) idx.push(j - l - 1, j - l, j, j - l - 1, j, j - 1);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(v, 3));
  geo.setAttribute('path', new T.Float32BufferAttribute(uv, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  let obj = new T.Mesh(geo, mat);
  obj.receiveShadow = true;
  return obj;
}
