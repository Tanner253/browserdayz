// The slab still carries the player. Only the skyline goes into the building's shadow mesh.
import * as THREE from 'three';
import type { MatKey } from '../buildings';
import { at, sideFrame, turned, type HouseJob } from './parts';

const PI = Math.PI, sides = [-1, 1];
const pitch = (x: number, y: number, z: number, a: number) => new THREE.Matrix4().makeRotationX(a).setPosition(x, y, z);
const roll = (x: number, y: number, z: number, a: number) => new THREE.Matrix4().makeRotationZ(a).setPosition(x, y, z);
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function dice(n: number) {
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((Math.imul(n ^ (n >>> 16), 0x45d9f3b)) >>> 0) / 4294967296;
}

// Write straight into one indexed shape. A roof can have hundreds of folds.
class Skin {
  p: Float32Array;
  n: Float32Array;
  uv: Float32Array;
  size = 0;
  indices = 0;
  i: Uint16Array;
  constructor(readonly tile: number, space: number) {
    this.p = new Float32Array(space*3);
    this.n = new Float32Array(space*3);
    this.uv = new Float32Array(space*2);
    this.i = new Uint16Array(space*3);
  }
  finish() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.subarray(0,this.size*3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.subarray(0,this.size*3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.subarray(0,this.size*2), 2));
    return g.setIndex(new THREE.BufferAttribute(this.i.subarray(0,this.indices),1));
  }
  pt(x: number, y: number, z: number, nx: number, ny: number, nz: number, u = x, v = z) {
    const k = this.size++, i = k*3;
    if (i===this.p.length) {
      const grow = (a: Float32Array) => { const b = new Float32Array(a.length*2); b.set(a); return b; };
      this.p = grow(this.p); this.n = grow(this.n); this.uv = grow(this.uv);
    }
    this.p[i] = x; this.p[i+1] = y; this.p[i+2] = z;
    this.n[i] = nx; this.n[i+1] = ny; this.n[i+2] = nz;
    this.uv[k*2] = u / this.tile; this.uv[k*2+1] = v / this.tile;
    return k;
  }
  pair(a: number, b: number, c: number, d: number, e: number, f: number) {
    const k = this.indices;
    if (k+6>this.i.length) {
      const v = new Uint16Array(this.i.length*2);
      v.set(this.i);
      this.i = v;
    }
    this.i[k]=a; this.i[k+1]=b; this.i[k+2]=c; this.i[k+3]=d; this.i[k+4]=e; this.i[k+5]=f;
    this.indices += 6;
  }
  quad(a: number, b: number, c: number, d: number, flip = false) {
    if (flip) this.pair(a, c, b, a, d, c);
    else this.pair(a, b, c, a, c, d);
  }
  // A flat face with two edge vectors. Run the grain down the long edge.
  face(x: number, y: number, z: number, a: number, b: number, c: number, d: number, e: number, f: number) {
    const A = b*f-c*e, B = c*d-a*f, C = a*e-b*d, len = Math.sqrt(A*A+B*B+C*C);
    const nx = A/len, ny = B/len, nz = C/len, l = Math.sqrt(a*a+b*b+c*c), h = len/l;
    const u = l < h ? l : 0, v = l < h ? 0 : l, r = l < h ? 0 : h, s = l < h ? h : 0;
    const k = this.pt(x,y,z,nx,ny,nz,x+y,z+y);
    this.pt(x+a,y+b,z+c,nx,ny,nz,x+y+u,z+y+v);
    this.pt(x+a+d,y+b+e,z+c+f,nx,ny,nz,x+y+u+r,z+y+v+s);
    this.pt(x+d,y+e,z+f,nx,ny,nz,x+y+r,z+y+s);
    this.quad(k,k+1,k+2,k+3);
  }
  block(x: number, y: number, z: number, w: number, h: number, d: number) {
    x -= w/2; y -= h/2; z -= d/2;
    this.face(x,y,z, 0,h,0, w,0,0);
    this.face(x,y,z+d, w,0,0, 0,h,0);
    this.face(x,y,z, 0,0,d, 0,h,0);
    this.face(x+w,y,z, 0,h,0, 0,0,d);
    this.face(x,y,z, w,0,0, 0,0,d);
    this.face(x,y+h,z, 0,0,d, w,0,0);
  }
  // Axis from one end to the other. Duplicate only the UV seam and the flat ends.
  pipe(x: number, y: number, z: number, X: number, Y: number, Z: number, r: number, count = 8, R = r, caps = false) {
    const L = Math.hypot(X-x,Y-y,Z-z), a = (X-x)/L, b = (Y-y)/L, c = (Z-z)/L;
    const h = Math.hypot(a,c), u = h ? c/h : 1, w = h ? -a/h : 0, slope = (r-R)/L, f = 1/Math.sqrt(1+slope*slope);
    let last = 0, first = 0;
    for (let j=0; j<=count; j++) {
      const t = j*2*PI/count, co = Math.cos(t), si = Math.sin(t);
      const dx = u*co+b*w*si, dy = (c*u-a*w)*si, dz = w*co-b*u*si;
      const nx = (dx+a*slope)*f, ny = (dy+b*slope)*f, nz = (dz+c*slope)*f;
      const k = this.pt(x+r*dx,y+r*dy,z+r*dz,nx,ny,nz,t*r,0);
      this.pt(X+R*dx,Y+R*dy,Z+R*dz,nx,ny,nz,t*r,L);
      if (j) this.quad(last,k,k+1,last+1);
      if (caps) {
        this.pt(x+r*dx,y+r*dy,z+r*dz,-a,-b,-c,r*co,r*si);
        this.pt(X+R*dx,Y+R*dy,Z+R*dz,a,b,c,R*co,R*si);
        if (j>1 && j<count) this.pair(first+2,k+2,last+2,first+3,last+3,k+3);
      }
      if (!j) first = k;
      last = k;
    }
  }
  // A barrel cap or a gutter. Give the trough a separate inside.
  arc(x0: number, x1: number, y: number, r: number, bottom: boolean, inside = false, fall = 0) {
    const s = bottom ? -1 : 1, n = inside ? -s : s;
    for (let j=0; j<=6; j++) {
      const t = (j/6-0.5)*PI, dy = Math.cos(t), dz = Math.sin(t);
      const k = this.pt(x0,y+s*r*dy,r*dz,0,n*dy,n*s*dz,x0,t*r);
      this.pt(x1,y+s*r*dy+fall,r*dz,0,n*dy,n*s*dz,x1,t*r);
      if (j) this.quad(k-2,k,k+1,k-1,n<0);
    }
  }
}

// Several colours of zinc use the same press. Release the templates once this batch has been packed.
const press = new Map<string, THREE.BufferGeometry>();
// Both pitches came off the same roll. Reflect in the slab frame, including its texture coordinates.
function reflected(source: THREE.BufferGeometry) {
  const g = source.clone(), p = g.attributes.position.array, n = g.attributes.normal.array;
  const uv = g.attributes.uv.array, ix = g.index!.array;
  for (let i=2, v=1; i<p.length; i+=3,v+=2) {
    p[i] = -p[i];
    n[i] = -n[i];
    if (n[i-1]) uv[v] = -uv[v];
  }
  for (let i=0; i<ix.length; i+=3) {
    const a = ix[i];
    ix[i] = ix[i+2];
    ix[i+2] = a;
  }
  return g;
}

function part(j: HouseJob, paint: MatKey, id: string, m: THREE.Matrix4, far: number, draw: (g: Skin) => void) {
  const tile = j.tile(paint);
  // These are already whole assemblies. A different pipe length must not duplicate a whole roof.
  j.part({ paint, own: true, shape: 'roof/'+paint+'/'+tile+'/'+id, at: m, far, make: () => {
    const covering = id.startsWith('cover/');
    const key = covering ? tile+'/'+id : '';
    if (key && press.has(key)) return press.get(key)!;
    if (covering && id.endsWith('/front')) {
      const back = press.get(key.slice(0,-5)+'back');
      if (back) {
        const front = reflected(back);
        press.set(key,front);
        return front;
      }
    }
    const g = new Skin(tile, covering ? 2688 : id.startsWith('tails/') ? 1024 : 192);
    draw(g);
    const mesh = g.finish();
    if (key) {
      if (!press.size) queueMicrotask(() => press.clear());
      press.set(key,mesh);
    }
    return mesh;
  } });
}

// Distances run downhill. The two slopes retain the slab's signed z, including on the back.
interface Run {
  a: number; b: number; start: number; end: number; y: number; s: number; frame: THREE.Matrix4;
  lowDoor: boolean;
}
function strip(g: Skin, s: number, x: number, X: number, t: number, T: number, y: number, Y: number, tilt = 0) {
  const slope = (y-Y)/(T-t), f = 1/Math.sqrt(1+slope*slope);
  const k = g.pt(x,y,s*t,0,f,s*slope*f);
  g.pt(x,Y,s*T,0,f,s*slope*f);
  g.pt(X,Y+tilt,s*T,0,f,s*slope*f);
  g.pt(X,y+tilt,s*t,0,f,s*slope*f);
  g.quad(k,k+1,k+2,k+3,s<0);
  const lip = g.pt(x,Y,s*T,0,0,s,x,Y);
  g.pt(x,y-0.004,s*T,0,0,s,x,y-0.004);
  g.pt(X,y-0.004,s*T,0,0,s,X,y-0.004);
  g.pt(X,Y+tilt,s*T,0,0,s,X,Y+tilt);
  g.quad(lip,lip+1,lip+2,lip+3,s<0);
}

function courses(g: Skin, r: Run, slate: boolean, seed: number) {
  const {a,b,start,end,s,y} = r, step = slate ? g.tile/11 : 0.185;
  // Break individual slates out of the long laps only where one has shifted.
  for (let k=Math.floor(start/step); k*step<end-0.0001; k++) {
    const t = Math.max(start,k*step), T = Math.min(end,(k+1)*step);
    const p = dice(k+seed*113+54), low = y+0.012, high = low+0.008+p*0.004;
    const edge = T===end ? T+0.047 : T;
    if (slate && p>0.53) {
      const x = mix(a+0.23,b-0.63,dice(k+seed*71+12));
      strip(g,s,a,x,t,edge,low,high);
      if (p<0.93) strip(g,s,x,x+0.35,t+0.019,edge+0.044,low+0.005,high+0.009,p*0.008);
      strip(g,s,x+0.35,b,t,edge,low,high);
    } else strip(g,s,a,b,t,edge,low,high);
  }
  if (!slate) for (let x=a+0.12; x<b; x+=0.79)
    g.block(x,y+0.041,s*(start+end)/2,0.055,0.042,end-start+0.06);
}

// Keep every flute at the eave. Spend the remaining triangles on laps up the slope.
function waves(g: Skin, r: Run, clay: boolean, seed: number) {
  const {a,b,start,end,s,y} = r, step = g.tile/(clay ? 23 : g.tile<1.8 ? 16 : 20);
  const first = Math.floor(a/step+1e-7), count = Math.ceil(b/step-1e-7)-first;
  const group = clay ? 1 : Math.round(0.92/step), sheets = Math.ceil(count/group);
  const divisions = Math.min(clay ? 4 : 3, Math.max(2, Math.floor(2090/(count*4))));
  const rows = Math.max(1, Math.min(clay ? 2 : Math.ceil((end-start)/2.12), Math.floor(2050/(count*divisions*2))-1));
  const tall = clay ? 0.043 : 0.024;
  for (let h=0; h<sheets; h++) {
    const col = first+h*group, n = Math.min(group,count-h*group);
    const noise = dice(19+seed*67+h*29), slipped = noise>0.925;
    const extra = slipped ? (clay ? 0.074 : 0.097) : 0;
    const broken = clay && noise<0.038;
    const from = Math.max(a,col*step), to = Math.min(b,(col+n)*step);
    const door = r.lowDoor && from<0.65 && to> -0.65;
    const heel = door ? end-0.159 : end+0.061+extra+(noise-0.5)*0.034-(broken ? 0.21 : 0);
    const base = y+0.009+noise*0.008+(clay ? 0.004*(1+Math.cos(0.38*col)) : 0);
    const split = clay && rows===1 && count*divisions*4<2190 && (slipped || broken);
    const levels = split ? 2 : rows, skirt = count*divisions*4<=2450 || h%2===0;
    // On wide roofs only the folded edge of each transverse overlap needs extra geometry.
    if (!clay && count<260 && to-from>0.015) {
      const laps = Math.ceil((end-start)/2.21);
      for (let l=1; l<laps; l++) {
        const z = mix(start,heel,l/laps)+0.05*(noise-0.5);
        if (g.indices/3+4+2*divisions*(levels+1)*(count-h*group)>2496) break;
        strip(g,s,from,to,z-0.079,z,base+0.018,base+0.04,0.003*noise);
      }
    }
    let prev = 0;
    for (let k=0; k<=n*divisions; k++) {
      const x = Math.max(a,Math.min(b,(col+k/divisions)*step));
      if (k && Math.abs(x-g.p[prev*3])<0.00001) continue;
      const phase = x/step, wave = clay ? Math.min(1,Math.max(0,phase-col)) : phase-Math.floor(phase);
      const angle = clay ? (wave-0.5)*PI : (wave-0.5)*2*PI+(divisions===2 ? 0.54 : 0);
      const depth = tall*(clay ? Math.cos(angle) : 0.5+0.5*Math.cos(angle));
      const slope = Math.sin(angle)*PI*tall/step, f = 1/Math.sqrt(1+slope*slope);
      const heelAt = heel + (clay ? 0.005 : 0.027)*(k/(n*divisions)-0.5);
      const corner = !clay && slipped ? Math.max(0,1-k/7)*0.022 : 0;
      const begin = g.size;
      for (let row=0; row<levels; row++) {
        const z = mix(start,heelAt,row/levels), Z = mix(start,heelAt,(row+1)/levels);
        const dy = row===levels-1 ? corner : (noise-0.5)*0.009;
        const j = g.pt(x,base+depth,s*z,slope*f,f,0);
        g.pt(x,base+depth+(clay ? 0.007 : 0.009)+dy,s*Z,slope*f,f,0);
        if (k) {
          const q = prev+row*2;
          g.quad(q,q+1,j+1,j,s<0);
        }
      }
      // The sawn end follows the profile rather than covering it with a straight board.
      const roofY = base+depth+(clay ? 0.007 : 0.009)+corner;
      const endID = g.pt(x,roofY,s*heelAt,0,0,s,x,roofY);
      g.pt(x,clay ? y+0.005 : roofY-0.012,s*heelAt,0,0,s,x,0);
      if (k && skirt) {
        const q = prev+levels*2;
        g.quad(q,q+1,endID+1,endID,s<0);
      }
      prev = begin;
      if (x>=b) break;
    }
  }
}

function eaves(j: HouseJob, r: Run, open: boolean, izba: boolean) {
  const {a,b,start,end,s,y,frame} = r;
  const thin = j.H<2.71, low = thin ? -0.063 : -0.159;
  const id = [a,b,start,end,s,low,+open,+izba,+r.lowDoor,...j.against].join('/');
  const z0 = s>0 ? start : -end, z1 = s>0 ? end : -start;
  const fascia = (z: number) => j.solid('trim',a+0.01,b-0.01,low,y-0.009,z-0.032,z+0.032,frame);
  if (r.lowDoor) {
    // The smokehouse slab itself dips below lintel clearance. Don't lower the doorway further.
    for (const q of sides) j.solid('trim',q<0 ? a+0.01 : 0.67,q<0 ? -0.67 : b-0.01,
      low,y-0.009,end-0.018,end+0.046,frame);
  } else fascia(s*(end+0.014));
  if (j.roofType==='shed') fascia(-start+0.022);
  for (const edge of sides) {
    if (j.against[edge<0 ? 0 : 1]) continue;
    const x = (edge<0 ? a : b)+edge*(s>0 ? 0.016 : 0.008);
    j.solid('trim',x-0.036,x+0.036,low-0.012,y+0.018,z0-0.061,z1+0.061,frame);
  }
  part(j,'planks','tails/'+id,frame,60,g => {
    // (a low house's rafter ends stop inside the boards under its eaves: a millimetre short of their face, the two
    // layers of the same planks flickered along eighteen huts)
    const bays = Math.ceil((b-a)/0.78), depth = !thin ? 0.172 : open ? 0.078 : 0.06;
    for (let i=0; i<bays; i++) {
      const x = a+(i+0.5)*(b-a)/bays;
      if (r.lowDoor && Math.abs(x)<0.72) continue;
      g.block(x,-depth/2+0.006,s*(end-0.275),0.09,depth,0.483);
      if (j.roofType==='shed') g.block(x,-0.057,0.133,0.087,0.13,0.36);
    }
    if (!open) {
      g.block((a+b)/2,-0.06,s*(end-0.255),b-a-0.065,0.026,0.446);
      g.block((a+b)/2,-0.089,s*(end-0.424),b-a-0.073,0.044,0.065);
    }
    for (const edge of sides) {
      if (j.against[edge<0 ? 0 : 1]) continue;
      const x = edge<0 ? a : b;
      if (!open) g.block(x-edge*0.218,-0.035,(z0+z1)/2,0.412,0.048,z1-z0-0.082);
      for (let z=z0+0.27; z<z1-0.12; z+=0.72)
        g.block(x-edge*0.247,-0.052,z,0.484,0.119,0.072);
    }
  });
  if (izba && !j.against.every(Boolean)) part(j,'trim_white','carving/'+id,frame,60,g => {
    for (const edge of sides) {
      if (j.against[edge<0 ? 0 : 1]) continue;
      const x = (edge<0 ? a : b)+edge*(s>0 ? 0.059 : 0.051);
      g.block(x,low+0.043,(z1+z0)/2,0.026,0.049,z1-z0);
      for (let z=z0+0.16; z<z1; z+=0.205) {
        g.face(x-0.014,low+0.035,z-0.092,0,-0.096,0.092,0,0.096,0.092);
        g.face(x+0.014,low+0.035,z-0.092,0,0.096,0.092,0,-0.096,0.092);
      }
    }
  });
}

function ridge(j: HouseJob, a: number, b: number, y: number) {
  const clay = j.roof==='roof_tiles', name = [a,b,+clay,j.ang].join('/');
  const mat = clay ? 'roof_tiles' : j.roof==='roof_slate' ? 'cold_steel' : j.roof;
  j.solid(clay ? 'concrete' : 'steel',a+0.009,b-0.009,y+0.046,y+0.194,-0.132,0.132);
  part(j,mat,'ridge/'+name,at(0,y,0),400,g => {
    const count = Math.ceil((b-a)/(clay ? 0.41 : 1.91));
    for (let k=0; k<count; k++) {
      const x = mix(a,b,k/count), X = mix(a,b,(k+1)/count);
      const lift = k%2 ? 0.009 : 0;
      if (clay) {
        g.arc(x-0.012,X+0.013,0.113,0.16+lift,false);
        g.arc(x-0.016,x+0.028,0.113,0.18,false);
      } else {
        for (const s of sides) {
          const w = X-x+0.044;
          const h = 0.239+lift;
          if (s>0) g.face(x-0.022,h,0, 0,-0.135,0.228, w,0,0);
          else g.face(x-0.022,h,0, w,0,0, 0,-0.135,-0.228);
          g.block((x+X)/2,0.087+lift,s*0.228,w-0.046,0.048,0.015);
        }
      }
    }
  });
}

function drain(j: HouseJob, r: Run, variant: number) {
  const {a,b,s,end,frame} = r, back = s<0, side = back ? 'back' : 'front';
  const lip = new THREE.Vector3(0,0,s*end).applyMatrix4(frame);
  const top = lip.y+0.018, out = Math.abs(lip.z)-j.d/2+0.131;
  if (top<2.39 || j.holes.some(h => h.side===side && h.kind==='door' && h.top>top-0.18)) return;
  let x = 0, sign = 0;
  for (let k=0; k<10 && !sign; k++) {
    const q = (k+variant+Number(back))%2 ? 1 : -1;
    x = q*(j.w/2-0.27-0.27*Math.floor(k/2));
    if (!j.holes.some(h => h.side===side && x>=Math.min(h.a,h.b)-0.18 && x<=Math.max(h.a,h.b)+0.18)) sign=q;
  }
  if (!sign) return;
  const fall = -sign*0.042, broken = variant===2 && back;
  const z = s*(j.d/2+out);
  part(j,'cold_steel','gutter/'+[a,b,fall,+broken,s].join('/'),at(0,top,z),60,g => {
    const n = Math.ceil((b-a)/3.1);
    for (let k=0; k<n; k++) {
      const l = mix(a,b,k/n)+0.009, h = mix(a,b,(k+1)/n)-0.009;
      if (broken && k===1 && n>2) continue;
      const y = fall*(k/n-0.5), drop = fall/n-(broken && k===0 ? 0.116 : 0);
      g.arc(l,h,y,0.086,true,false,drop);
      g.arc(l,h,y,0.079,true,true,drop);
      g.arc(l-0.024,l+0.036,y,0.094,true);
      g.pipe(l,y,s*0.084,h,y+drop,s*0.084,0.009,5);
      const brackets = Math.ceil((h-l)/1.2);
      for (let i=0; i<brackets; i++) {
        const t = (i+0.5)/brackets;
        g.block(mix(l,h,t),y+drop*t-0.091,-s*0.061,0.039,0.021,0.239);
      }
    }
  });
  const rot = back ? PI : 0, wallZ = s*(j.d/2+0.119);
  const ground = j.ground(x,wallZ+s*0.224), ankle = ground+0.31, neck = top-0.47;
  if (neck-ankle<0.24) return;
  part(j,'cold_steel','neck/'+out,turned(x,top,wallZ,rot),60,g => {
    const d = out-0.119;
    g.pipe(0,-0.065,d,0,-0.21,d,0.091,9,0.053);
    g.pipe(0,-0.18,d,0,-0.409,0,0.051);
    g.pipe(0,-0.38,0,0,-0.51,0,0.055);
  });
  // Only the straight run changes length with the ground. Its diameter stays fixed.
  part(j,'cold_steel','leader',at(x,ankle,wallZ).scale(new THREE.Vector3(1,neck-ankle,1)),60,
    g => g.pipe(0,0,0,0,1,0,0.048));
  for (let y=ankle+0.22; y<neck; y+=1.85)
    part(j,'steel','clamp',turned(x,y,wallZ,rot),30,g => {
      g.pipe(0,-0.023,0,0,0.023,0,0.058);
      g.block(0,0,-0.082,0.072,0.038,0.108);
    });
  part(j,'cold_steel','shoe',turned(x,ankle,wallZ,rot),60,g => {
    g.pipe(0,0.118,0,0,-0.038,0,0.055);
    g.pipe(0,0,0,0,-0.157,0.218,0.054,9,0.062);
    g.pipe(0,-0.141,0.195,0,-0.16,0.224,0.071,9);
  });
}

function attic(j: HouseJob, barn: boolean, izba: boolean, variant: number) {
  for (const e of sides) {
    const side = e<0 ? 'left' : 'right', ix = e<0 ? 0 : 1;
    if (j.against[ix]) continue;
    const m = sideFrame(side,j.w,j.d);
    const loft = barn || j.type==='boathouse', h = loft ? 1.14 : 0.49, w = loft ? 1.24 : 0.64;
    const y = j.H+(loft ? 0.12 : j.rise*0.27);
    if (j.rise<1.06 || j.holes.some(o => o.side===side && o.top>y && o.a<w/2 && o.b>-w/2)) continue;
    const pane = !loft && (izba || j.type==='house_two' || variant===1);
    j.solid(loft ? 'planks' : 'bitumen',-w/2,w/2,y,y+h,0.007,0.057,m);
    part(j,izba ? 'trim_white' : 'trim','loft/'+[+loft,+pane].join('/'),m.clone().multiply(at(0,y,0)),60,g => {
      for (const q of sides) {
        g.block(q*(w/2+0.027),h/2,0.065,0.066,h+0.08,0.093);
        g.block(0,q<0 ? -0.022 : h+0.027,0.079,w+0.21,0.064,0.111);
      }
      if (loft) {
        g.block(0,h/2,0.078,0.043,h,0.056);
        for (const v of [0.12,h-0.12]) g.block(0,v,0.091,w-0.02,0.081,0.052);
        g.pipe(-0.49,0.22,0.105,0.49,h-0.22,0.105,0.043,4);
      } else if (pane) {
        g.block(0,h/2,0.078,0.044,h,0.056);
        g.block(0,h*0.56,0.083,w,0.036,0.062);
      } else for (let i=0; i<6; i++) g.face(-w/2,i*0.076,0.128,w,0,0,0,0.069,-0.061);
    });
    if (loft && j.rise>1.85) {
      j.solid('planks',-0.073,0.073,y+h+0.13,y+h+0.285,-0.03,1.07,m);
      part(j,'steel','hoist',m.clone().multiply(at(0,y+h+0.11,0)),400,g => {
        g.pipe(0,0,0.98,0,0.42,0.062,0.019,5);
        g.pipe(-0.046,-0.049,0.94,0.046,-0.049,0.94,0.083,9,0.083,true);
        g.pipe(0,-0.07,0.87,0,-0.61,0.87,0.012,5);
      });
    }
    if (izba) for (const q of sides) {
      const peak = m.clone().multiply(at(0,j.H+j.rise+0.129,j.over[ix]+0.066+q*0.027));
      j.solid('trim',-0.042,0.042,-0.58,0.53,-0.031,0.031,peak.multiply(roll(0,0,0,q*0.79)));
    }
  }
}

function aerial(j: HouseJob, x: number, y: number, z: number, tall = false) {
  const h = tall ? 3.6 : 1.87;
  part(j,'cold_steel','aerial/'+h,turned(x,y,z,j.seed%7*0.29),400,g => {
    g.pipe(0,-0.09,0,0,h,0,0.025,6);
    g.pipe(-0.43,h-0.08,0,0.97,h-0.08,0,0.016,5);
    for (let k=0; k<6; k++) {
      const d = 0.49-k*0.041, a = k*0.253-0.38;
      g.pipe(a,h-0.057,-d,a,h-0.057,d,0.011,4);
    }
    g.pipe(0,0.53,0,0.36,0.22,0,0.021,5);
    g.pipe(0,0.22,0,0.36,0.22,0,0.018,5);
    g.pipe(0.34,0.19,0,0.34,0.32,0,0.036,6);
  });
}

function stack(j: HouseJob, x: number, z: number, y: number, angle: number, kind: number) {
  const metal = kind===3, short = kind===2, h = (short ? 0.69 : metal ? 1.39 : 1.02)+Math.abs(j.seed%3)*0.206;
  const w = metal ? 0.17 : short ? 0.29 : 0.254;
  const M = pitch(x,y,z,angle);
  j.solid('cold_steel',-w-0.121,w+0.121,-0.036,0.034,-w-0.177,w+0.177,M);
  if (!metal) {
    j.solid(kind===1 ? 'lime_brick' : 'brick_red',x-w,x+w,y-0.295,y+h,z-w*0.82,z+w*0.82);
    j.solid('brick_rough',x-w-0.032,x+w+0.032,y+h-0.176,y+h-0.06,z-w*0.82-0.039,z+w*0.82+0.039);
    j.solid('concrete',x-w-0.079,x+w+0.079,y+h-0.025,y+h+0.061,z-w*0.82-0.071,z+w*0.82+0.071);
    part(j,short ? 'steel' : 'roof_tiles','pot/'+kind,at(x,y+h,z),400,g => {
      const t = short ? 0.249 : 0.419;
      g.pipe(0,0.046,0,0,t,0,0.139,10,0.106);
      g.pipe(0,t-0.065,0,0,t+0.009,0,0.128,10);
      if (short) g.pipe(0,t+0.041,0,0,t+0.129,0,0.218,8,0.051,true);
    });
  } else {
    part(j,'steel','flue/'+h,at(x,y,z),400,g => {
      g.pipe(0,-0.19,0,0,h,0,0.115,10);
      g.pipe(0,h-0.083,0,0,h+0.017,0,0.135,10);
      for (const s of sides) {
        g.pipe(s*0.094,h-0.012,0,s*0.094,h+0.16,0,0.014,5);
        g.pipe(s*0.084,h-0.26,0,s*0.82,-0.044,0,0.013,5);
      }
      g.pipe(0,h+0.104,0,0,h+0.246,0,0.242,10,0.035,true);
    });
  }
}

function lantern(j: HouseJob, x: number, y: number, z: number, length: number, factory: boolean) {
  const w = length/2, h = factory ? 1.21 : 0.65, d = factory ? 0.69 : 0.44;
  j.solid('steel',x-w,x+w,y-(factory ? 0.03 : 0.24),y+h,z-d,z+d);
  for (const s of sides) {
    const m = pitch(x,y+h+0.208,z,s*0.34);
    j.solid(j.roofType==='flat' ? 'roof_iron_clean' : j.roof,-w-0.18,w+0.18,-0.076,0.013,
      s>0 ? -0.025 : -d-0.18,s>0 ? d+0.18 : 0.025,m);
  }
  part(j,factory ? 'cold_steel' : 'trim','louvre/'+[length,h].join('/'),at(x,y,z),60,g => {
    for (const s of sides) {
      for (let k=0; k<4; k++) {
        const v = h*(0.16+k*0.21);
        g.face(-w*s,v,s*(d+0.105),s*length,0,0,0,h*0.15,-s*0.094);
      }
      for (let u=-w+0.04; u<w; u+=1.18) g.block(u,h*0.54,s*(d+0.067),0.064,h,0.127);
    }
  });
}

function pitchedDetails(j: HouseJob, y: number, variant: number, barn: boolean, izba: boolean) {
  const t = j.type, gable = j.roofType==='gable', hd = j.d/2;
  const surface = (z: number) => y-(gable ? Math.abs(z) : hd-z)*Math.tan(j.ang)+(gable ? 0.156 : 0.135)/Math.cos(j.ang);
  const side = dice(j.seed+81)<0.5 ? -1 : 1, x = j.w*side*0.213;
  if (gable && !/cathedral|belfry/.test(t)) attic(j,barn,izba,variant);
  if (j.lived) {
    const kind = izba ? 2 : t==='cabin' ? 3 : t==='house_brick' ? 0 : (variant+1)%4;
    stack(j,x,-hd*0.29,surface(-hd*0.29),-j.ang,kind);
    if (variant!==0 && !izba) aerial(j,-x,surface(-0.37),-0.37);
  }
  if ((t==='house_two' || t==='izba_two') && variant!==1) {
    const z = hd*0.67, base = surface(z)-0.14, u = -x;
    j.solid('planks_ext',u-0.73,u+0.73,base,base+1.075,z-1.6,z);
    j.solid('bitumen',u-0.46,u+0.46,base+0.29,base+0.94,z+0.008,z+0.036);
    j.solid(j.roof,-0.858,0.858,-0.031,0.062,-1.975,0.153,pitch(u,base+1.1,z,0.18));
    part(j,'trim','dormer',at(u,base,z),60,g => {
      for (const X of [-0.49,0,0.49]) g.block(X,0.61,0.052,0.061,0.75,0.083);
      for (const Y of [0.259,0.964]) g.block(0,Y,0.068,1.16,0.067,0.136);
    });
  }
  if (barn) lantern(j,0,y+0.123,0,j.w*0.61,false);
  if (/clinic|barracks|refectory|flats|abbot/.test(t) && !j.lived) {
    for (const s of sides) stack(j,s*j.w*0.283,-0.81,surface(-0.81),-j.ang,3);
  }
  if (t==='flats') {
    aerial(j,1.26,surface(-0.54),-0.54,true);
    tank(j,-1.35,surface(0),0);
  }
  if (t==='sawmill') for (const e of sides) lantern(j,e*j.w*0.22,surface(0),0,4.7,false);
  if (t==='garage') stack(j,-j.w*0.32,-hd*0.62,surface(-hd*0.62),-j.ang,3);
  if (t==='tavern' && j.lived) stack(j,-x,-hd*0.36,surface(-hd*0.36),-j.ang,0);
  if (t==='smithy' || t==='smokehouse') {
    const z = -hd*0.32, h = surface(z);
    part(j,'roof_iron','hood',at(x,h,z),400,g => {
      g.pipe(0,-0.51,0,0,0.56,0,0.796,8,0.203);
      g.pipe(0,0.51,0,0,1.74,0,0.198);
      g.pipe(0,1.69,0,0,1.81,0,0.227);
    });
  }
  if (t==='chapel') {
    j.solid('trim',-0.047,0.047,y+0.17,y+1.41,-0.053,0.053);
    j.solid('trim',-0.061,0.061,y+0.96,y+1.052,-0.36,0.36);
  }
}

function tank(j: HouseJob, x: number, y: number, z: number) {
  j.solid('steel',x-0.72,x+0.72,y+0.104,y+0.226,z-0.64,z+0.64);
  for (const s of sides) j.solid('steel',x-0.52,x+0.52,y-0.36,y+0.14,z+s*0.424-0.049,z+s*0.424+0.049);
  part(j,'cold_steel','cistern',at(x,y,z),400,g => {
    g.pipe(0,0.219,0,0,1.35,0,0.592,14,0.592,true);
    g.pipe(0,1.342,0,0,1.504,0,0.652,14,0.116,true);
    for (const h of [0.31,0.86,1.28]) g.pipe(0,h,0,0,h+0.042,0,0.61,14);
    g.pipe(0.45,0.422,0,0.68,0.422,0,0.038);
    g.pipe(0.667,0.448,0,0.667,0.111,0,0.043);
  });
}

function flat(j: HouseJob) {
  const t = j.type, walk = j.deck!==null, y = j.deck ?? j.H+0.22;
  const a = j.w/2+(walk ? -0.212 : 0.191), b = j.d/2+(walk ? -0.212 : 0.191);
  const heads = /^(hospital|hospital_wing|police_hq)$/.test(t);
  // The larger plant stands on existing heads and vents.
  const back = heads ? -1.19 : -b;
  // Every stair up to it is left open, whoever's house it is (the owner, 2026-12-28: "some roofs that cover the upper
  // stairs access to the roof"): only the hospital's and the police's were, and the felt lay over all the others' wells.
  const inHead = (x: number, z: number, r = 0) => j.heads.some(q => x>q.x0-r && x<q.x1+r && z>q.z0-r && z<q.z1+r);
  const cut = j.heads.map(q => [q.x0,q.x1,q.z0,q.z1].map(v => v.toFixed(2)).join(',')).join('/');
  const hatched = !inHead(-a*0.46,b*0.54,0.45);
  part(j,'bitumen','felt/'+[a,b,back,cut].join('/'),at(0,y,0),70,g => {
    for (let x=-a; x<a-0.001; x+=0.96) {
      const end = Math.min(x+0.96,a), rise = (v: number) => 0.006+0.009*(v-x)/(end-x);
      const xs = [x,end,...j.heads.flatMap(q => [q.x0,q.x1]).filter(v => v>x+0.001 && v<end-0.001)].sort((p,q) => p-q);
      for (let i=0; i+1<xs.length; i++) {
        const l = xs[i], r = xs[i+1], mid = (l+r)/2;
        const over = j.heads.filter(q => mid>q.x0 && mid<q.x1).sort((p,q) => p.z0-q.z0);
        let from = back;
        for (const [to,on] of [...over.map(q => [q.z0,q.z1]),[b,b]]) {
          const til = Math.min(to,b);
          if (til-from>0.01) {
            const k = g.pt(l,rise(l),from,0,1,0);
            g.pt(l,rise(l),til,0,1,0);
            g.pt(r,rise(r),til,0,1,0);
            g.pt(r,rise(r),from,0,1,0);
            g.quad(k,k+1,k+2,k+3);
            if (r===end) g.face(r,0.015,from,0,0,til-from,0,-0.01,0);
          }
          from = Math.max(from,on);
        }
      }
    }
    if (hatched) g.block(-a*0.46,0.032,b*0.54,0.824,0.046,0.758);
  });
  // (the iron over the wall round it lies on that wall, however high the plan has it, and stops at a way left open: it
  // was laid at the first towns' height, and over Priozerny's and Kamenka's lower walls it hung half a metre in the air)
  const lip = walk ? j.rim.h+0.07 : 0.112;
  const hw = j.w/2, hd = j.d/2;
  for (const s of sides) {
    if (!j.sides.includes(s<0 ? 'back' : 'front')) continue;
    if (s<0 && /cells|garage|hospital_lobby|zavod|hospital_wing/.test(t)) continue;
    if (s>0 && /police_hq|hospital_wing/.test(t)) continue;
    const z = s*(hd+(walk ? -0.097 : 0.221));
    let from = -hw;
    const ways = walk ? j.rim.open.filter(o => o.side===(s<0 ? 'back' : 'front')).sort((p,q) => p.a-q.a) : [];
    for (const [to,on] of [...ways.map(o => [o.a,o.b]),[hw,hw]]) {
      if (to-from>0.05) j.solid('cold_steel',from,to,y+lip-0.031,y+lip+0.021,z-0.172,z+0.172);
      from = Math.max(from,on);
    }
    if (!walk) j.solid('steel',-hw-0.222,hw+0.222,y-0.076,y+0.094,z-0.049,z+0.049);
  }
  if (!walk) for (const s of sides) {
    const x = s*(hw+0.22);
    j.solid('cold_steel',x-0.063,x+0.063,y-0.061,y+0.126,-hd-0.28,hd+0.28);
  }
  if (hatched) part(j,'steel','hatch',at(-a*0.46,y,b*0.54),60,g => {
    g.block(0,0.06,0,0.755,0.027,0.689);
    for (const s of sides) g.block(s*0.24,0.079,-0.324,0.093,0.025,0.084);
  });
  part(j,'concrete','ballast/'+[a,b,cut].join('/'),at(0,y,0),30,g => {
    for (const s of sides) for (let i=1; i<=18; i++) {
      const x = s*(a-0.061-dice(i)*0.79), z = b-0.064-dice(i+41)*0.396;
      if (inHead(x,z,0.05)) continue;
      g.pipe(x,0.011,z,x,0.031+dice(i+14)*0.026,z,0.046,4,0.021,true);
    }
  });
  if (!inHead(a*0.33,b*0.44,0.8)) part(j,'plinth','waterline',at(a*0.33,y+0.024,b*0.44),30,g => {
    for (let k=0; k<=18; k++) {
      const t = k*PI/9, v = 1+0.193*Math.sin(3*t)+0.138*Math.sin(7*t);
      const x = Math.sin(t)*0.85*v, z = Math.cos(t)*0.446*v;
      const i = g.pt(x,0,z,0,1,0);
      g.pt(x*1.044,0,z*1.044,0,1,0);
      if (k) g.quad(i-2,i-1,i+1,i);
    }
  });
  if (t==='works_hall') {
    for (const x of [-12,-2,8]) lantern(j,x,y+1.16,-1,1.54,true);
  } else if (t==='zavod_flats') {
    tank(j,-9,y+1.4,0);
    aerial(j,5,y+1.4,0,true);
  } else if (heads) {
    for (const s of sides) {
      if (s>0 && t==='hospital_wing') continue;
      const x = s*(hw-1.58);
      stack(j,x,-hd+1.7,y+2.677,0,3);
      if (s<0) aerial(j,x,-0.02+y+2.66,-hd+2.91,true);
    }
  } else if (/police_cells|police_garage/.test(t)) {
    stack(j,t==='police_cells' ? -2.5 : 2.9,t==='police_cells' ? 1.4 : 4,y+0.985,0,3);
  } else if (walk) {
    if (t!=='hospital_lobby') aerial(j,hw-0.42,y+lip,hd-0.094,t==='works_office');
  } else {
    if (t==='police' || t==='guardpost') aerial(j,a*0.61,y+0.042,-b*0.51,true);
    if (t==='store') lantern(j,0,y+0.11,-b*0.5,2.26,false);
    else stack(j,-a*0.57,-b*0.54,y+0.046,0,3);
  }
}

export function roofing(job: HouseJob): void {
  const j = job, t = j.type;
  if (j.roofType==='flat') return flat(j);
  const shed = j.roofType==='shed', barn = t.startsWith('barn'), izba = t.startsWith('izba');
  const a = -j.w/2-(shed ? 0.3 : j.over[0]), b = j.w/2+(shed ? 0.3 : j.over[1]);
  const y = j.H+j.rise+(shed ? 0 : 0.02), variant = Math.abs(j.seed%3);
  const clay = j.roof==='roof_tiles', slate = j.roof==='roof_slate', wood = j.roof.startsWith('plank');
  const open = barn || shed || /boathouse|smokehouse|cabin/.test(t);
  for (const s of sides) {
    if (shed && s>0) continue;
    const frame = pitch(0,y,shed ? j.d/2 : 0,s*j.ang);
    const r: Run = {a,b,s,frame,start:shed ? -0.35 : 0,end:j.slope,y:shed ? 0.08 : 0.1,lowDoor:t==='smokehouse' && s>0};
    const id = [a,b,r.start,r.end,r.y,+r.lowDoor,+clay,+slate,+wood,s<0 ? 'back' : 'front'].join('/');
    const layout = 2;
    part(j,j.roof,'cover/'+id,frame,70,g => {
      if (slate || wood) courses(g,r,slate,layout);
      else waves(g,r,clay,layout);
    });
    eaves(j,r,open,izba);
    if (!open && !/cathedral|belfry/.test(t)) drain(j,r,variant);
    if (!clay && !slate && !wood && variant===2 && s<0) {
      const m = frame.clone().multiply(at(j.w*0.247,r.y+0.059,-r.end*0.72));
      part(j,j.roof==='roof_iron' ? 'roof_iron_clean' : 'roof_iron','repair',m,60,g => {
        for (let k=0; k<7; k++) {
          const x = -0.34+k*0.096;
          g.face(x,0,-0.389,0,0,0.778,0.048,0.017,0);
          g.face(x+0.048,0.017,-0.389,0,0,0.778,0.048,-0.017,0);
        }
      });
    }
  }
  if (!shed) ridge(j,a,b,y);
  pitchedDetails(j,y,variant,barn,izba);
}
