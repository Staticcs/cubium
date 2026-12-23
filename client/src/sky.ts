import * as THREE from 'three';
import { prop } from './actors.ts';
export const DAYLEN = 1200_000; // one full day is 20 minutes
const c = (h: number) => new THREE.Color(h);
const K = [ // time, zenith, horizon, sun colour, sun strength, ambient strength
  { t: 0, z: c(0x121b45), h: c(0x2f3f7d), s: c(0x9db4ff), i: .75, a: .95 }, { t: .2, z: c(0x22306b), h: c(0x7a6aa8), s: c(0xb7b8ff), i: .7, a: 1 }, { t: .27, z: c(0x5a93db), h: c(0xffc09a), s: c(0xffc48a), i: 1.9, a: 1.35 },
  { t: .36, z: c(0x3e9be8), h: c(0xc2e9fb), s: c(0xfff0d2), i: 2.7, a: 1.6 }, { t: .66, z: c(0x3e9be8), h: c(0xcdeefd), s: c(0xfff0d2), i: 2.7, a: 1.6 }, { t: .75, z: c(0x5b6fc0), h: c(0xffa77e), s: c(0xffa466), i: 2, a: 1.3 }, { t: .82, z: c(0x22306b), h: c(0x7d62a3), s: c(0xb0b4ff), i: .7, a: 1 }, { t: 1, z: c(0x121b45), h: c(0x2f3f7d), s: c(0x9db4ff), i: .75, a: .95 }];
export class Sky {
  sun = new THREE.DirectionalLight(0xffffff, 2); amb = new THREE.HemisphereLight(0xffffff, 0xb7a58c, 1.4); dome: THREE.Mesh; clouds: { o: THREE.Object3D; v: number }[] = []; fog: THREE.Fog; night = 0; t = .4; u: any;
  constructor(scene: THREE.Scene, shadow: number) {
    this.u = { z: { value: c(0) }, h: { value: c(0) }, d: { value: new THREE.Vector3(0, 1, 0) }, s: { value: c(0xffffff) }, n: { value: 0 } };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u, vertexShader: 'varying vec3 p;void main(){p=normalize(position);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;uniform vec3 z,h,d,s;uniform float n;float r(vec3 q){return fract(sin(dot(q,vec3(12.9,78.2,37.7)))*43758.5);}
void main(){vec3 q=normalize(p);float k=pow(clamp(q.y*1.15+.06,0.,1.),.55);vec3 col=mix(h,z,k);col=mix(col,h*1.03,smoothstep(.0,-.5,q.y));float m=dot(q,d);col+=s*(smoothstep(.9975,.9985,m)*1.2+pow(max(m,0.),60.)*.22);if(n>.02&&q.y>0.){vec3 g=floor(q*150.);float a=r(g);if(a>.9965){vec3 f=fract(q*150.)-.5;col+=n*smoothstep(.4,.05,length(f))*(.5+.5*r(g+3.));}}gl_FragColor=vec4(col,1.);
#include <colorspace_fragment>
}` })); this.dome.frustumCulled = false; this.dome.renderOrder = -10; scene.add(this.dome, this.amb, this.sun, this.sun.target);
    this.fog = new THREE.Fog(0xc2e9fb, 260, 980); scene.fog = this.fog; this.sun.castShadow = shadow > 0; if (shadow) { this.sun.shadow.mapSize.set(shadow, shadow); const s = this.sun.shadow.camera; s.left = s.bottom = -44; s.right = s.top = 44; s.near = 1; s.far = 220; this.sun.shadow.bias = -.0006; this.sun.shadow.normalBias = .05; this.sun.shadow.intensity = .72; }
    for (let i = 0; i < 46; i++) { const low = i < 30; const o = prop(i % 3 ? 'cloud_big' : 'cloud_small', low ? 16 + (i * 7) % 20 : 7 + (i * 5) % 7); const a = i * 2.4, r = 70 + (i * 83) % 430; o.position.set(Math.cos(a) * r, low ? -34 - (i * 13) % 34 : 92 + (i * 11) % 40, Math.sin(a) * r); o.rotation.y = i; o.traverse((m: any) => { if (m.isMesh) { m.castShadow = m.receiveShadow = false; m.material = CL; } }); scene.add(o); this.clouds.push({ o, v: .6 + (i % 5) * .25 }); }
  }
  shadows(size: number, half: number) { const h = this.sun.shadow; this.sun.castShadow = size > 0; if (!size) return; h.mapSize.set(size, size); h.map?.dispose(); h.map = null; const c = h.camera; c.left = c.bottom = -half; c.right = c.top = half; c.updateProjectionMatrix(); this.grid = half * 2 / size * 4; }
  grid = .35;
  update(now: number, dt: number, p: THREE.Vector3) {
    const t = this.t = ((now / DAYLEN) + .1) % 1; let i = 0; while (K[i + 1].t < t) i++; const a = K[i], b = K[i + 1], k = (t - a.t) / (b.t - a.t); this.u.z.value.lerpColors(a.z, b.z, k); this.u.h.value.lerpColors(a.h, b.h, k); this.u.s.value.lerpColors(a.s, b.s, k);
    this.sun.color.copy(this.u.s.value); this.sun.intensity = a.i + (b.i - a.i) * k; this.amb.intensity = a.a + (b.a - a.a) * k; this.amb.color.lerpColors(this.u.z.value, WHITE, .72); this.fog.color.copy(this.u.h.value); this.night = this.u.n.value = 1 - Math.min(1, Math.max(0, Math.min((t - .2) / .08, (.83 - t) / .08)));
    let ang = (t - .25) * Math.PI * 2; if (t < .23 || t > .79) ang += Math.PI; const d = this.u.d.value.set(Math.cos(ang) * .8, Math.max(.24, Math.abs(Math.sin(ang))), .42).normalize(); // the moon takes over at night
    const g = this.grid, sx = Math.round(p.x / g) * g, sz = Math.round(p.z / g) * g; this.sun.target.position.set(sx, 32, sz); this.sun.position.set(sx, 32, sz).addScaledVector(d, 110); this.dome.position.copy(p); CL.color.lerpColors(WHITE, this.u.h.value, .25 + this.night * .5); CL.emissive.copy(this.u.h.value).multiplyScalar(.35);
    for (const c of this.clouds) { c.o.position.x += c.v * dt; if (c.o.position.x > 520) c.o.position.x = -520; }
  }
}
const WHITE = c(0xffffff); const CL = new THREE.MeshLambertMaterial({ color: 0xffffff });
