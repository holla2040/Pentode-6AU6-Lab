// Boot, control panel, and the fixed-step loop.
//
// The physics runs at a fixed 24 Hz regardless of display rate: every tuned
// constant in engine.js is per FRAME, not per second (IP_ALPHA, K_ALPHA,
// D15_DELAY=24, SCOPE_N="2 cycles at 0.25 Hz, 24 fps"). Stepping at rAF rate
// would silently change every time constant and the generator frequency.

import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { SIMS, makeState, reset, step, DT } from "./engine.js";
import { buildTube, applyHeat, pushParticles, makeCameras, resizeCameras,
         setPointMode, VIEWS } from "./tube.js";
import { buildBench, updateBench, drawInstruments } from "./bench.js";

THREE.Object3D.DEFAULT_UP.set(0, 0, 1);   // Blender's axis convention, so every
                                          // coordinate copies over verbatim

// ------------- control declarations ------------------------------------------
const R = (k, label, min, max, step, unit, fmt = 0) =>
  ({ k, label, min, max, step, unit, fmt });
const B = (k, label) => ({ k, label, bool: true });

const HEAT = R("T", "Heater temp", 300, 1300, 1, "K");
const GLASS = B("showGlass", "Show glass envelope");
const SUPP = B("sup", "Suppressor connected");
const SUPPLY = [
  R("bplus", "B+ supply", 150, 500, 1, "V"),
  R("rl", "Plate resistor R_L", 20, 500, 1, "kΩ"),
  R("rg2", "Screen resistor R_g2", 50, 1000, 1, "kΩ"),
  R("sigAmp", "Signal amplitude", 0, 8, 0.1, "Vpk", 1),
];

const CONTROLS = {
  pentode: [
    HEAT,
    R("vg1", "Grid 1 voltage", -20, 10, 0.1, "V", 1),
    R("vg2", "Screen voltage", 0, 200, 1, "V"),
    R("vp", "Plate voltage", 0, 300, 1, "V"),
    SUPP, GLASS,
  ],
  amp: [
    HEAT, ...SUPPLY,
    R("sigDc", "Grid bias / DC offset", -15, 5, 0.1, "V", 1),
    B("g2Bypass", "Screen bypass capacitor"), SUPP, GLASS,
  ],
  cb: [
    HEAT, ...SUPPLY,
    R("sigDc", "Generator DC offset", -10, 5, 0.1, "V", 1),
    R("rk", "Cathode resistor R_k", 0.1, 5, 0.05, "kΩ", 2),
    B("kBypass", "Cathode bypass capacitor"),
    B("g2Bypass", "Screen bypass capacitor"), SUPP, GLASS,
  ],
  curves: [
    HEAT, ...SUPPLY,
    R("sigDc", "Grid bias / DC offset", -15, 5, 0.1, "V", 1),
    B("g2Bypass", "Screen bypass capacitor"), GLASS,
  ],
};

// The bare tube reads its meters straight off the particle counters; the amps
// report resistor currents, which is what makes them KVL-true.
const METERS = {
  pentode: (S) =>
    `Plate current Ip:  ${(S.ip * S.maPerE).toFixed(1)} mA\n` +
    `Screen current Ig2: ${(S.ig2 * S.maPerE).toFixed(1)} mA\n` +
    `Space-charge cloud: ${S.cloud} e-\n` +
    (S.g1Hits ? `g1 interception:   ${S.g1Hits} e-/frame` : ""),
  amp: (S, p) =>
    `B+ ${p.bplus.toFixed(0)}V     Gain ${S.gainTxt}\n` +
    `Vp ${S.vp.toFixed(0)}V   Ip ${S.ipShow.toFixed(2)}mA\n` +
    `Vg2 ${S.vg2.toFixed(0)}V   Ig2 ${S.ig2Show.toFixed(2)}mA\n` +
    `Vg1 ${S.vg1 >= 0 ? "+" : ""}${S.vg1.toFixed(1)}V`,
  cb: (S, p) =>
    `B+ ${p.bplus.toFixed(0)}V  Vg2 ${(S.vg2 + S.vk).toFixed(0)}V  ` +
    `Vp ${(S.vp + S.vk).toFixed(0)}V\n` +
    `Ip ${S.ipShow.toFixed(2)}mA   Ig2 ${S.ig2Show.toFixed(2)}mA\n` +
    `Vk ${S.vk.toFixed(2)}V   Vg1k ${S.vg1 >= 0 ? "+" : ""}` +
    `${S.vg1.toFixed(1)}V (self-bias)\n` +
    `Gain = ${S.gainTxt}`,
  curves: (S, p) =>
    `B+ ${p.bplus.toFixed(0)}V   Gain ${S.gainTxt}\n` +
    `Vp ${S.vp.toFixed(0)}V   Ip ${S.ipShow.toFixed(2)}mA   ` +
    `Pp ${(S.vp * S.ipShow / 1000).toFixed(2)}W\n` +
    `Vs ${S.vg2.toFixed(0)}V   Is ${S.ig2Show.toFixed(2)}mA   ` +
    `Ps ${(S.vg2 * S.ig2Show / 1000).toFixed(2)}W\n` +
    `Vg ${S.vg1 >= 0 ? "+" : ""}${S.vg1.toFixed(1)}V`,
};

// ------------- scene ---------------------------------------------------------
const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha:true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
// Keep the electron banks crisp against the warm metal and glass.
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.94;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();


const pmrem = new THREE.PMREMGenerator(renderer);
const room = new RoomEnvironment();
scene.environment = pmrem.fromScene(room,0.04).texture;
room.dispose();
pmrem.dispose();
scene.environmentIntensity = 0.23;
const lamp = new THREE.DirectionalLight(0xfff0dc, 1.6);
lamp.position.set(-6,-8,12);
lamp.castShadow = true;
lamp.shadow.mapSize.set(2048,2048);
Object.assign(lamp.shadow.camera,{left:-13,right:13,top:10,bottom:-10,near:0.5,far:40});
lamp.shadow.normalBias=0.013;
lamp.shadow.bias=-0.00012;
lamp.shadow.radius=3;
scene.add(lamp, new THREE.HemisphereLight(0xfff7ee,0xd8dfff,0.16));
renderer.shadowMap.autoUpdate=false;
const tube = buildTube(scene);
const bench = buildBench(scene);

let aspect = 1;
const cams = makeCameras(aspect);
let view = "OVER";
let camera = cams[view];
let controls, redraw=true;
function invalidate(){ redraw=true; }

function setView(which) {
  view = which;
  camera = cams[which];
  const v = VIEWS[which];
  camera.position.set(...v.pos);
  camera.zoom=1;
  camera.updateProjectionMatrix();
  const target = [...v.target];
  if (which==="SCOPE" || which==="GEN") {
    const pos=(which==="SCOPE" ? bench.scope : bench.gen).base.position;
    camera.position.x=Math.sign(pos.x)*Math.abs(v.pos[0]);
    target[0]=pos.x;
    camera.position.z+=pos.z-target[2];
    target[2]=pos.z;
  }
  tube.root.visible=!["WIRING","GEN","SUPPLY"].includes(which);
  for(const disk of tube.spacers)disk.visible=which!=="TOP";
  lamp.intensity=which==="WIRING"?1.9:simKey==="pentode"?0.58:1.6;
  updateBench(bench,simKey,params,view);
  renderer.shadowMap.needsUpdate=true;
  // The top and wiring cameras have a different up vector. Rebuild the
  // orbit basis and discard any remaining momentum from the previous view.
  controls?.dispose();
  invalidate();
  controls = new OrbitControls(camera,canvas);
  controls.addEventListener("change",invalidate);
  controls.enableDamping = true;
  controls.minDistance = 0.15;
  controls.maxDistance = 58;
  controls.maxZoom = 15;
  controls.minZoom = 0.45;
  const guide = {
    WIRING: "Component side · key at top. Solid lines show top copper. Dashed lines show the underside return. Pin 2 shares the internal shield.",
    TRACER: "Grid bias runs from 0 to −5 V. The bright dot follows the dashed load line. The ring marks the DC bias.",
    SUPPLY: "Plate and screen currents drive the ammeter. The voltmeter reads B+.",
    BENCH: "Click an instrument or the board for a closer look.",
    TOP: "Cross-section · mica spacers hidden. Cyan dots are electrons. Orange dots are secondaries.",
  };
  document.getElementById("guide").textContent = guide[which] || "";
  setPointMode(tube, camera, canvas.clientHeight || 1080);
  controls.target.set(...target);
  controls.update();
  for (const b of viewBtns) b.classList.toggle("on", b.dataset.v === which);
}

function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (!w || !h) return;
  invalidate();
  aspect = w / h;
  renderer.setSize(w, h, false);
  resizeCameras(cams, aspect);
  setPointMode(tube, camera, h);
}
new ResizeObserver(resize).observe(canvas);

// ------------- sim state -----------------------------------------------------
let simKey = (location.hash || "#pentode").slice(1);
if (!(Object.hasOwn(SIMS,simKey))) simKey = "pentode";
let S, params;

function loadSim(key) {
  simKey = key;
  location.hash = key;
  const cfg = SIMS[key];
  params = { ...cfg.defaults, ...urlParams(key) };
  S = makeState(cfg);
  reset(S, params);
  buildControls();
  applyVisibility();
  steps = 0;
  dirty = true;
  warmUp();
  const wantView = new URLSearchParams(location.search).get("view");
  for (const b of viewBtns) {
    b.hidden=(key==="pentode" && !["TOP","INSIDE","OVER"].includes(b.dataset.v)) ||
      (key!=="curves" && b.dataset.v==="TRACER");
  }
  setView(wantView && viewBtns.some(b=>!b.hidden&&b.dataset.v===wantView) ? wantView
                                       : (cfg.scope ? "BENCH" : "OVER"));
  simSel.value = key;
}

/**
 * Any control key may be set from the query string, so a lesson can be linked
 * at its exact settings — e.g. ?vg2=150&vp=60&sup=0#pentode is the tetrode
 * kink of LESSONS.md Part I. Booleans take 0/1.
 */
function urlParams(key) {
  const q = new URLSearchParams(location.search);
  const out = {};
  for (const c of CONTROLS[key]) {
    const v = q.get(c.k);
    if (v === null) continue;
    if(c.bool) out[c.k]=v!=="0" && v!=="false";
    else if(v.trim() && Number.isFinite(+v)) out[c.k]=Math.min(c.max,Math.max(c.min,+v));
  }
  return out;
}

/**
 * Run the sim forward before the first paint. The amplifier builds need
 * hundreds of frames for the perveance calibration and the bypass capacitors
 * to settle — the Blender original just makes you sit and watch it drift for
 * the first minute. ?warm=N overrides (0 to watch it settle from cold).
 */
function warmUp() {
  const q = new URLSearchParams(location.search).get("warm");
  const n = q !== null ? parseInt(q, 10) || 0 : (SIMS[simKey].warm || 0);
  for (let i = 0; i < n; i++) { step(S, params); steps++; }
}

function applyVisibility() {
  tube.glass.visible = !!params.showGlass;
  tube.grid3.visible = params.sup !== false;
  updateBench(bench, simKey, params, view);
  renderer.shadowMap.needsUpdate=true;
}

// ------------- panel ---------------------------------------------------------
const simSel = document.getElementById("sim");
for (const [k, cfg] of Object.entries(SIMS)) {
  simSel.add(new Option(cfg.label, k));
}
simSel.onchange = () => loadSim(simSel.value);

// A hash-only change does not reload the page, so LESSONS.md links like
// web/#curves would otherwise land on whatever sim was already showing.
addEventListener("hashchange", () => {
  const key = location.hash.slice(1);
  if (Object.hasOwn(SIMS,key) && key !== simKey) loadSim(key);
});

const viewBtns = [];
const viewsEl = document.getElementById("views");
for (const [label, key] of [["Top", "TOP"], ["Inside", "INSIDE"],
                            ["Overview", "OVER"], ["Bench", "BENCH"], ["Board","BOARD"], ["Wiring","WIRING"],
                            ["Scope","SCOPE"], ["Tracer","TRACER"], ["Supply","SUPPLY"], ["Generator","GEN"]]) {
  const b = document.createElement("button");
  b.textContent = label;
  b.dataset.v = key;
  b.onclick = () => setView(key);
  viewsEl.append(b);
  viewBtns.push(b);
}

const ctlEl = document.getElementById("controls");
const meterEl = document.getElementById("meter");
const noteEl = document.getElementById("note");
const hudEl = document.getElementById("hud");

function buildControls() {
  ctlEl.replaceChildren();
  for (const c of CONTROLS[simKey]) {
    if (c.bool) {
      const lab = document.createElement("label");
      lab.className = "chk";
      const inp = document.createElement("input");
      inp.type = "checkbox";
      inp.checked = !!params[c.k];
      inp.onchange = () => {
        params[c.k] = inp.checked; applyVisibility(); dirty = true;
      };
      lab.append(inp, document.createTextNode(c.label));
      ctlEl.append(lab);
      continue;
    }
    const wrap = document.createElement("div");
    wrap.className = "ctl";
    const lab = document.createElement("label");
    const val = document.createElement("span");
    const show = () =>
      (val.textContent = `${params[c.k].toFixed(c.fmt)} ${c.unit}`);
    lab.append(document.createTextNode(c.label), val);
    const inp = document.createElement("input");
    inp.type = "range";
    inp.id="control-"+c.k; lab.htmlFor=inp.id;
    inp.min = c.min; inp.max = c.max; inp.step = c.step;
    inp.value = params[c.k];
    inp.oninput = () => {
      params[c.k] = parseFloat(inp.value);
      show();
      if (c.k === "T") applyHeat(tube, params.T);
      updateBench(bench, simKey, params, view);
      dirty = true;
    };
    show();
    wrap.append(lab, inp);
    ctlEl.append(wrap);
  }
  applyHeat(tube, params.T);
}

let running = true;
const playBtn = document.getElementById("play");
const setPlay = () => {
  invalidate();
  playBtn.textContent = running ? "Pause" : "Run";
  playBtn.classList.toggle("on", running);
};
playBtn.onclick = () => { running = !running; setPlay(); };
document.getElementById("reset").onclick =
  () => { reset(S, params); steps = 0; warmUp(); dirty=true; };
addEventListener("keydown", (e) => {
  if (e.key === " " && !e.target.matches("input, select, button")) { e.preventDefault(); running = !running; setPlay(); }
});

// A short click in the bench camera selects the physical object under it.
let down;
canvas.addEventListener("pointerdown", e=>{ down=[e.clientX,e.clientY]; });
canvas.addEventListener("pointerup", e=>{
  if(view!=="BENCH" || e.button!==0 || !down || Math.hypot(e.clientX-down[0],e.clientY-down[1])>5)return;
  const rect=canvas.getBoundingClientRect();
  const ray=new THREE.Raycaster();
  ray.setFromCamera({x:2*(e.clientX-rect.left)/rect.width-1,y:1-2*(e.clientY-rect.top)/rect.height},camera);
  const targets=new Map([[bench.scope.base,"SCOPE"],[bench.tracer.base,"TRACER"],
    [bench.gen.base,"GEN"],[bench.psu.base,"SUPPLY"],[bench.boardRoot,"BOARD"],[tube.root,"OVER"]]);
  const hit=ray.intersectObjects([...targets.keys()].filter(o=>o.visible),true)[0];
  for(let o=hit?.object;o;o=o.parent) {
    if(targets.has(o)){ setView(targets.get(o)); break; }
  }
});

// ------------- loop ----------------------------------------------------------
let acc = 0, prev = performance.now(),
    steps = 0, dirty = true;

function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min((now - prev) / 1000, 0.25);
  prev = now;

  let stepped = 0;
  if (running) {
    acc += dt;
    // cap the catch-up so a backgrounded tab does not stall on resume
    for (let n = 0; acc >= DT && n < 3; n++) {
      step(S, params); steps++; stepped++; acc -= DT;
    }
    if (acc > DT) acc = 0;
  }

  controls.update();
  if(!stepped && !dirty && !redraw)return;
  redraw=false;
  if(stepped || dirty)pushParticles(tube, S);
  const meterText = METERS[simKey](S, params);
  // the instrument canvases only change when the physics did; re-uploading
  // them every rAF is a few MB/frame of texture traffic for nothing
  if (stepped || dirty) { drawInstruments(bench, simKey, S, params); }
  dirty = false;
  meterEl.textContent = meterText;
  noteEl.textContent = params.sup === false ? "TETRODE MODE (no suppressor)" : "";

  hudEl.innerHTML = `<b>${running ? "●" : "Ⅱ"}</b>  ${SIMS[simKey].label}  ·  ${viewBtns.find(b=>b.dataset.v===view).textContent}`;
  renderer.render(scene, camera);
}

// one handle for poking at a running sim from the console.
// NOT `window.sim` — the <select id="sim"> already owns that global.
window.__sim = { get S() { return S; }, get params() { return params; },
               tube, bench, cams, scene, renderer,
               get camera() { return camera; } };

loadSim(simKey);
setPlay();
resize();
requestAnimationFrame(tick);
