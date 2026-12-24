// Small 2D billiards model (ideas from pooltool): rolling friction, equal-mass
// collision along the line of centres, cushion bounces and a corner pocket. No spin.
const R=.0285, DT=1/120, FRICTION=.2, SPEED=.6, E=.95, CUSHION=.0695, FAR=.57, POCKET=.056;
export function simulate(angle,cueBall,object){
 const b=[{p:[...cueBall],v:[Math.cos(angle)*SPEED,Math.sin(angle)*SPEED]},{p:[...object],v:[0,0]}];
 const frames=[[[...cueBall],[...object]]];let contact=null,potIndex=Infinity;
 for(let step=1;step<1200;step++){
  for(let sub=0;sub<4;sub++){const h=DT/4;
   b.forEach((o,i)=>{if(i===1&&potIndex<Infinity)return;const sp=Math.hypot(...o.v);if(!sp)return;
    const k=Math.max(0,sp-FRICTION*h)/sp;o.v[0]*=k;o.v[1]*=k;o.p[0]+=o.v[0]*h;o.p[1]+=o.v[1]*h;
    if(Math.hypot(...o.p)<.135)return; // pocket mouth: no cushions here
    if(o.p[0]<CUSHION||o.p[0]>FAR){o.p[0]=Math.min(FAR,Math.max(CUSHION,o.p[0]));o.v[0]*=-.8;}
    if(o.p[1]>-CUSHION||o.p[1]<-FAR){o.p[1]=Math.max(-FAR,Math.min(-CUSHION,o.p[1]));o.v[1]*=-.8;}
   });
   if(potIndex===Infinity){const dx=b[1].p[0]-b[0].p[0],dz=b[1].p[1]-b[0].p[1],d=Math.hypot(dx,dz);
    if(d<2*R&&d>0){const n=[dx/d,dz/d],rel=(b[0].v[0]-b[1].v[0])*n[0]+(b[0].v[1]-b[1].v[1])*n[1];
     if(rel>0){const j=rel*(1+E)/2;b[0].v[0]-=j*n[0];b[0].v[1]-=j*n[1];b[1].v[0]+=j*n[0];b[1].v[1]+=j*n[1];contact??=[...b[0].p];}}
    if(Math.hypot(...b[1].p)<POCKET)potIndex=step;}
   // The striking globe stops at the pocket lip so only globe 1 can drop.
   const near=Math.hypot(...b[0].p);if(near<.085){b[0].p=b[0].p.map(x=>x*.085/near);b[0].v=[0,0];}
  }
  frames.push([[...b[0].p],[...b[1].p]]);
  if(b.every((o,i)=>(i===1&&potIndex<Infinity)||Math.hypot(...o.v)===0))break;
 }
 return {frames,dt:DT,contact,potted:potIndex<Infinity,potIndex};
}
