import * as THREE from "three";
import { group, part, finish, texture, decal, ring, cylinder, box, lead } from "./hardware.js";

import { pads, pins, nets, pcbZ } from "./layout.js";

const width=10.4, height=5.9, center=-1.08;
const metal=finish(0xd3d0c5,0.27,0.85), brass=finish(0xdab767,0.32,0.87);
const black=finish(0x242127), ceramic=finish(0xeee4c9,0.33);
const through=Object.values(pads).flatMap(p=>Array.isArray(p[0])?p:[p]);
const letters="#f8dfad";
function artwork(wiring,cb,sup,bottom=false,cg=false,ck=false) {
  return texture(2080,1180,(ctx,w,h)=>{
    ctx.fillStyle=wiring?"#102d2c":"#70371f";
    ctx.fillRect(0,0,w,h);
    if(!wiring){
      const img=ctx.getImageData(0,0,w,h);
      for(let i=0;i<img.data.length;i+=4) {
        const noise=(Math.random()-0.5)*11;
        for(let j=0;j<3;j++)img.data[i+j]+=noise;
      }
      ctx.putImageData(img,0,0);
    }
    ctx.translate(w/2,h/2+center*200);
    const ink=(s,x,y,size=27,color=letters)=>{
      ctx.fillStyle=color;ctx.font="bold "+size+"px monospace";
      ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillText(s,200*x,-200*y);
    };
    const path=(points,pen,color)=>{
      ctx.beginPath();ctx.lineJoin=ctx.lineCap="round";ctx.strokeStyle=color;ctx.lineWidth=pen;
      for(const [x,y] of points)ctx.lineTo(200*x,-200*y);
      ctx.stroke();
    };
    for(const [net,c,paths] of nets)for(const pts of paths) {
      const back=net==="0V";
      if(!wiring && back!==bottom)continue;
      ctx.setLineDash([]);
      if(wiring && back) {
        path(pts,6,c);
        ctx.setLineDash([26,42]);
      }
      path(pts,29,wiring?"#112425":"#61311e");
      path(pts,21,wiring?c:"#b56c31");
      path(pts,12,wiring?c:"#c07d40");
    }
    ctx.setLineDash([]);
    for(const [x,y] of [...through,...pins.map(p=>p.xy)]) {
      for(const [r,c] of [[32,"#e8b466"],[22,"#97816b"],[12,"#1b1614"]]) {
        ctx.fillStyle=c;ctx.beginPath();ctx.arc(200*x,-200*y,r,0,Math.PI*2);ctx.fill();
      }
    }
    if(bottom)return;
    for(const [name,left,right] of [["RL",...pads.RL],["RG2",...pads.RG2],[cb?"RK":"LINK",...pads.RK]]) {
      const x=(left[0]+right[0])/2,y=left[1];
      ctx.strokeStyle=letters;ctx.lineWidth=3;ctx.strokeRect(x*200-108,-y*200-39,216,78);
      ink(name,x,y+(wiring?0:(name==="RG2"?-0.33:-0.32)));
      if(wiring) {
        for(const pad of [left,right])path([pad,[x+Math.sign(pad[0]-x)*0.54,y]],6,letters);
      }
    }
    ink("CG2",2.56,1.38);ink("CK",-3.5,1.54,23);
    ink("IN",-3.92,-0.57);ink("0V",wiring?-4.84:-4.52,-0.57);
    ink("B+",3.84,-2.88);ink("0V",wiring?4.83:4.52,-2.88);
    ink("6.3 V  ~",-0.21,-3.31);ink("G3",-1.76,-3.08);
    ink("TP1  G1",-3.4,-3.08);ink("TP2  P",1.91,-3.08);
    if(wiring) {
      ink("TOP    ━━━    SIGNAL  /  SUPPLY",-2.71,-3.8,29);
      ink("BOTTOM   ┄┄┄   COMMON",2.78,-3.8,29);
    } else ink("6AU6   •   "+(cb?"CATHODE BIAS":"R–C AMPLIFIER"),0,-3.79,35);
    ink("V1   /   7BK",3.98,1.4,36);
    if(wiring) {
      for(const [i,pin] of pins.entries()){
        const [x,y]=pin.xy;
        ink(String(i+1),x*0.65,y*0.65,38,"#ffffff");
        const labels=[[-0.72,0.91],[-1.87,-0.51],[-0.94,-1.04],[0.47,-1.22],[1.09,-0.8],[1.32,0.23],[0.99,0.88]];
        ink(pin.name,...labels[i],31,"#fff1c9");
      }
      ink("KEY",0,0.89,21);
      if(sup)path(pads.JP,9,"#cbd4c9");
      for(const [a,b] of [cg&&pads.CG,ck&&pads.CK].filter(Boolean)){
        const x=(a[0]+b[0])/2,y=a[1];
        for(const d of [-1,1]){
          path([[x+d*0.065,y-0.12],[x+d*0.065,y+0.12]],7,letters);
          path([[x+d*0.065,y],[x+d*0.25,y]],5,letters);
        }
      }
    }
  });
}

const bandColors=[0x151416,0x673120,0xb51e0e,0xf47823,0xf3be20,0x157844,0x204690,0x792966,0x8b8d89,0xfbf6ee];
function resistor(parent, ends) {
  const [[a,y],[b]]=ends, x=(a+b)/2;
  const g=group(parent,[x,y,pcbZ+0.266],"Carbon resistor");
  const body=new THREE.LatheGeometry([[0,-0.6],[0.125,-0.6],[0.177,-0.55],[0.18,-0.44],
    [0.158,-0.34],[0.158,0.34],[0.18,0.44],[0.177,0.55],[0.125,0.6],[0,0.6]]
    .map(p=>new THREE.Vector2(...p)),40).rotateZ(-Math.PI/2);
  part(g,body,finish(0xc19861,0.42));
  const bands=[-0.44,-0.21,0.02,0.45].map((offset,i)=>{
    const mat=i===3?brass:finish(0xffffff,0.45);
    cylinder(g,i===0||i===3?0.181:0.159,0.084,[offset,0,0],mat,"x",40);
    return mat;
  });
  for(const side of [-1,1]) {
    const d=side*Math.abs(b-a)/2;
    lead(g,[[side*0.54,0,0],[d-side*0.07,0,0],[d,0,-0.07],[d,0,-0.27]],0.025,metal);
  }
  return {g,set(kohm){
    let exp=Math.floor(Math.log10(kohm*1000))-1;
    let digits=Math.round(kohm*1000/10**exp);
    if(digits>=100){digits=10;exp++;}
    [Math.floor(digits/10),digits%10,exp].forEach((v,i)=>bands[i].color.setHex(bandColors[v]));
  }};
}
function capacitor(parent,[a,b],name) {
  const x=(a[0]+b[0])/2, y=a[1];
  const g=group(parent,[x,y,pcbZ],name);
  for(const pin of [a,b])lead(g,[[pin[0]-x,0,0],[(pin[0]-x)*0.7,0,0.17],[(pin[0]-x)*0.6,0,0.27]],0.024,metal);
  cylinder(g,0.324,1.03,[0,0,0.73],metal);
  const map=texture(768,420,(c,w,h)=>{
    c.fillStyle="#202f41";c.fillRect(0,0,w,h);
    c.fillStyle="#d0c8a9";c.fillRect(495,0,65,h);
    c.fillStyle="#132431";c.font="bold 52px monospace";
    for (let i=0;i<5;i++)c.fillText("−",513,66+i*82);
    c.fillStyle="#f6e9c0";c.font="bold 48px monospace";
    c.fillText(name,124,166);c.fillText("BYPASS",124,229);
    c.font="30px monospace";c.fillText("ELECTROLYTIC",124,292);
  });
  part(g,new THREE.CylinderGeometry(0.33,0.33,0.89,48,1,true).rotateX(Math.PI/2),
    finish(0xffffff,0.37,0.21,{map}),[0,0,0.73]).rotation.z=-1.91;
  for(const z of [0.25,1.21])ring(g,0.303,0.027,[0,0,z],metal);
  cylinder(g,0.268,0.02,[0,0,1.246],black);
  return g;
}
function socket(parent) {
  const g=group(parent,[0,0,pcbZ],"Seven-pin porcelain socket");
  cylinder(g,1.40,0.09,[0,0,0.08],metal,"z",80);
  cylinder(g,1.27,0.44,[0,0,0.33],ceramic,"z",80);
  ring(g,1.21,0.066,[0,0,0.47],ceramic);
  ring(g,1.25,0.025,[0,0,0.25],ceramic);
  cylinder(g,0.35,0.56,[0,0,0.28],black);
  for(const {xy:[x,y]} of pins) {
    cylinder(g,0.122,0.02,[x,y,0.55],black);
    ring(g,0.082,0.022,[x,y,0.565],brass);
    cylinder(g,0.06,0.27,[x,y,-0.016],metal);
  }
  for(const s of [-1,1]){
    box(g,[0.57,0.41,0.06],[s*1.36,0,0.08],metal,0.025);
    screw(g,s*1.5,0,0.13);
  }
}
function screw(parent,x,y,z) {
  cylinder(parent,0.139,0.066,[x,y,z],metal,"z",24);
  box(parent,[0.213,0.027,0.012],[x,y,z+0.033],black).rotation.z=x+y;
}
export function circuit(parent) {
  const board=group(parent,[0,0,0],"6AU6 amplifier");
  const parts=group(board);
  box(board,[width, height,0.13],[0,center,pcbZ-0.066],finish(0x7d451e),0.045);
  const surface=decal(board,width,height,[0,center,pcbZ],null);
  surface.material.transparent=false;
  const foil=decal(board,width,height,[0,center,pcbZ-0.133],artwork(false,false,false,true));
  foil.material.side=THREE.BackSide;
  foil.material.transparent=false;
  let lastArtwork;
  socket(parts);
  const rl=resistor(parts,pads.RL),rg=resistor(parts,pads.RG2),rk=resistor(parts,pads.RK);
  const cg=capacitor(parts,pads.CG,"CG2"),ck=capacitor(parts,pads.CK,"CK");
  const jumper=([a,b])=>lead(parts,[[...a,pcbZ],[...a,pcbZ+0.13],[...b,pcbZ+0.13],[...b,pcbZ]],0.031,metal);
  const bridge=jumper(pads.RK), link=jumper(pads.JP);
  for(const [x,y] of [...through,...pins.map(p=>p.xy)]) {
    const fillet=new THREE.LatheGeometry([[0.125,0],[0.088,0.024],[0.048,0.068],[0.03,0.109],[0,0.114]]
      .map(p=>new THREE.Vector2(...p)),20).rotateX(-Math.PI/2);
    part(board,fillet,metal,[x,y,pcbZ-0.134]);
    ring(parts,0.077,0.041,[x,y,pcbZ+0.028],metal);
    cylinder(parts,0.045,0.07,[x,y,pcbZ+0.032],metal);
  }
  for(const x of [-4.85,4.85])for(const y of [-3.73,1.56]){
    cylinder(board,0.195,0.48,[x,y,pcbZ-0.367],brass,"z",6);
    screw(board,x,y,pcbZ+0.04);
  }
  for(const [tag,color] of Object.entries({B:0x932416,RET:0x191b1c,IN:0xae6629,COM:0x191b1c,H1:0x547445,H2:0x547445,TP1:0x236944,TP2:0xad5224})) {
    const [x,y]=pads[tag];
    cylinder(parts,0.161,0.19,[x,y,pcbZ+0.113],finish(color));
    cylinder(parts,0.081,0.31,[x,y,pcbZ+0.25],brass);
    ring(parts,0.092,0.022,[x,y,pcbZ+0.35],metal);
  }
  return { pads, update(key,p,wiring) {
    const cb=key==="cb", sup=p.sup!==false;
    const id=[cb,wiring,wiring&&sup,wiring&&p.g2Bypass,wiring&&cb&&p.kBypass].join();
    if(lastArtwork!==id){
      surface.material.map?.dispose();
      surface.material.map=artwork(wiring,cb,sup,false,p.g2Bypass,cb&&p.kBypass);
      surface.material.needsUpdate=true;
      lastArtwork=id;
    }
    parts.visible=!wiring;
    rl.set(p.rl);rg.set(p.rg2);
    rk.g.visible=cb; bridge.visible=!cb;
    if(cb)rk.set(p.rk);
    cg.visible=!!p.g2Bypass;ck.visible=cb&&!!p.kBypass;
    link.visible=sup;
  }};
}
