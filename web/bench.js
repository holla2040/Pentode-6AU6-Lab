// Z-up laboratory. The two instrument stacks share a common chassis width.
import * as THREE from "three";
import { pcbZ } from "./layout.js";
import { circuit } from "./circuit.js";
import { finish, group, box, lead, texture, decal, V, part } from "./hardware.js";
import { instrument, supply, generator, drawScope, drawTracer } from "./instruments.js";

const floor=-3.05, jacket=finish(0x242426,0.6), red=finish(0x91291e,0.47),
  brown=finish(0x704526), green=finish(0x455844);
function table(parent) {
  const wood=texture(2048,1024,(ctx,w,h)=>{
    const image=ctx.createImageData(w,h);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const t=y+1.7*Math.sin(x/148+y/56)+0.6*Math.sin(x/37+y/11);
      const v=1+0.08*Math.sin(t*1.7)+0.09*Math.sin(t/7)+0.13*Math.sin(t/31)+0.12*(Math.random()-0.5);
      image.data.set([108*v,69*v,41*v,255],4*(x+y*w));
    }
    ctx.putImageData(image,0,0);
    for(let i=0;i<600;i++){
      ctx.strokeStyle="rgba(249,202,141,0.12)";
      const x=Math.random()*w,y=Math.random()*h;
      ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+80*Math.random(),y+18*Math.random()-9);ctx.stroke();
    }
  });
  box(parent,[48,27,0.9],[0,3,floor-0.46],finish(0x613d27),0.14);
  decal(parent,47.75,26.75,[0,3,floor],wood);
  box(parent,[49,0.4,18],[0,13,4],finish(0x343330));
  box(parent,[46,0.24,1],[0,12.65,floor+0.5],finish(0x46362a));
}
function cables(parent,board,scope,gen,psu,curves) {
  const g=group(parent);
  const connect=(face,x,z,to,mat,via,r=0.048)=>{
    const start=face.localToWorld(V(x,-0.34,z));
    const [u,v]=board.pads[to];
    const end=[u,v,pcbZ+0.39];
    const path=[start.toArray(),[start.x,start.y-0.48,start.z],...via,[u,v,pcbZ+0.75],end];
    const curve=new THREE.CatmullRomCurve3(path.map(p=>V(...p)));
    const resting=curve.getSpacedPoints(120);
    for(const p of resting)p.z=Math.max(floor+r+0.015,p.z);
    part(g,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(resting),180,r,10),mat);
    lead(g,[[u,v,pcbZ+0.69],end],r*1.54,mat);
    lead(g,[start.toArray(),[start.x,start.y-0.49,start.z]],r*1.64,mat);
  };
  const low=floor+0.085;
  for (const i of [0,1]) {
    const path=curves ? [[-5.68-i*0.27,0.38,-1.96],[-5.65-i*0.24,-0.97,-2.62]] :
      [[5,1.52-i*0.15,0.69+i*0.15],[2.48,1.68,0.58+i*0.15],[1.91,2.04,-1.32],
       [-2,2.4+i*0.2,-1.8],[-4.25-i*0.45,1,-1.91]];
    connect(gen.face,1.61+i*0.94,-0.98,i?"COM":"IN",i?jacket:brown,path);
    const routes=[
      [[7.64,0.39,-2.54],[6.51,-3.94,low],[3.8,-4.95,low],[-0.25,-4.59,low]],
      [[8.46,0.23,-2.62],[7.02,-4.21,low],[3.84,-5.17,low],[0.73,-4.52,low]],
      [[7.76,0.3,-2.39],[6.69,-1.74,low],[5.03,-2.85,-1.86]],
      [[8.72,0.24,-2.37],[7.49,-2.08,low],[5.36,-2.96,-1.82]]
    ];
    for(const j of [i,i+2])
      connect(psu.face,0.18+j*0.88,-0.99,["H1","H2","B","RET"][j],[green,green,red,jacket][j],routes[j]);
    const probeRoute=curves ? (i?
      [[-9.35,1.06,1.17],[-9.72,0.68,-1.56],[-7.41,-4.61,low],[-4.83,-5.73,low],[0.89,-5.34,low],[2.21,-3.87,-1.82]] :
      [[-9.36,1.28,0.87],[-9.62,0.97,-1.36],[-6.8,-2.99,low],[-5.2,-3.96,-1.91]]) :
      (i?[[-6.2,-2.23,low],[-4.5,-5.6,low],[0.89,-5.34,low],[2.21,-3.87,-1.82]]:
         [[-7.24,-1.6,low],[-5.7,-3.61,-1.97]]);
    connect(scope.face,-1.62+i*0.82,-2.035,i?"TP2":"TP1",jacket,probeRoute,0.066);
  }
  return g;
}
export function buildBench(scene) {
  const props=group(scene), equipment=group(props);
  table(props);
  const boardRoot=group(props);
  const board=circuit(boardRoot);
  const scope=instrument(equipment,true),tracer=instrument(equipment,false);
  const gen=generator(equipment),psu=supply(equipment);
  const place=(device,side,z)=>{
    device.base.position.set(side*5.76,2.52,z);
    device.base.rotation.z=-side*0.10;
  };
  place(psu,1,-1.29);
  place(tracer,1,2.97);
  const arrangements=[];
  for(const curves of [false,true]){
    place(scope,-1,curves?2.97:-0.42);
    place(gen,curves?-1:1,curves?-1.29:2.10);
    arrangements.push({scope:scope.base.position.clone(),gen:gen.base.position.clone(),
      leads:cables(equipment,board,scope,gen,psu,curves)});
  }
  return {props,board,boardRoot,equipment,scope,tracer,gen,psu,arrangements};
}
export function updateBench(B,key,p,view) {
  B.props.visible=key!=="pentode";
  if(!B.props.visible)return;
  const wiring=view==="WIRING",curves=key==="curves";
  B.equipment.visible=!wiring;
  B.board.update(key,p,wiring);
  B.boardRoot.visible=!["SUPPLY","GEN","SCOPE","TRACER"].includes(view);
  B.tracer.base.visible=curves;
  const layout=B.arrangements[Number(curves)];
  B.scope.base.position.copy(layout.scope);
  B.gen.base.position.copy(layout.gen);
  B.gen.base.rotation.z=curves?0.10:-0.10;
  for(const l of B.arrangements)l.leads.visible=l===layout && B.boardRoot.visible;
  B.gen.update(p);
}
export function drawInstruments(B,key,S,p) {
  if(key==="pentode")return;
  B.psu.update(p,S);
  drawScope(B.scope.screen,S,p);
  if(key==="curves")drawTracer(B.tracer.screen,S,p);
}
