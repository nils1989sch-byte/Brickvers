// Low-resolution render pipeline: scene -> god rays -> first-person view model -> grade.
import * as THREE from 'three';

const FS_VERT = /* glsl */`
  varying vec2 vUv;
  void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;

function fsTriangle() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
}

export class Pipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.sceneRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, magFilter: THREE.NearestFilter, minFilter: THREE.NearestFilter });
    this.sceneRT.depthTexture = new THREE.DepthTexture(4, 4, THREE.FloatType);
    this.raysRT = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, depthBuffer: false });
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const tri = fsTriangle();

    this.raysMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.sceneRT.texture }, tDepth: { value: this.sceneRT.depthTexture },
        uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uVisible: { value: 1 },
      },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tColor, tDepth; uniform vec2 uSun; uniform float uAspect, uVisible;
        varying vec2 vUv;
        float mask(vec2 uv){
          if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) return 0.0;
          float d = texture2D(tDepth, uv).r;
          float sky = step(0.9999995, d);
          vec3 c = texture2D(tColor, uv).rgb;
          float lum = dot(c, vec3(0.3, 0.5, 0.2));
          vec2 dd = (uv - uSun) * vec2(uAspect, 1.0);
          float glow = exp(-dot(dd, dd) * 3.2);
          return sky * smoothstep(0.7, 1.4, lum) * (0.12 + glow);
        }
        void main(){
          const int SAMPLES = 40;
          vec2 delta = (vUv - uSun) * (0.92 / float(SAMPLES));
          vec2 uv = vUv;
          float illum = 1.0, acc = 0.0;
          for (int i = 0; i < SAMPLES; i++) {
            acc += mask(uv) * illum;
            illum *= 0.962;
            uv -= delta;
          }
          acc /= float(SAMPLES);
          gl_FragColor = vec4(vec3(acc * uVisible), 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.raysQuad = new THREE.Mesh(tri, this.raysMat); this.raysQuad.frustumCulled = false;
    this.raysScene = new THREE.Scene(); this.raysScene.add(this.raysQuad);

    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: this.sceneRT.texture }, tRays: { value: this.raysRT.texture },
        uRayColor: { value: new THREE.Color(1.0, 0.86, 0.6) }, uRayStrength: { value: 0.8 },
        uExposure: { value: 1.0 }, uRes: { value: new THREE.Vector2(1, 1) }, uHurt: { value: 0 }, uTime: { value: 0 },
      },
      vertexShader: FS_VERT,
      fragmentShader: /* glsl */`
        uniform sampler2D tColor, tRays; uniform vec3 uRayColor; uniform float uRayStrength, uExposure, uHurt, uTime; uniform vec2 uRes;
        varying vec2 vUv;
        vec3 aces(vec3 x){ const float a=2.51,b=0.03,c=2.43,d=0.59,e=0.14; return clamp((x*(a*x+b))/(x*(c*x+d)+e),0.0,1.0); }
        vec3 toSRGB(vec3 c){ return mix(c*12.92, 1.055*pow(c, vec3(1.0/2.4)) - 0.055, step(0.0031308, c)); }
        void main(){
          vec3 c = texture2D(tColor, vUv).rgb;
          vec3 rays = texture2D(tRays, vUv).rgb;
          c += rays * uRayColor * uRayStrength;
          c *= uExposure;
          // gentle warm grade + saturation
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, 1.12);
          c *= vec3(1.03, 1.0, 0.95);
          c = aces(c);
          // vignette
          vec2 q = vUv - 0.5;
          c *= 1.0 - dot(q, q) * 0.55;
          c = mix(c, vec3(0.6, 0.05, 0.03), uHurt * smoothstep(0.15, 0.75, length(q)) * 0.8);
          c = toSRGB(c);
          // ordered dither to keep gradients pixel-art friendly
          vec2 px = floor(vUv * uRes);
          float bayer = fract(dot(px, vec2(0.5, 0.25)) + 0.25 * mod(px.y, 2.0));
          c += (bayer - 0.5) / 255.0 * 2.0;
          gl_FragColor = vec4(c, 1.0);
        }`,
      depthTest: false, depthWrite: false,
    });
    this.compQuad = new THREE.Mesh(tri, this.compMat); this.compQuad.frustumCulled = false;
    this.compScene = new THREE.Scene(); this.compScene.add(this.compQuad);
    this.godRays = true;
  }

  setSize(w, h) {
    this.sceneRT.setSize(w, h);
    this.raysRT.setSize(Math.max(2, Math.floor(w / 2)), Math.max(2, Math.floor(h / 2)));
    this.compMat.uniforms.uRes.value.set(w, h);
    this.raysMat.uniforms.uAspect.value = w / h;
  }

  render(scene, camera, viewScene, viewCam, sunDir) {
    const r = this.renderer;
    r.setRenderTarget(this.sceneRT);
    r.clear();
    r.render(scene, camera);

    // sun position on screen
    const sp = new THREE.Vector3().copy(sunDir).multiplyScalar(1000).add(camera.position).project(camera);
    const fwd = new THREE.Vector3(); camera.getWorldDirection(fwd);
    const facing = fwd.dot(sunDir);
    this.raysMat.uniforms.uSun.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5);
    this.raysMat.uniforms.uVisible.value = this.godRays ? THREE.MathUtils.smoothstep(facing, 0.0, 0.5) : 0;

    r.setRenderTarget(this.raysRT);
    if (this.godRays && facing > 0) r.render(this.raysScene, this.cam); else r.clear();

    // view model on top (depth cleared after rays have used the scene depth)
    if (viewScene) {
      r.setRenderTarget(this.sceneRT);
      r.autoClear = false;
      r.clearDepth();
      r.render(viewScene, viewCam);
      r.autoClear = true;
    }
    r.setRenderTarget(null);
    r.render(this.compScene, this.cam);
  }
}
