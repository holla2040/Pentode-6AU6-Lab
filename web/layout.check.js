// Regression checks for the educational PCB drawing, in component-side coordinates.
import assert from "node:assert/strict";
import { pins, pads, nets } from "./layout.js";

assert.deepEqual(pins.map(p=>p.name), ["G1","G3 / IS","H","H","P","G2","K"]);
const positions = [[-1,1],[-1,0],[-1,-1],[0,-1],[1,-1],[1,0],[1,1]];
const socket = pins.map(({xy},i)=>{
  assert.deepEqual(xy.map(n=>Math.abs(n)<1e-6 ? 0 : Math.sign(n)), positions[i]);
  return xy;
});
const expected = {
  G1:[socket[0],pads.IN,pads.TP1], G3:[socket[1],pads.JP[0]],
  H1:[socket[2],pads.H1], H2:[socket[3],pads.H2],
  P:[socket[4],pads.RL[0],pads.TP2], G2:[socket[5],pads.RG2[0],pads.CG[0]],
  K:[socket[6],pads.RK[0],pads.CK[0]], "B+":[pads.B,pads.RL[1],pads.RG2[1]],
  "0V":[pads.COM,pads.RET,pads.JP[1],pads.RK[1],pads.CK[1],pads.CG[1]]
};
const cross=([x,y],[u,v],[a,b])=>(u-x)*(b-y)-(v-y)*(a-x);
function touches([a,b],[c,d]) {
  for(const i of [0,1]){
    if(Math.max(a[i],b[i])<Math.min(c[i],d[i]) || Math.max(c[i],d[i])<Math.min(a[i],b[i]))return false;
  }
  return cross(a,b,c)*cross(a,b,d)<=1e-10 && cross(c,d,a)*cross(c,d,b)<=1e-10;
}
const traces=new Map();
for(const [name,,paths] of nets){
  const segments=paths.flatMap(path=>path.slice(1).map((p,i)=>[path[i],p]));
  const connected=new Set([segments[0]]);
  for(const s of connected)for(const t of segments)if(touches(s,t))connected.add(t);
  assert.equal(connected.size,segments.length,name+" has an isolated branch");
  traces.set(name,segments);
}
for(const [name,terminals] of Object.entries(expected)){
  for(const [other,segments] of traces){
    // Through-hole pads also penetrate the opposite layer.
    for(const p of terminals)assert.equal(segments.some(s=>touches(s,[p,p])),name===other,
      name+" terminal "+p+" on "+other);
    if(name===other || name==="0V" || other==="0V")continue;
    for(const s of traces.get(name))assert(!segments.some(t=>touches(s,t)),name+" crosses "+other);
  }
  assert(traces.has(name));
}
console.log("7 socket pins and 9 PCB nets connected, no same-layer crossings.");
