/* Kamera Game: aplikasi di komputer dalam game. Karaktermu jadi webcam yang bisa dipilih di Chrome/Zoom/Discord. */
(() => {
  if (!window.dd || !window.dd.cam || !window.DDVcam) return;
  const h = DD.h, V = window.DDVcam;
  const el = h('div', { class: 'cust cam' });
  const view = h('canvas', { class: 'cam-view', width: V.W, height: V.H }), g = view.getContext('2d');
  const info = h('div', { class: 'cam-info' }), actions = h('div', { class: 'cam-row' }), emotes = h('div', { class: 'cam-row' });
  let status = null, busy = '', shown = false;

  const draw = (src) => g.drawImage(src, 0, 0);
  const btn = (icon, label, onclick, cls) => h('button', { class: cls || '', disabled: busy ? 'disabled' : null, onclick }, ...DDIcon.label(icon, label));

  async function setup(install) {
    busy = install ? 'Memasang driver… setujui permintaan izin admin.' : 'Melepas driver…';
    render();
    try {
      if (!install) await V.setSys(false);
      status = await (install ? dd.cam.install() : dd.cam.uninstall());
      App.toast(install ? 'Driver terpasang. Restart Chrome/Zoom yang sedang terbuka.' : 'Driver dilepas');
    } catch (e) { App.toast(String(e.message || e).replace(/^.*Error: /, '')); }
    busy = '';
    render();
  }

  function render() {
    const s = V.sys, ready = status && status.installed;
    let text = 'Memeriksa driver…';
    if (busy) text = busy;
    else if (status && !status.supported) text = status.reason;
    else if (status && !ready) text = 'Driver "Kamera Game" belum terpasang. Cukup sekali, butuh izin admin.';
    else if (ready && s.error) text = 'Gagal mengirim video: ' + s.error;
    else if (ready && !s.on) text = 'Siap. Nyalakan, lalu pilih kamera "Kamera Game" di Chrome/Zoom/Discord.';
    else if (ready) text = s.wanted ? 'Sedang dipakai aplikasi lain.' : 'Menyala. Pilih kamera "Kamera Game" di aplikasi meeting-mu.';
    info.textContent = text;
    actions.replaceChildren(...[
      ready && btn('camera', s.on ? 'Matikan' : 'Nyalakan', () => V.setSys(!V.sys.on).catch((e) => App.toast(e.message)), s.on ? '' : 'on'),
      status && status.supported && !ready && btn('package', 'Pasang driver', () => setup(true), 'on'),
      ready && !s.on && btn('x', 'Lepas driver', () => setup(false)),
    ].filter(Boolean));
    const room = window.DDRoom;
    emotes.replaceChildren(...(s.on && room && room.emote
      ? [['hand', 'Lambai', 'wave'], ['thumb', 'Jempol', 'thumbsup'], ['laugh', 'Ketawa', 'laugh'], ['nod', 'Angguk', 'nod']].map(([i, l, id]) => btn(i, l, () => room.emote(id)))
      : []));
  }

  el.append(view, info, actions, emotes,
    h('div', { class: 'muted' }, 'Webcam asli tidak dibuka. Mic hanya dipakai untuk gerak mulut saat kamera dibaca. Selagi menyala, menutup jendela hanya menyembunyikan aplikasi ke tray.'));
  el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
  document.getElementById('panel').append(el);
  V.onChange(() => { if (shown) render(); });

  window.DDPanels = window.DDPanels || {};
  window.DDPanels.camera = {
    el,
    show() {
      shown = true; el.classList.add('on'); V.setPreview(draw); render();
      dd.cam.status().then((s) => { status = s; render(); }).catch((e) => { info.textContent = e.message; });
    },
    hide() { shown = false; el.classList.remove('on'); V.setPreview(null); },
  };
})();
