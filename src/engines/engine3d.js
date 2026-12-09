/* ============================================================
   3D-ДВИЖОК «Маленькая война» — Three.js (WebGL)
   Перспективная камера, свет и тени, объёмные модели,
   выбор клетки лучом (raycast).
   ============================================================ */
import * as THREE from '../../vendor/three.module.min.js';
import {SIDES,BUILDS,TYPES,MAPS,W,H} from '../core/data.js';
import {S,hover,popups,prunePopups,setHover,addPopup} from '../core/state.js';
import {hash,inB,$,shadeC} from '../core/util.js';
import {texTile} from '../core/textures.js';
import {spawnTiles,canBuildAt,tile} from '../core/map.js';
import {handleClick,actionTargets,cancelMode} from '../core/rules.js';
import {updateInfo} from '../core/ui.js';
import {tickTowers,enemyPos,TOWERS,towerStats} from '../core/towers.js';
import {clampTarget as clampTarget2,panDelta,zoomAround,pixelScale,clampZoom} from '../core/camera.js';
const OVX=document.getElementById('cv').getContext('2d');   /* слой HUD (только для 2D-движка) */
const badgeCache=new Map(), popupCache=new Map(), popupSprites=new Map();
let barRoot=null, selMarker=null, dust=null, sunGlow=null, shadowTex=null, glowTex=null;
let sunLight=null, hemiLight=null;
const bursts=[];
/* мягкое свечение (аддитивный спрайт) */
function addGlow(parent, color, size, x, y, z){
 const sp = new THREE.Sprite(new THREE.SpriteMaterial({
  map: glowTexture(), color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: .8
 }));
 sp.scale.set(size, size, 1);
 sp.position.set(x || 0, y || 0, z || 0);
 parent.add(sp);
 return sp;
}
/* взрыв при попадании */
function spawnBurst(cx, cy, color){
 const wx = cx - BCX, wz = cy - BCZ;
 for (let i = 0; i < 12; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
   map: glowTexture(), color: new THREE.Color(color), transparent: true,
   blending: THREE.AdditiveBlending, depthTest: false, opacity: .95
  }));
  sp.scale.setScalar(0.12 + Math.random() * 0.15);
  sp.position.set(wx, terrH(wx, wz) + 0.32 + Math.random() * 0.28, wz);
  fxRoot.add(sp);
  bursts.push({ sp, vx: (Math.random() - .5) * 2.4, vy: .9 + Math.random() * 1.7, vz: (Math.random() - .5) * 2.4, t: 0 });
 }
}
const blobShadows=new Map();

const COLSW = 14, ROWSW = 10;
const BCX = (COLSW - 1) / 2, BCZ = (ROWSW - 1) / 2;
const cellWX = x => x - BCX;
const cellWZ = y => y - BCZ;
const terrH = (x, z) => Math.sin(x * 0.82) * 0.05 + Math.cos(z * 0.95) * 0.05 + Math.sin((x + z) * 0.5) * 0.035;

let R, SCENE, CAM, RAY, pickPlane, groundMesh;
let propRoot, unitRoot, fxRoot, hiRoot;
const unitObjs = new Map(), propObjs = new Map(), bldObjs = new Map();
const towerObjs = new Map(), foeObjs = new Map();
const hiPool = [], waterTiles = [];
let selRing = null, hoverMesh = null, cv3 = null;
let camAz = 0, camElev = 0.72, camZoom = 1, camInit = false, camMode = 'top';
const CAM_HOME = { az: 0, el: 0.72, zoom: 1, y: 0.1 };   /* вид по умолчанию */
let clouds = [];
const camTarget = new THREE.Vector3(0, 0, 0);            /* точка, на которую смотрим */
const BOARD_HX = COLSW / 2, BOARD_HZ = ROWSW / 2;
let lastT = performance.now(), bldSig = '';
let tmpCam = null, fitCache = { key: '', d: 18 };
let fpYaw = 0, fpPitch = -0.09;                          /* поворот головы в режиме от 1-го лица */

/* ---------- атмосфера по картам ---------- */
/* ---------- атмосфера по картам (стиль TDS: ярко и чисто) ---------- */
const ATMO3D = {
 classic: { fog: 0x9fd8ff, light: 0xfff6dd, dust: 0xffffff, amb: 0xdff2ff },
 river: { fog: 0x8ecfff, light: 0xf2fbff, dust: 0xd8f2ff, amb: 0xcfeaff },
 islands: { fog: 0x8fe6ff, light: 0xfffbe8, dust: 0xcaf5ff, amb: 0xd8f7ff },
 arena: { fog: 0xffd79a, light: 0xfff0c8, dust: 0xffd9a0, amb: 0xffe6bb },
 artillery: { fog: 0xffb680, light: 0xffe0b0, dust: 0xff9a3c, amb: 0xffc79a },
 pass: { fog: 0xa8c8ff, light: 0xf4f8ff, dust: 0xd8e8ff, amb: 0xcfdfff },
 fortress: { fog: 0xb0a0d8, light: 0xf0e8ff, dust: 0xc0b0e0, amb: 0xd8c8f0 },
 valley: { fog: 0x9fe0c0, light: 0xf6ffe8, dust: 0xd8f5d0, amb: 0xd8f5e0 },
 labyrinth: { fog: 0xd8c8a8, light: 0xfff2d8, dust: 0xe8d8b0, amb: 0xefe0c0 },
 village: { fog: 0x2a3a6a, light: 0xffe0a8, dust: 0xffe08a, amb: 0x8098d0 }
};

/* визуал уровня: aura, гребень, ореол — меняются при прокачке */
function clearGroup(grp) { while (grp.children.length) grp.remove(grp.children[0]); }
function applyUnitLevel(o, u) {
 const grp = o.userData.lvlGroup;
 if (!grp) return;
 clearGroup(grp);
 const lv = u.lvl || 1;
 if (lv >= 2) {
  const aura = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.028, 8, 22).rotateX(Math.PI / 2),
   new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0x7c4a00, emissiveIntensity: .7, roughness: .35, metalness: .4 }));
  aura.position.y = 0.035;
  aura.castShadow = false;
  grp.add(aura);
 }
 if (lv >= 3) {
  grp.add(mesh(new THREE.ConeGeometry(0.05, 0.15, 8),
   M(0xfbbf24, { metalness: .65, roughness: .28, emissive: 0x7c4a00, emissiveIntensity: .45 }), 0, 0.63, -0.02));
  addGlow(grp, 0xffc94d, 0.62, 0, 0.3, 0);
 }
}
/* визуал уровня постройки: вымпка с ур. 2, ореол с ур. 3 */
function applyBuildLevel(o, b) {
 const grp = o.userData.lvlGroup;
 if (!grp) return;
 clearGroup(grp);
 const lv = b.lvl || 1;
 if (lv >= 2) {
  const flag = mesh(new THREE.BoxGeometry(0.11, 0.13, 0.012),
   M(0xfbbf24, { metalness: .5, roughness: .35, emissive: 0x7c4a00, emissiveIntensity: .4 }), 0.2, 0.42, 0);
  grp.add(flag);
 }
 if (lv >= 3) addGlow(grp, 0xffc94d, 0.5, 0.14, 0.34, 0);
}
export function M(color, o) { return new THREE.MeshStandardMaterial(Object.assign({ color, roughness: 0.78, metalness: 0.04 }, o || {})); }
export function mesh(g, m, x, y, z) { const o = new THREE.Mesh(g, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; return o; }

/* ---------- текстуры: мягкая тень, свечение, пылинка ---------- */
export function radialTexture(stops, size = 128) {
 const c = document.createElement('canvas'); c.width = c.height = size;
 const g = c.getContext('2d');
 const gr = g.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
 for (const [o, col] of stops) gr.addColorStop(o, col);
 g.fillStyle = gr; g.fillRect(0, 0, size, size);
 const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
 return t;
}
export function shadowTexture() {
 if (!shadowTex) shadowTex = radialTexture([[0, 'rgba(0,0,0,.62)'], [.55, 'rgba(0,0,0,.26)'], [1, 'rgba(0,0,0,0)']]);
 return shadowTex;
}
export function glowTexture() {
 if (!glowTex) glowTex = radialTexture([[0, 'rgba(255,255,255,1)'], [.22, 'rgba(255,214,150,.5)'], [1, 'rgba(255,180,90,0)']]);
 return glowTex;
}

/* ---------- пылинки в воздухе ---------- */
function makeDust() {
 const N = 320;
 const pos = new Float32Array(N * 3), spd = new Float32Array(N);
 for (let i = 0; i < N; i++) {
  pos[i * 3] = (Math.random() - 0.5) * 15;
  pos[i * 3 + 1] = Math.random() * 3.4;
  pos[i * 3 + 2] = (Math.random() - 0.5) * 11;
  spd[i] = 0.03 + Math.random() * 0.1;
 }
 const g = new THREE.BufferGeometry();
 g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
 const m = new THREE.PointsMaterial({
  size: 0.09, map: radialTexture([[0, 'rgba(255,255,255,.95)'], [1, 'rgba(255,255,255,0)']], 64),
  transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending
 });
 const p = new THREE.Points(g, m);
 p.userData.spd = spd;
 return p;
}

/* ---------- сцена ---------- */
export function boot() {
  document.body.classList.add('eng3d');
  document.body.classList.add('cam3d');
  const st = document.createElement('style');
  st.textContent = `body.eng3d #boardWrap{aspect-ratio:3/2}
body.eng3d #cv3{position:absolute;inset:0;width:100%!important;height:100%!important;display:block;touch-action:none;z-index:1;background:#0b1220;cursor:pointer}
body.eng3d #cv{position:absolute;inset:0;width:100%!important;height:100%!important;pointer-events:none;background:transparent;z-index:2;display:none}
body.eng3d #boardWrap:after{content:'';position:absolute;inset:0;pointer-events:none;z-index:3;border-radius:12px;background:radial-gradient(ellipse at 50% 42%,rgba(0,0,0,0) 42%,rgba(2,6,18,.5) 100%)}`;
  document.head.appendChild(st);

  const wrap = document.getElementById('boardWrap');
  cv3 = document.createElement('canvas');
  cv3.id = 'cv3';
  wrap.insertBefore(cv3, wrap.firstChild);

  R = new THREE.WebGLRenderer({ canvas: cv3, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  R.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  R.shadowMap.enabled = true;
  R.shadowMap.type = THREE.PCFSoftShadowMap;
  R.outputColorSpace = THREE.SRGBColorSpace;
  R.toneMapping = THREE.ACESFilmicToneMapping;
  R.toneMappingExposure = 1.12;

  SCENE = new THREE.Scene();
  SCENE.background = new THREE.Color(0x0a1020);
  SCENE.fog = new THREE.Fog(0xcdeeff, 26, 95);

  /* градиентное небо — вместо однотонной заливки */
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(70, 32, 20),
    new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false,
      uniforms: {
        top: { value: new THREE.Color(0x2f86d6) }, mid: { value: new THREE.Color(0x6fbdf2) }, bot: { value: new THREE.Color(0xcdeeff) },
        sunDir: { value: new THREE.Vector3(-11, 13, -14).normalize() }
      },
      vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
      fragmentShader: `uniform vec3 top;uniform vec3 mid;uniform vec3 bot;uniform vec3 sunDir;varying vec3 vP;
       void main(){
        float h=normalize(vP).y*0.5+0.5;
        vec3 c=mix(bot,mid,smoothstep(0.30,0.52,h));
        c=mix(c,top,smoothstep(0.52,0.95,h));
        float d=max(0.0,dot(normalize(vP),normalize(sunDir)));
        c+=vec3(1.0,0.88,0.62)*pow(d,340.0)*2.2;      /* диск солнца */
        c+=vec3(1.0,0.72,0.42)*pow(d,10.0)*0.18;      /* ореол */
        gl_FragColor=vec4(c,1.0);
       }`
    })
  );
  SCENE.add(sky);

  CAM = new THREE.PerspectiveCamera(46, 1.5, 0.1, 120);
  RAY = new THREE.Raycaster();

  SCENE.add(new THREE.HemisphereLight(0xcfe3ff, 0x2c3b26, 0.95));
  hemiLight = SCENE.children[SCENE.children.length - 1];
  const sun = new THREE.DirectionalLight(0xfff0d2, 1.6);
  sunLight = sun;
  sun.position.set(-7, 13, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -9; sun.shadow.camera.right = 9;
  sun.shadow.camera.top = 8; sun.shadow.camera.bottom = -8;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 42;
  sun.shadow.bias = -0.0008;
  SCENE.add(sun);
  const rim = new THREE.DirectionalLight(0x74b0ff, 0.45);
  rim.position.set(8, 6, -9);
  SCENE.add(rim);

  propRoot = new THREE.Group(); SCENE.add(propRoot);
  unitRoot = new THREE.Group(); SCENE.add(unitRoot);
  fxRoot = new THREE.Group(); SCENE.add(fxRoot);
  barRoot = new THREE.Group(); SCENE.add(barRoot);
  hiRoot = new THREE.Group(); SCENE.add(hiRoot);

  /* маркер выбранного юнита — объёмный конус в 3D */
  selMarker = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x334155, roughness: 0.4 }));
  selMarker.rotation.x = Math.PI;
  selMarker.visible = false;
  selMarker.renderOrder = 998;
  fxRoot.add(selMarker);

  const geo = new THREE.PlaneGeometry(COLSW, ROWSW, 48, 32);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, terrH(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  groundMesh = new THREE.Mesh(geo, M(0xffffff, { roughness: 0.97, metalness: 0 }));
  groundMesh.receiveShadow = true;
  SCENE.add(groundMesh);

  /* подложка-земля вокруг поля (яркая зелёная равнина, как в TDS) */
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2),
    M(0x5aa84c, { roughness: 1 }));
  skirt.position.y = -0.26;
  skirt.receiveShadow = true;
  SCENE.add(skirt);

  /* «диорама»: каменное основание под полем — сцена стоит как макет */
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(COLSW + 0.7, 0.7, ROWSW + 0.7),
    M(0x4a443c, { roughness: 1, flatShading: true }));
  plinth.position.y = -0.45;
  plinth.receiveShadow = true;
  SCENE.add(plinth);
  const plinth2 = new THREE.Mesh(new THREE.BoxGeometry(COLSW + 1.1, 0.22, ROWSW + 1.1),
    M(0x3b362f, { roughness: 1 }));
  plinth2.position.y = -0.82;
  SCENE.add(plinth2);

  pickPlane = new THREE.Mesh(new THREE.PlaneGeometry(COLSW, ROWSW).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ visible: false }));
  SCENE.add(pickPlane);

  const ringGeo = new THREE.TorusGeometry(0.32, 0.035, 8, 28).rotateX(Math.PI / 2);
  selRing = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }));
  selRing.visible = false;
  fxRoot.add(selRing);

  hoverMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false }));
  hoverMesh.visible = false;
  fxRoot.add(hoverMesh);

  const small = window.innerWidth < 760;
  camElev = small ? 0.86 : 0.72;      /* наклон камеры */
  CAM.fov = small ? 56 : 52;
  CAM.updateProjectionMatrix();
  fitCache.key = '';                  /* пересчитать расстояние под поле */
  /* облака (стиль TDS) */
  for (let i = 0; i < 9; i++) {
   const cg = new THREE.Group();
   const n = 3 + (i % 3);
   for (let k = 0; k < n; k++) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(.9 + (k % 2) * .5, .5, .8),
     new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }));
    b.position.set(k * .75 - n * .35, (k % 2) * .18, 0);
    cg.add(b);
   }
   cg.position.set(-9 + (i % 5) * 4.6, 6.5 + (i % 3) * 1.3, -8 + Math.floor(i / 5) * 9);
   cg.userData.sp = .12 + (i % 4) * .05;
   SCENE.add(cg);
   clouds.push(cg);
  }
  /* пылинки и солнечное свечение — атмосфера кадра */
  dust = makeDust();
  SCENE.add(dust);
  sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
   map: glowTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.5
  }));
  sunGlow.scale.set(11, 11, 1);
  sunGlow.position.set(-11, 13, -14);
  SCENE.add(sunGlow);
  updateCam();
  resize3D();
  window.addEventListener('resize', resize3D);

  bindInput();
  rebuildWorld();
  window.MW3D = {                       /* маленький API для тестов/отладки */
    proj: (wx, wy, wz) => project(wx, wy, wz),
    cellPos: (x, y) => { const wx = cellWX(x), wz = cellWZ(y); return { wx, wz, y: terrH(wx, wz) }; },
    stats: () => ({ units: unitObjs.size, props: propRoot.children.length, builds: bldObjs.size, cam: CAM.position.toArray().map(v => +v.toFixed(2)) }),
    toggleCam: () => { camMode = camMode === 'fp' ? 'top' : 'fp'; return camMode; },
    camMode: () => camMode,
    ground: (cx, cy) => groundAt(cx, cy),
    reset: () => resetCam(),
    pan: (dx, dz) => panCam(dx, dz),
    zoom: (f) => zoomCam(f),
    state: () => ({ mode: camMode, az: +camAz.toFixed(3), el: +camElev.toFixed(3), zoom: +camZoom.toFixed(3),
      dist: +camDistance().toFixed(2), target: camTarget.toArray().map(v => +v.toFixed(2)) }),
    setCam: (az, el, d, fov) => {
      camAz = az; camElev = el;
      if (fov) { CAM.fov = fov; CAM.updateProjectionMatrix(); }
      fitCache.key = '';
      if (d) { const fit = fitDistance(camAz, camElev, CAM.fov, CAM.aspect || 1.5, .99); camZoom = d / fit; }
      updateCam();
    },
    render: () => { if (R && S) { syncUnits(performance.now() / 1000); syncHighlights(); syncPopups(performance.now()); R.render(SCENE, CAM); } }
  };
  requestAnimationFrame(frame);
}
export function start(){
 if(R) return;
 try{ boot(); }
 catch(e){
  console.warn('3D-движок не запустился:',e);
  document.body.classList.remove('eng3d');
  const c=document.getElementById('cv3'); if(c) c.remove();
  R=null;
 }
}
export function rebuild(){ if(R) rebuildWorld(); }
export function available(){
 const probe=document.createElement('canvas');
 return !!(probe.getContext('webgl2')||probe.getContext('webgl'));
}

/* ---------- камера: подгонка под поле, зум, панорама ---------- */
const PLANE_G = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
/* точка поля под курсором (мировые координаты) */
function groundAt(cx, cy){
  if(!cv3 || !CAM || !RAY) return null;
  const r = cv3.getBoundingClientRect();
  const nx = (cx - r.left) / r.width * 2 - 1;
  const ny = -(cy - r.top) / r.height * 2 + 1;
  RAY.setFromCamera({ x: nx, y: ny }, CAM);
  const p = new THREE.Vector3();
  return RAY.ray.intersectPlane(PLANE_G, p) ? p : null;
}
const BOARD_CORNERS = [[-7,-5],[7,-5],[-7,5],[7,5],[0,-5],[0,5],[-7,0],[7,0]];
function boardCorners(){
  /* точки поля: земля + верхний край деревьев/башен (2.2) */
  const pts = [];
  for (const c of BOARD_CORNERS) { pts.push(new THREE.Vector3(c[0], 0, c[1])); pts.push(new THREE.Vector3(c[0], 2.2, c[1])); }
  return pts;
}
/* расстояние, при котором поле целиком в кадре */
function fitDistance(az, el, fov, aspect, margin){
  if(!tmpCam) tmpCam = new THREE.PerspectiveCamera(fov, aspect, .1, 400);
  const cam = tmpCam;
  cam.fov = fov; cam.aspect = aspect; cam.updateProjectionMatrix();
  const pts = boardCorners();
  let d = 18;
  for(let it = 0; it < 12; it++){
    const dir = new THREE.Vector3(Math.sin(az)*Math.cos(el), Math.sin(el), Math.cos(az)*Math.cos(el));
    cam.position.copy(dir).multiplyScalar(d);
    cam.lookAt(0, 0, 0);
    cam.updateMatrixWorld(true);
    let mx = 0;
    for(const c of pts){
      const q = c.clone().project(cam);
      mx = Math.max(mx, Math.abs(q.x), Math.abs(q.y));
    }
    if(!isFinite(mx) || mx < 1e-4) break;
    const ratio = mx / margin;
    d *= ratio;
    if(Math.abs(ratio - 1) < .004) break;
  }
  return d;
}
function camDistance(){
  const key = camAz.toFixed(3) + '|' + camElev.toFixed(3) + '|' + CAM.fov + '|' + (CAM.aspect || 1.5).toFixed(3);
  if(fitCache.key !== key) fitCache = { key, d: fitDistance(camAz, camElev, CAM.fov, CAM.aspect || 1.5, .99) };
  return fitCache.d * camZoom;
}
function clampTarget(){
  clampTarget2(camTarget, BOARD_HX, BOARD_HZ);
}
export function resetCam(){
  camAz = CAM_HOME.az; camElev = CAM_HOME.el; camZoom = CAM_HOME.zoom;
  camTarget.set(0, CAM_HOME.y, 0); camMode = 'top'; fpYaw = 0; fpPitch = -0.09;
  camInit = false; updateCam();
}
export function panCam(dx, dz){
  camTarget.x += dx; camTarget.z += dz; clampTarget(); updateCam();
}
export function zoomCam(f, cx, cy){
  const g = (cx != null && cy != null) ? groundAt(cx, cy) : null;
  const r = zoomAround(camZoom, f, g, camTarget);
  camZoom = r.zoom;
  camTarget.x = r.target.x; camTarget.z = r.target.z;
  clampTarget();
  updateCam();
}

export function updateCam() {
  let tx, ty, tz, lx, ly, lz;
  if (camMode === 'fp' && S && S.hq) {
   /* вид от первого лица: стоим за своим штабом и смотрим вдоль пути врага */
   const h = S.hq[0], e = S.hq[1];
   let px = e.x, pz = e.y;
   if (S.wave && S.wave.path && S.wave.path.length) {      /* смотрим по пути, а не в угол */
    const pt = S.wave.path[Math.min(S.wave.path.length - 1, 3)];
    px = pt.x; pz = pt.y;
   }
   const ax = cellWX(h.x), az2 = cellWZ(h.y);
   const dx = cellWX(px) - ax, dz = cellWZ(pz) - az2;
   const base = Math.atan2(dx, dz);
   const ang = base + fpYaw;
   const eye = 1.85, back = 2.2;
   tx = ax - Math.sin(ang) * back;
   ty = eye;
   tz = az2 - Math.cos(ang) * back;
   lx = ax + Math.sin(ang) * 12;
   ly = eye + Math.tan(fpPitch) * 12;
   lz = az2 + Math.cos(ang) * 12;
  } else {
   const d = camDistance(), az = camAz, el = camElev;
   const drift = Math.sin(performance.now() / 9000) * .01;   /* лёгкий «дрейф» камеры */
   tx = camTarget.x + Math.sin(az + drift) * d * Math.cos(el);
   ty = Math.max(2.2, camTarget.y + d * Math.sin(el));
   tz = camTarget.z + Math.cos(az + drift) * d * Math.cos(el);
   lx = camTarget.x; ly = camTarget.y; lz = camTarget.z;
  }
  if (!camInit) { CAM.position.set(tx, ty, tz); camInit = true; }
  else CAM.position.lerp(new THREE.Vector3(tx, ty, tz), camMode === 'fp' ? .22 : .18);
  CAM.lookAt(lx, ly, lz);
}

export function resize3D() {
  if (!R || !cv3) return;
  const wrap = document.getElementById('boardWrap');
  const w = Math.max(320, wrap.clientWidth), h = Math.max(200, wrap.clientHeight);
  R.setSize(w, h, false);
  CAM.aspect = w / h;
  CAM.updateProjectionMatrix();
}

/* ---------- текстура земли (переиспользуем материалы игры) ---------- */
export function buildGroundTexture() {
  const c = document.createElement('canvas');
  c.width = 768 * 2; c.height = 512 * 2;
  const g = c.getContext('2d');
  g.scale(2, 2);
  for (let y = 0; y < ROWSW; y++) for (let x = 0; x < COLSW; x++) {
    g.save(); g.translate(x * 64, y * 64);
    const h = [hash(x, y), hash(x + 41, y + 13), hash(x * 5 + 3, y * 7 + 29), hash(x * 11 + 7, y * 3 + 5)];
    texTile(g, x, y, S.map[y][x], h);
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = R.capabilities.getMaxAnisotropy();
  t.needsUpdate = true;
  return t;
}

/* ---------- объекты поля ---------- */
export function makeTrees(x, y) {
  const g = new THREE.Group();
  const spots = [[0.22, 0.18, 1], [-0.24, -0.1, 0.82], [0.02, -0.3, 0.92]];
  const greens = [0x2fa84f, 0x37bd5c, 0x279348];
  spots.forEach((s, i) => {
   const h = hash(x * 7 + i * 3, y * 11 + i), h2 = hash(x + 5, y * 3 + i * 7);
   const sc = s[2] * (0.9 + h * 0.3);
   g.add(mesh(new THREE.BoxGeometry(.09, .2, .09), M(0x8a5a2b), s[0], .1 * sc, s[1]));
   const c1 = mesh(new THREE.BoxGeometry(.42 * sc, .3 * sc, .42 * sc), M(greens[i % 3]), s[0], .34 * sc, s[1]);
   const c2 = mesh(new THREE.BoxGeometry(.3 * sc, .24 * sc, .3 * sc), M(greens[(i + 1) % 3]), s[0], .56 * sc, s[1]);
   c1.rotation.y = h2 * 1.2; c2.rotation.y = h * 1.6;
   g.add(c1, c2);
  });
  return g;
}
export function makeMountain(x, y) {
  const g = new THREE.Group();
  const h = hash(x, y);
  const rock = mesh(new THREE.ConeGeometry(0.44, 0.78, 6), M(0x8b95a1, { flatShading: true, roughness: 0.95 }), 0, 0.39, 0);
  rock.rotation.y = h * 3;
  const cap = mesh(new THREE.ConeGeometry(0.17, 0.26, 6), M(0xf1f5f9, { flatShading: true }), 0.03, 0.75, -0.02);
  const r2 = mesh(new THREE.ConeGeometry(0.24, 0.42, 6), M(0x6f7885, { flatShading: true }), 0.27, 0.21, 0.14);
  g.add(rock, cap, r2);
  return g;
}
export function makeVillage(x, y, t) {
  const g = new THREE.Group();
  const h = hash(x, y);
  /* основной дом */
  const wall = mesh(new THREE.BoxGeometry(0.4, 0.26, 0.32), M(0xf2e7c6), -0.08, 0.13, 0);
  const roof = mesh(new THREE.ConeGeometry(0.29, 0.22, 4), M(0xb5472f), -0.08, 0.37, 0);
  roof.rotation.y = Math.PI / 4;
  const door = mesh(new THREE.BoxGeometry(0.08, 0.14, 0.02), M(0x7c4a1e), -0.08, 0.07, 0.17);
  const win = mesh(new THREE.BoxGeometry(0.07, 0.07, 0.02), M(0x7dd3fc), -0.2, 0.17, 0.17);
  /* второй дом поменьше */
  const wall2 = mesh(new THREE.BoxGeometry(0.22, 0.18, 0.2), M(0xe8dcc0), 0.24, 0.09, 0.12);
  const roof2 = mesh(new THREE.ConeGeometry(0.17, 0.14, 4), M(0x8f4a2f), 0.24, 0.25, 0.12);
  roof2.rotation.y = Math.PI / 4;
  /* колодец */
  const well = mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.1, 10), M(0x9aa3ae), 0.02, 0.05, -0.2);
  const wellRoof = mesh(new THREE.ConeGeometry(0.1, 0.08, 4), M(0x6b4423), 0.02, 0.19, -0.2);
  wellRoof.rotation.y = Math.PI / 4;
  /* забор */
  const fence = mesh(new THREE.BoxGeometry(0.56, 0.04, 0.03), M(0x8b5a2b), 0, 0.06, 0.26);
  const fence2 = mesh(new THREE.BoxGeometry(0.56, 0.04, 0.03), M(0x7c4a1e), 0, 0.06, -0.3);
  /* флагшток */
  const pole = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), M(0x374151), 0.3, 0.35, -0.16);
  const flag = mesh(new THREE.BoxGeometry(0.13, 0.08, 0.01), M(t.owner == null ? 0x9ca3af : SIDES[t.owner].color), 0.36, 0.46, -0.16);
  g.add(wall, roof, door, win, wall2, roof2, well, wellRoof, fence, fence2, pole, flag);
  g.rotation.y = h * 0.6;
  return g;
}
export function makeHQ(x, y, t) {
  const g = new THREE.Group();
  const stone = M(0xa8b3c0), stoneD = M(0x8d99a6), roof = M(0x4a5563);
  const base = mesh(new THREE.BoxGeometry(0.66, 0.3, 0.54), stone, 0, 0.15, 0);
  const keep = mesh(new THREE.BoxGeometry(0.34, 0.34, 0.3), stoneD, 0, 0.46, 0);
  const keepRoof = mesh(new THREE.ConeGeometry(0.24, 0.24, 4), roof, 0, 0.74, 0);
  keepRoof.rotation.y = Math.PI / 4;
  /* угловые башни с конусными крышами */
  const towers = [[-0.3, -0.24], [0.3, -0.24], [-0.3, 0.24], [0.3, 0.24]];
  for (const [tx, tz] of towers) {
    const t1 = mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.46, 12), stone, tx, 0.23, tz);
    const t2 = mesh(new THREE.ConeGeometry(0.1, 0.14, 12), roof, tx, 0.53, tz);
    g.add(t1, t2);
  }
  /* зубцы стены */
  for (let i = 0; i < 5; i++) {
    const cren = mesh(new THREE.BoxGeometry(0.07, 0.06, 0.07), stoneD, -0.28 + i * 0.14, 0.33, -0.26);
    g.add(cren);
  }
  /* ворота */
  const gate = mesh(new THREE.BoxGeometry(0.18, 0.18, 0.05), M(0x39414d), 0, 0.09, 0.28);
  const arch = mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12, 1, false, 0, Math.PI), stoneD, 0, 0.18, 0.28);
  arch.rotation.x = Math.PI / 2;
  /* знамёна */
  const pole = mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.32, 6), M(0x374151), 0, 0.92, 0);
  const flag = mesh(new THREE.BoxGeometry(0.18, 0.1, 0.012), M(SIDES[t.owner].color), 0.09, 1.0, 0);
  const lamp = mesh(new THREE.SphereGeometry(0.035, 8, 6), M(0xffe9a8, { emissive: 0x8a5a00, emissiveIntensity: 0.9 }), 0, 0.32, 0.29);
  addGlow(g, 0xffd9a0, 0.34, 0, 0.32, 0.29);
  g.add(base, keep, keepRoof, gate, arch, pole, flag, lamp);
  return g;
}
export function makeBarricade(x, y) {
  const g = new THREE.Group();
  const h = hash(x, y);
  for (let i = 0; i < 3; i++) {
    const b = mesh(new THREE.BoxGeometry(0.5 - i * 0.04, 0.1, 0.11), M(i % 2 ? 0x9a6a38 : 0xa9713f), (h - 0.5) * 0.08, 0.06 + i * 0.1, (h - 0.5) * 0.06);
    b.rotation.y = (h - 0.5) * 0.3;
    g.add(b);
  }
  return g;
}
export function makeRocks(x, y) {
  /* валуны на равнине — детализация ландшафта */
  const g = new THREE.Group();
  const h = hash(x * 3, y * 5);
  const n = 1 + Math.floor(h * 3);
  for (let i = 0; i < n; i++) {
   const s = 0.05 + hash(x + i * 7, y + i * 3) * 0.09;
   const r = mesh(new THREE.IcosahedronGeometry(s, 0), M(0x8b8f96, { flatShading: true, roughness: 0.95 }),
     (hash(x + i, y) - 0.5) * 0.6, s * 0.5, (hash(y + i, x) - 0.5) * 0.6);
   r.rotation.set(h * 3, h * 5, h * 2);
   g.add(r);
  }
  return g;
}
function makeWreck(x, y) {
  /* разбитое орудие: ствол и колесо — только для карты «Артелерия» */
  const g = new THREE.Group();
  const h = hash(x, y);
  const barrel = mesh(new THREE.CylinderGeometry(0.055, 0.07, 0.5, 10), M(0x4b5563, { metalness: 0.45, roughness: 0.6 }), 0, 0.12, 0);
  barrel.rotation.z = 0.9 + h * 0.5;
  barrel.rotation.y = h * 3;
  const wheel = mesh(new THREE.TorusGeometry(0.13, 0.035, 6, 14), M(0x3b2b17), 0.18, 0.13, 0.05);
  wheel.rotation.set(0.4, h * 2, 0.2);
  const plate = mesh(new THREE.BoxGeometry(0.2, 0.05, 0.14), M(0x5f6874, { metalness: 0.4 }), -0.16, 0.04, -0.1);
  plate.rotation.y = h * 2;
  g.add(barrel, wheel, plate);
  return g;
}
function makeBuild(b) {
  const g = new THREE.Group();
  if (b.bType === 'farm') {
    g.add(mesh(new THREE.BoxGeometry(0.56, 0.08, 0.46), M(0x7c5a3a), 0, 0.04, 0));
    for (let i = 0; i < 3; i++) {
      const row = mesh(new THREE.BoxGeometry(0.5, 0.06, 0.08), M(0x3f8f3a), 0, 0.1, -0.13 + i * 0.13);
      g.add(row);
    }
    const f = mesh(new THREE.BoxGeometry(0.6, 0.05, 0.05), M(0x8b5a2b), 0, 0.08, 0.24);
    g.add(f);
  } else if (b.bType === 'wall') {
    g.add(mesh(new THREE.BoxGeometry(0.66, 0.18, 0.2), M(0x9aa3ae), 0, 0.09, 0));
    g.add(mesh(new THREE.BoxGeometry(0.62, 0.14, 0.18), M(0x7d8691), 0, 0.24, 0));
  } else if (b.bType === 'tower') {
    const c = mesh(new THREE.CylinderGeometry(0.19, 0.22, 0.56, 12), M(0xb0bac6), 0, 0.28, 0);
    const r = mesh(new THREE.ConeGeometry(0.26, 0.24, 12), M(0x4b5563), 0, 0.66, 0);
    const s = mesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), M(0x111827), 0, 0.3, 0.19);
    addGlow(g, 0xffcf7a, 0.3, 0, 0.34, 0.2);
    g.add(c, r, s);
  } else if (b.bType === 'sawmill') {
    /* лесопилка: сарай, пила, брёвна */
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.26, 0.4), M(0x9a6a38), 0, 0.13, 0));
    const roof = mesh(new THREE.ConeGeometry(0.36, 0.16, 4), M(0x6b4423), 0, 0.34, 0);
    roof.rotation.y = Math.PI / 4;
    const saw = mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.03, 12), M(0xc0cad6, { metalness: 0.5, roughness: 0.3 }), 0.26, 0.2, 0.1);
    saw.rotation.z = Math.PI / 2;
    g.add(roof, saw);
    for (let i = 0; i < 3; i++) {
      const log = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 7), M(0x7c4a1e), -0.22, 0.06 + i * 0.1, 0.18);
      log.rotation.z = Math.PI / 2;
      g.add(log);
    }
  } else if (b.bType === 'arsenal') {
    /* арсенал: стальной ангар, ящики с оружием, пушка */
    g.add(mesh(new THREE.BoxGeometry(0.56, 0.3, 0.46), M(0x8b95a1, { metalness: 0.35 }), 0, 0.15, 0));
    const roof = mesh(new THREE.BoxGeometry(0.6, 0.04, 0.5), M(0x5f6874), 0, 0.32, 0);
    const crate = mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), M(0x7c4a1e), 0.24, 0.06, 0.2);
    const barrel = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), M(0x4b5563), -0.22, 0.08, 0.2);
    const barrel2 = mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.16, 8), M(0x4b5563), -0.1, 0.08, 0.2);
    const cannon = mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 8), M(0x39414d, { metalness: 0.5 }), 0, 0.22, -0.3);
    cannon.rotation.x = Math.PI / 2.6;
    g.add(roof, crate, barrel, barrel2, cannon);
  } else if (b.bType === 'warehouse') {
    /* склад: штабель, ящики и подъёмник */
    g.add(mesh(new THREE.BoxGeometry(0.58, 0.3, 0.48), M(0x8b6f47), 0, 0.15, 0));
    const roof = mesh(new THREE.BoxGeometry(0.62, 0.05, 0.52), M(0x5d452c), 0, 0.32, 0);
    const crate = mesh(new THREE.BoxGeometry(0.18, 0.14, 0.16), M(0xa9713f), 0.22, 0.07, 0.18);
    const crate2 = mesh(new THREE.BoxGeometry(0.16, 0.12, 0.14), M(0x7c4a1e), 0.04, 0.06, 0.22);
    const beam = mesh(new THREE.BoxGeometry(0.04, 0.34, 0.04), M(0x4b5563), -0.2, 0.17, -0.16);
    const hook = mesh(new THREE.BoxGeometry(0.12, 0.03, 0.03), M(0x9ca3af), -0.14, 0.32, -0.16);
    g.add(roof, crate, crate2, beam, hook);
  } else if (b.bType === 'mine') {
    /* рудник: шахта, вагонетка и рельсы */
    g.add(mesh(new THREE.BoxGeometry(0.42, 0.2, 0.3), M(0x5f6874), 0, 0.1, 0.02));
    const mouth = mesh(new THREE.BoxGeometry(0.26, 0.2, 0.1), M(0x111827), 0, 0.13, 0.16);
    const cart = mesh(new THREE.BoxGeometry(0.2, 0.14, 0.16), M(0x7c4a1e), 0.24, 0.1, 0.1);
    const rail = mesh(new THREE.BoxGeometry(0.5, 0.02, 0.02), M(0x9ca3af), 0.1, 0.02, 0.16);
    const rail2 = mesh(new THREE.BoxGeometry(0.5, 0.02, 0.02), M(0x9ca3af), 0.1, 0.02, 0.24);
    const ore = mesh(new THREE.IcosahedronGeometry(0.06, 0), M(0xfbbf24, { metalness: 0.6, roughness: 0.3 }), -0.14, 0.2, 0.1);
    g.add(mouth, cart, rail, rail2, ore);
  } else {
    g.add(mesh(new THREE.BoxGeometry(0.5, 0.26, 0.42), M(0xd9c9a0), 0, 0.13, 0));
    const a = mesh(new THREE.ConeGeometry(0.34, 0.16, 4), M(0xb5472f), 0, 0.33, 0);
    a.rotation.y = Math.PI / 4;
    g.add(a);
  }
  g.userData.lvl = b.lvl;
  g.userData.lvlGroup = new THREE.Group();
  g.add(g.userData.lvlGroup);
  applyBuildLevel(g, b);
  return g;
}

/* ---------- модели юнитов ---------- */
export function makeUnit(u) {
 const g = new THREE.Group();
 const col = SIDES[u.side].color, lite = SIDES[u.side].light;
 const dark = shadeC(col, .55), mid = shadeC(col, .82);
 /* блочные ноги и ботинки */
 g.add(mesh(new THREE.BoxGeometry(.13,.17,.13), M(0x2f3b52), -.075,.09,0));
 g.add(mesh(new THREE.BoxGeometry(.13,.17,.13), M(0x2f3b52), .075,.09,0));
 g.add(mesh(new THREE.BoxGeometry(.15,.07,.19), M(0x1f2937), -.075,.035,.02));
 g.add(mesh(new THREE.BoxGeometry(.15,.07,.19), M(0x1f2937), .075,.035,.02));
 /* блочный торс */
 const body = mesh(new THREE.BoxGeometry(.3,.3,.19), M(col), 0,.33,0);
 const shirt = mesh(new THREE.BoxGeometry(.31,.09,.2), M(mid), 0,.44,0);
 const belt = mesh(new THREE.BoxGeometry(.31,.06,.2), M(0x334155), 0,.22,0);
 /* блочные руки */
 const armL = mesh(new THREE.BoxGeometry(.1,.26,.11), M(lite), -.21,.33,0);
 const armR = mesh(new THREE.BoxGeometry(.1,.26,.11), M(lite), .21,.33,0);
 /* голова */
 const head = mesh(new THREE.BoxGeometry(.25,.23,.23), M(0xffd9b0), 0,.585,0);
 const hair = mesh(new THREE.BoxGeometry(.27,.08,.25), M(dark), 0,.69,.01);
 const eyeL = mesh(new THREE.BoxGeometry(.04,.05,.02), M(0x1f2937), -.055,.6,.12);
 const eyeR = mesh(new THREE.BoxGeometry(.04,.05,.02), M(0x1f2937), .055,.6,.12);
 const helm = mesh(new THREE.BoxGeometry(.28,.07,.26), M(dark), 0,.72,0);
 g.add(body,shirt,belt,armL,armR,head,hair,eyeL,eyeR,helm);
 if (u.type === 'healer') {
  const hood = mesh(new THREE.BoxGeometry(.3,.16,.28), M(lite), 0,.68,0);
  const staff = mesh(new THREE.BoxGeometry(.035,.6,.035), M(0x8a5a2b), .26,.4,0);
  const orb = mesh(new THREE.BoxGeometry(.13,.13,.13), M(0x4ade80,{emissive:0x14532d,emissiveIntensity:.8}), .26,.72,0);
  const cross = mesh(new THREE.BoxGeometry(.05,.16,.03), M(0x22c55e), 0,.36,.11);
  g.add(hood,staff,orb,cross);
  addGlow(g,0x4ade80,.4,.26,.72,0);
 } else if (u.type === 'mage') {
  const hat = mesh(new THREE.ConeGeometry(.22,.34,8), M(col), 0,.87,0);
  hat.rotation.y=.3;
  const brim = mesh(new THREE.BoxGeometry(.42,.04,.42), M(dark), 0,.73,0);
  const staff = mesh(new THREE.BoxGeometry(.035,.6,.035), M(0x7c4a1e), .26,.4,0);
  const orb = mesh(new THREE.BoxGeometry(.14,.14,.14), M(0xfb923c,{emissive:0x9a3412,emissiveIntensity:1}), .26,.72,0);
  const beard = mesh(new THREE.BoxGeometry(.19,.12,.1), M(0xf1f5f9), 0,.48,.1);
  g.add(hat,brim,staff,orb,beard);
  addGlow(g,0xff9a3c,.44,.26,.72,0);
 } else if (u.type === 'knight') {
  const helmet = mesh(new THREE.BoxGeometry(.28,.2,.26), M(0xdbe3ec,{metalness:.4,roughness:.35}), 0,.66,0);
  const visor = mesh(new THREE.BoxGeometry(.2,.05,.02), M(0x111827), 0,.63,.13);
  const plume = mesh(new THREE.BoxGeometry(.06,.14,.06), M(col), 0,.8,0);
  const pauldronL = mesh(new THREE.BoxGeometry(.13,.1,.18), M(0xcbd5e1), -.2,.46,0);
  const pauldronR = mesh(new THREE.BoxGeometry(.13,.1,.18), M(0xcbd5e1), .2,.46,0);
  const lance = mesh(new THREE.BoxGeometry(.04,.75,.04), M(0x8a5a2b), .28,.42,0);
  const tip = mesh(new THREE.ConeGeometry(.06,.16,6), M(0xdbe4ee), .28,.86,0);
  g.add(helmet,visor,plume,pauldronL,pauldronR,lance,tip);
 } else if (u.type === 'archer') {
  const bow = mesh(new THREE.TorusGeometry(.16,.02,6,14), M(0x8a5a2b), .25,.36,0);
  bow.rotation.y=Math.PI/2;
  const quiver = mesh(new THREE.BoxGeometry(.09,.22,.09), M(0x7c4a1e), -.17,.36,-.08);
  g.add(bow,quiver);
 } else if (u.type === 'warrior') {
  const sword = mesh(new THREE.BoxGeometry(.05,.4,.09), M(0xe2e8f0,{metalness:.5,roughness:.3}), .27,.42,0);
  const guard = mesh(new THREE.BoxGeometry(.13,.05,.13), M(0xfbbf24), .27,.22,0);
  const shield = mesh(new THREE.BoxGeometry(.09,.28,.26), M(lite), -.27,.34,.04);
  g.add(sword,guard,shield);
 } else if (u.type === 'ballista') {
  const frame = mesh(new THREE.BoxGeometry(.3,.1,.3), M(0x7c4a1e), 0,.1,0);
  const post = mesh(new THREE.BoxGeometry(.07,.28,.07), M(0x8a5a2b), 0,.28,0);
  const armL = mesh(new THREE.BoxGeometry(.04,.04,.42), M(0x9a6a38), -.1,.44,0);
  const armR = mesh(new THREE.BoxGeometry(.04,.04,.42), M(0x9a6a38), .1,.44,0);
  const bolt = mesh(new THREE.BoxGeometry(.05,.05,.42), M(0xe2e8f0), 0,.46,.03);
  g.add(frame,post,armL,armR,bolt);
 }
 /* тёмное основание-«ножка» */
 const ring = mesh(new THREE.TorusGeometry(.2,.026,6,16).rotateX(Math.PI/2), M(0x1f2937), 0,.02,0);
 ring.castShadow = false;
 g.add(ring);
 /* 3D-полоска здоровья (билборд) + значок уровня */
  const bar = new THREE.Group();
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.1),
    new THREE.MeshBasicMaterial({ color: 0x0b1220, transparent: true, opacity: 0.85, depthTest: false }));  const fill = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.065),
    new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 1, depthTest: false }));
  fill.position.z = 0.002;
  bg.renderOrder = 998; fill.renderOrder = 999;
  bar.add(bg, fill);
  bar.visible = false;
  barRoot.add(bar);
  g.userData.bar = bar;
  g.userData.fill = fill;
  g.userData.id = u.id;
  g.userData.lvlGroup = new THREE.Group();
  g.add(g.userData.lvlGroup);
  applyUnitLevel(g, u);
  return g;
}

/* ---------- башни и враги (режим обороны) ---------- */
function makeTowerMesh(tw){
 const g = new THREE.Group();
 const base = mesh(new THREE.CylinderGeometry(.2,.24,.14,12), M(0x4b5563), 0,.07,0);
 const post = mesh(new THREE.CylinderGeometry(.055,.075,.3,10), M(0x2b3442), 0,.27,0);
 const head = mesh(new THREE.BoxGeometry(.2,.13,.2), M(0x7c8794), 0,.48,0);
 const barrel = mesh(new THREE.CylinderGeometry(.028,.028,.26,8), M(0x1f2937), 0,.48,.16);
 barrel.rotation.x = Math.PI/2;
 const ring = mesh(new THREE.TorusGeometry(.22,.025,6,16).rotateX(Math.PI/2), M(0xfbbf24,{metalness:.5,roughness:.4}), 0,.02,0);
 g.add(base,post,head,barrel,ring);
 g.userData.barrel = barrel;
 g.userData.ring = ring;
 return g;
}
function makeFoeMesh(e){
 const g = new THREE.Group();
 const body = mesh(new THREE.CapsuleGeometry(.12,.18,4,8), M(e.color), 0,.22,0);
 const head = mesh(new THREE.SphereGeometry(.11,10,8), M(e.color), 0,.48,0);
 const bar = new THREE.Mesh(new THREE.PlaneGeometry(.34,.06),
  new THREE.MeshBasicMaterial({color:0x0b1220,transparent:true,opacity:.8,depthTest:false}));
 const fill = new THREE.Mesh(new THREE.PlaneGeometry(.3,.04),
  new THREE.MeshBasicMaterial({color:0xef4444,depthTest:false}));
 fill.position.z = .002;
 bar.add(fill);
 bar.position.y = .72;
 bar.renderOrder = 999; fill.renderOrder = 1000;
 g.add(body,head,bar);
 g.userData.fill = fill;
 return g;
}
function syncTowers(t){
 if(!S||S.mode!=='towers')return;
 const seen=new Set();
 for(const tw of S.towers){
  seen.add(tw.id);
  let o=towerObjs.get(tw.id);
  if(!o){ o=makeTowerMesh(tw); unitRoot.add(o); towerObjs.set(tw.id,o); }
  const wx=cellWX(tw.x), wz=cellWZ(tw.y);
  o.position.set(wx, terrH(wx,wz), wz);
  o.scale.setScalar(1+(tw.lvl-1)*.07);
  o.userData.ring.visible = tw.lvl>1;
  /* turret поворачивается к ближайшему врагу */
  let ang=0, best=1e9;
  if(S.wave) for(const e of S.wave.enemies){
   const p=enemyPos(e), d=Math.hypot(p.x-tw.x,p.y-tw.y);
   if(d<best){best=d; ang=Math.atan2(p.x-tw.x,p.y-tw.y);}
  }
  o.userData.barrel.rotation.y = -ang;
 }
 for(const [id,o] of towerObjs) if(!seen.has(id)){ unitRoot.remove(o); towerObjs.delete(id); }
 const seenF=new Set();
 if(S.wave) for(const e of S.wave.enemies){
  seenF.add(e.id);
  let o=foeObjs.get(e.id);
  if(!o){ o=makeFoeMesh(e); unitRoot.add(o); foeObjs.set(e.id,o); }
  const p=enemyPos(e);
  const wx=cellWX(p.x), wz=cellWZ(p.y);
  o.position.set(wx, terrH(wx,wz), wz);
  o.rotation.y = Math.sin(t*3+e.id)*.12;
  const r=Math.max(0,e.hp/e.maxHp);
  const fill=o.userData.fill;
  fill.scale.x=Math.max(.001,r);
  fill.position.x=-(1-r)*.15;
  fill.material.color.setHex(r>.5?0x22c55e:r>.25?0xeab308:0xef4444);
  o.userData.fill=fill;
  o.rotation.y=0;
 }
 for(const [id,o] of foeObjs) if(!seenF.has(id)){ unitRoot.remove(o); foeObjs.delete(id); }
}
/* ---------- сборка мира ---------- */
export function rebuildWorld() {
  if (!SCENE || !S || !S.map) return;
  /* атмосфера карты: цвет тумана, света и пыли */
  const atmo = ATMO3D[S.mapId] || ATMO3D.classic;
  if (SCENE.fog) SCENE.fog.color.setHex(atmo.fog);
  if (SCENE.background) SCENE.background.setHex(atmo.fog);
  if (sunLight) sunLight.color.setHex(atmo.light);
  if (hemiLight) hemiLight.color.setHex(atmo.amb);
  if (dust) dust.material.color.setHex(atmo.dust);
  const tex = buildGroundTexture();
  if (groundMesh.material.map) groundMesh.material.map.dispose();
  groundMesh.material.map = tex;
  groundMesh.material.needsUpdate = true;

  propRoot.clear(); propObjs.clear();
  waterTiles.length = 0;
  for (let y = 0; y < ROWSW; y++) for (let x = 0; x < COLSW; x++) {
    const t = S.map[y][x];
    const g = new THREE.Group();
    g.position.set(cellWX(x), terrH(cellWX(x), cellWZ(y)), cellWZ(y));
    if (t.t === 'forest') g.add(makeTrees(x, y));
    else if (t.t === 'mountain') { const mg = makeMountain(x, y); if (S.mapId === 'valley') mg.scale.setScalar(1.5); g.add(mg); }
    else if (t.t === 'village') g.add(makeVillage(x, y, t));
    else if (t.t === 'hq') g.add(makeHQ(x, y, t));
    else if (t.t === 'barricade') g.add(makeBarricade(x, y));
    else if (t.t === 'water') {
      const w = new THREE.Mesh(new THREE.PlaneGeometry(0.99, 0.99, 6, 6).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0x2f6fd0, transparent: true, opacity: 0.9, roughness: 0.1, metalness: 0.4 }));
      w.position.y = -0.03;
      w.userData.ph = hash(x, y);
      w.userData.base = Float32Array.from(w.geometry.attributes.position.array);
      g.add(w);
      waterTiles.push(w);
    } else if (S.mapId === 'artillery' && t.t === 'plain' && hash(x * 5, y * 3) > 0.72) {
      g.add(makeWreck(x, y));
    } else if (t.t === 'plain' && hash(x * 3 + 7, y * 5 + 2) > 0.86) {
      g.add(makeRocks(x, y));
    }
    propRoot.add(g);
    propObjs.set(x + ',' + y, g);
  }
  bldSig = '';
}

/* ---------- ввод ---------- */
export function cellXY3D(e) {
  const r = cv3.getBoundingClientRect();
  const nx = (e.clientX - r.left) / r.width * 2 - 1;
  const ny = -(e.clientY - r.top) / r.height * 2 + 1;
  RAY.setFromCamera({ x: nx, y: ny }, CAM);
  const hit = RAY.intersectObject(pickPlane, false);
  if (!hit.length) return { x: -1, y: -1 };
  const p = hit[0].point;
  return { x: Math.floor(p.x + COLSW / 2), y: Math.floor(p.z + ROWSW / 2) };
}
export function bindInput() {
  const active = new Map();          /* активные указатели */
  let mode = null;                   /* pan | orbit | pinch */
  let moved = false, tap = null, orbitMoved = false;
  let panLast = null;
  let pinchBase = 0, pinchZoom0 = 1, pinchMid = null;

  /* сдвиг камеры мышью/пальцем: экранные пиксели -> мировые единицы */
  function panBy(dx, dy){
    if(!dx && !dy) return;
    const scale = pixelScale(camDistance(), CAM.fov, cv3.clientHeight);
    const d = panDelta(dx, dy, camAz, scale);
    camTarget.x += d.x;
    camTarget.z += d.z;
    clampTarget();
    updateCam();
  }
  function startPan(e){ panLast = { x: e.clientX, y: e.clientY }; }
  function doPan(e){
    if(!panLast) return;
    const dx = e.clientX - panLast.x, dy = e.clientY - panLast.y;
    panLast = { x: e.clientX, y: e.clientY };
    panBy(dx, dy);
  }
  function pinchState(){
    const pts = [...active.values()];
    if(pts.length < 2) return null;
    return { d: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
             mx: (pts[0].x + pts[1].x) / 2, my: (pts[0].y + pts[1].y) / 2 };
  }

  cv3.addEventListener('pointerdown', e => {
    try { cv3.setPointerCapture(e.pointerId); } catch (err) {}
    active.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY });
    if (e.pointerType === 'mouse') {
      if (e.button === 2) { mode = 'orbit'; orbitMoved = false; return; }        /* ПКМ — поворот */
      if (e.button === 1) { mode = 'pan'; startPan(e); return; }                 /* средняя — сдвиг */
      if (e.button !== 0) return;
      /* ЛКМ: клик по клетке, а протяжка — сдвиг камеры */
      tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
      startPan(e);
      return;
    }
    /* сенсор: один палец — сдвиг, два — пинч (зум) */
    if (active.size === 2) {
      const st = pinchState();
      if (st) { pinchBase = st.d; pinchZoom0 = camZoom; pinchMid = { x: st.mx, y: st.my }; }
      mode = 'pinch'; tap = null; return;
    }
    tap = { id: e.pointerId, x: e.clientX, y: e.clientY };
    startPan(e);
  });

  cv3.addEventListener('pointermove', e => {
    const rec = active.get(e.pointerId);
    if (rec) { rec.x = e.clientX; rec.y = e.clientY; }
    const thr = e.pointerType === 'mouse' ? 8 : 14;      /* на телефоне порог больше */
    if (rec && (Math.abs(e.clientX - rec.sx) > thr || Math.abs(e.clientY - rec.sy) > thr)) moved = true;

    if (mode === 'orbit') {
      const dx = e.clientX - rec.sx, dy = e.clientY - rec.sy;
      if (Math.abs(dx) + Math.abs(dy) > 4) orbitMoved = true;
      if (camMode === 'fp') {                 /* в режиме от 1-го лица — крутим голову */
        fpYaw = Math.max(-1.2, Math.min(1.2, fpYaw - dx * .006));
        fpPitch = Math.max(-.55, Math.min(.5, fpPitch + dy * .004));
      } else {
        camAz -= dx * .006;
        camElev = Math.max(.22, Math.min(1.38, camElev + dy * .004));
      }
      rec.sx = e.clientX; rec.sy = e.clientY;
      updateCam();
      return;
    }
    if (mode === 'pinch') {
      const st = pinchState();
      if (st && pinchBase > 8) {
        /* разводим пальцы -> приближаем */
        camZoom = clampZoom(pinchZoom0 * (pinchBase / st.d));
        if (pinchMid) panBy(st.mx - pinchMid.x, st.my - pinchMid.y);
        pinchMid = { x: st.mx, y: st.my };
      }
      updateCam();
      return;
    }
    if (mode === 'pan') { doPan(e); return; }
    if (tap && moved && active.size === 1) { mode = 'pan'; doPan(e); return; }

    /* обычное наведение мышью */
    if (e.pointerType !== 'mouse') return;
    const c = cellXY3D(e);
    if (!inB(c.x, c.y)) { if (hover) { setHover(null); updateInfo(); } return; }
    const changed = !hover || hover.x !== c.x || hover.y !== c.y;
    setHover(c);
    if (changed) updateInfo();
  });

  const finish = e => {
    const rec = active.get(e.pointerId);
    active.delete(e.pointerId);
    if (e.type === 'pointerup' && e.button === 2 && !moved && !orbitMoved) cancelMode();
    if (tap && tap.id === e.pointerId && !moved && rec) {
      const c = cellXY3D(e);
      if (inB(c.x, c.y)) { setHover(c); handleClick(c.x, c.y); updateInfo(); }
    }
    if (active.size === 0) { mode = null; moved = false; tap = null; panLast = null; pinchBase = 0; pinchMid = null; }
    else if (active.size === 1) {
      const rest = [...active.values()][0];
      mode = 'pan'; panLast = { x: rest.x, y: rest.y }; pinchBase = 0; pinchMid = null;
    }
  };
  cv3.addEventListener('pointerup', finish);
  cv3.addEventListener('pointercancel', finish);
  cv3.addEventListener('pointerleave', e => { if (hover) { setHover(null); updateInfo(); } });
  /* ПКМ без протяжки — отмена постройки; с протяжкой — поворот камеры */
  cv3.addEventListener('contextmenu', e => { e.preventDefault(); });

  window.addEventListener('keydown', e => {
    const k = e.key;
    const menu = document.getElementById('menu');
    if (k === 'v' || k === 'V' || k === 'щ' || k === 'Щ') {
      camMode = camMode === 'fp' ? 'top' : 'fp';
      addPopup(S && S.hq ? S.hq[0].x : 0, S && S.hq ? S.hq[0].y : 0,
        camMode === 'fp' ? 'Вид от первого лица' : 'Вид сверху', '#93c5fd');
      return;
    }
    if (menu && !menu.hidden) return;          /* в меню камеру не трогаем */
    if (k === 'c' || k === 'C' || k === 'с' || k === 'С') { resetCam(); e.preventDefault(); return; }
    if (k === '+' || k === '=') { zoomCam(.86); e.preventDefault(); return; }
    if (k === '-' || k === '_') { zoomCam(1.16); e.preventDefault(); return; }
    if (k.indexOf('Arrow') === 0) {
      e.preventDefault();
      const step = camDistance() * .09;
      if (k === 'ArrowLeft') camTarget.x -= step;
      if (k === 'ArrowRight') camTarget.x += step;
      if (k === 'ArrowUp') camTarget.z -= step;
      if (k === 'ArrowDown') camTarget.z += step;
      clampTarget(); updateCam();
    }
  });

  cv3.addEventListener('wheel', e => {
    e.preventDefault();
    zoomCam(1 + e.deltaY * .0012, e.clientX, e.clientY);
  }, { passive: false });

  cv3.addEventListener('dblclick', e => { e.preventDefault(); resetCam(); });
}

/* ---------- подсветки ---------- */
export function hiMesh(i) {
  if (hiPool[i]) return hiPool[i];
  const m = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.4, depthWrite: false }));
  m.position.y = 0.03;
  hiRoot.add(m);
  hiPool[i] = m;
  return m;
}
export function syncHighlights() {
  const want = [];
  if (S.spawn) {
    for (const t of spawnTiles(0)) want.push([t.x, t.y, 0x3b82f6, 0.45]);
  } else if (S.build) {
    for (let y = 0; y < ROWSW; y++) for (let x = 0; x < COLSW; x++) if (canBuildAt(x, y)) want.push([x, y, 0x22c55e, 0.4]);
  } else if (S.sel && !S.sel.acted && !S.sel.dead && S.turn === 0 && S.winner == null) {
    if (!S.sel.moved && S.reach) for (const k of S.reach.keys()) { const p = k.split(','); want.push([+p[0], +p[1], 0xffffff, 0.17]); }
    for (const t of actionTargets(S.sel, S.sel.x, S.sel.y)) want.push([t.x, t.y, t.side === 0 ? 0x34d399 : 0xef4444, 0.5]);
  }
  for (let i = 0; i < hiPool.length; i++) hiPool[i].visible = false;
  want.forEach((w, i) => {
    const m = hiMesh(i);
    m.visible = true;
    m.position.set(cellWX(w[0]), terrH(cellWX(w[0]), cellWZ(w[1])) + 0.03, cellWZ(w[1]));
    m.material.color.setHex(w[2]);
    m.material.opacity = w[3];
  });
  if (hover && inB(hover.x, hover.y) && S.winner == null) {
    hoverMesh.visible = true;
    hoverMesh.position.set(cellWX(hover.x), terrH(cellWX(hover.x), cellWZ(hover.y)) + 0.035, cellWZ(hover.y));
  } else hoverMesh.visible = false;
  if (S.sel && !S.sel.dead) {
    const u = S.sel;
    selRing.visible = true;
    selRing.position.set(cellWX(u.x), terrH(cellWX(u.x), cellWZ(u.y)) + 0.05, cellWZ(u.y));
    selMarker.visible = true;
    selMarker.position.set(cellWX(u.x), terrH(cellWX(u.x), cellWZ(u.y)) + 0.98 + Math.sin(performance.now() / 200) * 0.05, cellWZ(u.y));
  } else { selRing.visible = false; selMarker.visible = false; }
}

/* ---------- кадр ---------- */
export function frame() {
  requestAnimationFrame(frame);
  if (!R) return;
  const now = performance.now();
  const t = now / 1000;
  if (S) {
    syncUnits(t);
    syncBuildings();
    syncHQ();
    syncHighlights();
    waterTiles.forEach((w) => {
      const ph = w.userData.ph * 6, arr = w.geometry.attributes.position.array, base = w.userData.base;
      for (let k = 0; k < arr.length; k += 3) {
        arr[k + 1] = base[k + 1] + Math.sin(t * 2.1 + ph + base[k] * 7) * 0.014 + Math.cos(t * 1.7 + ph + base[k + 2] * 6) * 0.009;
      }
      w.geometry.attributes.position.needsUpdate = true;
      w.geometry.computeVertexNormals();
    });
    if (dust) {
      const arr = dust.geometry.attributes.position.array, spd = dust.userData.spd;
      for (let i = 0; i < spd.length; i++) {
        arr[i * 3 + 1] += spd[i] * 0.02;
        arr[i * 3] += Math.sin(t * 0.5 + i) * 0.0025;
        if (arr[i * 3 + 1] > 3.6) arr[i * 3 + 1] = 0.05;
      }
      dust.geometry.attributes.position.needsUpdate = true;
    }
    updateCam();
    selRing && (selRing.scale.setScalar(1 + Math.sin(now / 180) * 0.07));
    for (const c of clouds) {
     c.position.x += c.userData.sp * (1 / 60);
     if (c.position.x > 11) c.position.x = -11;
    }
    /* частицы попаданий */
    const dt = Math.min(0.05, (now - lastT) / 1000);
    for (let i = bursts.length - 1; i >= 0; i--) {
      const b = bursts[i];
      b.t += dt;
      b.sp.position.x += b.vx * dt;
      b.sp.position.y += b.vy * dt;
      b.sp.position.z += b.vz * dt;
      b.vy -= 3.4 * dt;
      b.sp.material.opacity = Math.max(0, 1 - b.t * 2.4);
      if (b.t > 0.5) { fxRoot.remove(b.sp); b.sp.material.dispose(); bursts.splice(i, 1); }
    }
    if(S&&S.mode==='towers'){
      tickTowers(dt);
      syncTowers(t);
    }
    syncPopups(now);
  }
  R.render(SCENE, CAM);
  lastT = now;
}

export function syncUnits(t) {
  const alive = new Set();
  for (const u of S.units) {
    alive.add(u.id);
    let o = unitObjs.get(u.id);
    if (!o) { o = makeUnit(u); unitRoot.add(o); unitObjs.set(u.id, o); }
    const wx = u.px / 64 + (u.ox || 0) / 64 - BCX;
    const wz = u.py / 64 + (u.oy || 0) / 64 - BCZ;
    const bob = u.dead ? 0 : Math.sin(t * 2.4 + u.id) * 0.022;
    o.position.x = wx;
    o.position.z = wz;
    o.position.y = terrH(wx, wz) + bob;
    o.rotation.y = 0.55 + Math.sin(t * 0.7 + u.id) * 0.12;
    const sc = (u.fade !== undefined ? Math.max(0.05, u.fade) : 1) * 1.25 * (1 + ((u.lvl || 1) - 1) * 0.06);
    o.scale.setScalar(sc * (u.acted ? 0.94 : 1));
    /* при прокачке — обновляем модель (аура, гребень, ореол) */
    if (o.userData.lvl !== (u.lvl || 1)) { o.userData.lvl = u.lvl || 1; applyUnitLevel(o, u); }
    /* полоска HP — 3D-билборд над юнитом */
    const bar = o.userData.bar;
    if (bar) {
      const r = Math.max(0, u.hp / u.maxHp);
      bar.visible = !u.dead && u.fade !== 0;
      bar.position.set(wx, terrH(wx, wz) + 0.86, wz);
      bar.quaternion.copy(CAM.quaternion);
      const cd = CAM.position.distanceTo(bar.position);
      const bs = Math.min(1.6, Math.max(.34, cd * .055));
      bar.scale.set(bs, bs, 1);
      const fill = o.userData.fill;
      fill.scale.x = Math.max(0.001, r);
      fill.position.x = -(1 - r) * 0.26;
      fill.material.color.setHex(r > 0.6 ? 0x22c55e : r > 0.3 ? 0xeab308 : 0xef4444);
    }
    /* значок уровня юнита — 3D-спрайт рядом с полоской */
    if (u.lvl > 1) {
     if (!o.userData.badge) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: badgeTexture(u.lvl), transparent: true, depthTest: false }));
      sp.scale.set(0.17, 0.17, 1);
      sp.renderOrder = 1001;
      barRoot.add(sp);
      o.userData.badge = sp;
     }
     const bd = o.userData.badge;
     bd.visible = true;
     bd.material.map = badgeTexture(u.lvl);
     bd.material.needsUpdate = true;
     bd.position.set(wx - 0.34, terrH(wx, wz) + 0.86, wz);
    } else if (o.userData.badge) o.userData.badge.visible = false;
  }
  for (const [id, o] of unitObjs) if (!alive.has(id)) {
    unitRoot.remove(o);
    if (o.userData.bar) barRoot.remove(o.userData.bar);
    if (o.userData.badge) barRoot.remove(o.userData.badge);
    unitObjs.delete(id);
  }
}

/* ===== 3D-всплывашки урона (спрайты с текстом) ===== */
function badgeTexture(n) {
  const key = 'b' + n;
  if (badgeCache.has(key)) return badgeCache.get(key);
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.beginPath(); g.arc(32, 32, 26, 0, 7);
  g.fillStyle = '#1f2937'; g.fill();
  g.lineWidth = 5; g.strokeStyle = n >= 3 ? '#f59e0b' : '#fbbf24'; g.stroke();
  g.font = 'bold 34px Segoe UI'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = n >= 3 ? '#f59e0b' : '#fbbf24'; g.fillText(n, 32, 34);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  badgeCache.set(key, t);
  return t;
}
function popupTexture(text, color) {
  const key = text + color;
  if (popupCache.has(key)) return popupCache.get(key);
  const c = document.createElement('canvas'); c.width = 256; c.height = 96;
  const g = c.getContext('2d');
  g.font = 'bold 64px Segoe UI'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.9)'; g.strokeText(text, 128, 50);
  g.fillStyle = color; g.fillText(text, 128, 50);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  popupCache.set(key, t);
  return t;
}
function syncPopups(now) {
  prunePopups(now);
  const alive = new Set();
  for (const p of popups) {
    alive.add(p);
    let s = popupSprites.get(p);
    if (!s) {
      s = new THREE.Sprite(new THREE.SpriteMaterial({ map: popupTexture(p.text, p.color), transparent: true, depthTest: false }));
      s.scale.set(0.62, 0.23, 1);
      s.renderOrder = 1000;
      fxRoot.add(s);
      popupSprites.set(p, s);
    }
    const k = (now - p.t0) / p.dur;
    const wx = p.x - BCX, wz = p.y - BCZ;
    s.position.set(wx, terrH(wx, wz) + 0.85 + k * 0.85, wz);
    s.material.opacity = Math.max(0, 1 - k * k);
    if (!p.fxDone && String(p.text).charAt(0) === '−') { p.fxDone = true; spawnBurst(p.x, p.y, p.color || 0xffffff); }
  }
  for (const [p, s] of popupSprites) if (!alive.has(p)) { fxRoot.remove(s); popupSprites.delete(p); }
}

export function syncBuildings() {
  const sig = S.builds.map(b => b.id + ':' + b.bType + ':' + b.lvl).join(',');
  if (sig === bldSig) return;
  bldSig = sig;
  const alive = new Set();
  for (const b of S.builds) {
    alive.add(b.id);
    let o = bldObjs.get(b.id);
    if (!o) { o = makeBuild(b); bldObjs.set(b.id, o); unitRoot.parent.add(o); }
    const wx = cellWX(b.x), wz = cellWZ(b.y);
    o.position.set(wx, terrH(wx, wz), wz);
    o.rotation.y = 0.3;
    const s = 1 + (b.lvl - 1) * 0.16;
    o.scale.set(s, 1 + (b.lvl - 1) * 0.2, s);
    if (o.userData.lvl !== b.lvl) { o.userData.lvl = b.lvl; applyBuildLevel(o, b); }
  }
  for (const [id, o] of bldObjs) if (!alive.has(id)) { o.parent && o.parent.remove(o); bldObjs.delete(id); }
}

export function syncHQ() {
  for (let side = 0; side < 2; side++) {
    const h = S.hq[side];
    const o = propObjs.get(h.x + ',' + h.y);
    if (!o) continue;
    const alive = h.hp > 0;
    o.visible = true;
    const s = alive ? 1 : 0.9;
    o.scale.setScalar(s);
    o.traverse(m => { if (m.material && m.material.emissive) m.material.emissive.setHex(alive ? 0x000000 : 0x551111); });
  }
}

/* ---------- 2D-оверлей: HP, уровни, всплывашки ---------- */
export function project(wx, wy, wz) {
  const v = new THREE.Vector3(wx, wy, wz).project(CAM);
  if (v.z > 1) return null;
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
}
export function drawOverlay(now) {
  const c = OVX;
  c.clearRect(0, 0, 768, 512);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const u of S.units) {
    const wx = u.px / 64 + (u.ox || 0) / 64 - BCX;
    const wz = u.py / 64 + (u.oy || 0) / 64 - BCZ;
    const p = project(wx, terrH(wx, wz) + 0.62, wz);
    if (!p) continue;
    const w = 30, bx = p.x - w / 2, by = p.y;
    c.fillStyle = 'rgba(0,0,0,.62)'; c.fillRect(bx - 1, by - 1, w + 2, 7);
    const r = Math.max(0, u.hp / u.maxHp);
    c.fillStyle = r > 0.6 ? '#22c55e' : r > 0.3 ? '#eab308' : '#ef4444';
    c.fillRect(bx, by, w * r, 5);
    if (u.lvl > 1) {
      c.fillStyle = 'rgba(0,0,0,.6)'; c.beginPath(); c.arc(bx - 7, by + 2, 7.5, 0, 7); c.fill();
      c.fillStyle = u.lvl >= 3 ? '#f59e0b' : '#fbbf24'; c.beginPath(); c.arc(bx - 7, by + 2, 6.5, 0, 7); c.fill();
      c.fillStyle = '#1f2937'; c.font = 'bold 10px Segoe UI'; c.fillText(u.lvl, bx - 7, by + 2.5);
    }
    if (u.acted && u.side === 0 && !u.dead) {
      c.fillStyle = 'rgba(255,255,255,.9)'; c.font = 'bold 12px Segoe UI'; c.fillText('✓', p.x + 22, p.y - 8);
    }
  }
  prunePopups(now);
  for (const p of popups) {
    const k = (now - p.t0) / p.dur;
    const wx = p.x - BCX, wz = p.y - BCZ;
    const sp = project(wx, terrH(wx, wz) + 0.7 + k * 0.5, wz);
    if (!sp) continue;
    c.globalAlpha = 1 - k;
    c.font = 'bold 16px Segoe UI';
    c.fillStyle = '#000'; c.fillText(p.text, sp.x + 1, sp.y + 1);
    c.fillStyle = p.color; c.fillText(p.text, sp.x, sp.y);
    c.globalAlpha = 1;
  }
  if (S.sel && !S.sel.dead) {
    const u = S.sel;
    const wx = u.px / 64 - BCX, wz = u.py / 64 - BCZ;
    const sp = project(wx, terrH(wx, wz) + 0.95 + Math.sin(now / 200) * 0.05, wz);
    if (sp) {
      c.fillStyle = '#fff';
      c.beginPath(); c.moveTo(sp.x, sp.y + 7); c.lineTo(sp.x - 6, sp.y); c.lineTo(sp.x + 6, sp.y); c.closePath(); c.fill();
    }
  }
}

/* ---------- переключатель движка ---------- */
export function addEngineButton(is3d) {
  const foot = document.getElementById('mFoot');
  if (!foot || document.getElementById('mEngineBtn')) return;
  const b = document.createElement('button');
  b.id = 'mEngineBtn';
  b.textContent = is3d ? '🖥 3D-движок (Three.js) — переключить на 2D' : '🎮 3D-движок (Three.js)';
  b.style.cssText = 'margin-top:8px;padding:8px 12px;border:1px solid #2d3d5f;border-radius:10px;background:#101a2c;color:#cbd5e1;font-family:inherit;font-weight:700;font-size:12px;cursor:pointer';
  b.addEventListener('click', () => {
    const u = new URLSearchParams(location.search);
    if (is3d) { u.set('engine', '2d'); } else { u.delete('engine'); }
    location.search = u.toString();
  });
  foot.parentNode.insertBefore(b, foot);
}

/* автозапуск теперь делает main.js — здесь только API движка */
