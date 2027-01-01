/* Senjata balapan RC: 10 cara serang × 10 elemen, ditambah perisai dan turbo, masing-masing berikon SVG. */
(() => {
  // [kunci, nama, bobot muncul di kotak, cara kerja, gambar ikon pada bidang 24x24]
  const WAYS = [
    ['rudal', 'Rudal', 3, 'Mengejar mobil di depan', '<path d="M20 4c-5 0-9 3-11 8l3 3c5-2 8-6 8-11zM8 12l-4 1 3-4 4-1zM12 16l-1 4 4-3 1-4zM7 15l-3 5 5-3z"/>'],
    ['peluru', 'Peluru', 3, 'Lurus dan sangat cepat', '<path d="M11 7h5c3 0 5 2 5 5s-2 5-5 5h-5zM2 8h7v2H2zM3 11h6v2H3zM2 14h7v2H2z"/>'],
    ['sebar', 'Sebar', 2, 'Tiga tembakan menyebar', '<path d="M4 12a2.5 2.5 0 1 0 0.01 0zM7 11l11-8 2 3-11 7zM8 13h12v3H8zM8 16l11 6 1-3-11-6z"/>'],
    ['jebakan', 'Genangan', 3, 'Ditinggalkan di belakang', '<path d="M12 5c4 0 3 4 7 5s4 5 0 6-3 4-8 3-9 0-9-4 3-3 3-6 3-4 7-4z"/>'],
    ['ranjau', 'Ranjau', 3, 'Meledak saat diinjak', '<path d="M12 7a7 7 0 1 0 0.01 0zM11 2h2v4h-2zM2 13h3v2H2zM19 13h3v2h-3zM4 6l1.500-1.500 3 3L7 9zM20 6l-1.500-1.500-3 3L17 9zM10 21h4v2h-4z"/>'],
    ['deret', 'Ranjau Deret', 2, 'Tiga jebakan berderet', '<path d="M4 9a3.5 3.5 0 1 0 0.01 0zM12 9a3.5 3.5 0 1 0 0.01 0zM20 9a3.5 3.5 0 1 0 0.01 0z"/>'],
    ['lempar', 'Lemparan', 2, 'Dilempar jauh ke depan', '<path d="M2 20C4 6 14 2 19 10l2-2v8h-8l3-3c-4-6-9-3-11 7z"/>'],
    ['gelombang', 'Gelombang', 2, 'Mengenai semua di sekitar', '<path d="M12 9a3 3 0 1 0 0.01 0zM12 4a8 8 0 1 0 0.01 0zm0 2a6 6 0 1 1-0.01 0zM12 1a11 11 0 1 0 0.01 0zm0 1.5a9.500 9.500 0 1 1-0.01 0z"/>'],
    ['sambar', 'Sambaran', 1, 'Langsung menyambar lawan di depan', '<path d="M12 5a7 7 0 1 0 0.01 0zm0 2.5a4.500 4.500 0 1 1-0.01 0zM11 1h2v7h-2zM11 16h2v7h-2zM1 11h7v2H1zM16 11h7v2h-7z"/>'],
    ['badai', 'Badai', 0.5, 'Mengenai semua lawan', '<path d="M7 14a5 5 0 0 1 1-10 6 6 0 0 1 11 2 4 4 0 0 1-1 8zM7 16h2l-2 6H5zM12 16h2l-2 6h-2zM17 16h2l-2 6h-2z"/>'],
  ];
  // [kunci, nama, warna, akibat, gambar ikon]
  const ELEMENTS = [
    ['api', 'Api', '#ea580c', 'terbakar', '<path d="M12 2c1 5 7 7 7 13a7 7 0 0 1-14 0c0-3 2-5 3-6 0 2 1 3 2 3 2-3 0-6 2-10z"/>'],
    ['es', 'Es', '#0891b2', 'membeku', '<path d="M11 2h2v7l5-5 1.500 1.500-5 5H22v3h-7.500l5 5L18 20l-5-5v7h-2v-7l-5 5-1.500-1.500 5-5H2v-3h7.500l-5-5L6 4l5 5z"/>'],
    ['petir', 'Petir', '#ca8a04', 'tersetrum dan melambat', '<path d="M14 1L4 14h6l-2 9 12-14h-7z"/>'],
    ['oli', 'Oli', '#4c1d95', 'tergelincir berputar', '<path d="M12 2c3 6 7 9 7 13a7 7 0 0 1-14 0c0-4 4-7 7-13z"/>'],
    ['lumpur', 'Lumpur', '#78350f', 'terjebak lumpur', '<path d="M3 15c0-3 3-3 4-5s5-5 7-1 7 1 7 6-4 7-9 7-9-3-9-7zM6 4a2 2 0 1 0 0.01 0zM18 3a2.500 2.500 0 1 0 0.01 0z"/>'],
    ['bom', 'Bom', '#b91c1c', 'terpental ledakan', '<path d="M10 8a7 7 0 1 0 0.01 0zM13 6l3-3 3 3-3 3zM18 3l1-2 1 2 2 1-2 1-1 2z"/>'],
    ['angin', 'Angin', '#0f766e', 'terlempar ke udara', '<path d="M2 7h11a3 3 0 1 0-3-3h3a1 1 0 1 1 1 1H2zM2 11h17a3 3 0 1 1-3 4h3zM2 16h9a3 3 0 1 1-3 4h3a1 1 0 1 0 0-2H2z"/>'],
    ['racun', 'Racun', '#15803d', 'setirnya terbalik', '<path d="M12 2a9 8 0 0 0-5 14v4h2v-2h2v3h2v-3h2v2h2v-4a9 8 0 0 0-5-14zM8.500 8a2.500 2.500 0 1 0 0.01 0zm7 0a2.500 2.500 0 1 0 0.01 0z" fill-rule="evenodd"/>'],
    ['magnet', 'Magnet', '#be185d', 'tertarik mundur', '<path d="M4 3h5v10a3 3 0 0 0 6 0V3h5v10a8 8 0 0 1-16 0zM4 6h5v2H4zm11 0h5v2h-5z" fill-rule="evenodd"/>'],
    ['kerdil', 'Kerdil', '#1d4ed8', 'mengecil dan lemah', '<path d="M3 3l5 5 2-2v7H3l2-2-5-5zM21 3l-5 5-2-2v7h7l-2-2 5-5zM3 21l5-5 2 2v-7H3l2 2-5 5zM21 21l-5-5-2 2v-7h7l-2 2 5 5z"/>'],
  ];
  const SELF = [
    ['perisai', 'Perisai', '#0e7490', 'Menahan satu serangan selama 6 detik', '<path d="M12 2l9 3v7c0 5-4 8-9 10-5-2-9-5-9-10V5z"/>'],
    ['turbo', 'Turbo', '#d97706', 'Melesat cepat sesaat', '<path d="M3 4l9 8-9 8v-5l3-3-3-3zM12 4l10 8-10 8v-5l3-3-3-3z"/>'],
  ];

  const LIST = {};
  WAYS.forEach(([way, wayName, weight, how, art]) => ELEMENTS.forEach(([el, elName, color, effect, badge]) => {
    LIST[way + '-' + el] = { id: way + '-' + el, way, el, name: wayName + ' ' + elName, desc: how + ', korban ' + effect, color, weight: weight / ELEMENTS.length, art, badge };
  }));
  SELF.forEach(([id, name, color, desc, art]) => { LIST[id] = { id, way: id, el: null, name, desc, color, weight: 2.5, art, badge: '' }; });
  const get = (id) => (Object.prototype.hasOwnProperty.call(LIST, id) ? LIST[id] : null);
  const colorOf = (el) => { const e = ELEMENTS.find((x) => x[0] === el); return e ? e[2] : '#ef4444'; };
  // yang memimpin tidak mendapat serangan jarak jauh/turbo, supaya yang tertinggal bisa menyusul
  function pick(leader, rnd) {
    const pool = Object.values(LIST).filter((w) => !leader || !['sambar', 'badai', 'turbo'].includes(w.way));
    let left = rnd() * pool.reduce((sum, w) => sum + w.weight, 0);
    return (pool.find((w) => (left -= w.weight) < 0) || pool[pool.length - 1]).id;
  }
  function icon(id, size = 48) {
    const w = get(id);
    if (!w) return '';
    const main = w.el ? 'translate(5 5) scale(1.35)' : 'translate(8 8) scale(1.35)';
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="${size}" height="${size}" role="img" aria-label="${w.name}">`
      + `<rect x="1" y="1" width="46" height="46" rx="11" fill="${w.color}" stroke="#fff" stroke-opacity="0.7" stroke-width="2"/>`
      + `<g fill="#fff" transform="${main}">${w.art}</g>`
      + (w.badge ? `<circle cx="36" cy="36" r="10" fill="#0f172a" stroke="${w.color}" stroke-width="2"/><g fill="#fff" transform="translate(29 29) scale(0.58)">${w.badge}</g>` : '')
      + '</svg>';
  }

  const api = { LIST, WAYS, ELEMENTS, get, pick, icon, colorOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.DDWeapons = api;
})();
