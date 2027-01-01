const test = require('node:test');
const assert = require('node:assert');
const P = require('../party.js');
const C = require('../cook3d.js');
const T = require('../lib/three.min.js');

test('setiap langkah resep punya adegan 3D sampai hidangan tersaji', () => {
  for (const [id, recipe] of Object.entries(P.RECIPES)) {
    const e = { g: new T.Group() }, s = P.newCooking();
    const o = () => ({ dt: 0.05, open: true, live: true, stock: () => ({ tomat: 1, wortel: 1, ikan: 1, bunga: 1 }), steps: s.recipe ? recipe.steps : [] });
    C.draw(T, e, s, o());
    const parts = e.g.getObjectByName('cook3d').userData.parts;
    assert.ok(P.cookOp(s, { a: 'start', recipe: id }));
    for (let i = 0; i < 80 && s.recipe; i++) {
      const stage = C.stageOf(recipe.steps[s.i]);
      C.draw(T, e, s, o());
      if (stage === 'cut' || stage === 'peel') assert.ok(parts.knife.visible, id);
      if (stage === 'boil') assert.ok(parts.soup.visible && parts.firePot.visible, id);
      if (stage === 'grill') assert.ok(parts.pan.visible && parts.firePan.visible, id);
      if (stage === 'blend') assert.ok(parts.blender.visible, id);
      const step = recipe.steps[s.i];
      if (step.sec) P.cookStep(s, step.sec);
      P.cookOp(s, { a: 'tap' });
    }
    C.draw(T, e, s, o());
    assert.ok(parts.dish[id].visible, id);
    assert.ok(!parts.firePan.visible && !parts.firePot.visible);
  }
});

test('dapur dibereskan setelah ditutup; hidangan tetap tersaji sebentar', () => {
  const e = { g: new T.Group() }, s = P.newCooking();
  const o = (open, dt = 0.05) => ({ dt, open, live: open, stock: () => ({}), steps: [] });
  assert.strictEqual(C.draw(T, e, s, o(false)), false);
  C.draw(T, e, s, o(true));
  assert.strictEqual(C.draw(T, e, s, o(false)), true);
  assert.strictEqual(e.g.children.length, 0);
  C.draw(T, e, s, o(true));
  Object.assign(s, { result: 'sup', served: 1 });
  C.draw(T, e, s, o(true));
  C.draw(T, e, s, o(false, 5));
  assert.strictEqual(e.g.children.length, 1);
  C.draw(T, e, s, o(false, 30));
  C.draw(T, e, s, o(false));
  assert.strictEqual(e.g.children.length, 0);
});
