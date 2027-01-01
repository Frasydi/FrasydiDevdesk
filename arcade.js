/* Mesin arcade: menu pilihan game (Ular, Tetris, Fighting) di satu panggung 3D. */
(() => {
  const GAMES = [
    ['ular', 'Ular', 'Makan dan jangan tabrak', '#15803d'],
    ['tetris', 'Tetris', 'Sendiri atau mabar sampai 4 orang', '#7c3aed'],
    ['fighting', 'Fighting', '7 petarung, lawan CPU atau 2 pemain', '#b91c1c'],
  ];
  let net = null;
  const tetrisNet = () => (net ||= window.DDTetris.createNet({ net: () => window.DDMulti, now: () => Date.now() }));

  // o: { muted(), store }
  function page(ctl, o) {
    let game = null, id = '';
    const beep = (f, sec) => { if (!o.muted()) window.DDPlay.tone(f, { type: 'square', sec, vol: 0.06 }); };
    const make = {
      ular: () => window.DDPlay.arcade(ctl, o),
      tetris: () => window.DDTetris.page(ctl, { ...o, beep, net: tetrisNet() }),
      fighting: () => window.DDFighterUI.page(ctl, { ...o, beep }),
    };
    const leave = () => { if (game && game.leave) game.leave(); game = null; id = ''; };
    const choose = (k) => { leave(); id = k; game = make[k](); };

    function draw(ui) {
      if (!game) {
        ui.label('menu-title', 'Mesin Arcade — pilih game', { y: 230, w: 520, h: 60, size: 30 });
        GAMES.forEach(([k, name, about, color], i) => {
          const x = (i - 1) * 320;
          ui.button('menu-' + k, { x, y: 30, w: 290, h: 180, d: 40, size: 48, label: name, color, onClick: () => choose(k) });
          ui.label('menu-about-' + k, about, { x, y: -100, w: 300, h: 40, size: 16, color: '#aab1cc' });
        });
        ui.label('menu-hint', 'Tekan 1, 2, atau 3 · Esc untuk berdiri', { y: -220, w: 420, h: 36, size: 17, color: '#aab1cc' });
        return;
      }
      game.draw(ui);
      // di tengah pertarungan tombol ini berada di bawah bar darah
      const fighting = id === 'fighting';
      ui.button('menu-back', { x: fighting ? 440 : 430, y: fighting ? 185 : 290, w: 100, h: 36, size: 16, label: '← Menu', onClick: leave });
    }

    return {
      id: 'arcade', size: [1000, 640], tilt: 0.16, refresh: 0.001, draw,
      onKey(e) {
        if (game) return game.onKey(e);
        const pick = GAMES[+e.key - 1];
        if (!pick) return false;
        choose(pick[0]);
        return true;
      },
      onKeyUp(e) { if (game && game.onKeyUp) game.onKeyUp(e); },
      onBlur() { if (game && game.onBlur) game.onBlur(); },
      onClose: leave,
    };
  }

  const receive = (msg) => { if (window.DDTetris) tetrisNet().receive(msg); };

  const api = { page, receive, GAMES };
  if (typeof window !== 'undefined') window.DDArcade = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
