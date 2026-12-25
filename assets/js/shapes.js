import { heatRgb, NO_LABEL } from './util.js';

// Each layout returns Float32Array(n*4): x, y, z in stage units (about -1..1), and alpha.
export function rng(seed) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
const TAU = Math.PI * 2;
const AMBIENT = 0.16;

// [ax,ay,az, bx,by,bz, radiusA, radiusB]
const BODY = [
  [-.13,.70,0, -.10,.66,0, .125,.105],          // head
  [-.17,.56,0, -.20,.46,0, .05,.06],            // neck
  [-.22,.36,-.11, -.22,.36,.11, .085,.085],     // shoulders
  [-.22,.33,-.03, -.29,-.02,-.03, .125,.115],   // chest
  [-.22,.33,.03, -.29,-.02,.03, .125,.115],
  [-.29,-.02,0, -.29,-.20,0, .125,.135],        // hips
  [-.26,-.21,.085, .20,-.17,.10, .098,.075],    // near thigh
  [-.26,-.21,-.085, .16,-.17,-.10, .098,.075],
  [.20,-.17,.10, .19,-.68,.10, .068,.042],      // near shin
  [.16,-.17,-.10, .07,-.68,-.10, .068,.042],
  [.17,-.745,.10, .33,-.765,.10, .042,.03],     // feet
  [.05,-.745,-.10, .21,-.765,-.10, .042,.03],
  [-.21,.34,.17, -.10,.06,.19, .058,.046],      // near arm
  [-.10,.06,.19, .22,.085,.13, .044,.032],
  [-.21,.34,-.17, -.08,.07,-.19, .058,.046],
  [-.08,.07,-.19, .24,.085,-.10, .044,.032],
  [.22,.085,.13, .31,.075,.10, .034,.02],       // hands
  [.24,.085,-.10, .32,.075,-.08, .034,.02],
];
const WALKING = [
  [-.98,1.08,0, -1.0,1.04,0, .125,.105], [-.95,.94,0, -.93,.84,0, .05,.06],
  [-.93,.74,-.11, -.93,.74,.11, .085,.085],
  [-.93,.71,-.03, -.90,.36,-.03, .125,.115], [-.93,.71,.03, -.90,.36,.03, .125,.115],
  [-.90,.36,0, -.90,.20,0, .125,.13],
  [-.91,.18,.085, -1.08,-.24,.09, .095,.07], [-1.08,-.24,.09, -1.13,-.69,.09, .066,.042], [-1.13,-.745,.09, -1.29,-.755,.09, .042,.03],
  [-.89,.18,-.085, -.80,-.24,-.09, .095,.07], [-.80,-.24,-.09, -.60,-.64,-.09, .066,.042], [-.58,-.69,-.09, -.67,-.765,-.09, .042,.03],
  [-.92,.70,.17, -.76,.42,.19, .058,.046], [-.76,.42,.19, -.82,.15,.19, .044,.03],
  [-.93,.70,-.17, -1.05,.42,-.19, .058,.046], [-1.05,.42,-.19, -1.26,.26,-.17, .044,.03],
];
// Boxes: center, half extents, tilt around z
const FURNITURE = [
  [.60,.015,0, .47,.016,.36, 0],                // desk top
  [1.02,-.40,.30, .016,.40,.016, 0], [1.02,-.40,-.30, .016,.40,.016, 0],
  [.36,-.40,-.30, .012,.40,.012, 0],
  [.49,.045,0, .13,.008,.17, 0],                // laptop
  [.665,.20,0, .008,.165,.17, -.22],
  [-.24,-.355,0, .25,.022,.21, 0],              // seat
  [-.50,.08,0, .018,.30,.17, .10],              // chair back
  [-.24,-.56,0, .016,.18,.016, 0],
  [-.24,-.76,0, .24,.012,.014, 0], [-.24,-.76,0, .014,.012,.22, 0],
];

// Center, and the angle of the limb each device lies along. Larger than life so the triangles can draw them.
export const DEVICES = {
  figure: { watch: [.03,.08,.25, .08], phone: [-.02,-.185,.21, .087] },
  standing: { watch: [-1.17,.33,-.10, .65], phone: [-.99,-.02,.20, 1.186] },
};

function onCapsule(r, [ax,ay,az,bx,by,bz,ra,rb]) {
  const dx=bx-ax, dy=by-ay, dz=bz-az, len=Math.hypot(dx,dy,dz);
  const s = r()*(len+ra+rb)-ra, t=Math.min(1,Math.max(0,s/len)), rad=ra+(rb-ra)*t;
  let nx=r()*2-1, ny=r()*2-1, nz=r()*2-1;
  const ux=dx/len, uy=dy/len, uz=dz/len;
  let along = nx*ux+ny*uy+nz*uz;
  nx-=along*ux; ny-=along*uy; nz-=along*uz;
  const nl=Math.hypot(nx,ny,nz)||1, cap = s<0 ? s/ra : s>len ? (s-len)/rb : 0, ring=Math.sqrt(Math.max(0,1-cap*cap));
  return [ax+dx*t+rad*(nx/nl*ring+ux*cap), ay+dy*t+rad*(ny/nl*ring+uy*cap), az+dz*t+rad*(nz/nl*ring+uz*cap)];
}
function onBox(r, [cx,cy,cz,hx,hy,hz,tilt]) {
  const faces=[hy*hz,hx*hz,hx*hy], total=faces[0]+faces[1]+faces[2];
  let pick=r()*total, axis=0; while(axis<2 && pick>faces[axis]) pick-=faces[axis++];
  const p=[(r()*2-1)*hx,(r()*2-1)*hy,(r()*2-1)*hz]; p[axis]=(r()<.5?-1:1)*[hx,hy,hz][axis];
  const c=Math.cos(tilt), s=Math.sin(tilt);
  return [cx+p[0]*c-p[1]*s, cy+p[0]*s+p[1]*c, cz+p[2]];
}
// A point on the outline of a rectangle, in its own plane
function onFrame(r, hx, hy) {
  const u=r()*2-1, side=r()<.5?-1:1;
  return r()*(hx+hy)<hx ? [u*hx, side*hy] : [side*hx, u*hy];
}
function onDevice(r, [cx,cy,cz,angle], isWatch) {
  let p=onFrame(r, isWatch?.065:.13, isWatch?.06:.066);
  if(isWatch && r()<.35) p=[(r()*2-1)*.035, (r()<.5?-1:1)*(.07+r()*.045)];
  const c=Math.cos(angle), s=Math.sin(angle);
  return [cx+p[0]*c-p[1]*s, cy+p[0]*s+p[1]*c, cz, 1];
}
// The smartwatch of the missingness scene: strap, case, crown, and a motion trace on its face
function onWatch(r) {
  const v=r(), y0=.22, jitter=()=>(r()-.5)*.04;
  if(v<.36){ const up=r()<.5?1:-1, t=r(), edge=r()<.4, half=.36-.09*t;
    return [(edge?(r()<.5?-1:1):r()*2-1)*half, y0+up*(.53+t*.55), -.1, .9]; }
  if(v<.72){ const [x,y]=onFrame(r,.5,.5), k=Math.min(1,.62/Math.hypot(x,y)); return [x*k+jitter(), y0+y*k+jitter(), 0, 1]; }
  if(v<.75) return [.545+r()*.05, y0+.1+(r()-.5)*.17, 0, 1];
  if(v<.82) return [(r()-.5)*.88, y0+(r()-.5)*.8, 0, .5];
  const x=r()*2-1; return [x*.4, y0+Math.exp(-x*x*5)*Math.sin(x*17)*.27+jitter()*.6, .05, 1];
}
const capsuleArea=c=>TAU*(c[6]+c[7])/2*(Math.hypot(c[3]-c[0],c[4]-c[1],c[5]-c[2])+c[6]+c[7]);
const boxArea=b=>8*(b[3]*b[4]+b[4]*b[5]+b[3]*b[5])+.012;
function sampler(r, parts, area, point) {
  const cum=[]; let sum=0; for(const p of parts) cum.push(sum+=area(p));
  return ()=>{ const v=r()*sum; return point(r, parts[cum.findIndex(c=>v<=c)]); };
}
function ambient(r, spread=1) {
  const a=r()*TAU, d=.55+Math.sqrt(r())*1.9*spread;
  return [Math.cos(a)*d*1.35, Math.sin(a)*d*.85, (r()-.5)*.8, AMBIENT+r()*.3];
}
function layout(n, seed, place) {
  const r=rng(seed), out=new Float32Array(n*4);
  for(let i=0;i<n;i++){ const p=place(i,r); out.set([p[0],p[1],p[2]??0,p[3]??1], i*4); }
  return out;
}
const ball=(r,cx,cy,R)=>{ const u=r()*2-1,a=r()*TAU,k=Math.sqrt(1-u*u),d=R*(.86+.14*r()); return [cx+Math.cos(a)*k*d, cy+u*d, Math.sin(a)*k*d, .95]; };

export function buildShapes(h) {
  const n=h.hour.length, s=h.sitting;
  const isWork=i=>h.weekday[i]&&h.hour[i]>=9&&h.hour[i]<17&&s[i]!==null;
  const isEvening=i=>h.weekday[i]&&h.hour[i]>=18&&h.hour[i]<22&&s[i]!==null;

  const person=(parts,trail,seed,{watch,phone})=>{ let spare=0; return layout(n,seed,function(i,r){
    this.body??=sampler(r,parts,capsuleArea,onCapsule); this.furniture??=sampler(r,FURNITURE,boxArea,onBox);
    const quiet=p=>{ p[3]*=p[0]<-.8?.4:1; return p; };
    if(s[i]===null){ const k=spare++; return k<220 ? onDevice(r,watch,true) : k<620 ? onDevice(r,phone,false) : quiet(ambient(r)); }
    if(s[i]>0){ const p=this.body(); if(r()>.2) return [...p,1];
      const d=-Math.log(1-r()*.97)*.24; return [p[0]+trail*d, p[1]+d*.32+(r()-.5)*d*.7, p[2]+(r()-.5)*d, .85*Math.exp(-d*1.5)]; }
    return r()<.72 ? [...this.furniture(),.5] : quiet(ambient(r));
  }.bind({})); };
  const figure=person(BODY,-1,1,DEVICES.figure), standing=person(WALKING,1,1,DEVICES.standing);

  // Three axes, ordered from hours of sitting to hours of moving. The shader adds the wave.
  const order=s.map((v,i)=>i).filter(i=>s[i]!==null).sort((a,b)=>s[b]-s[a]), rank=new Map(order.map((i,k)=>[i,k/order.length]));
  const signal=layout(n,2,(i,r)=> s[i]===null ? (p=>[p[0],p[1],p[2],p[3]*.3])(ambient(r))
    : [-1.2+rank.get(i)*2.4, (Math.floor(r()*3)-1)*.56+(r()-.5)*.025, 0, .95]);

  const ring=layout(n,3,(i,r)=>{
    const a=(h.hour[i]+r())/24*TAU;
    const d=s[i]===null ? 1.08+r()*.22 : .42+.5*s[i]/100+(r()-.5)*.05;
    return [Math.sin(a)*d, Math.cos(a)*d, (r()-.5)*.08, s[i]===null?.8:s[i]===0?.45:.95]; });

  const counts=Array(11).fill(0), filled=Array(11).fill(0);
  const bin=v=>Math.floor((v+5)/10);
  for(const v of s) if(v!==null) counts[bin(v)]++;
  const top=Math.max(...counts);
  const histogram=layout(n,4,(i,r)=>{
    if(s[i]===null) return [(r()-.5)*2.6, .95+r()*.35, 0, .4];
    const b=bin(s[i]), k=filled[b]++;
    return [-1.15+(b+.5)*2.3/11+(r()-.5)*.165, -.8+(k+.5)/top*1.65, (r()-.5)*.05, .95]; });

  const watch=layout(n,5,(i,r)=>onWatch(r));
  const missing=layout(n,10,(i,r)=>{
    if(!h.watchMissing[i]) return watch.subarray(i*4,i*4+4);
    const a=r()*TAU, d=Math.sqrt(r()); return [Math.cos(a)*d*1.5, -1.02+Math.sin(a)*d*.1, Math.sin(a)*d*.5, .32]; });

  const swarm=layout(n,6,(i,r)=>{
    const side=isWork(i)?-1:isEvening(i)?1:0; if(!side) return (p=>[p[0],p[1],p[2],p[3]*.2])(ambient(r));
    const edge=Math.min(1,counts[bin(s[i])]/900);
    return [side*.55+(r()+r()-1)*(.12+.3*edge), -.8+1.6*s[i]/100+(r()-.5)*.075, (r()-.5)*.2, .95]; });

  const split=layout(n,7,(i,r)=> h.split[i]===1 ? ball(r,-.38,0,.74) : h.split[i]===2 ? ball(r,.86,0,.385) : ambient(r));

  const scatter=layout(n,8,(i,r)=> h.split[i]===2
    ? [-.85+1.7*s[i]/100+(r()-.5)*.02, -.85+1.7*h.predicted[i]/100, 0, 1]
    : (p=>[p[0],p[1],p[2],p[3]*.2])(ambient(r)));

  const target=layout(n,9,(i,r)=>{
    if(h.split[i]!==2) return (p=>[p[0],p[1],p[2],p[3]*.2])(ambient(r));
    const e=Math.abs(s[i]-h.predicted[i])/100, a=r()*TAU, c=h.watchMissing[i]?-.62:.62;
    return [c+Math.cos(a)*e*.62, Math.sin(a)*e*.62, 0, 1]; });

  return {figure,standing,signal,ring,histogram,watch,missing,swarm,split,scatter,target};
}
export function colors(h) {
  const r=rng(99), out=new Float32Array(h.hour.length*3);
  h.sitting.forEach((v,i)=>{ const c=v===null?NO_LABEL:heatRgb(v/100);
    const l=.86+r()*.28; out.set(c.map(x=>Math.min(1,x/255*l)),i*3); });
  return out;
}
