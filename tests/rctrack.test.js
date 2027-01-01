const test = require('node:test');
const assert = require('node:assert');
const R = require('../rc.js');

// belokan balik, titik berdekatan lalu berjauhan, dan zig-zag
const nasty = {
  hairpin: [[0, 0], [4, 0], [4.9, 0.45], [4, 0.9], [0, 0.9], [-1, 0.45]],
  zigzag: [[0, 0], [1, 2], [2, 0], [3, 2], [4, 0], [5, 2], [6, -2], [0, -2]],
  uneven: [[0, 0], [6, 0], [6.9, 0.1], [6.9, 1], [0, 5]],
};

const radiusOf = (path) => Math.min(...path.map((b, i) => {
  const a = path[(i - 1 + path.length) % path.length], c = path[(i + 1) % path.length];
  const ux = b[0] - a[0], uz = b[1] - a[1], vx = c[0] - b[0], vz = c[1] - b[1];
  const turn = Math.abs(Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz));
  return turn < 1e-6 ? Infinity : (Math.hypot(ux, uz) + Math.hypot(vx, vz)) / 2 / turn;
}));

test('tikungan tajam dibulatkan dan tepi jalan tidak terlipat', () => {
  for (const [name, pts] of Object.entries(nasty)) {
    const path = R.pathOf(pts, R.W);
    assert.ok(radiusOf(path) > R.W / 2, name + ': jari-jari ' + radiusOf(path));
    R.edgesOf(path, R.W).forEach((edge) => edge.forEach((p, i) => {
      const q = edge[(i + 1) % edge.length], dx = q[0] - p[0], dz = q[1] - p[1];
      const a = path[i], b = path[(i + 1) % path.length];
      // ruas tepi tidak boleh berjalan mundur terhadap garis tengah
      assert.ok(dx * (b[0] - a[0]) + dz * (b[1] - a[1]) > -1e-3, name + ': tepi mundur di sampel ' + i);
    }));
  }
});

const square = [[0, 0, 0], [6, 0, 1], [6, 6, 1], [0, 6, 0]];
// tengah sisi kanan yang layang (kurvanya menggembung keluar dari garis lurus)
const side = () => { const path = R.pathOf(square), i = R.nearest(path, 8, 3).i; return { i, x: path[i][0], z: path[i][1] }; };

test('tinggi titik disimpan, dibatasi, dan jalan naik mulus', () => {
  const track = R.cleanTrack({ pts: [[0, 0], [6, 0, 9], [6, 6, -1], [0, 6, 0.5]] });
  assert.deepStrictEqual(track.pts, [[0, 0], [6, 0, R.MAXH], [6, 6], [0, 6, 0.5]]);
  const path = R.pathOf(square);
  path.forEach((q, i) => assert.ok(Math.abs(q[2] - path[(i + 1) % path.length][2]) < 0.08, 'tanjakan melompat di ' + i));
  assert.strictEqual(R.levelAt(path, side().x, side().z, R.W), 1);
  assert.strictEqual(R.levelAt(path, 3, 3, R.W), 0);
});

test('potongan di jalan layang tidak mengenai mobil di kolongnya', () => {
  const { i, x, z } = side(), track = R.trackOf({ pts: square, oils: [[x, z]] });
  assert.deepStrictEqual(track.levels.oils, [1]);
  const hit = (prog) => require('../rcfx.js').touching(track, { x, z, prog }, 0);
  assert.deepStrictEqual(hit(i), ['oils', 0]);
  assert.strictEqual(hit(0), null);
});
