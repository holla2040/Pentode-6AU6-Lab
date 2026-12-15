// Small Three.js construction helpers. The lab is Z-up, panel faces point along -Y.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

export const V = (...p) => new THREE.Vector3(...p);
export const finish = (color, roughness = 0.48, metalness = 0, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export function group(parent, pos = [0,0,0], name = "") {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(...pos);
  parent.add(g);
  return g;
}
export function part(parent, geo, mat, pos = [0,0,0]) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(...pos);
  m.castShadow = m.receiveShadow = !mat.transparent && !mat.isMeshBasicMaterial;
  parent.add(m);
  return m;
}
export function box(parent, size, pos, mat, r = 0) {
  return part(parent, r ? new RoundedBoxGeometry(...size, 2, r) : new THREE.BoxGeometry(...size), mat, pos);
}
export function cylinder(parent, radius, length, pos, mat, axis = "z", segments = 32) {
  const geo = new THREE.CylinderGeometry(radius, radius, length, segments);
  if (axis === "z") geo.rotateX(Math.PI/2);
  if (axis === "x") geo.rotateZ(Math.PI/2);
  return part(parent, geo, mat, pos);
}
export function ring(parent, radius, wire, pos, mat, front = false) {
  const geo = new THREE.TorusGeometry(radius, wire, 10, 48);
  if (front) geo.rotateX(Math.PI/2);
  return part(parent, geo, mat, pos);
}
export function lead(parent, path, radius, mat) {
  const curve = new THREE.CatmullRomCurve3(path.map(p => V(...p)));
  return part(parent, new THREE.TubeGeometry(curve, 8*path.length, radius, 10), mat);
}
export function texture(w, h, draw) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext("2d");
  draw?.(ctx,w,h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return Object.assign(map, {ctx});
}
export function decal(parent, w, h, pos, map, front = false, lit = true) {
  const geo = new THREE.PlaneGeometry(w,h);
  if (front) geo.rotateX(Math.PI/2);
  const mat = lit ? finish(0xffffff,0.56,0,{map,transparent:true}) :
    new THREE.MeshBasicMaterial({map,toneMapped:false});
  const plane = part(parent,geo,mat,pos);
  plane.receiveShadow = lit;
  return plane;
}
