// The 6AU6 itself: procedural geometry, materials, lights, cameras.
//
// Electrode dimensions follow the engine. Z is up, as in the original model.
//
// Blender's node default_value colours are LINEAR, and three's working colour
// space is linear-srgb, so Color.setRGB(r, g, b) takes them unchanged.

import * as THREE from "three";
import { pins } from "./layout.js";
import { group, finish, part, lead, box, ring, cylinder, texture } from "./hardware.js";
import { R_C, G1, G2, G3, PLATE_A, PLATE_B, Z_HALF, POOL, POOL2, PARK }
  from "./engine.js";

const lin = (r, g, b) => new THREE.Color().setRGB(r, g, b);

// ------------- material helpers ----------------------------------------------
export function principled(color, { metalness = 0.0, roughness = 0.5,
                                    alpha = 1.0, glow = 0.0,
                                    glowColor = null } = {}) {
  const m = new THREE.MeshStandardMaterial({
    color: lin(...color), metalness, roughness,
    transparent: alpha < 1.0, opacity: alpha,
  });
  if (alpha < 1.0) { m.depthWrite = false; m.side = THREE.DoubleSide; }
  if (glow > 0.0) {
    m.emissive = lin(...(glowColor || color));
    m.emissiveIntensity = glow;
  }
  return m;
}

/** Blender's Emission shader: emissiveIntensity is unclamped and linear, so
 *  strengths > 1 survive into the tone mapper exactly as EEVEE's did. */
export function emission(color, strength) {
  return new THREE.MeshStandardMaterial({
    color: 0x000000, emissive: lin(...color), emissiveIntensity: strength,
    roughness: 1.0, metalness: 0.0,
  });
}

// ------------- geometry helpers ----------------------------------------------
const cyl = (r, depth, segs = 48) =>
  new THREE.CylinderGeometry(r, r, depth, segs).rotateX(Math.PI / 2);

/** _poly_curve: a polyline swept by a round bevel. */
function polyTube(pts, bevel, closed = false) {
  const curve = new THREE.CatmullRomCurve3(
    pts.map((p) => new THREE.Vector3(...p)), closed);
  return new THREE.TubeGeometry(curve, Math.max(pts.length * 2, 8), bevel, 8,
                                closed);
}

function mesh(geo, mat, name, parent) {
  const o = new THREE.Mesh(geo, mat);
  o.name = name;
  if (parent) parent.add(o);
  return o;
}

/** One grid: helical wire plus its two support rods. */
function helix(g, mat, parent, name) {
  const spt = 40;
  const turns = Math.trunc(2.2 / g.pitch);
  const n = turns * spt;
  const z0 = -turns * g.pitch / 2.0;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    pts.push([g.r * Math.cos(2 * Math.PI * i / spt),
              g.r * Math.sin(2 * Math.PI * i / spt),
              z0 + g.pitch * i / spt]);
  }
  const grp = new THREE.Group();
  grp.name = name;
  parent.add(grp);
  mesh(polyTube(pts, g.wire), mat, name + "Wire", grp);
  const a = g.rod_ang * Math.PI / 180;
  for (const sgn of [1, -1]) {
    const rod = mesh(cyl(g.rod, 2.66, 16), mat, name + "Rod", grp);
    rod.position.set(sgn * g.r * Math.cos(a), sgn * g.r * Math.sin(a), 0.03);
  }
  return grp;
}

/** The flattened superellipse plate, with the cutaway window on -Y. */
function plateGeometry() {
  const nz = 27, na = 96;
  const zs = [];
  for (let i = 0; i < nz; i++) zs.push(-1.28 + (2.56 * i) / (nz - 1));
  const angs = [];
  for (let i = 0; i < na; i++) angs.push(2 * Math.PI * i / na);
  const srad = (th) => {
    const c = Math.abs(Math.cos(th)) / PLATE_A;
    const s = Math.abs(Math.sin(th)) / PLATE_B;
    return Math.pow(c * c * c * c + s * s * s * s, -0.25);
  };
  const verts = [];
  for (const z of zs) {
    for (const a of angs) {
      const r = srad(a);
      verts.push(r * Math.cos(a), r * Math.sin(a), z);
    }
  }
  const idx = [];
  for (let iz = 0; iz < nz - 1; iz++) {
    const zmid = 0.5 * (zs[iz] + zs[iz + 1]);
    for (let ia = 0; ia < na; ia++) {
      const ja = (ia + 1) % na;
      const amid = angs[ia] + Math.PI / na;
      const w = ((amid + Math.PI) % (2 * Math.PI)) - Math.PI;
      if (Math.abs(w + Math.PI / 2) < Math.PI / 5 && Math.abs(zmid) < 0.92) {
        continue;                       // the cutaway window
      }
      const a0 = iz * na + ia, b0 = iz * na + ja;
      const a1 = (iz + 1) * na + ia, b1 = (iz + 1) * na + ja;
      idx.push(a0, b0, b1, a0, b1, a1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;                           // SOLIDIFY -> material side: DoubleSide
}

/** Miniature T-5.5 envelope: straight sides, dome, exhaust nipple on top. */
function glassGeometry() {
  const profile = [[0.28,-1.784],[1.19,-1.784],[1.31,-1.77],[1.374,-1.725],
    [1.408,-1.66],[1.42,-1.5],[1.42,1.44],[1.414,1.55],[1.39,1.67],
    [1.31,1.79],[1.17,1.91],[0.99,2.01],[0.74,2.078],[0.46,2.108],
    [0.28,2.12],[0.18,2.16],[0.122,2.245],[0.079,2.377],[0.047,2.421],[0,2.437]];
  return new THREE.LatheGeometry(profile.map(p=>new THREE.Vector2(...p)),112).rotateX(Math.PI/2);
}

// Reflection of long studio lights in thin blown glass. A single forward pass
// keeps the moving particles sharp even through the curved envelope.
function envelope(root) {
  const shell=group(root,[0,0,0],"Glass");
  const glass=new THREE.ShaderMaterial({
    transparent:true, depthWrite:false,
    vertexShader:`
      varying vec3 n,eye,local;
      void main(){
        vec4 p=modelViewMatrix*vec4(position,1.);
        local=position; eye=-p.xyz; n=normalMatrix*normal;
        gl_Position=projectionMatrix*p;
      }`,
    fragmentShader:`
      varying vec3 n,eye,local;
      float strip(vec3 r,vec2 c, vec2 size, float blur){
        vec2 a=abs(r.xy-c)-size;
        return 1.-smoothstep(0.,blur,max(a.x,a.y));
      }
      void main(){
        vec3 N=normalize(n), V=normalize(eye), r=reflect(-V,N);
        float edge=pow(1.-max(dot(N,V),0.),3.3);
        float front=smoothstep(-.45,.15,r.z);
        float lamp=(.73*strip(r,vec2(-.91,.21),vec2(.021,.56),.025)
                  +.32*strip(r,vec2(-.79,.23),vec2(.052,.49),.07)
                  +.58*strip(r,vec2(.96,.08),vec2(.021,.59),.02)
                  +.24*strip(r,vec2(.69,.52),vec2(.015,.36),.04)
                  +.6*strip(r,vec2(.12,.86),vec2(.55,.034),.07))*front;
        float z=local.z+.084*local.x-.045*sin(local.y*5.);
        float getter=smoothstep(1.50,1.92,z)*(1.-smoothstep(2.10,2.17,z));
        vec3 silver=mix(vec3(.022,.019,.015),vec3(.59,.60,.58),smoothstep(.28,1.,r.y));
        vec3 color=mix(vec3(.32,.49,.57),silver,getter);
        float alpha=.037+.68*edge+.91*getter;
        gl_FragColor=vec4(mix(color,vec3(1.25,1.34,1.4),lamp),min(1.,alpha+.64*lamp));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  });
  part(shell,glassGeometry(),glass).renderOrder=3;
  const stamp=texture(640,232,(c,w,h)=>{
    c.textAlign="center";c.fillStyle=c.strokeStyle="#f4e9cc";
    c.lineWidth=6;c.beginPath();c.ellipse(320,118,279,104,0,0,Math.PI*2);c.stroke();
    c.font="bold 126px serif";c.fillText("6AU6",320,157);
    c.globalCompositeOperation="destination-out";
    for(let i=0;i<3900;i++)c.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*4,2);
  });
  const badge=part(shell,new THREE.CylinderGeometry(1.424,1.424,0.42,54,1,true,-0.42,0.84)
    .rotateX(Math.PI/2),finish(0xffffff,0.7,0,{map:stamp,transparent:true,depthWrite:false,opacity:0.88}),[0,0,1.15]);
  badge.renderOrder=4;
  return shell;
}

// Perforated mica spacers, folded seams and welded tabs are visible in img/.
function structure(root,nickel,mica) {
  const ribbon=finish(0x434142,0.45,0.84);
  const spacer=new THREE.Shape();
  for(let i=0;i<144;i++){
    const a=i*Math.PI/72,r=i%12<3?1.39:1.314;
    spacer[i?"lineTo":"moveTo"](r*Math.cos(a),r*Math.sin(a));
  }
  spacer.closePath();
  function hole(x,y,r){
    const p=new THREE.Path();p.absarc(x,y,r,0,2*Math.PI,true);spacer.holes.push(p);
  }
  hole(0,0,0.29);
  for(let i=0;i<12;i++){
    const a=(i+0.5)*Math.PI/6;
    hole(1.19*Math.cos(a),1.19*Math.sin(a),0.054);
  }
  for(const g of [G1,G2,G3]){
    const a=g.rod_ang*Math.PI/180;
    for(const s of [-1,1])hole(s*g.r*Math.cos(a),s*g.r*Math.sin(a),g.rod+0.007);
  }
  const wafer=new THREE.ExtrudeGeometry(spacer,{depth:0.028,bevelEnabled:false,curveSegments:10});
  for(const z of [-1.322,1.29]) {
    const disk=part(root,wafer,mica,[0,0,z]);
    disk.name="Mica spacer";
  }
  for(const side of [-1,1]){
    box(root,[0.263,0.071,2.54],[side*1.119,0,0],ribbon,0.02);
    cylinder(root,0.039,2.79,[side*1.072,0,0.01],nickel);
    for(const z of [-1.05,-0.62,-0.2,0.2,0.62,1.05])
      cylinder(root,0.046,0.079,[side*1.16,0,z],ribbon,"y",16);
    for(const y of [-0.54,0.54]){
      box(root,[0.061,0.088,2.29],[side*0.965,y,0],ribbon,0.03);
      for(const z of [-0.85,0,0.85])
        box(root,[0.026,0.062,0.137],[side*0.996,y,z],nickel,0.01);
    }
    for(const z of [-1.106,1.106])box(root,[1.07,0.041,0.046],[0,side*0.88,z],ribbon,0.02);
  }
  ring(root,0.78,0.051,[0,0,1.59],nickel);
  lead(root,[[-1.07,0,1.32],[-1.03,0,1.54],[-0.78,0,1.59]],0.034,nickel);
  const ends=[[G1.r,0],[-G3.r/Math.SQRT2,-G3.r/Math.SQRT2],[-0.05,0],[0.05,0],
              [1.072,0],[0,G2.r],[0,0.12]];
  for(const [i,{xy:[x,y]}] of pins.entries()){
    const [u,v]=ends[i];
    lead(root,[[x,y,-1.83],[x,y,-1.58],[u,v,-1.43],[u,v,-1.21]],0.024,nickel);
    cylinder(root,0.081,0.18,[x,y,-1.71],nickel);
    ring(root,0.114,0.037,[x,y,-1.69],mica);
  }
}

/** A soft round dot for the electron point sprites. */
function discTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grd.addColorStop(0.0, "rgba(255,255,255,1)");
  grd.addColorStop(0.55, "rgba(255,255,255,1)");
  grd.addColorStop(1.0, "rgba(255,255,255,0)");
  g.fillStyle = grd;
  g.beginPath();
  g.arc(32, 32, 32, 0, Math.PI * 2);
  g.fill();
  const tex = new THREE.CanvasTexture(c);
  // No mipmaps. A minified sprite has its alpha averaged down by the mip
  // chain, which drops it under alphaTest and discards the fragment — the
  // electrons vanished entirely at the bench camera's distance.
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  return tex;
}

/** A Points bank fed straight from the engine's draw buffer. */
function bank(n, color, size, sprite, strength = 1.0) {
  const geo = new THREE.BufferGeometry();
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set(PARK, i * 3);
  geo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
  // Opaque, not additive: in shots/2_inside_nominal.png the electrons OCCLUDE
  // the grid wires behind them rather than glowing through.
  const mat = new THREE.PointsMaterial({
    color: lin(...color.map((c) => c * strength)), size,
    sizeAttenuation: true, map: sprite, toneMapped: false,
    alphaTest: 0.5, transparent: false, depthWrite: true,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.userData.worldSize = size;
  return pts;
}

// An electron drawn smaller than this reads as nothing at all. The banks are
// the whole point of the simulation, so hold them at a legible size rather
// than at true scale when the camera is far away.
const MIN_POINT_PX = 2.2;

/**
 * Size the electron sprites for the active camera.
 *
 * Two things go wrong if you just set a world size and forget it:
 *  - PointsMaterial attenuates from the perspective divide, which collapses to
 *    nothing under an OrthographicCamera (the Top view showed no electrons).
 *  - At true scale (0.018 = the Blender icospheres' diameter) the dots are
 *    ~2.5 px from the bench camera 13 units away — invisible. That is the
 *    whole electron flow gone from three of the four sims.
 *
 * So: true world size when it is big enough to see, inflated to MIN_POINT_PX
 * when it is not, and a straight pixel size under ortho.
 */
export function setPointMode(T, camera, pixelHeight) {
  const ortho = camera.isOrthographicCamera;
  // px on screen per world unit at the tube, which sits at the origin
  const pxPerUnit = ortho
    ? pixelHeight / (camera.top - camera.bottom)
    : pixelHeight / (2 * Math.tan(camera.fov * Math.PI / 360) *
                     Math.max(camera.position.length(), 1e-3));
  for (const p of [T.electrons, T.secondaries]) {
    const m = p.material;
    if (m.sizeAttenuation !== !ortho) {
      m.sizeAttenuation = !ortho;
      m.needsUpdate = true;                // sizeAttenuation is a shader define
    }
    const world = p.userData.worldSize;
    const floor = MIN_POINT_PX / pxPerUnit;      // world units for MIN px
    m.size = ortho ? Math.max(world, floor) * pxPerUnit
                   : Math.max(world, floor)/Math.tan(camera.fov*Math.PI/360);
  }
}

// ------------- the tube ------------------------------------------------------

export function buildTube(scene) {
  const root = new THREE.Group();
  root.name = "Tube";
  scene.add(root);

  const T = {};   // handles the sim mutates per frame

  // --- materials
  const copper = principled([0.72, 0.35, 0.12], { metalness: 1.0, roughness: 0.32 });
  const silver = principled([0.75, 0.77, 0.80], { metalness: 1.0, roughness: 0.28 });
  const steel  = principled([0.42, 0.44, 0.47], { metalness: 1.0, roughness: 0.45 });
  const nickel = principled([0.60, 0.60, 0.62], { metalness: 1.0, roughness: 0.35 });
  const mica   = principled([0.82, 0.77, 0.62], { roughness: 0.55, alpha: 0.82 });
  T.matCathode = principled([0.32, 0.28, 0.23], { roughness: 0.65 });
  T.matHeater  = emission([1.0, 0.5, 0.2], 6.0);


  // --- cathode sleeve + heater hairpin (tips out the top)
  const sleeve = new THREE.CylinderGeometry(R_C,R_C,2*Z_HALF,48,1,true).rotateX(Math.PI/2);
  T.matCathode.side=THREE.DoubleSide;
  mesh(sleeve,T.matCathode,"Cathode",root);
  for(const z of [-Z_HALF,Z_HALF]) ring(root,R_C-0.009,0.009,[0,0,z],nickel);
  const hp = [[0.05, 0.0, 1.34], [0.05, 0.0, -1.02]];
  for (let i = 1; i <= 5; i++) {
    const a = Math.PI * i / 6;
    hp.push([0.05 * Math.cos(a), 0.0, -1.02 - 0.05 * Math.sin(a)]);
  }
  hp.push([-0.05, 0.0, -1.02], [-0.05, 0.0, 1.34]);
  mesh(polyTube(hp, 0.016), T.matHeater, "Heater", root).rotation.x=Math.PI;

  // --- three grids: control (copper), SCREEN (silver), suppressor (steel)
  helix(G1, copper, root, "Grid1");
  helix(G2, silver, root, "Grid2");
  T.grid3 = helix(G3, steel, root, "Grid3");

  // --- plate, micas, envelope, base
  const plate = mesh(plateGeometry(),
                     principled([0.054, 0.049, 0.046],
                                { metalness: 0.8, roughness: 0.46 }),
                     "Plate", root);
  plate.material.side = THREE.DoubleSide;
  structure(root,nickel,mica);
  T.glass=envelope(root);
  const button = mesh(cyl(1.34, 0.14), principled([0.55, 0.58, 0.60],
                      { roughness: 0.25, alpha: 0.19 }), "Button", root);
  button.position.z = -1.76;
  for (const {xy:[x,y]} of pins) {
    const pin = mesh(cyl(0.05, 0.62, 12), nickel, "Pin", root);
    pin.position.set(x,y,-2.10);
  }

  // --- particle banks: primaries (cyan) + secondaries (orange)
  const sprite = discTexture();
  T.electrons = bank(POOL, [0.12, 0.8, 1.0], 0.016, sprite);
  T.secondaries = bank(POOL2, [1.0, 0.23, 0.025], 0.021, sprite);
  root.add(T.electrons, T.secondaries);

  // --- lights. Blender's AREA lamps become spots, not directionals: an area
  // lamp ~6 units away falls off as 1/d², so the tube's interior gets
  // materially less light than its outside. A directional has no falloff at
  // all, which lit the plate bore far too hot in the Top and Inside views.
  // Spots keep the decay and still shadow from a single map (RectAreaLight
  // cannot shadow at all). Intensities are by eye against shots/ — Blender
  // Watts and three's candela have no conversion.
  const spot = (color, intensity, pos, mapSize) => {
    const L = new THREE.SpotLight(color, intensity, 0, 1.05, 1.0, 2.0);
    L.position.set(...pos);
    L.castShadow = true;
    L.shadow.mapSize.set(mapSize, mapSize);
    L.shadow.camera.near = 0.5;
    L.shadow.camera.far = 24;
    L.shadow.bias = -0.0016;
    scene.add(L.target);                  // target defaults to the origin
    return L;
  };
  const key = spot(0xffeed8, 19.0, [-3.2, -4.2, 3.2], 2048);
  const rim = spot(lin(1.0, 0.85, 0.7), 11.0, [2.5, 3.2, 1.2], 1024);
  // sits inside the cathode sleeve; fakes the sleeve's own glow
  T.cathLight = new THREE.PointLight(0xffffff, 0.35, 0, 2);
  T.cathLight.position.set(0.0, 0.0, 0.3);
  scene.add(key, rim, T.cathLight, new THREE.AmbientLight(0xffffff, 0.004));

  root.traverse((o) => {
    if (!o.isMesh) return;
    o.receiveShadow = true;
    o.castShadow = !o.material.transparent;
  });

  T.spacers=root.children.filter(o=>o.name==="Mica spacer");
  T.root = root;
  return T;
}

/** Thermal glow ramp for 300..1300 K (deep red -> orange). */
export function glow(T) {
  const x = Math.max(0.0, (T - 600.0) / 700.0);
  return [[1.0, 0.046 + 0.145 * x, 0.007 + 0.013 * x], x];
}

export function applyHeat(T, kelvin) {
  const [color, x] = glow(kelvin);
  const c = lin(...color);
  T.matHeater.emissive.copy(c);
  T.matHeater.emissiveIntensity = 16.0 * x ** 3;
  T.matCathode.emissive.copy(c);
  T.matCathode.emissiveIntensity = 3.4 * x ** 3;
  T.cathLight.color.copy(c);
  T.cathLight.intensity = 0.6 * x ** 3;
}

/** Push the engine's draw buffers into the Points geometry. */
export function pushParticles(T, S) {
  const a = T.electrons.geometry.attributes.position;
  a.array.set(S.draw);
  a.needsUpdate = true;
  const b = T.secondaries.geometry.attributes.position;
  b.array.set(S.draw2);
  b.needsUpdate = true;
}

// ------------- cameras -------------------------------------------------------
// Fit both axes of each inspection frame at any window aspect ratio.
const fovFor = (v, aspect) => {
  if (!v.width) return 2*Math.atan(18/(v.lens*Math.max(1,aspect))) * 180/Math.PI;
  const distance = new THREE.Vector3(...v.pos).distanceTo(new THREE.Vector3(...v.target));
  return 2*Math.atan(Math.max(v.height,v.width/aspect)/(2*distance))*180/Math.PI;
};
const orthoHalf = (v, aspect) => {
  const h = Math.max(v.ortho/aspect, v.height || v.ortho);
  return [h*aspect/2,h/2];
};

export const VIEWS = {
  // top camera inside the envelope just below the top mica: cross-section view.
  // Looking straight down needs its own up vector — with the scene's +Z up,
  // lookAt along -Z is degenerate and the orientation comes out garbage.
  TOP: { pos: [0, 0, 1.26], target: [0, 0, -0.5], ortho: 2.9, near: 0.003,
         up: [0, 1, 0] },
  // 135 deg azimuth: the only angle clear of all three rod pairs (0/90/45)
  INSIDE: { pos: [-0.64, 0.64, 0.05], target: [0.1, -0.1, 0.0], lens: 13,
            near: 0.004 },
  OVER: { pos:[2.15,-8.9,1.85],target:[0,0,0],width:4.5,height:5.74,near:0.01 },
  BENCH: { pos:[0,-23,10.8],target:[0,0.6,0.56],width:19.8,height:13.8,near:0.05 },
  BOARD: { pos:[0,-11,10],target:[0,-0.72,-1.16],width:12.5,height:8.9,near:0.025 },
  WIRING: { pos:[0,-1.08,10],target:[0,-1.08,-2.44],ortho:11.6,height:7.2,near:0.01,up:[0,1,0] },
  SCOPE: { pos:[-4.55,-8.1,3.25],target:[-5.76,2.32,2.97],width:8.25,height:5.95,near:0.02 },
  TRACER: { pos:[4.55,-8.1,3.25],target:[5.76,2.32,2.97],width:8.25,height:5.95,near:0.02 },
  SUPPLY: { pos:[4.55,-8.1,-1.12],target:[5.76,2.32,-1.29],width:8.15,height:4.35,near:0.02 },
  GEN: { pos:[-4.55,-8.1,-1.12],target:[-5.76,2.32,-1.29],width:8.15,height:4.35,near:0.02 },
};

export function makeCameras(aspect) {
  const cams = {};
  for (const [k, v] of Object.entries(VIEWS)) {
    let cam;
    if (v.ortho) {
      const [hw, hh] = orthoHalf(v, aspect);
      cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, v.near, 200);
    } else {
      cam = new THREE.PerspectiveCamera(fovFor(v, aspect), aspect,
                                        v.near, 200);
    }
    if (v.up) cam.up.set(...v.up);
    cam.position.set(...v.pos);
    cam.lookAt(...v.target);
    cams[k] = cam;
  }
  return cams;
}

export function resizeCameras(cams, aspect) {
  for (const [k, cam] of Object.entries(cams)) {
    const v = VIEWS[k];
    if (v.ortho) {
      const [hw, hh] = orthoHalf(v, aspect);
      cam.left = -hw; cam.right = hw;
      cam.top = hh; cam.bottom = -hh;
    } else {
      cam.fov = fovFor(v, aspect);
      cam.aspect = aspect;
    }
    cam.updateProjectionMatrix();
  }
}
