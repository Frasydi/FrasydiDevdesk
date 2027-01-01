/* Lampu ruangan: ruangan tidak punya cahaya sendiri, jadi terang hanya bila ada lampu di dalamnya. */
(() => {
  const TYPES = ['lampuplafon', 'lampulantai'];
  const inR = (r, x, z) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1;
  // lamps: [{ x, z }]
  const lit = (room, lamps) => lamps.some((l) => inR(room, l.x, l.z));
  // daya lampu plafon mengikuti luas ruangan
  const ceilingPower = (r) => Math.max(14, Math.min(30, 10 + (r.x1 - r.x0) * (r.z1 - r.z0) * 0.1));
  // pengali cahaya sekitar dan batas eksposur; luar ruangan tidak berubah
  const ambient = (indoor, isLit) => (!indoor ? { light: 1, exposure: Infinity } : isLit ? { light: 0.75, exposure: Infinity } : { light: 0.12, exposure: 0.4 });

  // tata letak bawaan & migrasi: tiap ruangan beratap yang belum punya lampu diberi lampu plafon
  function addDefaults(add, rooms) {
    const lamps = add.filter((a) => TYPES.includes(a.type) && a.p).map((a) => ({ x: a.p[0], z: a.p[1] }));
    const indoor = rooms.filter((r) => !r.open);
    indoor.filter((r) => !lit(r, lamps)).forEach((r) => {
      const x = (r.x0 + r.x1) / 2, z = (r.z0 + r.z1) / 2 - (r.main ? 1.5 : 0);
      add.push({ id: 'w0lampu-' + r.id, type: 'lampuplafon', p: [x, z, 0, 0] });
    });
    // lampu lantai pelengkap di ruang tamu dan kamar tidur
    [['w0lantai-tamu', -7.4, 5.4], ['w0lantai-tidur', -13.5, 1.6]].forEach(([id, x, z]) => {
      if (indoor.some((r) => inR(r, x, z)) && !add.some((a) => a.id === id)) add.push({ id, type: 'lampulantai', p: [x, z, 0, 0] });
    });
    return add;
  }

  const api = { TYPES, lit, ceilingPower, ambient, addDefaults };
  if (typeof window !== 'undefined') window.DDLamps = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
