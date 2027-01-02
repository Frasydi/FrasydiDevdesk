/* Mode debug culling (F3): kamera luar melihat hanya apa yang digambar kamera pemain.
   Culling, LOD, dan lampu tetap dihitung dari kamera pemain; pandangan aslinya tampil di pojok. */
(() => {
  const VIEWS = [['ikut', 'Orang ketiga'], ['diam', 'Kamera diam'], ['atas', 'Tampak atas']];
  const drawable = (o) => o.isMesh || o.isPoints || o.isLine || o.isSprite;

  const trisOf = (o) => {
    const g = o.geometry; if (!o.isMesh || !g || !g.attributes.position) return 0;
    return Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  };

  // sembunyikan (lewat layers, agar anak objek dan lampu tidak ikut hilang) semua yang tidak digambar kamera ini
  function cull(T, root, camera) {
    camera.updateMatrixWorld();
    const frustum = new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const masked = [], s = { drawn: 0, total: 0, tris: 0 };
    root.traverse((o) => { if (drawable(o)) s.total++; });
    const walk = (o) => {
      if (!o.visible) return;
      if (drawable(o) && o.layers.test(camera.layers)) {
        if (!o.frustumCulled || (o.isSprite ? frustum.intersectsSprite(o) : frustum.intersectsObject(o))) { s.drawn++; s.tris += trisOf(o); }
        else { masked.push([o, o.layers.mask]); o.layers.mask = 0; }
      }
      o.children.forEach(walk);
    };
    walk(root);
    s.restore = () => masked.forEach(([o, m]) => { o.layers.mask = m; });
    return s;
  }

  function create(T, renderer, scene, opt) {
    let on = false, view = 0, dist = 7, frozen = null, helper = null, ui = null, shown = false, textAt = 0;
    const ext = new T.PerspectiveCamera(60, 1, 0.1, 300), eye = new T.PerspectiveCamera();

    const overlay = () => {
      if (ui) return ui;
      const box = document.createElement('div'), title = document.createElement('b'), info = document.createElement('span'), pip = document.createElement('canvas');
      box.id = 'dbgview'; box.append(pip, title, info); document.body.append(box);
      return (ui = { box, title, info, pip });
    };
    const hide = () => { if (shown) { ui.box.style.display = 'none'; shown = false; } };
    const toggle = () => { on = !on; frozen = null; if (!on) hide(); };
    const next = () => { view = (view + 1) % VIEWS.length; if (VIEWS[view][0] !== 'diam') frozen = null; };

    addEventListener('keydown', (e) => {
      if ((e.key !== 'F3' && e.key !== 'F4') || e.ctrlKey || e.altKey || e.metaKey || !opt.canUse() || (e.key === 'F4' && !on)) return;
      e.preventDefault(); if (e.repeat) return;
      if (e.key === 'F3') toggle(); else next();
      opt.changed(on, on ? VIEWS[view][1] : '');
    });
    addEventListener('wheel', (e) => {
      if (!on || !opt.wheelFree(e)) return;
      e.stopImmediatePropagation();
      dist = Math.min(40, Math.max(2, dist * (e.deltaY < 0 ? 0.88 : 1.14)));
    }, { capture: true, passive: true });

    function place(camera, player) {
      const id = VIEWS[view][0];
      let at = { x: player.x, y: player.y + 1, z: player.z, yaw: player.yaw };
      if (id === 'diam') at = frozen || (frozen = at);
      const pitch = id === 'atas' ? 1.5607 : 0.9, yaw = id === 'atas' ? 0 : at.yaw, cp = Math.cos(pitch);
      ext.position.set(at.x + Math.sin(yaw) * cp * dist, at.y + Math.sin(pitch) * dist, at.z + Math.cos(yaw) * cp * dist);
      ext.lookAt(at.x, at.y, at.z);
      if (ext.aspect !== camera.aspect) { ext.aspect = camera.aspect; ext.updateProjectionMatrix(); }
      ext.layers.mask = camera.layers.mask; ext.updateMatrixWorld();
    }

    // dipanggil tepat setelah render utama; o = { player, show: objek tambahan yang ditampilkan, hidden: objek yang disembunyikan dari kamera luar }
    function render(camera, o) {
      const { box, title, info, pip } = overlay(), cv = renderer.domElement;
      if (!shown) { box.style.display = 'block'; shown = true; }
      // salin pandangan pemain sebelum kanvas ditimpa
      const w = 320, h = Math.max(1, Math.round((w * cv.height) / cv.width));
      if (pip.width !== w || pip.height !== h) { pip.width = w; pip.height = h; }
      pip.getContext('2d').drawImage(cv, 0, 0, w, h);

      const s = cull(T, scene, camera), masked = [], was = o.show.map((g) => g.visible);
      o.hidden.forEach((g) => g.traverse((m) => { if (drawable(m)) { masked.push([m, m.layers.mask]); m.layers.mask = 0; } }));
      o.show.forEach((g) => { g.visible = true; });

      if (!helper) {
        eye.far = 8; helper = new T.CameraHelper(eye); helper.frustumCulled = false; helper.raycast = () => {};
        helper.material.depthTest = false; helper.material.toneMapped = false; helper.renderOrder = 20;
      }
      eye.fov = camera.fov; eye.aspect = camera.aspect; eye.near = camera.near; eye.updateProjectionMatrix();
      camera.matrixWorld.decompose(eye.position, eye.quaternion, eye.scale); eye.updateMatrixWorld(); helper.update();
      scene.add(helper);

      place(camera, o.player);
      const sm = renderer.shadowMap.autoUpdate, pend = renderer.shadowMap.needsUpdate;
      renderer.shadowMap.autoUpdate = renderer.shadowMap.needsUpdate = false;
      renderer.render(scene, ext);
      renderer.shadowMap.autoUpdate = sm; renderer.shadowMap.needsUpdate = pend;

      scene.remove(helper);
      o.show.forEach((g, i) => { g.visible = was[i]; });
      masked.reverse().forEach(([m, k]) => { m.layers.mask = k; });
      s.restore();

      const now = performance.now();
      if (now - textAt > 250) {
        textAt = now;
        title.textContent = 'Debug culling: ' + VIEWS[view][1];
        info.textContent = s.drawn + ' / ' + s.total + ' mesh digambar · ' + Math.round(s.tris / 1000) + ' rb segitiga · F4 ganti kamera · scroll jarak · F3 keluar';
      }
    }

    return { get on() { return on; }, render, hide };
  }

  const api = { cull, create };
  if (typeof module !== 'undefined') module.exports = api; else window.DDDebugView = api;
})();
