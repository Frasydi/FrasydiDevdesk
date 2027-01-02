/* Optimasi render: static batching, light culling, pemanasan GPU, resolusi adaptif. */
(() => {
  /* ---------- static batching ----------
     Draw call = biaya CPU terbesar. Mesh diam dengan jenis material yang sama digabung jadi satu;
     warna dipindah ke vertex color sehingga beda warna tidak memecah batch.
     Default: hanya mesh bersaudara (satu parent) yang digabung, jadi subgrup yang dianimasikan tetap bergerak.
     deep: seluruh turunan digabung ke root (hanya untuk pohon objek yang benar-benar diam).
     Mesh bertanda userData.dyn, bertekstur, transparan, bernama, atau punya anak dilewati.
     Material yang warnanya diubah belakangan wajib diberi material.userData.dyn agar tidak disalin. */
  const mergeable = (o) => {
    const m = o.material;
    return o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && o.visible && !o.name && !o.children.length
      && !Object.keys(o.userData).length && !!m && !Array.isArray(m) && m.isMeshStandardMaterial && m.visible && !m.transparent && !m.vertexColors
      && !m.map && !m.emissiveMap && !m.normalMap && !m.roughnessMap && !m.metalnessMap && !m.alphaMap;
  };
  // material "hidup" (warnanya bisa diubah) dipakai apa adanya, jadi hanya digabung dengan sesamanya
  const keyOf = (o) => {
    const m = o.material;
    return [m.userData.dyn ? m.uuid : '', m.roughness, m.metalness, m.emissive.getHex(), m.emissiveIntensity, m.side, m.flatShading, o.castShadow, o.receiveShadow, o.renderOrder].join('|');
  };

  function mergeGeometry(T, list) {
    const parts = list.map(({ mesh, matrix }) => {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      g.applyMatrix4(matrix);
      // skala negatif (cermin) membalik arah segitiga; kembalikan agar tidak ter-culling
      if (matrix.determinant() < 0) for (const name of ['position', 'normal']) {
        const a = g.attributes[name].array;
        for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { const t = a[i + 3 + k]; a[i + 3 + k] = a[i + 6 + k]; a[i + 6 + k] = t; }
      }
      return { g, c: mesh.material.color };
    });
    const total = parts.reduce((s, p) => s + p.g.attributes.position.count, 0);
    const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), col = new Float32Array(total * 3);
    let at = 0;
    for (const { g, c } of parts) {
      const n = g.attributes.position.count;
      pos.set(g.attributes.position.array, at); nor.set(g.attributes.normal.array, at);
      for (let i = 0; i < n; i++) { col[at + i * 3] = c.r; col[at + i * 3 + 1] = c.g; col[at + i * 3 + 2] = c.b; }
      at += n * 3; g.dispose();
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.BufferAttribute(nor, 3));
    out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.computeBoundingBox(); out.computeBoundingSphere();
    return out;
  }

  function bake(T, root, opts = {}) {
    // material per panggilan: sorotan hover satu benda tidak boleh ikut mengubah benda lain
    const mats = new Map();
    const merge = (parent, list) => {
      const groups = new Map();
      for (const e of list) { const k = keyOf(e.mesh); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(e); }
      for (const [k, items] of groups) {
        if (items.length < 2) continue;
        const src = items[0].mesh;
        let m = src.material.userData.dyn ? src.material : mats.get(k);
        if (!m) { m = src.material.clone(); m.color.setHex(0xffffff); m.vertexColors = true; mats.set(k, m); }
        const out = new T.Mesh(mergeGeometry(T, items), m);
        out.castShadow = src.castShadow; out.receiveShadow = src.receiveShadow; out.renderOrder = src.renderOrder;
        for (const { mesh } of items) { mesh.parent.remove(mesh); mesh.geometry.dispose(); }
        parent.add(out);
      }
    };
    if (opts.deep) {
      root.updateMatrixWorld(true);
      const inv = new T.Matrix4().copy(root.matrixWorld).invert(), list = [];
      root.traverse((o) => { if (o !== root && mergeable(o)) list.push({ mesh: o, matrix: new T.Matrix4().multiplyMatrices(inv, o.matrixWorld) }); });
      merge(root, list);
    } else {
      const nodes = [];
      root.traverse((o) => { if (o.children.length) nodes.push(o); });
      for (const node of nodes) merge(node, node.children.filter(mergeable).map((mesh) => { mesh.updateMatrix(); return { mesh, matrix: mesh.matrix }; }));
    }
    return root;
  }

  /* ---------- light culling ----------
     Forward rendering menghitung tiap lampu di tiap piksel: O(piksel x lampu). Hanya K lampu paling
     berpengaruh di sekitar kamera yang dipakai. Jumlah slot tetap agar shader tidak dikompilasi ulang. */
  function pickLights(cands, k, held) {
    return cands
      .map((c) => {
        if (c.intensity <= 0 || (c.range > 0 && c.d > c.range + 12)) return null;
        // histeresis: pemegang slot diberi bonus supaya pilihan tidak berkedip di perbatasan
        return { id: c.id, s: (c.intensity / (4 + c.d * c.d)) * (held && held.has(c.id) ? 1.3 : 1) };
      })
      .filter(Boolean).sort((a, b) => b.s - a.s).slice(0, k).map((x) => x.id);
  }

  function createLightPool(T, scene, k) {
    const sources = new Set(), v = new T.Vector3();
    const slot = () => { const light = new T.PointLight(0xffffff, 0, 1); scene.add(light); return { light, src: null, w: 0 }; };
    const slots = Array.from({ length: k }, slot);
    let first = true;
    const shown = (l) => { let o = l.parent; while (o && o !== scene) { if (!o.visible) return false; o = o.parent; } return o === scene; };
    return {
      add(l) { l.visible = false; sources.add(l); return l; },
      remove(l) { sources.delete(l); },
      // jumlah lampu berubah = shader dikompilasi ulang, jadi hanya dipakai dari pengaturan grafis
      setSize(n) {
        while (slots.length < n) slots.push(slot());
        while (slots.length > n) scene.remove(slots.pop().light);
        first = true;
      },
      update(camPos, dt) {
        const byId = new Map(), cands = [];
        for (const l of sources) {
          if (!shown(l)) continue;
          l.updateWorldMatrix(true, false);
          byId.set(l.id, l);
          cands.push({ id: l.id, intensity: l.intensity, range: l.distance, d: v.setFromMatrixPosition(l.matrixWorld).distanceTo(camPos) });
        }
        const held = new Set(slots.filter((s) => s.src).map((s) => s.src.id));
        const want = pickLights(cands, slots.length, held), wanted = new Set(want);
        const step = first ? 1 : dt * 4;
        for (const s of slots) {
          if (!s.src) continue;
          if (wanted.has(s.src.id) && byId.has(s.src.id)) s.w = Math.min(1, s.w + step);
          else { s.w -= step; if (s.w <= 0 || !byId.has(s.src.id)) { s.src = null; s.w = 0; } }
        }
        for (const id of want) {
          if (slots.some((s) => s.src && s.src.id === id)) continue;
          const free = slots.find((s) => !s.src);
          if (!free) continue;
          free.src = byId.get(id); free.w = first ? 1 : Math.min(1, step);
        }
        for (const s of slots) {
          if (!s.src) { s.light.intensity = 0; continue; }
          s.light.position.setFromMatrixPosition(s.src.matrixWorld);
          s.light.color.copy(s.src.color); s.light.distance = s.src.distance; s.light.decay = s.src.decay;
          s.light.intensity = s.src.intensity * s.w;
        }
        if (cands.length) first = false;
      },
    };
  }

  /* ---------- pemanasan GPU ----------
     Three.js baru mengompilasi shader & mengunggah geometri/tekstur saat objek pertama kali terlihat,
     sehingga menoleh cepat tersendat. Gambar semuanya sekali di awal, termasuk varian cermin
     (render target + clipping plane memakai program shader berbeda). */
  // draw: cara frame utama benar-benar dirender; target berbeda = varian shader berbeda yang harus dikompilasi lagi
  function warmUp(T, renderer, scene, camera, mirrorRT, draw = (s, c) => renderer.render(s, c)) {
    const culled = [];
    scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
    const target = renderer.getRenderTarget(), planes = renderer.clippingPlanes;
    renderer.setRenderTarget(mirrorRT);
    renderer.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), 1e4)]; // tidak memotong apa pun
    renderer.render(scene, camera);
    renderer.clippingPlanes = planes;
    renderer.setRenderTarget(target);
    draw(scene, camera);
    for (const o of culled) o.frustumCulled = true;
  }

  /* ---------- ukuran target pantulan ----------
     Tinggi target mengikuti tinggi cermin di layar (piksel), bertingkat 1/4, 1/2, penuh agar tidak sering dialokasi ulang.
     Turun tingkat diberi jarak supaya tidak bolak-balik di perbatasan. */
  function mirrorHeight(screenPx, current, full) {
    const need = screenPx * 1.25, pick = (n) => (n <= full / 4 ? full / 4 : n <= full / 2 ? full / 2 : full);
    const up = pick(need);
    return up >= current ? up : Math.min(current, pick(need * 1.2));
  }

  /* ---------- resolusi adaptif (umpan balik + histeresis + backoff) ---------- */
  function createResScaler({ min, max }) {
    let pr = max, ema = 1 / 60, last = 0, upAt = -1e9, upWait = 6000;
    return {
      get value() { return pr; },
      sample(frameSec, now) {
        ema += (Math.min(frameSec, 0.1) - ema) * 0.05;
        if (now - last < 1500) return null;
        if (ema > 0.021 && pr > min) {
          // baru naik lalu langsung berat lagi: tunggu lebih lama sebelum mencoba naik berikutnya
          if (now - upAt < 10000) upWait = Math.min(upWait * 2, 120000);
          pr = Math.max(min, pr - 0.25); last = now; return pr;
        }
        if (ema < 0.018 && pr < max && now - last > upWait) { pr = Math.min(max, pr + 0.25); last = upAt = now; return pr; }
        return null;
      },
    };
  }

  /* ---------- oklusi layar (software rasterization) ----------
     Menandai sel grid layar (w x h, berpusat di 0, bidang z=0) yang tertutup segitiga abc dilihat dari cam.
     Semua titik dalam ruang lokal layar; cam.z > 0. side: 1 = hanya muka depan, -1 = belakang, 0 = keduanya.
     Biaya O(segitiga + sel tertutup), jauh lebih murah daripada satu raycast per sel. */
  const CLIP_A = new Float64Array(24), CLIP_B = new Float64Array(24), PX = new Float64Array(8), PY = new Float64Array(8);
  // Sutherland-Hodgman terhadap bidang z: sisakan bagian dengan sign*(z - lim) >= 0
  function clipZ(src, n, dst, lim, sign) {
    let m = 0;
    for (let i = 0; i < n; i++) {
      const a = i * 3, b = ((i + 1) % n) * 3, da = sign * (src[a + 2] - lim), db = sign * (src[b + 2] - lim);
      if (da >= 0) { dst[m * 3] = src[a]; dst[m * 3 + 1] = src[a + 1]; dst[m * 3 + 2] = src[a + 2]; m++; }
      if ((da >= 0) !== (db >= 0)) {
        const t = da / (da - db);
        for (let k = 0; k < 3; k++) dst[m * 3 + k] = src[a + k] + (src[b + k] - src[a + k]) * t;
        m++;
      }
    }
    return m;
  }
  // mengembalikan jumlah sel yang baru tertutup
  function rasterTri(hid, cols, rows, w, h, cam, a, b, c, side) {
    const lo = 0.02, hi = cam.z - 0.05;
    if (hi <= lo || (a.z < lo && b.z < lo && c.z < lo) || (a.z > hi && b.z > hi && c.z > hi)) return 0;
    CLIP_A[0] = a.x; CLIP_A[1] = a.y; CLIP_A[2] = a.z; CLIP_A[3] = b.x; CLIP_A[4] = b.y; CLIP_A[5] = b.z; CLIP_A[6] = c.x; CLIP_A[7] = c.y; CLIP_A[8] = c.z;
    const n = clipZ(CLIP_B, clipZ(CLIP_A, 3, CLIP_B, lo, 1), CLIP_A, hi, -1);
    if (n < 3) return 0;
    let area = 0, x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (let i = 0; i < n; i++) {
      // proyeksi perspektif ke bidang layar, langsung dalam satuan sel
      const s = cam.z / (cam.z - CLIP_A[i * 3 + 2]);
      PX[i] = ((cam.x + (CLIP_A[i * 3] - cam.x) * s) / w + 0.5) * cols;
      PY[i] = (0.5 - (cam.y + (CLIP_A[i * 3 + 1] - cam.y) * s) / h) * rows;
      x0 = Math.min(x0, PX[i]); x1 = Math.max(x1, PX[i]); y0 = Math.min(y0, PY[i]); y1 = Math.max(y1, PY[i]);
    }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; area += PX[i] * PY[j] - PX[j] * PY[i]; }
    // sumbu y grid mengarah ke bawah, jadi muka depan bertanda negatif
    if (!area || side * area > 0) return 0;
    const dir = area > 0 ? 1 : -1;
    let added = 0;
    for (let y = Math.max(0, Math.ceil(y0 - 0.5)), ye = Math.min(rows - 1, Math.floor(y1 - 0.5)); y <= ye; y++) {
      for (let x = Math.max(0, Math.ceil(x0 - 0.5)), xe = Math.min(cols - 1, Math.floor(x1 - 0.5)); x <= xe; x++) {
        if (hid[y * cols + x]) continue;
        let i = 0;
        while (i < n && dir * ((PX[(i + 1) % n] - PX[i]) * (y + 0.5 - PY[i]) - (PY[(i + 1) % n] - PY[i]) * (x + 0.5 - PX[i])) >= 0) i++;
        if (i === n) { hid[y * cols + x] = 1; added++; }
      }
    }
    return added;
  }

  /* Portal clipping: kotak layar (NDC) dari titik-titik dunia, dipotong di bidang dekat.
     pts harus berurutan keliling (poligon). null = seluruhnya di belakang kamera atau di luar layar. */
  function screenRect(camera, pts) {
    const V = camera.matrixWorldInverse.elements, P = camera.projectionMatrix.elements, near = camera.near;
    const v = pts.map(([x, y, z]) => [V[0] * x + V[4] * y + V[8] * z + V[12], V[1] * x + V[5] * y + V[9] * z + V[13], V[2] * x + V[6] * y + V[10] * z + V[14]]);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    const add = (q) => { const x = (q[0] * P[0]) / -q[2], y = (q[1] * P[5]) / -q[2]; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    v.forEach((a, i) => {
      const b = v[(i + 1) % v.length], ina = a[2] <= -near, inb = b[2] <= -near;
      if (ina) add(a);
      if (ina !== inb) { const t = (-near - a[2]) / (b[2] - a[2]); add([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, -near]); }
    });
    return x0 > 1 || x1 < -1 || y0 > 1 || y1 < -1 ? null : [x0, y0, x1, y1];
  }
  // apakah kotak dunia {min,max} terlihat lewat salah satu celah (rects hasil screenRect)
  function seenThrough(camera, box, rects, pad = 0.03) {
    const { min: a, max: b } = box, V = camera.matrixWorldInverse.elements;
    const pts = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i & 1 ? b.x : a.x, i & 2 ? b.y : a.y, i & 4 ? b.z : a.z]);
    const front = pts.filter(([x, y, z]) => V[2] * x + V[6] * y + V[10] * z + V[14] <= -camera.near).length;
    if (!front) return false;
    // kotak yang memotong bidang dekat dianggap memenuhi layar (konservatif)
    const r = front < 8 ? [-1, -1, 1, 1] : screenRect(camera, pts);
    return !!r && rects.some((q) => r[0] <= q[2] + pad && r[2] >= q[0] - pad && r[1] <= q[3] + pad && r[3] >= q[1] - pad);
  }

  const api = { bake, pickLights, createLightPool, warmUp, createResScaler, rasterTri, mirrorHeight, screenRect, seenThrough };
  if (typeof window !== 'undefined') window.DDPerf = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
