// The two plots are live textures on physical instrument panels. Plot coordinates
// stay in volts and mA until the final mapping to the 960 x 620 phosphor area.
import * as THREE from "three";
import { pcModelMa, PC_FAMILY_EC1, PC_VMAX, PC_IMAX, SCOPE_N } from "./engine.js";
import { finish, group, box, cylinder, ring, part, texture, decal } from "./hardware.js";

const amber = "#b8ff87", cyan = "#8bffbe", green = "#96ffb6", white = "#d2ffde";
const gray = "#98cdac", mono = "ui-monospace, Consolas, monospace";
function text(ctx, str, x, y, size, color, align = "left", weight = 600) {
  ctx.font = weight + " " + size + "px " + mono;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str,x,y);
}
function grid(g, title, info, x, y, w, h, rows) {
  g.fillStyle = "#06251f"; g.fillRect(0,0,960,620);
  g.fillStyle = "#12382d"; g.fillRect(0,0,960,57);
  text(g,title,22,29,29,white);
  text(g,info,938,29,27,green,"right");
  g.strokeStyle = "#36634c"; g.lineWidth = 1.8; g.beginPath();
  for (let i=0;i<=10;i++) {g.moveTo(x+i*w/10,y); g.lineTo(x+i*w/10,y+h);}
  for (let i=0;i<=rows;i++) {g.moveTo(x,y+i*h/rows); g.lineTo(x+w,y+i*h/rows);}
  g.stroke();
  g.strokeStyle = "#8db798"; g.lineWidth = 1; g.beginPath();
  for (let i=0;i<=50;i++) {
    const u = x+i*w/50;
    g.moveTo(u,y+h/2-5); g.lineTo(u,y+h/2+5);
  }
  for (let i=0;i<=rows*5;i++) {
    const v = y+i*h/(rows*5);
    g.moveTo(x+w/2-5,v); g.lineTo(x+w/2+5,v);
  }
  g.stroke();
  g.fillStyle = "#103529"; g.fillRect(0,560,960,60);
}
function stroke(g, color, width) {
  g.strokeStyle = color; g.lineWidth = width; g.lineJoin = "round"; g.stroke();
}
function dot(g,x,y,r,color) {
  g.fillStyle=color; g.beginPath(); g.arc(x,y,r,0,Math.PI*2); g.fill();
}
export function drawScope(map,S,p) {
  const g = map.ctx;
  const vmax = p.bplus <= 300 ? 300 : 500;
  grid(g,"A  GRID     B  PLATE","0.8 SEC / DIV",84,78,850,450,10);
  function channel(buffer,base,span,top,color) {
    g.save(); g.beginPath(); g.rect(84,top,850,225); g.clip();
    g.beginPath();
    for(let i=0;i<SCOPE_N;i++) {
      const x = 84+850*i/(SCOPE_N-1), y = top+225-(buffer[i]-base)*225/span;
      g.lineTo(x,y);
    }
    stroke(g,color+"33",11); stroke(g,color,4);
    g.restore();
  }
  channel(S.vgBuf,-20,25,78,cyan);
  channel(S.vpBuf,0,vmax,303,amber);
  for (const [s,y,c] of [["+5",86,cyan],["−20",282,cyan],[vmax,324,amber],["0",519,amber]])
    text(g,s,73,y,26,c,"right");
  text(g,"A   5 V/div",22,590,29,cyan);
  text(g,"B   "+vmax/5+" V/div",332,590,29,amber);
  text(g,"Av "+S.gainTxt,934,590,29,white,"right");
  map.needsUpdate=true;
}

const volts = Array.from({length:128},(_,i)=>PC_VMAX*i/127);
export function drawTracer(map,S,p) {
  const g=map.ctx;
  const X=v=>83+760*v/PC_VMAX, Y=i=>489-400*i/PC_IMAX;
  grid(g,"PLATE CHARACTERISTICS","Vg2 "+S.vg2.toFixed(0)+" V",83,89,760,400,8);
  for(let v=0;v<=PC_VMAX;v+=100) text(g,v,X(v),523,25,gray,"center");
  for(let i=0;i<=PC_IMAX;i++) text(g,i,64,Y(i),25,gray,"right");
  text(g,"mA",20,80,22,gray);
  text(g,"V",901,523,25,gray);
  const colors=["#d3ffb2","#b9ffad","#a2ffae","#8bffb3","#75fbc1","#71f4cf"];
  g.save(); g.beginPath(); g.rect(81,87,764,404); g.clip();
  const ends=[];
  PC_FAMILY_EC1.forEach((bias,j)=>{
    const curve=pcModelMa(S,volts,bias,S.vg2,S.cfSlow);
    ends.push(THREE.MathUtils.clamp(Y(curve.at(-1)),89,489));
    g.beginPath();
    volts.forEach((v,i)=>g.lineTo(X(v),Y(curve[i])));

    stroke(g,colors[j]+"30",9); stroke(g,colors[j],3.5);
  });
  // The load line is fixed by B+ and RL, independent of the instantaneous drive.
  g.beginPath(); g.moveTo(X(0),Y(p.bplus/p.rl)); g.lineTo(X(p.bplus),Y(0));
  g.setLineDash([13,8]); stroke(g,white,4); g.setLineDash([]);
  const point=(v,r,c)=>dot(g,X(v),Y((p.bplus-v)/p.rl),r,c);
  point(S.vpRef ?? S.vp,11,white); point(S.vpRef ?? S.vp,7,"#09141b");
  point(S.vp,15,"#0a341e"); point(S.vp,11,"#f3ffad");
  g.restore();
  text(g,"Vg1",901,105,25,white,"center");
  PC_FAMILY_EC1.forEach((bias,i)=>{
    const y=158+57*i;
    g.beginPath();g.moveTo(843,ends[i]);g.lineTo(870,y);stroke(g,"#75b98e",1.5);
    text(g,bias+" V",911,y,24,colors[i],"center");
  });
  text(g,"Vp "+S.vp.toFixed(0)+" V",24,590,28,white);
  text(g,"Ip "+((p.bplus-S.vp)/p.rl).toFixed(2)+" mA",316,590,28,white);
  text(g,"RL "+p.rl+" kΩ",934,590,28,amber,"right");
  map.needsUpdate=true;
}

const paint=finish(0x526b70,0.6,0.2), trim=finish(0xb6b7aa,0.37,0.65),
  phenolic=finish(0x171617,0.36), steel=finish(0xdee1df,0.25,0.9), red=finish(0x902414),
  ivory=finish(0xece1bc,0.42), ink="#191f21";
const faceStock=texture(512,512,(g,w,h)=>{
  for(let j=0;j<h;j++){
    const tone=186+Math.floor(Math.random()*12);
    g.fillStyle="rgb("+tone+","+(tone+2)+","+(tone-8)+")";g.fillRect(0,j,w,1);
  }
});
const enamel=finish(0xffffff,0.53,0.18,{map:faceStock});
function dial(parent,x,z,r,angle=0) {
  const g=group(parent,[x,-0.01,z]);
  cylinder(g,r*1.17,0.07,[0,-0.04,0],trim,"y");
  cylinder(g,r,0.10,[0,-0.10,0],phenolic,"y");
  const geo=new THREE.CylinderGeometry(r*0.87,r*0.87,0.25,96);
  const a=geo.attributes.position;
  for(let i=0;i<a.count;i++){
    const u=a.getX(i),v=a.getZ(i),k=1+0.04*Math.cos(24*Math.atan2(u,v));
    a.setX(i,u*k);a.setZ(i,v*k);
  }
  geo.computeVertexNormals();
  part(g,geo,phenolic,[0,-0.25,0]);
  cylinder(g,r*0.69,0.03,[0,-0.38,0],phenolic,"y");
  cylinder(g,r*0.42,0.034,[0,-0.402,0],trim,"y");
  box(g,[0.029,0.013,0.38*r],[0,-0.399,r*0.63],ivory);
  g.rotation.y=angle;
  return g;
}
function jack(parent,x,z,band) {
  cylinder(parent,0.165,0.08,[x,-0.056,z],band,"y");
  cylinder(parent,0.124,0.13,[x,-0.135,z],steel,"y",6);
  cylinder(parent,0.101,0.16,[x,-0.239,z],steel,"y");
  cylinder(parent,0.071,0.013,[x,-0.321,z],phenolic,"y");
  ring(parent,0.038,0.012,[x,-0.331,z],ivory,true);
}
function pilot(parent,x,z){
  cylinder(parent,0.116,0.09,[x,-0.06,z],steel,"y",8);
  part(parent,new THREE.SphereGeometry(0.083,16,10),finish(0x8e1606,0.2,0,{emissive:0xff3705,emissiveIntensity:2}),[x,-0.114,z]);
}
function toggle(parent,x,z){
  cylinder(parent,0.113,0.08,[x,-0.05,z],steel,"y",6);
  cylinder(parent,0.045,0.32,[x,-0.19,z+0.09],steel,"y").rotation.x=-0.58;
}
function cabinet(parent,h,name) {
  const base=group(parent,[0,0,0],name);
  box(base,[7.4,4.2,h],[0,2.1,0],paint,0.15);
  box(base,[7.31,0.2,h-0.1],[0,0,0],trim,0.075);
  box(base,[7.13,0.035,h-0.28],[0,-0.11,0],enamel,0.025);
  const face=group(base,[0,-0.13,0]);
  const art=texture(1400,h*200);
  const g=art.ctx;
  const print=(str,x,z,size=20,weight=700)=>{
    g.fillStyle=ink;g.textAlign="center";g.textBaseline="middle";
    g.font=weight+" "+size+"px sans-serif";g.fillText(str,700+x*200,h*100-z*200);
  };
  const ticks=(x,z,r,n=20)=>{
    g.save();g.translate(700+x*200,h*100-z*200);g.fillStyle=ink;
    for(let i=0;i<=n;i++){
      g.save();g.rotate((i/n-0.5)*4.7);g.fillRect(-1.6,-r*200,3.2,i%5?8:16);g.restore();
    }
    g.restore();
  };
  decal(face,7,h,[0,-0.006,0],art,true);
  for(const side of [-1,1]){
    for(const s of [-1,1]){
      const x=side*3.39,z=s*(h/2-0.32);
      cylinder(face,0.067,0.045,[x,-0.026,z],steel,"y");
      box(face,[0.105,0.014,0.014],[x,-0.054,z],phenolic).rotation.y=x+z;
      box(base,[0.62,0.55,0.15],[side*2.89,2.1+s*1.58,-h/2-0.066],phenolic,0.04);
    }
    const vents=texture(640,300,ctx=>{
      ctx.fillStyle="#172329";for(let i=0;i<30;i++)ctx.fillRect(20*i,6,10,275);
    });
    decal(base,2.58,1.61,[side*1.84,1.75,h/2+0.005],vents);
    const sideVent=decal(base,2.6,h*0.52,[side*3.705,2.2,0],vents,true);
    sideVent.rotation.z=side*Math.PI/2;
  }
  return {base,face,print,ticks};
}
export function instrument(parent,scope) {
  const panel=cabinet(parent,5,scope?"Dual trace oscilloscope":"Valve curve tracer");
  const {face,print,ticks}=panel;
  // Deep rubber CRT hood with a nickel lip and a slightly convex phosphor face.
  const screen=texture(960,620);
  box(face,[5.42,0.28,3.68],[-0.66,-0.128,0.29],phenolic,0.14);
  box(face,[5.25,0.12,3.48],[-0.66,-0.26,0.29],trim,0.06);
  const glass=decal(face,5.12,3.31,[-0.66,-0.327,0.29],screen,true,false);
  glass.geometry.dispose();
  glass.geometry=new THREE.PlaneGeometry(5.12,3.31,40,28).rotateX(Math.PI/2);
  const vertices=glass.geometry.attributes.position;
  for(let i=0;i<vertices.count;i++){
    const x=vertices.getX(i)/2.56,z=vertices.getZ(i)/1.655;
    vertices.setY(i,-0.13*(1-x*x)*(1-z*z));
  }
  print(scope?"DUAL  TRACE  OSCILLOSCOPE     •     TYPE  52":"VALVE  CHARACTERISTIC  TRACER     •     TYPE  57",-0.62,2.245,28);
  for(const [i,name] of (scope?["TIME / CM","AMPLITUDE","TRIGGER"]:["PLATE SWEEP","GRID STEP","INTENSITY"]).entries()){
    const z=1.55-1.36*i;
    print(name,2.76,z+0.55,21);ticks(2.76,z,0.5);
    dial(face,2.76,z,0.31,[0.71,-0.48,1.33][i]);
    print(i===2&&!scope?"DIM        BRIGHT":"MIN          MAX",2.76,z-0.47,16);
  }
  pilot(face,-2.99,-1.94);
  toggle(face,-2.43,-1.95);print("POWER",-2.45,-1.69,16);
  for(const [i,label] of (scope?["INPUT A","INPUT B","SYNC"]:["X INPUT","Y INPUT","CAL"]).entries()){
    const x=-1.62+0.82*i;
    jack(face,x,-2.035,i===0?phenolic:red);print(label,x,-1.72,18);
  }
  for(const [i,name] of ["FOCUS","CENTRE","GAIN"].entries()){
    const x=0.84+i*0.81;
    dial(face,x,-2.02,0.185,0.4-i);print(name,x,-1.7,17);
  }
  return {...panel,screen};
}

// Moving-coil meters. The scale and needle share one pivot and angular span.
function meter(parent,x,unit,max) {
  const z=0.335;
  box(parent,[2.12,0.24,1.6],[x,-0.135,z],phenolic,0.12);
  const card=texture(620,370,(g,w,h)=>{
    g.fillStyle="#f3e9c9";g.fillRect(0,0,w,h);
    g.translate(310,360);g.strokeStyle=ink;g.lineWidth=4;
    g.beginPath();g.arc(0,0,265,-Math.PI/2-1,-Math.PI/2+1);g.stroke();
    for(let i=0;i<=50;i++){
      g.save();g.rotate(i/25-1);
      g.fillStyle=ink;g.fillRect(-1.6,-265,3.2,i%5===0?27:13);
      if(i%10===0)text(g,String(i*max/50),0,-300,32,ink,"center");
      g.restore();
    }
    text(g,unit,0,-155,49,ink,"center");
    text(g,"D.C.",0,-108,23,ink,"center");
  });
  decal(parent,1.86,1.11,[x,-0.26,z+0.09],card,true,false);
  const pivot=group(parent,[x,-0.275,z-0.435]);
  box(pivot,[0.014,0.015,0.84],[0,0,0.42],phenolic);
  box(pivot,[0.019,0.016,0.17],[0,0,0.759],red);
  cylinder(parent,0.126,0.12,[x,-0.3,z-0.49],phenolic,"y");
  cylinder(parent,0.06,0.13,[x,-0.31,z-0.49],trim,"y");
  return v=>{pivot.rotation.y=2*THREE.MathUtils.clamp(v/max,0,1)-1;};
}
function terminal(face,x,z,mat){
  cylinder(face,0.15,0.09,[x,-0.065,z],phenolic,"y");
  cylinder(face,0.113,0.32,[x,-0.21,z],mat,"y",14);
  cylinder(face,0.073,0.017,[x,-0.37,z],brass,"y");
}
const brass=finish(0xc19e56,0.33,0.83);
export function supply(parent){
  const panel=cabinet(parent,3.25,"Regulated B+ supply");
  const {face,print,ticks}=panel;
  print("REGULATED  D.C.  POWER  SUPPLY",-0.8,1.31,26);
  const voltage=meter(face,-2.09,"V",500),current=meter(face,0.26,"mA",10);
  ticks(2.45,0.39,0.76,40);
  const adjust=dial(face,2.45,0.39,0.48);
  print("VOLTAGE",2.45,1.29,22);
  toggle(face,-2.84,-0.93);pilot(face,-2.21,-0.94);print("MAINS",-2.54,-0.6);
  dial(face,-1.12,-0.97,0.25);print("FINE",-1.12,-0.57);
  for(const [i,s] of ["6.3 V","A.C.","B +","COM"].entries()){
    const x=0.18+i*0.88;
    print(s,x,-0.6);terminal(face,x,-0.99,i===2?red:i===3?phenolic:ivory);
  }
  return {...panel,update(p,S){
    voltage(p.bplus);current(S.ipShow+S.ig2Show);
    adjust.rotation.y=(p.bplus/500-0.5)*4.7;
  }};
}
export function generator(parent){
  const panel=cabinet(parent,3.25,"Sine wave generator");
  const {face,print,ticks}=panel;
  print("LOW  FREQUENCY  SIGNAL  GENERATOR",1.05,1.23,27);
  const scale=texture(640,640,(g,w,h)=>{
    g.translate(w/2,h/2);g.fillStyle="#eee5c5";g.beginPath();g.arc(0,0,315,0,Math.PI*2);g.fill();
    for(let i=0;i<=100;i++){
      g.save();g.rotate((i/100-0.5)*4.72);
      g.fillStyle=ink;g.fillRect(-1.7,-299,3.4,i%10?17:36);
      if(i%10===0)text(g,(i/100).toFixed(1),0,-227,33,ink,"center");
      g.restore();
    }
    text(g,"CYCLES / SEC",0,203,28,ink,"center");
  });
  cylinder(face,1.355,0.17,[-1.97,-0.09,0],phenolic,"y",72);
  decal(face,2.56,2.56,[-1.97,-0.18,0],scale,true);
  const pointer=group(face,[-1.97,-0.19,0]);
  pointer.rotation.y=-1.18;
  box(pointer,[0.034,0.04,1.14],[0,0,0.59],red);
  dial(group(face,[-1.97,-0.225,0]),0,0,0.51);
  for(const [i,s] of ["RANGE","D.C. BIAS","OUTPUT"].entries()){
    const x=0.06+i*1.23;
    print(s,x,0.92,20);ticks(x,0.3,0.47,12);
  }
  dial(face,0.06,0.3,0.29);
  const bias=dial(face,1.29,0.3,0.29),level=dial(face,2.52,0.3,0.29);
  toggle(face,-0.1,-0.99);pilot(face,0.46,-0.99);print("POWER",0.17,-0.67);
  terminal(face,1.61,-0.98,red);terminal(face,2.55,-0.98,phenolic);
  print("SIGNAL",1.61,-0.62);print("COM",2.55,-0.62);
  return {...panel,update(p){
    bias.rotation.y=(p.sigDc+5)*0.23;level.rotation.y=(p.sigAmp/8-0.5)*4.7;
  }};
}
