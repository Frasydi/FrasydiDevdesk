/* Gaya visual HD (bagian shading): serat kain & variasi kilap halus, langit HDR, bayangan lembut, pantulan
   planar lantai, kunang-kunang, subsurface scattering kulit. Bentuk HD ada di hdgeo.js & hdmodels.js,
   post-processing (cahaya volumetrik, motion blur, color grade) di postfx.js.
   Mode Kartun = semua ini mati dan shader asli three.js dipakai lagi. */
(() => {
  /* ---------- GLSL ---------- */
  const NOISE = `
float hdHash(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float hdNoise(vec3 x){
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hdHash(i), hdHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hdHash(i + vec3(0.0, 1.0, 0.0)), hdHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hdHash(i + vec3(0.0, 0.0, 1.0)), hdHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hdHash(i + vec3(0.0, 1.0, 1.0)), hdHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float hdFbm(vec3 p){
  float a = 0.5, s = 0.0, n = 0.0;
  for (int i = 0; i < HD_OCT; i++) { s += a * hdNoise(p); n += a; p = p * 2.03 + 11.7; a *= 0.5; }
  return s / n;
}`;

  const VERT_PARS = `
varying vec3 vHdP;
#ifdef HD_FLOOR
varying vec4 vHdR;
uniform mat4 hdTM;
#endif`;
  // koordinat noise memakai ruang objek (diskalakan ke ukuran dunia): noise ikut bergerak bersama bendanya
  const VERT_CODE = `
vHdP = transformed * length(modelMatrix[0].xyz);
#ifdef HD_FLOOR
vHdR = hdTM * modelMatrix * vec4(transformed, 1.0);
#endif`;

  const FRAG_PARS = `
varying vec3 vHdP;
#ifdef HD_FLOOR
varying vec4 vHdR;
uniform sampler2D hdRefl;
uniform float hdReflAmt;
#endif
${NOISE}`;

  // noise hanya dipakai untuk bentuk permukaan (serat kain) dan sedikit variasi kilap; warna tidak pernah digelap-terangkan
  // supaya benda tetap bersih. Serat hanya muncul pada permukaan kasar (kain); yang lebih halus dari satu piksel diredam.
  const COLOR_CODE = `
float hdN1 = 0.5, hdN2 = 0.5, hdH = 0.0, hdL1 = 0.0, hdL2 = 0.0;
{
  float hdFw = length(fwidth(vHdP));
  hdL1 = 1.0 - smoothstep(0.3, 0.9, hdFw * 60.0);
  hdL2 = 1.0 - smoothstep(0.3, 0.9, hdFw * 9.0);
  hdN2 = hdFbm(vHdP * 9.0);
  hdN1 = hdFbm(vHdP * 60.0);
  hdH = (hdN1 - 0.5) * 0.0012 * hdL1 * smoothstep(0.75, 0.95, roughness);
}`;

  // bump mapping permukaan bangunan (material.userData.hdBump): nat ubin, relief dari tekstur, atau butiran plester.
  // Hanya normal yang berubah, warna tetap
  const BUMP_CODE = `
#if defined(HD_TILE) && defined(USE_MAP)
{
  vec2 hdG = abs(fract(vMapUv * 2.0) - 0.5) * 2.0, hdGw = fwidth(vMapUv * 2.0) * 2.0;
  vec2 hdGr = vec2(smoothstep(0.965 - hdGw.x, 1.0, hdG.x), smoothstep(0.965 - hdGw.y, 1.0, hdG.y));
  hdH -= max(hdGr.x, hdGr.y) * 0.004 * (1.0 - smoothstep(0.03, 0.12, max(hdGw.x, hdGw.y)));
}
#endif
#if defined(HD_RELIEF) && defined(USE_MAP)
hdH += dot(texture2D(map, vMapUv).rgb, vec3(0.333)) * 0.012 * hdL2;
#endif
#ifdef HD_PLASTER
hdH += (hdFbm(vHdP * 26.0) - 0.5) * 0.004 * (1.0 - smoothstep(0.3, 0.9, length(fwidth(vHdP)) * 26.0));
#endif`;

  // variasi kilap: halus untuk benda licin, sedikit lebih luas untuk lantai & dinding
  const ROUGH_CODE = `
roughnessFactor = clamp(roughnessFactor + (hdN2 - 0.5) * 0.08 * hdL2 * smoothstep(0.1, 0.35, roughnessFactor), 0.04, 1.0);
#if defined(HD_TILE) || defined(HD_RELIEF) || defined(HD_PLASTER)
roughnessFactor = clamp(roughnessFactor + (hdFbm(vHdP * 1.4) - 0.5) * 0.14, 0.04, 1.0);
#endif`;
  const BUMPS = { tile: 't', relief: 'r', plaster: 'p' };

  // bump tanpa UV (Mikkelsen): tinggi permukaan dari noise diubah menjadi normal lewat turunan layar
  const NORMAL_CODE = `
{
  vec3 hdSx = dFdx(-vViewPosition), hdSy = dFdy(-vViewPosition);
  vec3 hdR1 = cross(hdSy, normal), hdR2 = cross(normal, hdSx);
  float hdDet = dot(hdSx, hdR1);
  if (abs(hdDet) > 1e-12) normal = normalize(abs(hdDet) * normal - sign(hdDet) * (dFdx(hdH) * hdR1 + dFdy(hdH) * hdR2));
}`;

  // ambient occlusion sungguhan (sudut & celah) dikerjakan post-processing; di sini hanya subsurface scattering
  const AO_CODE = `
#ifdef HD_SSS
reflectedLight.directDiffuse += hdSss * diffuseColor.rgb * vec3(1.0, 0.36, 0.26) * RECIPROCAL_PI * 0.9;
reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1.0, 0.42, 0.3) * pow(1.0 - saturate(dot(normal, geometryViewDir)), 3.0) * 0.1;
#endif`;

  const FLOOR_CODE = `
#ifdef HD_FLOOR
if (hdReflAmt > 0.0 && vHdR.w > 0.0) {
  vec4 hdRq = vHdR;
  hdRq.xy += (vec2(hdN1, hdN2) - 0.5) * 0.006 * hdRq.w * hdL2;
  vec3 hdRc = texture2DProj(hdRefl, hdRq, roughnessFactor * 5.0).rgb;
  float hdFr = 0.08 + 0.92 * pow(1.0 - saturate(dot(normal, geometryViewDir)), 4.0);
  float hdK = clamp(hdReflAmt * (0.22 + hdFr * 1.4) * (1.1 - roughnessFactor), 0.0, 0.8);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hdRc, hdK);
}
#endif`;

  const RE_DIRECT = 'RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );';
  // cahaya menembus kulit: diffuse "terbungkus" melewati terminator + sinar yang tembus dari belakang; memakai bayangan tiap lampu
  const SSS_TERM = `
#ifdef HD_SSS
if (directLight.visible) {
  float hdNdl = dot(geometryNormal, directLight.direction);
  float hdWrap = max(0.0, (hdNdl + 0.5) / 1.5);
  float hdBack = pow(clamp(dot(geometryViewDir, -(directLight.direction + geometryNormal * 0.4)), 0.0, 1.0), 3.0);
  hdSss += directLight.color * (max(hdWrap * hdWrap - max(hdNdl, 0.0), 0.0) + hdBack * 0.35);
}
#endif`;

  /* ---------- langit HDR prosedural ---------- */
  const mixv = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const toLinear = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map((v) => Math.pow(v, 2.2));
  const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
  function vnoise(x, y) {
    const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const a = hash2(ix, iy), b = hash2(ix + 1, iy), c = hash2(ix, iy + 1), d = hash2(ix + 1, iy + 1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm2(x, y) { let s = 0, a = 0.5, n = 0; for (let i = 0; i < 4; i++) { s += a * vnoise(x, y); n += a; x = x * 2.03 + 5.2; y = y * 2.03 + 1.3; a *= 0.5; } return s / n; }

  // o: { top, horizon (hex), night 0..1, cloud 0..1, sun [x,y,z] satuan }; hasil: warna linear (boleh > 1 = HDR)
  function skyColor(dir, o) {
    const e = dir[1], day = 1 - o.night, moon = o.night > 0.5;
    const hor = toLinear(o.horizon), top = toLinear(o.top);
    const bright = 0.32 + 1.0 * day;
    let c = e > 0 ? mixv(hor, top, Math.pow(e, 0.45)) : hor.map((v) => v * 0.55);
    c = c.map((v) => v * bright);
    const sc = dir[0] * o.sun[0] + dir[1] * o.sun[1] + dir[2] * o.sun[2], sp = Math.max(sc, 0);
    const warm = moon ? [0.55, 0.66, 0.95] : mixv([1, 0.62, 0.32], [1, 0.9, 0.72], smooth(0, 0.5, o.sun[1]));
    const glow = Math.pow(sp, 22) * 0.5 + Math.pow(sp, 300) * 5 + smooth(0.99935, 0.99975, sc) * (moon ? 6 : 40);
    const cover = 0.16 + 0.78 * o.cloud;
    if (e > -0.02) {
      const k = 1.7 / (Math.max(e, 0) + 0.2), dens = smooth(1 - cover, 1 - cover + 0.26, fbm2(dir[0] * k + 7.3, dir[2] * k + 2.1)) * smooth(0, 0.14, e);
      if (dens > 0) {
        const lit = mixv(c.map((v) => v * 0.55), [1, 1, 1].map((v, i) => v * (0.25 + 0.95 * day) + warm[i] * sp * sp * 0.9 * day), 0.55 + 0.45 * dens);
        c = mixv(c, lit, dens * 0.88);
      }
    }
    return [c[0] + warm[0] * glow, c[1] + warm[1] * glow, c[2] + warm[2] * glow];
  }

  function skyPixels(w, h, o, out = new Uint16Array(w * h * 4), half = (v) => v) {
    // arah tiap piksel mengikuti pemetaan UV SphereGeometry (kubah langit & PMREM memakai bola yang sama)
    const dir = [0, 0, 0];
    for (let j = 0; j < h; j++) {
      const th = (1 - (j + 0.5) / h) * Math.PI, st = Math.sin(th), ct = Math.cos(th);
      for (let i = 0; i < w; i++) {
        const ph = ((i + 0.5) / w) * Math.PI * 2;
        dir[0] = -Math.cos(ph) * st; dir[1] = ct; dir[2] = Math.sin(ph) * st;
        const c = skyColor(dir, o), k = (j * w + i) * 4;
        out[k] = half(c[0]); out[k + 1] = half(c[1]); out[k + 2] = half(c[2]); out[k + 3] = half(1);
      }
    }
    return out;
  }

  /* ---------- pantulan planar (lantai di y = 0) ---------- */
  // kamera virtual dicerminkan terhadap bidang y = 0; tm memetakan titik dunia ke koordinat tekstur pantulan. false bila kamera di bawah lantai
  function reflection(T, camera, virt, tm) {
    const cp = new T.Vector3().setFromMatrixPosition(camera.matrixWorld);
    if (cp.y <= 0.02) return false;
    const rot = new T.Matrix4().extractRotation(camera.matrixWorld), n = new T.Vector3(0, 1, 0), o = new T.Vector3();
    const pos = new T.Vector3().subVectors(o, cp).reflect(n).negate().add(o);
    const look = new T.Vector3(0, 0, -1).applyMatrix4(rot).add(cp);
    const target = new T.Vector3().subVectors(o, look).reflect(n).negate().add(o);
    virt.position.copy(pos); virt.up.set(0, 1, 0).applyMatrix4(rot).reflect(n); virt.lookAt(target);
    virt.near = camera.near; virt.far = camera.far;
    virt.updateMatrixWorld(); virt.projectionMatrix.copy(camera.projectionMatrix); virt.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    virt.matrixWorldInverse.copy(virt.matrixWorld).invert();
    tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(virt.projectionMatrix).multiply(virt.matrixWorldInverse);
    return true;
  }

  /* ---------- partikel: debu di ruangan, serbuk sari/kunang-kunang di luar ---------- */
  const PART_V = `
attribute vec4 aSeed; uniform float uTime, uScale, uSize; uniform vec3 uCam, uBox; varying float vA;
void main(){
  vec3 p = aSeed.xyz * uBox;
  p += vec3(sin(uTime * 0.17 * (0.5 + aSeed.w) + aSeed.x * 40.0), sin(uTime * 0.11 * (0.5 + aSeed.z) + aSeed.y * 25.0) * 0.5 - uTime * 0.012, cos(uTime * 0.13 * (0.5 + aSeed.y) + aSeed.z * 30.0)) * 0.6;
  p = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
  vec4 mv = viewMatrix * vec4(uCam + p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uSize * uScale / max(-mv.z, 0.1), 1.5, 14.0);
  vA = (0.55 + 0.45 * sin(uTime * (0.6 + aSeed.w) + aSeed.z * 40.0)) * (1.0 - smoothstep(uBox.x * 0.3, uBox.x * 0.5, length(p.xz)));
}`;
  const PART_F = `
uniform vec3 uColor; uniform float uAlpha; varying float vA;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0, a = (1.0 - smoothstep(0.0, 1.0, d)); a *= a;
  gl_FragColor = vec4(uColor, a * vA * uAlpha);
#include <colorspace_fragment>
}`;

  function particles(T, count = 420) {
    const geo = new T.BufferGeometry(), seed = new Float32Array(count * 4);
    let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < seed.length; i++) seed[i] = r();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('aSeed', new T.BufferAttribute(seed, 4));
    const u = { uTime: { value: 0 }, uScale: { value: 600 }, uSize: { value: 0.012 }, uCam: { value: new T.Vector3() }, uBox: { value: new T.Vector3(12, 5, 12) }, uColor: { value: new T.Color(1, 0.9, 0.75) }, uAlpha: { value: 0.5 } };
    const m = new T.ShaderMaterial({ uniforms: u, vertexShader: PART_V, fragmentShader: PART_F, transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, toneMapped: false });
    const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = 5; pts.visible = false;
    return pts;
  }

  /* ---------- pengendali ---------- */
  const OFF = { mat: 0, sky: false, soft: false, reflect: 0, particles: false, sss: false };
  const state = { on: false, ...OFF };

  function create(T, o) {
    const { renderer, scene, camera, sun, skyDome } = o;
    const U = { amt: { value: 1 }, reflMap: { value: null }, reflAmt: { value: 0 }, reflTM: { value: new T.Matrix4() } };
    const P = T.MeshStandardMaterial.prototype;
    const orig = { compile: P.onBeforeCompile, key: P.customProgramCacheKey }, libBegin = T.ShaderChunk.lights_fragment_begin;
    const sssBegin = 'vec3 hdSss = vec3(0.0);\n' + libBegin.split(RE_DIRECT).join(RE_DIRECT + SSS_TERM);
    const flagsOf = (m) => ({
      skip: !!m.userData.hdSkip || (m.transparent && m.opacity < 0.95),
      sss: state.sss && !!m.userData.sss,
      floor: state.reflect > 0 && !!m.userData.hdFloor,
      oct: state.mat >= 2 ? 3 : 2,
      bump: state.mat > 0 && BUMPS[m.userData.hdBump] ? m.userData.hdBump : null,
    });
    // material yang punya onBeforeCompile sendiri dibiarkan apa adanya
    const own = (m) => Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
    const keyOf = (m) => { if (own(m)) return orig.key.call(m); const f = flagsOf(m); return f.skip ? 'hdx' : 'hd' + f.oct + (f.sss ? 's' : '') + (f.floor ? 'f' : '') + (f.bump ? BUMPS[f.bump] : ''); };
    function hook(shader) {
      const f = flagsOf(this);
      if (f.skip) return;
      const head = '#define HD_OCT ' + f.oct + '\n' + (f.sss ? '#define HD_SSS\n' : '') + (f.floor ? '#define HD_FLOOR\n' : '') + (f.bump ? '#define HD_' + f.bump.toUpperCase() + '\n' : '');
      shader.uniforms.hdTM = U.reflTM; shader.uniforms.hdRefl = U.reflMap; shader.uniforms.hdReflAmt = U.reflAmt;
      shader.vertexShader = head + shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + VERT_PARS)
        .replace('#include <project_vertex>', '#include <project_vertex>\n' + VERT_CODE);
      let fs = head + shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_PARS)
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR_CODE + BUMP_CODE)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + ROUGH_CODE)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + NORMAL_CODE)
        .replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + AO_CODE)
        .replace('#include <tonemapping_fragment>', '#include <tonemapping_fragment>\n' + FLOOR_CODE);
      if (f.sss) fs = fs.replace('#include <lights_fragment_begin>', sssBegin);
      else fs = fs.replace('#include <lights_fragment_begin>', 'vec3 hdSss = vec3(0.0);\n#include <lights_fragment_begin>');
      shader.fragmentShader = fs;
    }
    const materials = () => { const set = new Set(); scene.traverse((ob) => { const m = ob.material; if (m) (Array.isArray(m) ? m : [m]).forEach((x) => { if (x.isMeshStandardMaterial) set.add(x); }); }); return set; };
    const refresh = () => materials().forEach((m) => { m.needsUpdate = true; });
    let installed = false;
    function install(on) {
      if (on === installed) return;
      installed = on;
      P.onBeforeCompile = on ? hook : orig.compile;
      P.customProgramCacheKey = on ? function () { return keyOf(this); } : orig.key;
      refresh();
    }

    /* langit HDR: tekstur setengah-presisi → kubah langit + lingkungan PMREM untuk pantulan di luar rumah */
    const SW = 256, SH = 128;
    let skyTex = null, skyEnvRT = null, skyEnvScene = null, pm = null, skyKey = '', skyAt = -1e9, domeMap = null, skyReady = false;
    const half = T.DataUtils.toHalfFloat;
    function buildSky(info) {
      if (!skyTex) {
        skyTex = new T.DataTexture(new Uint16Array(SW * SH * 4), SW, SH, T.RGBAFormat, T.HalfFloatType);
        skyTex.magFilter = skyTex.minFilter = T.LinearFilter; skyTex.wrapS = T.RepeatWrapping; skyTex.generateMipmaps = false;
        skyEnvScene = new T.Scene();
        skyEnvScene.add(new T.Mesh(new T.SphereGeometry(20, 32, 16), new T.MeshBasicMaterial({ map: skyTex, side: T.BackSide, toneMapped: false })));
        pm = new T.PMREMGenerator(renderer);
      }
      skyPixels(SW, SH, info, skyTex.image.data, half); skyTex.needsUpdate = true;
      const next = pm.fromScene(skyEnvScene, 0.02);
      if (skyEnvRT) skyEnvRT.dispose();
      skyEnvRT = next; skyReady = true;
    }
    function useDomeMap(on) {
      if (!skyDome) return;
      const mat = skyDome.material;
      if (on && skyTex) { if (mat.map !== skyTex) { domeMap = domeMap || mat.map; mat.map = skyTex; mat.needsUpdate = true; } }
      else if (domeMap && mat.map !== domeMap) { mat.map = domeMap; mat.needsUpdate = true; }
    }

    /* bayangan lembut: PCF dengan radius lebih lebar (VSM membuat bercak pada benda tipis) */
    const shadowWas = { bias: sun.shadow.bias, normalBias: sun.shadow.normalBias, radius: sun.shadow.radius, blur: sun.shadow.blurSamples };
    let softOn = null;
    function setSoft(on) {
      if (on === softOn) return;
      softOn = on;
      renderer.shadowMap.type = on ? T.PCFShadowMap : T.PCFSoftShadowMap;
      Object.assign(sun.shadow, on ? { normalBias: 0.03, radius: 3 } : shadowWas);
      if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      refresh(); renderer.shadowMap.needsUpdate = true;
    }

    /* pantulan planar lantai */
    const floors = new Set(), virt = new T.PerspectiveCamera(), frus = new T.Frustum(), vp = new T.Matrix4(), box = new T.Box3(), size = new T.Vector2();
    const plane = new T.Plane(new T.Vector3(0, 1, 0), 0);
    let reflRT = null, rw = 0, rh = 0, reflOK = () => true;
    const scaleOf = () => (state.reflect > 1 ? 0.75 : 0.5);
    function reflTarget() {
      renderer.getDrawingBufferSize(size);
      const w = Math.max(64, Math.round(size.x * scaleOf())), h = Math.max(64, Math.round(size.y * scaleOf()));
      if (reflRT && rw === w && rh === h) return reflRT;
      if (reflRT) reflRT.dispose();
      reflRT = new T.WebGLRenderTarget(w, h, { type: T.HalfFloatType, depthBuffer: true, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
      reflRT.isXRRenderTarget = true; // tone mapping dikerjakan material, sama seperti target post-processing
      reflRT.texture.colorSpace = T.LinearSRGBColorSpace;
      rw = w; rh = h; U.reflMap.value = reflRT.texture;
      return reflRT;
    }
    function floorVisible(cam) {
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); frus.setFromProjectionMatrix(vp);
      for (const m of floors) if (m.visible && m.parent && frus.intersectsBox(box.setFromObject(m))) return true;
      return false;
    }
    let inReflect = false;
    const baseRender = renderer.render;
    renderer.render = function (s, cam) {
      if (s !== scene || !state.on || inReflect) return baseRender.call(this, s, cam);
      let amt = 0;
      if (cam === camera && state.reflect > 0 && floors.size && reflOK()) {
        cam.updateMatrixWorld();
        cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        if (floorVisible(cam) && reflection(T, cam, virt, U.reflTM.value)) {
          const rt = reflTarget(), cur = renderer.getRenderTarget(), planes = renderer.clippingPlanes, ac = renderer.autoClear, hidden = [];
          floors.forEach((m) => { hidden.push(m.visible); m.visible = false; });
          inReflect = true; renderer.clippingPlanes = [plane]; renderer.autoClear = true;
          renderer.setRenderTarget(rt); baseRender.call(renderer, s, virt);
          inReflect = false; renderer.clippingPlanes = planes; renderer.autoClear = ac;
          let i = 0; floors.forEach((m) => { m.visible = hidden[i++]; });
          renderer.setRenderTarget(cur);
          amt = state.reflect > 1 ? 1 : 0.6;
        }
      }
      U.reflAmt.value = amt;
      return baseRender.call(this, s, cam);
    };

    /* partikel: kunang-kunang */
    const dots = particles(T, 160); scene.add(dots);
    const dotU = dots.material.uniforms;
    dotU.uBox.value.set(24, 6, 24); dotU.uColor.value.set(0.75, 1, 0.45); dotU.uSize.value = 0.03; dotU.uAlpha.value = 0.9;
    let time = 0;

    function configure(cfg, on) {
      const next = on ? { on: true, mat: cfg.hdMat | 0, sky: !!cfg.hdSky, soft: !!cfg.hdSoft, reflect: cfg.hdReflect | 0, particles: !!cfg.hdParticles, sss: !!cfg.hdSss } : { on: false, ...OFF };
      const changed = ['on', 'mat', 'sss', 'reflect'].some((k) => state[k] !== next[k]);
      Object.assign(state, next);
      if (state.on !== installed) install(state.on); else if (changed && installed) refresh();
      setSoft(state.on && state.soft);
      if (!state.on || !state.reflect) { U.reflAmt.value = 0; if (!state.reflect && reflRT) { reflRT.dispose(); reflRT = null; U.reflMap.value = null; } }
      if (!(state.on && state.sky)) { skyKey = ''; useDomeMap(false); }
      if (!(state.on && state.particles)) dots.visible = false;
      try { renderer.compile(scene, camera); } catch (e) { /* dikompilasi saat dipakai */ }
    }

    // dipanggil tiap frame. ctx: { sky: { top, horizon, night, cloud, sun:[x,y,z] } | null, outdoors }
    function update(dt, now, ctx) {
      if (!state.on) return;
      time += dt;
      if (state.sky && ctx.sky) {
        const s = ctx.sky, key = [s.top, s.horizon, Math.round(s.night * 20), Math.round(s.cloud * 10), s.sun.map((v) => Math.round(v * 40)).join('.')].join();
        if (key !== skyKey && now - skyAt > 1500) { skyKey = key; skyAt = now; buildSky(s); }
        useDomeMap(skyReady);
      }
      // hanya kunang-kunang malam di luar rumah; bintik melayang di siang hari / di dalam ruangan terlihat seperti debu
      dots.visible = state.particles && !!ctx.outdoors && !!ctx.sky && ctx.sky.night > 0.5;
      if (dots.visible) {
        dotU.uTime.value = time; dotU.uCam.value.copy(camera.position);
        renderer.getDrawingBufferSize(size);
        dotU.uScale.value = size.y / (2 * Math.tan(T.MathUtils.degToRad(camera.fov) / 2));
      }
    }

    // shader gagal dikompilasi: kembali ke material asli agar ruangan tidak hitam
    function fail() { Object.assign(state, { on: false, ...OFF }); install(false); setSoft(false); useDomeMap(false); dots.visible = false; U.reflAmt.value = 0; }

    return {
      configure, update, fail,
      get active() { return state.on; },
      // lingkungan langit HDR untuk pantulan di luar rumah (null bila tidak aktif)
      get skyEnv() { return state.on && state.sky && skyEnvRT ? skyEnvRT.texture : null; },
      floor(mesh) { mesh.material.userData.hdFloor = true; floors.add(mesh); },
      unfloor(mesh) { floors.delete(mesh); },
      reflectWhen(fn) { reflOK = fn; },
    };
  }

  const api = { create, skyColor, skyPixels, reflection, particles, NOISE, PARTS: { VERT_PARS, VERT_CODE, FRAG_PARS, COLOR_CODE, BUMP_CODE, ROUGH_CODE, NORMAL_CODE, AO_CODE, FLOOR_CODE, SSS_TERM, RE_DIRECT, PART_V, PART_F } };
  if (typeof window !== 'undefined') window.DDHd = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
