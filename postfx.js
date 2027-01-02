/* Post-processing ala konsol: ambient occlusion, bloom, warna sinematik, vignette, penajaman, FXAA.
   Adegan dirender ke target ber-tone-mapping (isXRRenderTarget) sehingga material toneMapped:false
   (layar, papan, neon) tampil sama persis seperti tanpa efek. */
(() => {
  const VERT = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';

  const AO = `
uniform sampler2D tDepth; uniform vec2 texel; uniform vec2 proj; uniform vec2 clip; uniform float radius;
varying vec2 vUv;
vec3 viewPos(vec2 uv){
  float d = texture2D(tDepth, uv).x;
  float z = clip.x * clip.y / ((clip.y - clip.x) * d - clip.y);
  return vec3((uv * 2.0 - 1.0) / proj * -z, z);
}
void main(){
  if (texture2D(tDepth, vUv).x >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 0.0, 1.0); return; }
  vec3 P = viewPos(vUv);
  vec3 r = viewPos(vUv + vec2(texel.x, 0.0)) - P, l = P - viewPos(vUv - vec2(texel.x, 0.0));
  vec3 u = viewPos(vUv + vec2(0.0, texel.y)) - P, b = P - viewPos(vUv - vec2(0.0, texel.y));
  vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(b.z) ? u : b));
  float ru = min(radius * proj.y * 0.5 / -P.z, 0.12);
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float sum = 0.0;
  for (int i = 0; i < SAMPLES; i++) {
    float a = float(i) * 2.399963 + spin, k = sqrt((float(i) + 0.5) / float(SAMPLES)) * ru;
    vec3 v = viewPos(vUv + vec2(cos(a) * proj.x / proj.y, sin(a)) * k) - P;
    float d2 = dot(v, v);
    sum += max(0.0, dot(v, N) - 0.015 - 0.002 * -P.z) / (d2 + 0.03) * max(0.0, 1.0 - d2 / (radius * radius));
  }
  float ao = clamp(1.0 - sum * 1.25 / float(SAMPLES), 0.0, 1.0);
  ao = mix(ao, 1.0, smoothstep(18.0, 45.0, -P.z));
  gl_FragColor = vec4(ao, -P.z, 0.0, 1.0);
}`;

  const BLUR = `
uniform sampler2D tMap; uniform vec2 dir; varying vec2 vUv;
void main(){
  vec2 c = texture2D(tMap, vUv).rg;
  float sum = c.r, w = 1.0;
  for (int i = -4; i <= 4; i++) {
    if (i == 0) continue;
    vec2 s = texture2D(tMap, vUv + dir * float(i)).rg;
    float k = exp(-float(i * i) * 0.12) * exp(-abs(s.g - c.g) * 14.0 / max(c.g, 1.0));
    sum += s.r * k; w += k;
  }
  gl_FragColor = vec4(sum / w, c.g, 0.0, 1.0);
}`;

  // tBright = 1: ambil hanya bagian terang (lintasan pertama), selain itu kotak 4-tap biasa
  const DOWN = `
uniform sampler2D tMap; uniform vec2 texel; uniform float bright; varying vec2 vUv;
void main(){
  vec3 c = (texture2D(tMap, vUv + texel * vec2(-1.0, -1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0, -1.0)).rgb
          + texture2D(tMap, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0, 1.0)).rgb) * 0.25;
  if (bright > 0.5) {
    float m = max(c.r, max(c.g, c.b));
    c *= smoothstep(0.68, 1.0, m);
  }
  gl_FragColor = vec4(c, 1.0);
}`;

  const UP = `
uniform sampler2D tMap; uniform vec2 texel; varying vec2 vUv;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += (texture2D(tMap, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(texel.x, 0.0)).rgb
      + texture2D(tMap, vUv + vec2(0.0, texel.y)).rgb + texture2D(tMap, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
  c += texture2D(tMap, vUv + texel).rgb + texture2D(tMap, vUv - texel).rgb
     + texture2D(tMap, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tMap, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`;

  // cahaya volumetrik: berkas sinar radial menuju sumber cahaya (sumber = langit & bagian yang sangat terang)
  const RAYS = `
uniform sampler2D tScene; uniform sampler2D tDepth; uniform vec2 light; varying vec2 vUv;
float src(vec2 uv){
  float lum = dot(texture2D(tScene, uv).rgb, vec3(0.2126, 0.7152, 0.0722));
  return texture2D(tDepth, uv).x >= 0.99999 ? clamp(lum * 1.2, 0.0, 1.5) : smoothstep(0.85, 1.7, lum) * 0.5;
}
void main(){
  vec2 delta = (light - vUv) * (0.95 / float(STEPS));
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  vec2 uv = vUv + delta * jitter;
  float decay = 1.0, acc = 0.0, norm = 0.0;
  for (int i = 0; i < STEPS; i++) { acc += src(uv) * decay; norm += decay; decay *= 0.965; uv += delta; }
  float f = 1.0 - smoothstep(0.0, 1.35, length(vUv - light));
  gl_FragColor = vec4(vec3(acc / norm * f), 1.0);
}`;

  // motion blur kamera: posisi dunia dari depth diproyeksikan ke matriks frame sebelumnya
  const MBLUR = `
uniform sampler2D tMap; uniform sampler2D tDepth; uniform mat4 reproj; uniform float strength; varying vec2 vUv;
void main(){
  float d = texture2D(tDepth, vUv).x;
  vec4 prev = reproj * vec4(vUv * 2.0 - 1.0, d * 2.0 - 1.0, 1.0);
  vec2 v = ((vUv * 2.0 - 1.0) - prev.xy / prev.w) * 0.5 * strength;
  float len = length(v);
  if (len < 0.0003) { gl_FragColor = vec4(texture2D(tMap, vUv).rgb, 1.0); return; }
  if (len > MAXB) v *= MAXB / len;
  float jitter = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
  vec3 sum = vec3(0.0);
  for (int i = 0; i < BLUR_SAMPLES; i++) sum += texture2D(tMap, vUv + v * ((float(i) + jitter) / float(BLUR_SAMPLES - 1) - 0.5)).rgb;
  gl_FragColor = vec4(sum / float(BLUR_SAMPLES), 1.0);
}`;

  // jarak fokus (1x1): benda di tengah layar, berpindah halus lewat alpha blending
  const FOCUS = `
uniform sampler2D tDepth; uniform vec2 clip; uniform float ease;
float dist(vec2 uv){ return -clip.x * clip.y / ((clip.y - clip.x) * texture2D(tDepth, uv).x - clip.y); }
void main(){
  float f = min(dist(vec2(0.5)), min(min(dist(vec2(0.47, 0.5)), dist(vec2(0.53, 0.5))), min(dist(vec2(0.5, 0.46)), dist(vec2(0.5, 0.54)))));
  gl_FragColor = vec4(min(f, 100.0), 0.0, 0.0, ease);
}`;

  // depth of field tipis: hanya latar jauh di belakang benda dekat yang diburamkan. Dekat & sedang tetap tajam
  const DOF = `
uniform sampler2D tMap; uniform sampler2D tDepth; uniform sampler2D tFocus; uniform vec2 clip; uniform vec2 radius; varying vec2 vUv;
float coc(vec2 uv, float f){
  float z = -clip.x * clip.y / ((clip.y - clip.x) * texture2D(tDepth, uv).x - clip.y);
  return smoothstep(f * 1.8 + 1.5, f * 4.0 + 8.0, z) * (1.0 - smoothstep(6.0, 12.0, f));
}
void main(){
  vec3 base = texture2D(tMap, vUv).rgb;
  float f = texture2D(tFocus, vec2(0.5)).r, c = coc(vUv, f);
  if (c < 0.02) { gl_FragColor = vec4(base, 1.0); return; }
  vec3 sum = base; float w = 1.0;
  for (int i = 0; i < 24; i++) {
    float a = float(i) * 2.399963, k = sqrt((float(i) + 0.5) / 24.0) * c;
    vec2 uv = vUv + vec2(cos(a), sin(a)) * radius * k;
    float s = coc(uv, f); // sampel tajam (benda depan) tidak ikut merembes ke latar
    sum += texture2D(tMap, uv).rgb * s; w += s;
  }
  gl_FragColor = vec4(sum / w, 1.0);
}`;

  const COMPOSITE = `
uniform sampler2D tScene; uniform sampler2D tAO; uniform sampler2D tBloom; uniform sampler2D tRays; uniform sampler2D tDepth; uniform vec2 texel;
uniform float aoAmt; uniform float bloomAmt; uniform float grade; uniform float vignette; uniform float sharpen;
uniform float raysAmt; uniform vec3 raysTint; uniform float hazeAmt; uniform vec3 lightView; uniform vec2 proj; uniform vec2 clip;
uniform float chroma; uniform float grain; uniform float time;
varying vec2 vUv;
vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
void main(){
  vec3 c = texture2D(tScene, vUv).rgb;
  if (chroma > 0.0) {
    vec2 q = vUv - 0.5, o = q * dot(q, q) * chroma;
    c.r = texture2D(tScene, vUv + o).r; c.b = texture2D(tScene, vUv - o).b;
  }
  if (sharpen > 0.0) {
    vec3 n = texture2D(tScene, vUv + vec2(texel.x, 0.0)).rgb, s = texture2D(tScene, vUv - vec2(texel.x, 0.0)).rgb;
    vec3 e = texture2D(tScene, vUv + vec2(0.0, texel.y)).rgb, w = texture2D(tScene, vUv - vec2(0.0, texel.y)).rgb;
    vec3 lo = min(c, min(min(n, s), min(e, w))), hi = max(c, max(max(n, s), max(e, w)));
    c = clamp(c + (c * 4.0 - n - s - e - w) * sharpen, lo, hi);
  }
  if (aoAmt > 0.0) {
    // bagian yang memancarkan cahaya (layar, lampu) tidak digelapkan
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c *= mix(1.0, texture2D(tAO, vUv).r, aoAmt * (1.0 - smoothstep(0.5, 0.95, lum)));
  }
  if (hazeAmt > 0.0) {
    // kabut volumetrik: hamburan maju menuju cahaya (fase Mie) bertambah seiring jarak
    float d = texture2D(tDepth, vUv).x;
    float zv = d >= 0.99999 ? -90.0 : clip.x * clip.y / ((clip.y - clip.x) * d - clip.y);
    vec3 P = vec3((vUv * 2.0 - 1.0) / proj * -zv, zv);
    float dist = length(P), phase = 0.12 + pow(max(dot(P / dist, lightView), 0.0), 6.0);
    float f = (1.0 - exp(-dist * 0.04)) * hazeAmt;
    c = c * (1.0 - f * 0.25) + raysTint * phase * f * 0.6;
  }
  if (raysAmt > 0.0) c += texture2D(tRays, vUv).rgb * raysTint * raysAmt;
  if (bloomAmt > 0.0) { vec3 b = texture2D(tBloom, vUv).rgb * bloomAmt; c = 1.0 - (1.0 - clamp(c, 0.0, 1.0)) * (1.0 - clamp(b, 0.0, 1.0)); }
  c = toSRGB(clamp(c, 0.0, 1.0));
  if (grade > 0.0 && grade < 1.5) {
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(lum), c, 1.1);
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);
    // bayangan kebiruan, highlight hangat
    c *= mix(vec3(0.94, 0.99, 1.08), vec3(1.05, 1.01, 0.95), smoothstep(0.1, 0.75, lum));
  }
  if (grade > 1.5) {
    // gaya HD: kurva-S filmis, vibrance, split-toning teal/oranye, hitam sedikit terangkat
    float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, c * c * (3.0 - 2.0 * c), 0.4);
    float chromaSpan = max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b));
    c = mix(vec3(lum), c, 1.06 + 0.2 * (1.0 - clamp(chromaSpan, 0.0, 1.0)));
    c = mix(c * vec3(0.9, 1.0, 1.1), c * vec3(1.08, 1.02, 0.9), smoothstep(0.15, 0.8, lum));
    c = c * 0.97 + 0.012;
  }
  if (vignette > 0.0) { vec2 q = vUv - 0.5; c *= 1.0 - vignette * smoothstep(0.18, 0.62, dot(q, q)); }
  if (grain > 0.0) c += (fract(sin(dot(gl_FragCoord.xy + time, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * grain * (1.0 - dot(c, vec3(0.33)) * 0.6);
  c += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(c, 1.0);
}`;

  const FXAA = `
uniform sampler2D tMap; uniform vec2 texel; varying vec2 vUv;
float L(vec3 c){ return dot(c, vec3(0.299, 0.587, 0.114)); }
void main(){
  vec3 m = texture2D(tMap, vUv).rgb;
  float nw = L(texture2D(tMap, vUv + texel * vec2(-1.0, -1.0)).rgb), ne = L(texture2D(tMap, vUv + texel * vec2(1.0, -1.0)).rgb);
  float sw = L(texture2D(tMap, vUv + texel * vec2(-1.0, 1.0)).rgb), se = L(texture2D(tMap, vUv + texel * vec2(1.0, 1.0)).rgb);
  float lm = L(m), lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
  vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078125);
  d = clamp(d / (min(abs(d.x), abs(d.y)) + reduce), -8.0, 8.0) * texel;
  vec3 a = 0.5 * (texture2D(tMap, vUv + d * (1.0 / 3.0 - 0.5)).rgb + texture2D(tMap, vUv + d * (2.0 / 3.0 - 0.5)).rgb);
  vec3 b = a * 0.5 + 0.25 * (texture2D(tMap, vUv - d * 0.5).rgb + texture2D(tMap, vUv + d * 0.5).rgb);
  float lb = L(b);
  gl_FragColor = vec4(lb < lo || lb > hi ? a : b, 1.0);
}`;

  const SHADERS = { VERT, AO, BLUR, DOWN, UP, RAYS, MBLUR, FOCUS, DOF, COMPOSITE, FXAA };
  const needsPost = (cfg) => cfg.aa !== 'off' || cfg.ao > 0 || cfg.bloom > 0 || cfg.grade || cfg.vignette || cfg.sharpen || cfg.rays > 0 || cfg.blur > 0 || cfg.dof > 0;

  /* transisi dalam ↔ luar rumah: arah, warna, dan kekuatan cahaya volumetrik berpindah halus,
     tidak melompat saat kamera melewati pintu. Di dalam rumah berkas & kabutnya lebih lembut. */
  const INDOOR_AMOUNT = 0.6, BLEND_SPEED = 2; // 2 ≈ 95% dalam 1,5 detik
  function createLightBlend(T) {
    let k = null; // 0 = dalam, 1 = luar
    const dir = new T.Vector3(), color = new T.Color(), from = new T.Vector3();
    return {
      update(dt, outdoors, inDir, inColor, outDir, outColor) {
        const target = outdoors ? 1 : 0;
        k = k === null ? target : k + (target - k) * (1 - Math.exp(-dt * BLEND_SPEED));
        if (Math.abs(target - k) < 0.005) k = target;
        from.copy(inDir).normalize();
        dir.copy(outDir || inDir).normalize().lerp(from, 1 - k).normalize();
        color.copy(inColor).lerp(outColor || inColor, k);
        return { dir, color, amount: INDOOR_AMOUNT + (1 - INDOOR_AMOUNT) * k };
      },
      reset() { k = null; },
    };
  }

  function create(T, renderer) {
    const quad = new T.BufferGeometry();
    quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const screenMesh = new T.Mesh(quad); screenMesh.frustumCulled = false;
    const cam = new T.Camera(), size = new T.Vector2();
    const pass = (fragmentShader, uniforms, extra) => new T.ShaderMaterial({
      vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false,
      uniforms: Object.fromEntries(Object.entries(uniforms).map(([k, v]) => [k, { value: v }])), ...extra,
    });
    const blur = pass(BLUR, { tMap: null, dir: new T.Vector2() });
    const down = pass(DOWN, { tMap: null, texel: new T.Vector2(), bright: 0 });
    const up = pass(UP, { tMap: null, texel: new T.Vector2() }, { blending: T.AdditiveBlending, transparent: true });
    const comp = pass(COMPOSITE, {
      tScene: null, tAO: null, tBloom: null, tRays: null, tDepth: null, texel: new T.Vector2(), aoAmt: 0, bloomAmt: 0, grade: 0, vignette: 0, sharpen: 0,
      raysAmt: 0, raysTint: new T.Color(1, 0.92, 0.78), hazeAmt: 0, lightView: new T.Vector3(0, 0, -1), proj: new T.Vector2(), clip: new T.Vector2(),
      chroma: 0, grain: 0, time: 0,
    });
    const raysPass = {}, blurPass = {};
    const raysMat = (steps) => raysPass[steps] || (raysPass[steps] = pass(RAYS, { tScene: null, tDepth: null, light: new T.Vector2(0.5, 0.5) }, { defines: { STEPS: steps } }));
    const mblurMat = (n) => blurPass[n] || (blurPass[n] = pass(MBLUR, { tMap: null, tDepth: null, reproj: new T.Matrix4(), strength: 1 }, { defines: { BLUR_SAMPLES: n, MAXB: '0.045' } }));
    const lightDir = new T.Vector3(0.3, 0.8, 0.5), lightCol = new T.Color(1, 0.92, 0.78), lv = new T.Vector3(), lp = new T.Vector3();
    const vp = new T.Matrix4(), prevVP = new T.Matrix4(), inv = new T.Matrix4();
    let havePrev = false, prevAt = 0, clock = 0, lightAmt = 1;
    const fxaa = pass(FXAA, { tMap: null, texel: new T.Vector2() });
    const aoPass = {};
    const aoMat = (samples) => aoPass[samples] || (aoPass[samples] = pass(AO, { tDepth: null, texel: new T.Vector2(), proj: new T.Vector2(), clip: new T.Vector2(), radius: 0.55 }, { defines: { SAMPLES: samples } }));

    const focusMat = pass(FOCUS, { tDepth: null, clip: new T.Vector2(), ease: 1 }, { transparent: true });
    const dofMat = pass(DOF, { tMap: null, tDepth: null, tFocus: null, clip: new T.Vector2(), radius: new T.Vector2() });
    let cfg = null, sceneRT = null, ldrRT = null, aoRT = [], mips = [], rayRT = null, mbRT = null, dofRT = null, focusRT = null, key = '', broken = false;
    let dofOn = true, focused = false, focusAt = 0;
    const rt = (w, h, extra) => new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: T.HalfFloatType, depthBuffer: false, ...extra });
    function free() {
      for (const t of [sceneRT, ldrRT, rayRT, mbRT, dofRT, focusRT, ...aoRT, ...mips]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); }
      sceneRT = ldrRT = rayRT = mbRT = dofRT = focusRT = null; aoRT = []; mips = []; key = ''; havePrev = focused = false;
    }
    function ensure(fixed) {
      if (fixed) size.set(fixed[0], fixed[1]); else renderer.getDrawingBufferSize(size);
      const w = size.x, h = size.y, samples = cfg.aa === 'msaa4' ? 4 : cfg.aa === 'msaa2' ? 2 : 0;
      const needDepth = cfg.ao > 0 || cfg.rays > 0 || cfg.blur > 0 || cfg.dof > 0;
      const next = [w, h, samples, cfg.ao > 0, cfg.bloom > 0, cfg.aa === 'fxaa', needDepth, cfg.rays > 0, cfg.blur > 0, cfg.dof > 0].join();
      if (next === key) return;
      free(); key = next;
      sceneRT = rt(w, h, { depthBuffer: true, samples });
      sceneRT.isXRRenderTarget = true; // tone mapping tetap dikerjakan material, seperti saat ke layar
      sceneRT.texture.colorSpace = T.LinearSRGBColorSpace;
      if (needDepth) sceneRT.depthTexture = new T.DepthTexture(w, h, T.UnsignedIntType);
      if (cfg.ao > 0) aoRT = [rt(w >> 1, h >> 1), rt(w >> 1, h >> 1)];
      if (cfg.rays > 0) rayRT = rt(w >> 1, h >> 1);
      if (cfg.blur > 0) mbRT = rt(w, h);
      if (cfg.dof > 0) { dofRT = rt(w, h); focusRT = rt(1, 1); }
      if (cfg.bloom > 0) for (let i = 1; i <= 5; i++) mips.push(rt(w >> i, h >> i));
      if (cfg.aa === 'fxaa') ldrRT = rt(w, h, { type: T.UnsignedByteType });
    }
    function draw(material, target) {
      screenMesh.material = material;
      renderer.setRenderTarget(target);
      renderer.render(screenMesh, cam);
    }

    // fixed [lebar, tinggi]: hasil di layar mengikuti viewport yang sudah dipasang pemanggil
    function render(scene, camera, fixed) {
      if (broken || !cfg || !needsPost(cfg)) { renderer.render(scene, camera); return; }
      ensure(fixed);
      const auto = renderer.autoClear, planes = renderer.clippingPlanes;
      renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
      renderer.clippingPlanes = [];

      if (cfg.ao > 0) {
        const m = aoMat(cfg.ao > 1 ? 20 : 10), u = m.uniforms;
        u.tDepth.value = sceneRT.depthTexture; u.texel.value.set(1 / sceneRT.width, 1 / sceneRT.height);
        u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.clip.value.set(camera.near, camera.far);
        draw(m, aoRT[0]);
        blur.uniforms.tMap.value = aoRT[0].texture; blur.uniforms.dir.value.set(1 / aoRT[0].width, 0); draw(blur, aoRT[1]);
        blur.uniforms.tMap.value = aoRT[1].texture; blur.uniforms.dir.value.set(0, 1 / aoRT[0].height); draw(blur, aoRT[0]);
      }

      if (cfg.bloom > 0) {
        let src = sceneRT;
        mips.forEach((mip, i) => {
          down.uniforms.tMap.value = src.texture; down.uniforms.texel.value.set(0.5 / mip.width, 0.5 / mip.height); down.uniforms.bright.value = i ? 0 : 1;
          draw(down, mip); src = mip;
        });
        renderer.autoClear = false;
        for (let i = mips.length - 1; i > 0; i--) {
          up.uniforms.tMap.value = mips[i].texture; up.uniforms.texel.value.set(1 / mips[i].width, 1 / mips[i].height);
          draw(up, mips[i - 1]);
        }
        renderer.autoClear = auto;
      }

      const u = comp.uniforms;
      let sceneTex = sceneRT.texture;
      const hd = !!cfg.hd, now = performance.now() / 1000, amt = hd ? lightAmt : 1; // Kartun tidak ikut transisi HD
      camera.updateMatrixWorld();
      vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

      // arah cahaya dalam ruang kamera; facing>0 hanya bila cahaya ada di depan kamera
      lv.copy(lightDir).transformDirection(camera.matrixWorldInverse);
      const facing = Math.max(0, -lv.z);
      lp.copy(lv).multiplyScalar(100).applyMatrix4(camera.projectionMatrix);

      if (cfg.blur > 0) {
        if (havePrev && now - prevAt < 0.12) {
          inv.copy(vp).invert();
          const m = mblurMat(cfg.blur > 1 ? 14 : 8), mu = m.uniforms;
          mu.reproj.value.multiplyMatrices(prevVP, inv);
          mu.tMap.value = sceneRT.texture; mu.tDepth.value = sceneRT.depthTexture; mu.strength.value = cfg.blur > 1 ? 1 : 0.7;
          draw(m, mbRT); sceneTex = mbRT.texture;
        }
        prevVP.copy(vp); prevAt = now; havePrev = true;
      }

      if (cfg.dof > 0 && dofOn) {
        const fu = focusMat.uniforms;
        fu.tDepth.value = sceneRT.depthTexture; fu.clip.value.set(camera.near, camera.far);
        fu.ease.value = focused ? 1 - Math.exp(-Math.min(0.1, now - focusAt) * 6) : 1;
        renderer.autoClear = false; draw(focusMat, focusRT); renderer.autoClear = auto;
        focused = true; focusAt = now;
        const du = dofMat.uniforms, r = cfg.dof > 1 ? 0.009 : 0.006;
        du.tMap.value = sceneTex; du.tDepth.value = sceneRT.depthTexture; du.tFocus.value = focusRT.texture;
        du.clip.value.set(camera.near, camera.far); du.radius.value.set(r * sceneRT.height / sceneRT.width, r);
        draw(dofMat, dofRT); sceneTex = dofRT.texture;
      }

      if (cfg.rays > 0) {
        const m = raysMat(cfg.rays > 1 ? 56 : 32), ru = m.uniforms;
        ru.tScene.value = sceneRT.texture; ru.tDepth.value = sceneRT.depthTexture; ru.light.value.set(lp.x * 0.5 + 0.5, lp.y * 0.5 + 0.5);
        draw(m, rayRT);
      }

      u.tScene.value = sceneTex; u.texel.value.set(1 / sceneRT.width, 1 / sceneRT.height);
      u.tDepth.value = sceneRT.depthTexture;
      u.tRays.value = cfg.rays > 0 ? rayRT.texture : null; u.raysAmt.value = cfg.rays > 0 ? (cfg.rays > 1 ? 0.85 : 0.6) * Math.min(1, facing * 2) * amt : 0;
      u.raysTint.value.copy(lightCol);
      u.hazeAmt.value = hd && cfg.rays > 0 ? 0.3 * amt : 0; u.lightView.value.copy(lv);
      u.proj.value.set(camera.projectionMatrix.elements[0], camera.projectionMatrix.elements[5]); u.clip.value.set(camera.near, camera.far);
      // tanpa grain & aberasi warna: keduanya membuat gambar terlihat kotor
      u.chroma.value = 0; u.grain.value = 0; u.time.value = (clock = (clock + 1) % 1024) * 1.37;
      u.tAO.value = cfg.ao > 0 ? aoRT[0].texture : null; u.aoAmt.value = cfg.ao > 0 ? 0.9 : 0;
      u.tBloom.value = cfg.bloom > 0 ? mips[0].texture : null; u.bloomAmt.value = [0, 0.16, 0.28][cfg.bloom];
      u.grade.value = cfg.grade ? (hd ? 2 : 1) : 0; u.vignette.value = cfg.vignette ? 0.38 : 0; u.sharpen.value = cfg.sharpen ? 0.12 : 0;
      draw(comp, ldrRT);
      if (ldrRT) { fxaa.uniforms.tMap.value = ldrRT.texture; fxaa.uniforms.texel.value.set(1 / ldrRT.width, 1 / ldrRT.height); draw(fxaa, null); }
      renderer.clippingPlanes = planes;
    }

    return {
      render,
      release: free,
      // dimatikan saat mengedit ruangan/karakter: semuanya harus tajam
      setDof(on) { if (!on) focused = false; dofOn = !!on; },
      configure(next) { cfg = next; if (!needsPost(cfg)) free(); },
      setLight(dir, color, amount = 1) { lightDir.copy(dir).normalize(); if (color) lightCol.copy(color); lightAmt = amount; },
      // shader gagal dikompilasi di GPU ini: kembali ke render langsung
      disable() { broken = true; renderer.setRenderTarget(null); free(); },
    };
  }

  const api = { create, createLightBlend, needsPost, SHADERS };
  if (typeof window !== 'undefined') window.DDPost = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
