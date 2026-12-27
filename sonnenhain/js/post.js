// Low-resolution render pipeline:
//   scene (HDR, depth) -> volumetric sun light (ray-march through the shadow map)
//   -> screen-space god rays from the sky -> bloom -> view model -> grade + dither.
import * as THREE from 'three';

const FS_VERT = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function fsTriangle() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
}
const rt = (opts = {}) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false, ...opts });

export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.sceneRT = rt({ magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter, depthBuffer: true });
    this.sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.raysRT = rt();
    // opaque scene colour + eye depth, read by the water pass for refraction and absorption
    this.copyRT = rt({ magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.volRT = rt();
    this.tiltRT = rt({ magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.bloomA = [rt(), rt()]; // half res ping-pong
    this.bloomB = [rt(), rt()]; // quarter res ping-pong
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tri = fsTriangle();
    this.quad = new THREE.Mesh(this.tri); this.quad.frustumCulled = false;
    this.fsScene = new THREE.Scene(); this.fsScene.add(this.quad);

    this.copyMat = this.mat({ tColor: { value: this.sceneRT.texture }, tDepth: { value: this.sceneRT.depthTexture }, uNear: { value: 0.1 }, uFar: { value: 1000 } }, /* glsl */`
      uniform sampler2D tColor, tDepth; uniform float uNear, uFar; varying vec2 vUv;
      void main(){
        float d = texture2D(tDepth, vUv).r * 2.0 - 1.0;
        float z = 2.0 * uNear * uFar / (uFar + uNear - d * (uFar - uNear));
        gl_FragColor = vec4(texture2D(tColor, vUv).rgb, z);
      }`);

    // --- screen-space rays from bright sky pixels ---
    this.raysMat = this.mat({
      tColor: { value: this.sceneRT.texture }, tDepth: { value: this.sceneRT.depthTexture },
      uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uVisible: { value: 1 },
    }, /* glsl */`
      uniform sampler2D tColor, tDepth; uniform vec2 uSun; uniform float uAspect, uVisible;
      varying vec2 vUv;
      float mask(vec2 uv){
        if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
        float sky = step(0.9999995, texture2D(tDepth, uv).r);
        vec3 c = texture2D(tColor, uv).rgb;
        float lum = dot(c, vec3(0.3, 0.5, 0.2));
        vec2 dd = (uv - uSun) * vec2(uAspect, 1.0);
        return sky * smoothstep(0.8, 2.0, lum) * (0.1 + exp(-dot(dd, dd) * 3.2));
      }
      void main(){
        const int SAMPLES = 36;
        vec2 delta = (vUv - uSun) * (0.9 / float(SAMPLES));
        vec2 uv = vUv; float illum = 1.0, acc = 0.0;
        for (int i = 0; i < SAMPLES; i++) { acc += mask(uv) * illum; illum *= 0.96; uv -= delta; }
        gl_FragColor = vec4(vec3(acc / float(SAMPLES) * uVisible), 1.0);
      }`);

    // --- volumetric light: march from the camera through the sun's shadow map ---
    this.volMat = this.mat({
      tDepth: { value: this.sceneRT.depthTexture }, tShadow: { value: null },
      uShadowMatrix: { value: new THREE.Matrix4() }, uInvProj: { value: new THREE.Matrix4() }, uCamWorld: { value: new THREE.Matrix4() },
      uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3() },
      uMaxDist: { value: 70 }, uFrame: { value: 0 }, uRes: { value: new THREE.Vector2(1, 1) },
    }, /* glsl */`
      #include <packing>
      uniform sampler2D tDepth, tShadow; uniform mat4 uShadowMatrix, uInvProj, uCamWorld;
      uniform vec3 uCamPos, uSunDir; uniform float uMaxDist, uFrame; uniform vec2 uRes;
      varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
      float lit(vec3 wp){
        vec4 sc = uShadowMatrix * vec4(wp, 1.0);
        sc.xyz /= sc.w;
        if (any(lessThan(sc.xy, vec2(0.0))) || any(greaterThan(sc.xy, vec2(1.0))) || sc.z > 1.0) return 1.0;
        float d = unpackRGBAToDepth(texture2D(tShadow, sc.xy));
        return step(sc.z - 0.002, d);
      }
      void main(){
        float depth = texture2D(tDepth, vUv).r;
        vec4 ndc = vec4(vUv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
        vec4 vp = uInvProj * ndc; vp /= vp.w;
        vec3 wp = (uCamWorld * vp).xyz;
        vec3 rd = wp - uCamPos;
        float len = min(length(rd), uMaxDist);
        rd = normalize(rd);
        const int STEPS = 20;
        float stepLen = len / float(STEPS);
        float jitter = ign(gl_FragCoord.xy + uFrame * 5.588238);
        float acc = 0.0;
        for (int i = 0; i < STEPS; i++) {
          float t = (float(i) + jitter) * stepLen;
          acc += lit(uCamPos + rd * t) * exp(-t * 0.012);
        }
        acc *= stepLen * 0.011; // scattering density per metre
        // Henyey-Greenstein forward scattering + a little isotropic
        float g = 0.72, mu = dot(rd, uSunDir);
        float hg = (1.0 - g*g) / pow(1.0 + g*g - 2.0*g*mu, 1.5) * 0.0796;
        gl_FragColor = vec4(vec3(acc * (hg + 0.02)), 1.0);
      }`);

    // --- bloom ---
    this.brightMat = this.mat({ tColor: { value: this.sceneRT.texture }, uThreshold: { value: 1.1 } }, /* glsl */`
      uniform sampler2D tColor; uniform float uThreshold; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tColor, vUv).rgb;
        float l = max(c.r, max(c.g, c.b));
        gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold * 2.0, l), 1.0);
      }`);
    this.blurMat = this.mat({ tSrc: { value: null }, uDir: { value: new THREE.Vector2() } }, /* glsl */`
      uniform sampler2D tSrc; uniform vec2 uDir; varying vec2 vUv;
      void main(){
        vec3 c = texture2D(tSrc, vUv).rgb * 0.227;
        c += (texture2D(tSrc, vUv + uDir * 1.384).rgb + texture2D(tSrc, vUv - uDir * 1.384).rgb) * 0.316;
        c += (texture2D(tSrc, vUv + uDir * 3.231).rgb + texture2D(tSrc, vUv - uDir * 3.231).rgb) * 0.070;
        gl_FragColor = vec4(c, 1.0);
      }`);

    // --- tilt-shift: everything above and below the focus band melts away, as in macro photos of models ---
    this.tiltMat = this.mat({ tColor: { value: this.sceneRT.texture }, tBloom: { value: this.bloomA[0].texture }, uRes: { value: new THREE.Vector2(1, 1) }, uFocus: { value: 0.5 }, uMax: { value: 8 } }, /* glsl */`
      uniform sampler2D tColor; uniform vec2 uRes; uniform float uFocus, uMax; varying vec2 vUv;
      void main(){
        float k = smoothstep(0.13, 0.52, abs(vUv.y - uFocus));
        float r = k * uMax * uRes.y / 430.0;
        vec3 acc = texture2D(tColor, vUv).rgb; float w = 1.0;
        if (r > 0.4) for (int i = 1; i < 36; i++) {
          float a = float(i) * 2.399963, q = sqrt(float(i) / 36.0);
          vec2 uv = clamp(vUv + vec2(cos(a), sin(a)) * q * r / uRes, vec2(0.001), vec2(0.999));
          vec3 c = min(texture2D(tColor, uv).rgb, vec3(6.0));
          float g = 1.0 + 1.5 * smoothstep(0.7, 2.0, max(c.r, max(c.g, c.b))); // bright spots open into discs
          acc += c * g; w += g;
        }
        gl_FragColor = vec4(acc / w, 1.0);
      }`);

    // --- composite ---
    this.compMat = this.mat({
      tColor: { value: this.sceneRT.texture }, tDepth: { value: this.sceneRT.depthTexture }, tRays: { value: this.raysRT.texture }, tVol: { value: this.volRT.texture },
      tBloomA: { value: this.bloomA[0].texture }, tBloomB: { value: this.bloomB[0].texture },
      uRayColor: { value: new THREE.Color(1.0, 0.86, 0.62) }, uRayStrength: { value: 0.7 },
      uVolColor: { value: new THREE.Color(1.0, 0.88, 0.68) }, uVolStrength: { value: 0.0 },
      uBloom: { value: 0.35 },
      uExposure: { value: 1.0 }, uRes: { value: new THREE.Vector2(1, 1) }, uHurt: { value: 0 }, uSat: { value: 1.14 },
    }, /* glsl */`
      uniform sampler2D tColor, tDepth, tRays, tVol, tBloomA, tBloomB; uniform vec3 uRayColor, uVolColor;
      uniform float uRayStrength, uVolStrength, uBloom, uExposure, uHurt, uSat; uniform vec2 uRes;
      varying vec2 vUv;
      vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
      vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
      void main(){
        vec3 c = texture2D(tColor, vUv).rgb;
        // after the view-model pass the depth buffer only holds the staff: keep the air light off it
        float world = step(0.99999, texture2D(tDepth, vUv).r);
        c += texture2D(tVol, vUv).r * uVolColor * uVolStrength * world;
        c += texture2D(tRays, vUv).rgb * uRayColor * uRayStrength * world;
        c += (texture2D(tBloomA, vUv).rgb * 0.6 + texture2D(tBloomB, vUv).rgb * 0.8) * uBloom;
        c *= uExposure;
        // warm painterly grade
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);
        c *= vec3(1.05, 1.0, 0.92);
        c = aces(c);
        vec2 q = vUv - 0.5;
        c *= 1.0 - dot(q, q) * 0.55;
        c = mix(c, vec3(0.6, 0.05, 0.03), uHurt * smoothstep(0.15, 0.75, length(q)) * 0.8);
        c = toSRGB(c);
        vec2 px = floor(vUv * uRes);
        float bayer = fract(dot(px, vec2(0.5, 0.25)) + 0.25 * mod(px.y, 2.0));
        c += (bayer - 0.5) / 255.0 * 2.0;
        gl_FragColor = vec4(c, 1.0);
      }`);
    this.godRays = true;
    this.volumetric = true;
    this.bloom = true;
    this.frame = 0;
  }

  mat(uniforms, frag) {
    return new THREE.ShaderMaterial({ uniforms, vertexShader: FS_VERT, fragmentShader: frag, depthTest: false, depthWrite: false });
  }
  pass(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.fsScene, this.cam);
  }

  setSize(w, h) {
    this.sceneRT.setSize(w, h);
    this.copyRT.setSize(w, h);
    this.size = new THREE.Vector2(w, h);
    const hw = Math.max(2, Math.floor(w / 2)), hh = Math.max(2, Math.floor(h / 2));
    const qw = Math.max(2, Math.floor(w / 4)), qh = Math.max(2, Math.floor(h / 4));
    this.raysRT.setSize(hw, hh);
    this.volRT.setSize(hw, hh);
    this.tiltRT.setSize(w, h); this.tiltMat.uniforms.uRes.value.set(w, h);
    for (const r of this.bloomA) r.setSize(hw, hh);
    for (const r of this.bloomB) r.setSize(qw, qh);
    this.halfTexel = new THREE.Vector2(1 / hw, 1 / hh);
    this.quarterTexel = new THREE.Vector2(1 / qw, 1 / qh);
    this.compMat.uniforms.uRes.value.set(w, h);
    this.volMat.uniforms.uRes.value.set(hw, hh);
    this.raysMat.uniforms.uAspect.value = w / h;
  }

  render(scene, camera, viewScene, viewCam, sunDir, sun, water) {
    const r = this.renderer;
    this.frame++;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // water: copy the opaque result, then draw the surfaces on top (depth-tested, writing depth)
    if (water && water.scene.children.some((o) => o.visible)) {
      this.copyMat.uniforms.uNear.value = camera.near; this.copyMat.uniforms.uFar.value = camera.far;
      this.pass(this.copyMat, this.copyRT);
      water.shared.tScene.value = this.copyRT.texture;
      water.shared.uRes.value.copy(this.size);
      water.scene.fog = scene.fog;
      r.setRenderTarget(this.sceneRT);
      r.autoClear = false;
      r.render(water.scene, camera);
      r.autoClear = true;
    }

    // sun on screen
    const sp = new THREE.Vector3().copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const facing = fwd.dot(sunDir);
    this.raysMat.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    this.raysMat.uniforms.uVisible.value = this.godRays ? THREE.MathUtils.smoothstep(facing, 0.0, 0.5) : 0;
    // skipped effects contribute nothing (not a cleared buffer: scene.background changes the clear colour)
    const doRays = this.godRays && facing > 0;
    if (doRays) this.pass(this.raysMat, this.raysRT);
    this.compMat.uniforms.uRayStrength.value = doRays ? 0.7 : 0;

    // volumetric light
    const vu = this.volMat.uniforms;
    const canVol = this.volumetric && sun && sun.shadow.map;
    if (canVol) {
      vu.tShadow.value = sun.shadow.map.texture;
      vu.uShadowMatrix.value.copy(sun.shadow.matrix);
      vu.uInvProj.value.copy(camera.projectionMatrixInverse);
      vu.uCamWorld.value.copy(camera.matrixWorld);
      vu.uCamPos.value.copy(camera.position);
      vu.uSunDir.value.copy(sunDir);
      vu.uFrame.value = this.frame % 64;
      this.pass(this.volMat, this.volRT);
    }
    this.compMat.uniforms.uVolStrength.value = canVol ? (this.volAmount ?? 1) : 0;

    // bloom: bright pass at half res, blurred, then again at quarter res
    if (this.bloom) {
      const bu = this.blurMat.uniforms;
      this.pass(this.brightMat, this.bloomA[0]);
      bu.tSrc.value = this.bloomA[0].texture; bu.uDir.value.set(this.halfTexel.x, 0); this.pass(this.blurMat, this.bloomA[1]);
      bu.tSrc.value = this.bloomA[1].texture; bu.uDir.value.set(0, this.halfTexel.y); this.pass(this.blurMat, this.bloomA[0]);
      bu.tSrc.value = this.bloomA[0].texture; bu.uDir.value.set(this.quarterTexel.x * 1.5, 0); this.pass(this.blurMat, this.bloomB[1]);
      bu.tSrc.value = this.bloomB[1].texture; bu.uDir.value.set(0, this.quarterTexel.y * 1.5); this.pass(this.blurMat, this.bloomB[0]);
      this.compMat.uniforms.uBloom.value = this.bloomAmount ?? 0.35;
    } else this.compMat.uniforms.uBloom.value = 0;

    // view model on top (after the passes that read the scene depth)
    if (viewScene) {
      r.setRenderTarget(this.sceneRT);
      r.autoClear = false;
      r.clearDepth();
      r.render(viewScene, viewCam);
      r.autoClear = true;
    } else { r.setRenderTarget(this.sceneRT); r.clearDepth(); }
    this.compMat.uniforms.tColor.value = this.tilt ? this.tiltRT.texture : this.sceneRT.texture;
    this.compMat.uniforms.uSat.value = this.tilt ? 1.34 : 1.14;
    if (this.tilt) this.pass(this.tiltMat, this.tiltRT);
    this.pass(this.compMat, null);
  }
}
