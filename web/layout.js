// GE 6AU6-A, ET-1916A p. 1 (docs/6AU6A.pdf). The data sheet shows the
// bottom. On the component side, number counterclockwise, key gap at +Y.
export const pins = ["G1","G3 / IS","H","H","P","G2","K"].map((name,i)=>{
  const a=(135+45*i)*Math.PI/180;
  return {name, xy:[0.85*Math.cos(a),0.85*Math.sin(a)]};
});
const [g1,g3,h1,h2,plate,g2,k] = pins.map(pin=>pin.xy);
export const pcbZ = -2.44;
export const pads = {
  IN:[-3.94,-0.2], COM:[-4.5,-0.2], TP1:[-3.4,-2.68], TP2:[1.91,-2.68],
  H1:[-0.61,-2.96], H2:[0.18,-2.96], B:[3.84,-2.47], RET:[4.5,-2.47],
  RL:[[1.91,-1.46],[3.84,-1.46]], RG2:[[1.91,0],[3.84,0]],
  CG:[[2.15,0.82],[2.93,0.82]], RK:[[-2.48,0.72],[-4.05,0.72]],
  CK:[[-3.12,1.22],[-3.87,1.22]], JP:[[-1.34,-2.63],[-1.34,-3.5]]
};
// Top copper carries the electrode, heater and B+ nets. Only the common
// return is on the reverse. All coordinates are component-side, including
// the underside mesh, which is viewed through the PCB in Wiring mode.
export const nets = [
  ["G1","#e5b848",[[g1,[-1,0.601],[-1.801,-0.2],pads.IN],[pads.TP1,[-3.4,-0.2]]]],
  ["G3","#87c0bd",[[g3,[-1.34,-0.49],pads.JP[0]]]],
  ["H1","#d88557",[[h1,[-0.61,-0.61],pads.H1]]],
  ["H2","#d88557",[[h2,[0.18,-1.03],pads.H2]]],
  ["P","#f28d65",[[plate,[1.46,-1.46],pads.RL[0],pads.TP2]]],
  ["G2","#78c9e8",[[g2,pads.RG2[0],[2.15,0.24],pads.CG[0]]]],
  ["K","#c391df",[[k,[0.601,0.95],[0.331,1.22],pads.CK[0]],[pads.RK[0],[-2.48,1.22]]]],
  ["B+","#e57467",[[pads.B,pads.RL[1],pads.RG2[1]]]],
  ["0V","#b3bc99",[[pads.CK[1],[-4.23,1.22],[-4.5,0.95],pads.COM,[-4.5,-3.22],[-4.22,-3.5],pads.JP[1],[4.24,-3.5],[4.5,-3.24],pads.RET],
    [pads.RK[1],[-4.5,0.72]],[pads.CG[1],[4.03,0.82],[4.2,0.65],[4.2,-3.5]]]]
];
