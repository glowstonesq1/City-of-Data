import * as THREE from 'three';
import { clamp, lerp, smooth, makeRng } from './util.js';

const KEYS = [ // hour, sky top, horizon
  [0, '#04070d', '#0b1120'], [4.8, '#0a1224', '#2a2f4a'], [6.2, '#3f6c9c', '#f0a45c'], [8.5, '#5b92c8', '#cfe0ea'], [12, '#4a8bd0', '#c4dbe8'],
  [16, '#5686bd', '#e0d2b6'], [17.8, '#3e5f8c', '#f2a252'], [18.7, '#1d2b4d', '#9a5a5a'], [19.6, '#0c1428', '#33304a'], [24, '#04070d', '#0b1120'],
];
const col = new THREE.Color(), colB = new THREE.Color();
function sample(h, idx) {
  for (let i = 0; i < KEYS.length - 1; i++) if (h >= KEYS[i][0] && h <= KEYS[i + 1][0]) { const t = (h - KEYS[i][0]) / (KEYS[i + 1][0] - KEYS[i][0]); const out = new THREE.Color(KEYS[i][idx]); return out.lerp(colB.set(KEYS[i + 1][idx]), t); }
  return new THREE.Color(KEYS[0][idx]);
}

export class Weather {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.time = 17.95; this.rain = 0.45; this.rainTarget = 0.45; this.wet = 0.55; this.night = 0; this.flash = 0; this.sunDir = new THREE.Vector3(); this.nextFlash = 6; this.timeScale = 1 / 170;
    this.frozen = false; this.showerTimer = 0; this.listeners = [];
    this.rng = makeRng(7);
    // sky dome
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { uTop: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#ffd9a0') }, uStars: { value: 0 }, uFlash: { value: 0 }, uCloud: { value: 0.3 }, uTime: { value: 0 } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position.z = gl_Position.w; }',
      fragmentShader: `varying vec3 vD; uniform vec3 uTop,uHor,uSun,uSunCol; uniform float uStars,uFlash,uCloud,uTime;
        float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=.5; } return s; }
        void main(){
          float y = clamp(vD.y, -0.2, 1.0); float t = pow(max(y,0.0), 0.55);
          vec3 c = mix(uHor, uTop, t);
          float sd = max(dot(normalize(vD), normalize(uSun)), 0.0);
          c += uSunCol * (pow(sd, 220.0) * 1.4 + pow(sd, 8.0) * 0.28);
          vec2 uv = vD.xz / (vD.y + 0.25) * 1.6 + vec2(uTime*0.004, 0.0);
          float cl = smoothstep(0.42 - uCloud*0.25, 0.85, fbm(uv)) * smoothstep(0.0, 0.25, vD.y) * (0.35 + uCloud*0.65);
          vec3 cc = mix(uHor, vec3(0.78,0.8,0.84), 0.55) * (0.55 + 0.45*(1.0-uStars));
          c = mix(c, cc * (1.0 - uCloud*0.35), cl * (0.45 + 0.4*uCloud));
          float st = step(0.9975, h21(floor(vD.xz / (vD.y+0.35) * 260.0))) * smoothstep(0.1, 0.5, vD.y);
          c += vec3(st) * uStars * (1.0 - cl);
          c += vec3(uFlash) * 0.9;
          gl_FragColor = vec4(c, 1.0);
        }`,
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.skyMat); this.sky.frustumCulled = false; this.sky.renderOrder = -10; scene.add(this.sky);
    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x5a4b3a, 0.8); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xffe2b0, 2.4); this.sun.castShadow = true;
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 400; this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.05;
    scene.add(this.sun, this.sun.target);
    scene.fog = new THREE.FogExp2(0x9fb0c0, 0.004);
    // rain streaks (GPU animated)
    const N = 2600, pos = new Float32Array(N * 6), tail = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const x = (this.rng() - 0.5) * 40, y = this.rng() * 26, z = (this.rng() - 0.5) * 40; pos.set([x, y, z, x, y, z], i * 6); tail[i * 2] = 0; tail[i * 2 + 1] = 1; }
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('tail', new THREE.BufferAttribute(tail, 1));
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { uTime: { value: 0 }, uCenter: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uCol: { value: new THREE.Color('#cfd9e6') } },
      vertexShader: `attribute float tail; uniform float uTime; uniform vec3 uCenter; varying float vA;
        void main(){ vec3 p = position; float H = 26.0; float y = mod(p.y - uTime * 16.0, H);
          float x = mod(p.x - uCenter.x + 20.0, 40.0) - 20.0; float z = mod(p.z - uCenter.z + 20.0, 40.0) - 20.0;
          vec3 w = vec3(uCenter.x + x + y * 0.06, uCenter.y + y - 3.0, uCenter.z + z); w += tail * vec3(0.12, 0.9, 0.0); vA = (1.0 - tail * 0.7) * smoothstep(0.0, 3.0, y) ;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
      fragmentShader: 'uniform vec3 uCol; uniform float uAmt; varying float vA; void main(){ gl_FragColor = vec4(uCol, vA * uAmt * 0.5); }',
    });
    this.rainMesh = new THREE.LineSegments(rg, this.rainMat); this.rainMesh.frustumCulled = false; this.rainMesh.renderOrder = 5; scene.add(this.rainMesh);
    // environment reflections from the sky
    this.pmrem = new THREE.PMREMGenerator(renderer); this.envScene = new THREE.Scene(); this.envMesh = new THREE.Mesh(this.sky.geometry, this.skyMat); this.envScene.add(this.envMesh);
    this.lastEnv = { t: -99, r: -9 }; this.envRT = null;
    this.update(0, new THREE.Vector3(), true);
  }
  get env() { return { night: this.night, wet: this.wet, rain: this.rain, time: this.time, flash: this.flash }; }
  hourStr() { const h = Math.floor(this.time) % 24, m = Math.floor((this.time % 1) * 60); return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`; }
  startShower(sec = 60, amt = 0.85) { this.rainTarget = amt; this.showerTimer = sec; }
  update(dt, focus, force = false) {
    if (!this.frozen) this.time = (this.time + dt * this.timeScale) % 24;
    // rain dynamics: showers decay back to drizzle/dry
    if (this.showerTimer > 0) { this.showerTimer -= dt; if (this.showerTimer <= 0) this.rainTarget = this.rng() < 0.5 ? 0.15 : 0.4; }
    this.rain += (this.rainTarget - this.rain) * (1 - Math.exp(-0.35 * dt));
    this.wet += ((this.rain > 0.12 ? Math.min(1, 0.35 + this.rain) : 0) - this.wet) * (1 - Math.exp(-(this.rain > 0.12 ? 0.25 : 0.03) * dt));
    const h = this.time, a = (h - 6) / 12 * Math.PI, elev = Math.sin(a);
    this.sunDir.set(-Math.cos(a) * 0.85, Math.abs(elev) > 0.04 ? elev : 0.04, 0.5).normalize();
    this.night = smooth(clamp((0.1 - elev) / 0.2, 0, 1));
    const rain = this.rain, gray = rain * 0.7;
    const top = sample(h, 1).lerp(col.set('#566069').multiplyScalar(0.4 + 0.6 * (1 - this.night)), gray), hor = sample(h, 2).lerp(col.set('#8a949b').multiplyScalar(0.25 + 0.75 * (1 - this.night)), gray * 0.8);
    this.skyMat.uniforms.uTop.value.copy(top); this.skyMat.uniforms.uHor.value.copy(hor);
    this.skyMat.uniforms.uSun.value.copy(elev > 0 ? this.sunDir : this.sunDir.clone().multiplyScalar(-1).setY(0.4));
    this.skyMat.uniforms.uSunCol.value.set(elev < 0.25 ? '#ff9a50' : '#fff0d0').multiplyScalar(1 - rain * 0.8);
    this.skyMat.uniforms.uStars.value = clamp(this.night * (1 - rain * 0.9), 0, 1); this.skyMat.uniforms.uCloud.value = 0.25 + rain * 0.7; this.skyMat.uniforms.uTime.value += dt;
    // lightning
    this.flash = Math.max(0, this.flash - dt * 3.2);
    if (rain > 0.65) { this.nextFlash -= dt; if (this.nextFlash <= 0) { this.flash = 1; this.nextFlash = 8 + this.rng() * 20; this.listeners.forEach(f => f('thunder')); } }
    this.skyMat.uniforms.uFlash.value = this.flash * 0.5;
    const day = clamp(elev * 3 + 0.2, 0, 1) * (1 - rain * 0.55);
    this.sun.color.set(elev < 0.3 ? '#ffb070' : '#fff1d8').lerp(col.set('#9fb4d8'), this.night);
    this.sun.intensity = (elev > 0 ? smooth(clamp(elev * 4, 0, 1)) * 3.0 * (1 - rain * 0.65) : 0.28 * (1 - rain * 0.5)) + this.flash * 1.5;
    this.hemi.color.copy(top).lerp(col.set('#ffffff'), 0.35); this.hemi.groundColor.copy(hor).multiplyScalar(0.45);
    this.hemi.intensity = lerp(0.42, 0.95, day) + this.flash * 1.5;
    const fog = hor.clone().lerp(col.set('#0a0f1a'), this.night * 0.2); this.scene.fog.color.copy(fog); this.scene.fog.density = 0.0036 + rain * 0.0048 + this.night * 0.0006;
    if (this.scene.environment) this.scene.environmentIntensity = lerp(0.55, 1.25, 1 - this.night * 0.5) * (this.wet > 0.2 ? 1.2 : 0.8);
    // light follows the focus so shadows stay sharp around the player
    this.sun.position.copy(focus).addScaledVector(this.sunDir, 120); this.sun.target.position.copy(focus);
    this.rainMat.uniforms.uTime.value += dt; this.rainMat.uniforms.uCenter.value.copy(focus); this.rainMat.uniforms.uAmt.value = clamp((rain - 0.05) * 1.6, 0, 1) * (1 - this.night * 0.35); this.rainMesh.visible = rain > 0.06 && !this.indoors;
    this.sky.position.copy(focus);
    if (force || Math.abs(this.time - this.lastEnv.t) > 0.5 || Math.abs(rain - this.lastEnv.r) > 0.25) {
      const rt = this.pmrem.fromScene(this.envScene, 0.04); if (this.envRT) this.envRT.dispose(); this.envRT = rt; this.scene.environment = rt.texture; this.lastEnv = { t: this.time, r: rain };
    }
  }
}
