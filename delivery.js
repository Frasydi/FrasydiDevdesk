/* Tukang antar: barang baru dan ruangan baru menunggu tukang datang dari gerbang sambil membawanya. */
(() => {
  const CELL = 0.4, X0 = -28, X1 = 28, Z0 = -30, Z1 = 32;
  const SPEED = 3.2, UNPACK = 1.2, RETRY = 1;

  // jarak dari titik ke kotak tujuan (0 = di dalam kotak)
  const gap = (x, z, t) => Math.hypot(Math.max(Math.abs(x - t.x) - (t.hw || 0), 0), Math.max(Math.abs(z - t.z) - (t.hd || 0), 0));

  /* A* di grid: berhenti di sel pertama yang berjarak antara min dan reach dari kotak tujuan. null = tidak ada jalan. */
  function findPath(blocked, from, target, min = 0, reach = 0.9) {
    const W = Math.ceil((X1 - X0) / CELL), H = Math.ceil((Z1 - Z0) / CELL);
    const cx = (i) => X0 + (i + 0.5) * CELL, cz = (j) => Z0 + (j + 0.5) * CELL;
    const si = Math.min(W - 1, Math.max(0, Math.floor((from.x - X0) / CELL))), sj = Math.min(H - 1, Math.max(0, Math.floor((from.z - Z0) / CELL)));
    const cost = new Float32Array(W * H).fill(Infinity), prev = new Int32Array(W * H).fill(-1), done = new Uint8Array(W * H);
    const heap = [];
    const push = (f, n) => {
      let i = heap.push([f, n]) - 1;
      while (i) { const up = (i - 1) >> 1; if (heap[up][0] <= f) break; heap[i] = heap[up]; i = up; }
      heap[i] = [f, n];
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1; if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
          if (heap[c][0] >= last[0]) break;
          heap[i] = heap[c]; i = c;
        }
        heap[i] = last;
      }
      return top[1];
    };
    const start = sj * W + si; cost[start] = 0; push(gap(cx(si), cz(sj), target), start);
    const memo = new Int8Array(W * H); // 1 = bebas, 2 = terhalang
    const solid = (i, j) => { const k = j * W + i; if (!memo[k]) memo[k] = blocked(cx(i), cz(j)) ? 2 : 1; return memo[k] === 2; };
    while (heap.length) {
      const n = pop(); if (done[n]) continue; done[n] = 1;
      const i = n % W, j = (n - i) / W, d = gap(cx(i), cz(j), target);
      if (d >= min && d <= reach) {
        const path = [];
        for (let k = n; k >= 0; k = prev[k]) path.push({ x: cx(k % W), z: cz((k - (k % W)) / W) });
        path.reverse(); path[0] = { x: from.x, z: from.z };
        // buang titik tengah yang segaris supaya jalannya mulus
        return path.filter((p, k) => k === 0 || k === path.length - 1
          || Math.abs((p.x - path[k - 1].x) * (path[k + 1].z - p.z) - (p.z - path[k - 1].z) * (path[k + 1].x - p.x)) > 1e-6);
      }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        const a = i + di, b = j + dj; if ((!di && !dj) || a < 0 || b < 0 || a >= W || b >= H) continue;
        const m = b * W + a; if (done[m]) continue;
        const c = cost[n] + (di && dj ? 1.414 : 1) * CELL; if (c >= cost[m]) continue;
        if (solid(a, b) || (di && dj && (solid(a, j) || solid(i, b)))) continue;
        cost[m] = c; prev[m] = n; push(c + gap(cx(a), cz(b), target), m);
      }
    }
    return null;
  }

  /* o: { label, x, z, hw, hd, h, kind: 'box'|'build', rec?, arrive() -> 'retry' bila belum bisa, working() -> masih bekerja, cancel() } */
  function create(ctx) {
    const { T, scene } = ctx;
    const orders = [];
    const box = (w, h, d, color, x, y, z, par) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color, roughness: 0.85 }));
      m.position.set(x, y, z); m.castShadow = true; par.add(m); return m;
    };
    const dispose = (g) => {
      scene.remove(g);
      g.traverse((o) => { if (o.geometry && !o.isSprite) o.geometry.dispose(); if (o.material) { if (o.isSprite && o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    };

    function marker(o) {
      const g = new T.Group(); g.position.set(o.x, 0, o.z);
      const h = o.h || 0.8, geo = new T.BoxGeometry((o.hw || 0.4) * 2, h, (o.hd || 0.4) * 2);
      const edges = new T.LineSegments(new T.EdgesGeometry(geo), new T.LineBasicMaterial({ color: 0xfacc15 })); edges.position.y = h / 2; g.add(edges); geo.dispose();
      const c = document.createElement('canvas'); c.width = 512; c.height = 64;
      const d = c.getContext('2d'); d.fillStyle = 'rgba(8,14,24,.85)'; d.fillRect(0, 0, 512, 64); d.fillStyle = '#fde68a'; d.font = '700 30px Segoe UI, sans-serif'; d.textAlign = 'center'; d.textBaseline = 'middle';
      d.fillText('Menunggu tukang · ' + o.label, 256, 34, 500);
      const s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c) })); s.scale.set(2.4, 0.3, 1); s.position.y = h + 0.35; g.add(s);
      scene.add(g); return g;
    }

    // barang bawaan: kardus untuk perabot, bata & balok untuk bangunan
    function cargo(w, kind) {
      const g = new T.Group(), y = ctx.eye - 0.72;
      if (kind === 'build') {
        [-0.1, 0.1].forEach((x) => box(0.16, 0.06, 1.3, 0xb07a45, x, y - 0.02, -0.42, g));
        [-0.18, 0, 0.18].forEach((x) => box(0.16, 0.09, 0.2, 0xb4503a, x, y + 0.06, -0.42, g));
      } else {
        box(0.52, 0.4, 0.42, 0xc49a63, 0, y, -0.45, g);
        box(0.08, 0.41, 0.43, 0x8b6a3f, 0, y, -0.45, g);
      }
      w.g.add(g); return g;
    }

    function order(o) {
      const w = ctx.make();
      const from = ctx.gate, reach = o.kind === 'build' ? 1 : 0.9, min = o.kind === 'build' ? 0.4 : 0;
      // tukang bangunan tidak melintasi lahan yang akan dibangun
      const blocked = o.kind === 'build' ? (x, z) => gap(x, z, o) < 0.3 || ctx.blocked(x, z) : ctx.blocked;
      const path = findPath(blocked, from, o, min, reach) || [{ x: from.x, z: from.z }, { x: o.x, z: o.z + (o.hd || 0) + 0.7 }];
      const job = { o, w, path, i: 1, x: from.x, z: from.z, yaw: 0, bob: 0, t: 0, wait: 0, state: 'walk', cargo: cargo(w, o.kind), marker: marker(o), tool: null };
      orders.push(job); pose(job, false); ctx.changed();
      return job;
    }

    function pose(j, moving) {
      ctx.pose(j.w, j.x, j.z, j.yaw, moving, j.bob);
      const arms = j.w.parts.arms;
      if (j.cargo && j.cargo.parent === j.w.g) arms.forEach((a, i) => { a.rotation.x = 1.15; a.rotation.z = i ? -0.1 : 0.1; });
      else if (j.tool) arms[1].rotation.x = 1.3 + Math.sin(j.t * 11) * 0.7;
    }

    function walk(j, dt) {
      let left = SPEED * dt;
      while (left > 0 && j.i < j.path.length) {
        const to = j.path[j.i], dx = to.x - j.x, dz = to.z - j.z, d = Math.hypot(dx, dz);
        if (d > 0.01) j.yaw = Math.atan2(-dx, -dz);
        if (d <= left) { j.x = to.x; j.z = to.z; left -= d; j.i++; } else { j.x += (dx / d) * left; j.z += (dz / d) * left; left = 0; }
      }
      j.bob += dt * 7;
      if (ctx.door) ctx.door(j.x, j.z);
      return j.i >= j.path.length;
    }

    const face = (j) => { j.yaw = Math.atan2(j.x - j.o.x, j.z - j.o.z); };
    function settle(j) {
      if (j.marker) { dispose(j.marker); j.marker = null; }
      if (j.cargo) { j.w.g.remove(j.cargo); dispose(j.cargo); j.cargo = null; }
    }
    function leave(j) {
      settle(j); j.tool = null;
      const arm = j.w.parts.arms[1], hammer = arm.getObjectByName('hammer'); if (hammer) { arm.remove(hammer); dispose(hammer); }
      j.path = j.path.slice().reverse(); j.i = 1; j.state = 'back';
    }
    function hammer(j) {
      const g = new T.Group(); g.name = 'hammer';
      box(0.04, 0.04, 0.34, 0x8a5a2b, 0, -0.4, -0.14, g); box(0.16, 0.09, 0.09, 0x6b7280, 0, -0.4, -0.32, g);
      j.w.parts.arms[1].add(g); j.tool = g;
    }

    // true = kerja selesai atau batal, false = masih menunggu
    function handOver(j) {
      j.o.delivered = true;
      const res = j.o.arrive();
      if (res === 'retry') { j.o.delivered = false; return false; }
      return true;
    }

    function step(j, dt) {
      j.t += dt;
      if (j.state === 'walk') {
        if (walk(j, dt)) { j.state = j.o.kind === 'build' ? 'call' : 'unpack'; j.t = 0; face(j); ctx.sfx.click(); }
        pose(j, j.state === 'walk');
      } else if (j.state === 'unpack') {
        pose(j, false);
        if (j.t >= UNPACK) { handOver(j); leave(j); ctx.sfx.toggle(); }
      } else if (j.state === 'call') {
        pose(j, false); j.wait -= dt;
        if (j.wait <= 0) {
          if (handOver(j)) { settle(j); hammer(j); j.state = 'work'; } else j.wait = RETRY;
        }
      } else if (j.state === 'work') {
        pose(j, false);
        if (!j.o.working || !j.o.working()) leave(j);
      } else {
        const out = walk(j, dt); pose(j, !out);
        if (out) return false;
      }
      return true;
    }

    // true = ada tukang yang sedang bergerak, layar perlu digambar ulang
    function update(dt) {
      if (!orders.length) return false;
      for (let i = orders.length - 1; i >= 0; i--) {
        if (!step(orders[i], dt)) { dispose(orders[i].w.g); orders.splice(i, 1); }
      }
      return true;
    }

    function drop(j) { settle(j); dispose(j.w.g); orders.splice(orders.indexOf(j), 1); }
    // batalkan pesanan (sesuai filter) tanpa menyerahkan barangnya
    function cancel(filter) {
      orders.slice().filter((j) => !filter || filter(j.o)).forEach((j) => { if (!j.o.delivered && j.o.cancel) j.o.cancel(); drop(j); });
      ctx.changed();
    }
    // serahkan semua pesanan saat itu juga (mis. sebelum pindah rumah)
    function flush() {
      orders.slice().forEach((j) => { if (!j.o.delivered && !handOver(j) && j.o.cancel) j.o.cancel(); drop(j); });
      ctx.changed();
    }

    return {
      order, update, cancel, flush,
      // perabot yang sudah dibeli tapi belum sampai, supaya ikut tersimpan
      records: () => orders.filter((j) => j.o.rec && !j.o.delivered).map((j) => j.o.rec),
    };
  }

  const api = { findPath, create };
  if (typeof window !== 'undefined') window.DDDelivery = api;
  if (typeof module !== 'undefined') module.exports = api;
})();
