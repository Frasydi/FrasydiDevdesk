/* Pengaturan grafis: preset, deteksi kemampuan perangkat, dan panel di tab Pengaturan HP. */
(() => {
  const KEY = 'ddGfx';

  const PRESETS = {
    low: { res: 0.75, adaptive: true, fps: 0, aa: 'off', shadow: 1024, ao: 0, bloom: 0, env: false, grade: false, vignette: false, sharpen: false, mirror: 'low', lights: 3, aniso: 1 },
    medium: { res: 1, adaptive: true, fps: 0, aa: 'fxaa', shadow: 2048, ao: 1, bloom: 1, env: true, grade: true, vignette: true, sharpen: false, mirror: 'med', lights: 5, aniso: 4 },
    high: { res: 1, adaptive: true, fps: 0, aa: 'msaa2', shadow: 2048, ao: 2, bloom: 1, env: true, grade: true, vignette: true, sharpen: true, mirror: 'med', lights: 5, aniso: 8 },
    ultra: { res: 1.25, adaptive: true, fps: 0, aa: 'msaa4', shadow: 4096, ao: 2, bloom: 2, env: true, grade: true, vignette: true, sharpen: true, mirror: 'high', lights: 8, aniso: 16 },
  };
  const HD = {
    low: { hdMat: 1, hdSky: true, hdSoft: false, hdReflect: 0, hdParticles: false, hdSss: false, hdRays: 0, hdBlur: 0, hdSoftbox: true, hdLamps: true, hdSteam: true, hdWater: false, hdScatter: 0, hdDof: 0 },
    medium: { hdMat: 1, hdSky: true, hdSoft: true, hdReflect: 0, hdParticles: true, hdSss: true, hdRays: 0, hdBlur: 0, hdSoftbox: true, hdLamps: true, hdSteam: true, hdWater: true, hdScatter: 1, hdDof: 1 },
    high: { hdMat: 2, hdSky: true, hdSoft: true, hdReflect: 1, hdParticles: true, hdSss: true, hdRays: 1, hdBlur: 1, hdSoftbox: true, hdLamps: true, hdSteam: true, hdWater: true, hdScatter: 1, hdDof: 1 },
    ultra: { hdMat: 2, hdSky: true, hdSoft: true, hdReflect: 2, hdParticles: true, hdSss: true, hdRays: 2, hdBlur: 2, hdSoftbox: true, hdLamps: true, hdSteam: true, hdWater: true, hdScatter: 2, hdDof: 2 },
  };
  for (const k of Object.keys(PRESETS)) Object.assign(PRESETS[k], HD[k]);
  const NAMES = { low: 'Rendah', medium: 'Sedang', high: 'Tinggi', ultra: 'Ultra' };
  const ORDER = ['low', 'medium', 'high', 'ultra'];
  const STYLES = [['cartoon', 'Kartun'], ['hd', 'HD (realistis)']];
  const onOff = [[true, 'Aktif'], [false, 'Mati']];
  const level = [[0, 'Mati'], [1, 'Normal'], [2, 'Tinggi']];
  // [kunci, judul, [[nilai, label]]]
  const BASE_FIELDS = [
    ['res', 'Skala resolusi', [[0.6, '60%'], [0.75, '75%'], [1, '100%'], [1.25, '125%'], [1.5, '150% (supersampling)']]],
    ['adaptive', 'Resolusi otomatis saat berat', onOff],
    ['fps', 'Batas FPS', [[0, 'Ikut layar (VSync)'], [30, '30 (seperti konsol)'], [60, '60'], [120, '120']]],
    ['aa', 'Anti-aliasing', [['off', 'Mati'], ['fxaa', 'FXAA'], ['msaa2', 'MSAA 2x'], ['msaa4', 'MSAA 4x']]],
    ['shadow', 'Kualitas bayangan', [[0, 'Mati'], [1024, 'Rendah (1024)'], [2048, 'Tinggi (2048)'], [4096, 'Ultra (4096)']]],
    ['ao', 'Ambient occlusion', [[0, 'Mati'], [1, 'Rendah'], [2, 'Tinggi']]],
    ['bloom', 'Bloom (pendar cahaya)', [[0, 'Mati'], [1, 'Normal'], [2, 'Kuat']]],
    ['env', 'Pantulan & cahaya lingkungan', onOff],
    ['grade', 'Warna sinematik', onOff],
    ['vignette', 'Vignette', onOff],
    ['sharpen', 'Penajaman gambar', onOff],
    ['mirror', 'Kualitas cermin', [['low', 'Rendah'], ['med', 'Sedang'], ['high', 'Tinggi']]],
    ['lights', 'Lampu dinamis', [[3, '3'], [5, '5'], [8, '8']]],
    ['aniso', 'Filter tekstur (anisotropic)', [[1, '1x'], [4, '4x'], [8, '8x'], [16, '16x']]],
  ];
  // opsi khusus gaya HD (hanya tampil bila gaya HD dipilih)
  const HD_FIELDS = [
    ['hdMat', 'HD: noise prosedural, bump mapping, variasi kilap', [[0, 'Mati'], [1, 'Normal'], [2, 'Detail tinggi']]],
    ['hdSoftbox', 'HD: softbox key light', onOff],
    ['hdLamps', 'HD: lampu praktis (TV, nakas, akuarium)', onOff],
    ['hdWater', 'HD: pembiasan air', onOff],
    ['hdSteam', 'HD: uap volumetrik', onOff],
    ['hdScatter', 'HD: sebaran rumput & bunga kecil', level],
    ['hdDof', 'HD: depth of field', level],
    ['hdSky', 'HD: langit HDRI', onOff],
    ['hdSoft', 'HD: bayangan lembut', onOff],
    ['hdReflect', 'HD: pantulan lantai (planar)', level],
    ['hdParticles', 'HD: partikel (kunang-kunang malam)', onOff],
    ['hdSss', 'HD: subsurface scattering (kulit)', onOff],
    ['hdRays', 'HD: cahaya volumetrik', level],
    ['hdBlur', 'HD: motion blur', level],
  ];
  const FIELDS = BASE_FIELDS.concat(HD_FIELDS);
  // tingkat GPU dari nama renderer WebGL: 0 = rendah ... 3 = ultra
  function gpuTier(name) {
    const s = String(name || '').toLowerCase();
    if (!s) return 1;
    if (/swiftshader|llvmpipe|software|basic render/.test(s)) return 0;
    let m;
    if ((m = s.match(/rtx\s*a?(\d{4})/))) return +m[1] >= 3060 || (+m[1] >= 2070 && +m[1] < 3000) || +m[1] >= 4050 ? 3 : 2;
    if ((m = s.match(/gtx\s*(\d{3,4})(\s*ti)?/))) {
      const n = +m[1];
      if (n >= 1060) return n === 1650 ? 1 : 2;
      return n === 970 || n === 980 ? 2 : 1;
    }
    if (/geforce\s*(mx|gt)\s*\d/.test(s)) return 1;
    if ((m = s.match(/\brx\s*(\d{3,4})/))) {
      const n = +m[1];
      if (n >= 5600) return 3;
      return n >= 5000 || (n >= 470 && n <= 590) ? 2 : 1;
    }
    if (/apple (m\d|gpu)/.test(s)) return 2;
    if (/arc.*a7\d\d|arc.*b5\d\d/.test(s)) return 2;
    if (/iris|arc|radeon(\(tm\))? (graphics|vega|\d{3}m)/.test(s)) return 1;
    if (/intel|mali|adreno|powervr|videocore/.test(s)) return 0;
    return 1;
  }

  function recommend(hw) {
    let t = gpuTier(hw.gpu);
    if (hw.cores && hw.cores < 4) t = Math.min(t, 1);
    if (hw.memory && hw.memory < 4) t = Math.min(t, 0);
    // layar di atas 1440p: piksel jauh lebih banyak, turunkan satu tingkat
    if (hw.pixels > 2560 * 1440 * 1.1) t = Math.max(0, t - 1);
    return ORDER[t];
  }

  function gpuName(gl) {
    try {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      return String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER) || '');
    } catch (e) { return ''; }
  }
  // "ANGLE (NVIDIA, NVIDIA GeForce GTX 1060 (0x1C20) Direct3D11 ...)" -> "NVIDIA GeForce GTX 1060"
  const shortGpu = (s) => {
    const a = /^ANGLE \([^,]+,\s*(.*),[^,]*\)$/.exec(s);
    return (a ? a[1] : s).replace(/\s*\(0x[0-9a-f]+\)/i, '').replace(/\s*(Direct3D|OpenGL|vs_)\w*.*$/i, '').trim();
  };

  function detect(gl) {
    const dpr = window.devicePixelRatio || 1;
    return {
      gpu: gpuName(gl), cores: navigator.hardwareConcurrency || 0, memory: navigator.deviceMemory || 0,
      pixels: Math.round(screen.width * dpr) * Math.round(screen.height * dpr),
      width: Math.round(screen.width * dpr), height: Math.round(screen.height * dpr),
    };
  }

  /* ---------- simpan & terapkan ---------- */
  const clean = (cfg, base) => {
    const out = { ...base };
    if (cfg) for (const [k, , opts] of FIELDS) if (opts.some(([v]) => v === cfg[k])) out[k] = cfg[k];
    return out;
  };
  // preset 'auto' mengikuti rekomendasi perangkat; 'custom' memakai nilai tersimpan
  function resolve(saved, rec) {
    const s = saved || {}, preset = s.preset === 'custom' || PRESETS[s.preset] ? s.preset : 'auto';
    const cfg = preset === 'custom' ? clean(s.custom, PRESETS[rec]) : { ...PRESETS[preset === 'auto' ? rec : preset] };
    return { preset, cfg, showFps: !!s.showFps, style: s.style === 'hd' ? 'hd' : 'cartoon' };
  }

  function create(gl, onChange) {
    const hw = detect(gl), rec = recommend(hw);
    let saved;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch (e) { saved = null; }
    let state = resolve(saved, rec), host = null;
    const commit = (next) => {
      saved = { ...next, style: next.style || state.style }; state = resolve(saved, rec);
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* abaikan */ }
      render(); onChange(state);
    };
    const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
    function select(title, opts, value, pick) {
      const label = el('label', title), sel = el('select');
      opts.forEach(([v, text], i) => { const o = el('option', text); o.value = i; o.selected = v === value; sel.appendChild(o); });
      sel.addEventListener('change', () => pick(opts[+sel.value][0]));
      label.appendChild(sel); return label;
    }
    function render() {
      if (!host) return;
      host.textContent = '';
      host.appendChild(el('b', 'Grafis'));
      const ram = hw.memory ? (hw.memory >= 8 ? '≥8' : hw.memory) + ' GB RAM' : '';
      host.appendChild(el('span', [shortGpu(hw.gpu) || 'GPU tidak dikenal', hw.cores ? hw.cores + ' thread' : '', ram, hw.width + '×' + hw.height].filter(Boolean).join(' · ') + ' — disarankan: ' + NAMES[rec], 'gfx-hw'));
      if (/intel/i.test(hw.gpu) && !/arc/i.test(hw.gpu)) host.appendChild(el('p', 'Aplikasi memakai GPU Intel. Bila laptop punya GPU NVIDIA/AMD, pilih "High performance" di Windows → Settings → Display → Graphics.'));
      // bentuk benda dibangun saat aplikasi dimuat, jadi ganti gaya baru mengubah bentuk setelah muat ulang
      if (window.DDGeo && window.DDGeo.active !== (state.style === 'hd')) {
        host.appendChild(el('p', 'Bentuk benda ' + (state.style === 'hd' ? 'HD' : 'kartun') + ' diterapkan setelah aplikasi dimuat ulang.'));
        const btn = el('button', 'Muat ulang sekarang');
        btn.addEventListener('click', () => { if (window.confirm('Muat ulang DevDesk sekarang? Sesi yang sedang berjalan (mis. meeting) akan terputus.')) window.location.reload(); });
        host.appendChild(btn);
      }
      const grid = el('div', '', 'gfx-grid');
      grid.appendChild(select('Gaya grafis', STYLES, state.style, (v) => commit({ ...saved, preset: state.preset, custom: state.cfg, style: v })));
      const presets = [['auto', 'Otomatis (' + NAMES[rec] + ')'], ...ORDER.map((k) => [k, NAMES[k]]), ['custom', 'Kustom']];
      grid.appendChild(select('Preset', presets, state.preset, (v) => commit({ preset: v, custom: state.cfg, showFps: state.showFps })));
      for (const [k, title, opts] of state.style === 'hd' ? FIELDS : BASE_FIELDS) {
        grid.appendChild(select(title, opts, state.cfg[k], (v) => commit({ preset: 'custom', custom: { ...state.cfg, [k]: v }, showFps: state.showFps })));
      }
      grid.appendChild(select('Penghitung FPS', onOff, state.showFps, (v) => commit({ ...saved, showFps: v })));
      host.appendChild(grid);
    }
    return {
      get cfg() { return state.cfg; },
      get showFps() { return state.showFps; },
      get style() { return state.style; },
      // shader HD gagal di GPU ini: kembali ke gaya kartun dan simpan
      forceCartoon() { if (state.style !== 'cartoon') commit({ ...saved, style: 'cartoon' }); },
      hardware: hw, recommended: rec,
      settings(target) { host = target; render(); },
    };
  }

  const api = { PRESETS, FIELDS, BASE_FIELDS, HD_FIELDS, gpuTier, recommend, resolve, shortGpu, create };
  if (typeof window !== 'undefined') window.DDGfx = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
