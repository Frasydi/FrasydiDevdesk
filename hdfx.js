/* Efek benda gaya HD: pembiasan air, lampu praktis (lampu kecil yang kelihatan sumbernya), uap volumetrik,
   dan softbox untuk cahaya lingkungan. Noise, bump, dan variasi kilap ada di hd.js; depth of field di postfx.js. */
(() => {
  const OFF = { water: false, lamps: false, steam: false, softbox: false };
  // transmisi membuat three.js menggambar seluruh scene sekali lagi, jadi hanya untuk air di dekat kamera
  const WATER_NEAR = 2.5;

  /* ---------- air: transmisi + pembiasan three.js, normalnya digoyang riak ---------- */
  const RIPPLE = `
{
  float hdW = sin(vHdW.x * 23.0 + hdTime * 1.6) * sin(vHdW.z * 19.0 - hdTime * 1.3) + sin((vHdW.x + vHdW.y + vHdW.z) * 31.0 + hdTime * 2.1) * 0.5;
  float hdWh = hdW * 0.0025;
  vec3 hdSx = dFdx(-vViewPosition), hdSy = dFdy(-vViewPosition);
  vec3 hdR1 = cross(hdSy, normal), hdR2 = cross(normal, hdSx);
  float hdDet = dot(hdSx, hdR1);
  if (abs(hdDet) > 1e-12) normal = normalize(abs(hdDet) * normal - sign(hdDet) * (dFdx(hdWh) * hdR1 + dFdy(hdWh) * hdR2));
}`;

  function waterMaterial(T, time) {
    const m = new T.MeshPhysicalMaterial({
      color: 0xe6f7ff, roughness: 0.03, metalness: 0, transmission: 1, ior: 1.333, thickness: 0.22,
      attenuationColor: new T.Color(0x7fd0f5), attenuationDistance: 1.4,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.hdTime = time;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHdW;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvHdW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vHdW;\nuniform float hdTime;')
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + RIPPLE);
    };
    return m;
  }

  /* ---------- lampu praktis ---------- */
  // dibuat mati; dinyalakan dress() hanya di gaya HD. Kumpulan lampu (perf.js) mengabaikan intensitas 0
  function practical(T, parent, color, power, range, pos) {
    const l = new T.PointLight(color, 0, range);
    l.position.set(pos[0], pos[1], pos[2]); l.visible = false; l.userData.practical = power;
    parent.add(l);
    return l;
  }

  /* ---------- uap ---------- */
  // mulut sumber uap di ruang lokal perabot
  const STEAM_AT = { mesinkopi: [-0.06, 1.12, 0.02], kompor: [-0.23, 1.08, -0.14] };
  const EMITTERS = 3, PUFFS = 9;

  // gumpalan lembut bertekstur noise (RGBA putih, bentuk hanya di alfa)
  function puffPixels(n) {
    const out = new Uint8Array(n * n * 4);
    const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
      const a = hash(ix, iy), b = hash(ix + 1, iy), c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
      return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
    };
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n * 2 - 1, v = (j + 0.5) / n * 2 - 1, edge = Math.max(0, 1 - Math.hypot(u, v));
      const f = noise(u * 2.5 + 3, v * 2.5 + 7) * 0.65 + noise(u * 5 + 11, v * 5 + 1) * 0.35;
      const k = (j * n + i) * 4;
      out[k] = out[k + 1] = out[k + 2] = 255;
      out[k + 3] = Math.round(255 * Math.min(1, edge * edge * (0.35 + 1.3 * f)));
    }
    return out;
  }

  function create(T, scene) {
    const state = { ...OFF }, time = { value: 0 };
    let water = null, steam = null, puffs = null, age = 0;
    const at = new T.Vector3(), waters = new Set();

    function setWater(o, on) {
      const u = o.userData;
      if (on) { if (!u.flatMat) { u.flatMat = o.material; o.material = water || (water = waterMaterial(T, time)); } }
      else if (u.flatMat) { o.material = u.flatMat; u.flatMat = null; }
    }
    function nearWater(camPos) {
      for (const o of waters) {
        let top = o; while (top.parent) top = top.parent;
        if (top !== scene) { waters.delete(o); continue; }
        o.updateWorldMatrix(true, false);
        setWater(o, at.setFromMatrixPosition(o.matrixWorld).distanceTo(camPos) < WATER_NEAR);
      }
    }

    function buildSteam() {
      const tex = new T.DataTexture(puffPixels(64), 64, 64, T.RGBAFormat);
      tex.magFilter = tex.minFilter = T.LinearFilter; tex.needsUpdate = true;
      steam = new T.Group(); scene.add(steam);
      puffs = Array.from({ length: EMITTERS * PUFFS }, (_, i) => {
        const s = new T.Sprite(new T.SpriteMaterial({ map: tex, color: 0xf4f7fb, transparent: true, opacity: 0, depthWrite: false }));
        s.visible = false; s.raycast = () => {}; s.renderOrder = 4; steam.add(s);
        return { s, slot: Math.floor(i / PUFFS), phase: (i % PUFFS) / PUFFS };
      });
    }

    // terapkan gaya ke satu pohon benda: material air, lampu praktis, dan pelengkap khusus HD
    function dress(root) {
      root.traverse((o) => {
        const u = o.userData;
        if (o.isPointLight && u.practical) o.intensity = state.lamps ? u.practical : 0;
        else if (u.hdOnly) o.visible = state.water;
        else if (u.hdWater) { waters.add(o); setWater(o, state.water); }
      });
    }

    return {
      get state() { return { ...state }; },
      configure(cfg, on) {
        Object.assign(state, on ? { water: !!cfg.hdWater, lamps: !!cfg.hdLamps, steam: !!cfg.hdSteam, softbox: !!cfg.hdSoftbox } : OFF);
        if (steam) steam.visible = state.steam;
        dress(scene);
      },
      dress,
      // ents: perabot di ruangan ({ type, g }); hanya sumber terdekat dari kamera yang beruap
      update(dt, ents, camPos) {
        time.value = (time.value + dt) % 600;
        if (state.water) nearWater(camPos);
        if (!state.steam) return;
        if (!puffs) buildSteam();
        age += dt;
        const near = ents.filter((e) => STEAM_AT[e.type] && !e.ghost && e.g.visible)
          .map((e) => ({ e, d: e.g.position.distanceTo(camPos) })).filter((x) => x.d < 14)
          .sort((a, b) => a.d - b.d).slice(0, EMITTERS);
        const mouth = near.map(({ e }) => { e.g.updateMatrixWorld(); return e.g.localToWorld(at.fromArray(STEAM_AT[e.type])).clone(); });
        for (const p of puffs) {
          const m = mouth[p.slot];
          p.s.visible = !!m;
          if (!m) continue;
          const k = (age * 0.32 + p.phase) % 1, sway = Math.sin(age * 1.3 + p.phase * 17) * 0.05 * k;
          p.s.position.set(m.x + sway, m.y + k * 0.55, m.z + Math.cos(age * 1.1 + p.phase * 11) * 0.04 * k);
          p.s.scale.setScalar(0.07 + k * 0.24);
          p.s.material.rotation = p.phase * 6 + age * 0.25;
          p.s.material.opacity = 0.3 * Math.min(1, k * 5) * (1 - k) * (1 - k);
        }
      },
    };
  }

  const api = { create, practical, puffPixels, STEAM_AT };
  if (typeof window !== 'undefined') window.DDHdFx = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
