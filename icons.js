/* Ikon SVG buatan sendiri untuk DevDesk: kisi 24×24, garis membulat, dengan isian tipis (duotone). */
(() => {
  const circle = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
  const box = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}q${r} 0 ${r} ${r}v${h - 2 * r}q0 ${r} ${-r} ${r}h${2 * r - w}q${-r} 0 ${-r} ${-r}v${2 * r - h}q0 ${-r} ${r} ${-r}z`;
  const face = circle(12, 12, 9), eyes = 'M9 9.6v.6M15 9.6v.6', base = box(6, 18, 12, 3, 1);
  const speaker = 'M4 9.5h3.5L12.5 5v14l-5-4.5H4z', micStand = 'M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7';
  // tiap ikon: [garis, isian]
  const solo = (line) => [line, ''];
  const duo = (shape, extra = '') => [shape + extra, shape];
  const P = {
    'chevron-left': solo('M14.5 6l-6 6 6 6'), 'chevron-right': solo('M9.5 6l6 6-6 6'), 'chevron-down': solo('M6 9.5l6 6 6-6'), 'chevron-up': solo('M6 14.5l6-6 6 6'),
    'arrow-left': solo('M20 12H5M11 6l-6 6 6 6'), 'arrow-right': solo('M4 12h15M13 6l6 6-6 6'), 'arrow-up': solo('M12 20V5M6 11l6-6 6 6'), 'arrow-down': solo('M12 4v15M6 13l6 6 6-6'),
    'rotate-cw': solo('M19 12a7 7 0 1 1-2.2-5.1M17.5 3v4.2h-4.2'), 'rotate-ccw': solo('M5 12a7 7 0 1 0 2.2-5.1M6.5 3v4.2h4.2'),
    refresh: solo('M5 10.5a7 7 0 0 1 12-3.5M17.5 3.5v4h-4M19 13.5a7 7 0 0 1-12 3.5M6.5 20.5v-4h4'),
    undo: solo('M9 5L4.5 9.5 9 14M4.5 9.5H14a5.5 5.5 0 0 1 0 11h-3'),
    x: solo('M6.5 6.5l11 11M17.5 6.5l-11 11'), check: solo('M4.5 12.5l5 5 10-11'), plus: solo('M12 5v14M5 12h14'), minus: solo('M5 12h14'),
    search: duo(circle(10.5, 10.5, 6), 'M15 15l5 5'),
    book: duo('M12 6.5C10 5 7 4.5 3.5 5v13.5c3.500-.5 6.500 0 8.500 1.500 2-1.500 5-2 8.500-1.500V5C17 4.500 14 5 12 6.500z', 'M12 6.500V20'),
    upload: duo('M7 18.500a4.500 4.500 0 0 1-.6-9 6 6 0 0 1 11.600 1.2A3.900 3.900 0 0 1 17 18.500z', 'M12 16v-6M9.500 12.500L12 10l2.500 2.500'),
    expand: solo('M4.5 9V4.5H9M15 4.5h4.5V9M19.5 15v4.5H15M9 19.5H4.5V15'),
    globe: duo(face, 'M3 12h18M12 3c-5 5-5 13 0 18M12 3c5 5 5 13 0 18'),
    wrench: duo('M15 3.5a5.5 5.5 0 0 0-5.3 7L4 16.2a2.2 2.2 0 0 0 3.8 3.8l5.7-5.7a5.5 5.5 0 0 0 7-6.8l-3.3 3.3-3.4-.8-.8-3.4 3.3-3.3a5 5 0 0 0-1.3.2z'),
    warning: duo('M10.3 4.5L2.8 17.8A2 2 0 0 0 4.5 21h15a2 2 0 0 0 1.7-3.2L13.7 4.5a2 2 0 0 0-3.4 0z', 'M12 9.5V14M12 17.2v.2'),
    dot: duo(circle(12, 12, 4.5)), ring: solo(circle(12, 12, 4.5)),
    toolbox: duo(box(3, 8, 18, 12, 2.5), 'M8.5 8V6q0-2 2-2h3q2 0 2 2v2M3 13h18M9.5 11.5v3M14.5 11.5v3'),
    history: duo(circle(12.5, 12, 8), 'M12.5 7.5V12l3 2M2.5 10L4.6 12.5 7 10.5'),
    mic: duo(box(9, 3, 6, 11, 3), micStand), 'mic-off': duo(box(9, 3, 6, 11, 3), micStand + 'M4 4l16 16'),
    hand: duo('M7 13V7a1.5 1.5 0 0 1 3 0V4.5a1.5 1.5 0 0 1 3 0V6a1.5 1.5 0 0 1 3 0v2a1.5 1.5 0 0 1 3 0v6c0 4-2.5 7-6.5 7s-5-2-8-7a1.5 1.5 0 0 1 2.5-1.5z', 'M10 7v4.5M13 6v5.5M16 8v4'),
    stop: duo(box(6, 6, 12, 12, 2.5)),
    screen: duo(box(3, 4, 18, 12.5, 2), 'M12 16.5V20M8 20h8'),
    'screen-share': duo(box(3, 4, 18, 12.5, 2), 'M12 16.5V20M8 20h8M12 13.5v-6M9.5 9.5L12 7l2.5 2.5'),
    'sound-on': duo(speaker, 'M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11'),
    'sound-off': duo(speaker, 'M16 9.5l5 5M21 9.5l-5 5'),
    mouse: duo(box(6.5, 3, 11, 18, 5.5), 'M12 7v4'),
    pencil: duo('M4 20l1-4.5L16 4.5A2.4 2.4 0 0 1 19.5 8L8.5 19z', 'M14 6.5l3.5 3.5'),
    house: duo('M4 11l8-7 8 7v8.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z', 'M9.5 20.5v-6h5v6'),
    pyramid: duo('M12 4l9 14-9 2.5L3 18z', 'M12 4v16.5'),
    user: duo(circle(12, 8, 4), 'M4.5 20.5c1-4.5 4-6 7.5-6s6.5 1.5 7.5 6'),
    users: duo(circle(9, 8.5, 3.5), 'M2.5 20c.8-4 3.3-5.5 6.5-5.5s5.7 1.5 6.5 5.5M15.5 5.5a3.3 3.3 0 0 1 0 6.2M18 15.2c2 .8 3.1 2.3 3.5 4.8'),
    image: duo(box(3, 4, 18, 16, 2.5), circle(8.5, 9, 1.5) + 'M3.5 18l5.5-5 4 3.5 3-2.5 4.5 4'),
    camera: duo('M3 9a2 2 0 0 1 2-2h2.5L9 4.5h6L16.5 7H19a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', circle(12, 13.2, 3.5)),
    trash: duo('M6 7h12l-1 12.5a1.6 1.6 0 0 1-1.6 1.5H8.600A1.6 1.6 0 0 1 7 19.500z', 'M4 7h16M9.5 7V4h5v3M10 11v6M14 11v6'),
    code: solo('M8.5 7l-5 5 5 5M15.5 7l5 5-5 5M13.5 5l-3 14'),
    terminal: duo(box(3, 4, 18, 16, 2.5), 'M7 9l3 3-3 3M12.5 15.5H17'),
    diamond: duo('M12 3l9 9-9 9-9-9z'),
    package: duo('M12 3l8.5 4.5v9L12 21l-8.5-4.5v-9z', 'M3.5 7.5L12 12l8.5-4.5M12 12v9'),
    link: solo('M10 14a4 4 0 0 0 5.7 0l3-3A4 4 0 0 0 13 5.3l-1.2 1.2M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1.2-1.2'),
    folder: duo('M3 6.5A1.5 1.5 0 0 1 4.5 5H9l2.5 2.5h8A1.5 1.5 0 0 1 21 9v9.5a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18.5z'),
    'folder-open': duo('M3 19l3-8h15.5l-3 8z', 'M3 19V6.5A1.5 1.5 0 0 1 4.5 5H9l2.5 2.5H18A1.5 1.5 0 0 1 19.5 9v2'),
    play: duo('M7.5 5.5L19 12 7.5 18.5z'), pause: duo(box(6.5, 5.5, 3.5, 13, 1) + box(14, 5.5, 3.5, 13, 1)),
    'skip-back': duo('M18.5 6v12L9 12z', 'M5.5 6v12'), 'skip-forward': duo('M5.5 6L15 12l-9.5 6z', 'M18.5 6v12'),
    log: duo(box(5, 3, 14, 18, 2), 'M8.5 8h7M8.5 12h7M8.5 16h4'),
    chat: duo('M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-7l-5 3.5V17a2 2 0 0 1-2-2z', 'M8 9h8M8 12.5h5'),
    crown: duo('M4 17L3 7l5 4 4-6.5 4 6.5 5-4-1 10z', 'M5 20.5h14'),
    eye: duo('M2.5 12S6 5.5 12 5.5s9.5 6.5 9.5 6.5-3.5 6.5-9.5 6.5S2.5 12 2.5 12z', circle(12, 12, 3)),
    copy: duo(box(9, 9, 11, 11, 2), 'M5.5 15H5a1.5 1.5 0 0 1-1.5-1.5v-8a2 2 0 0 1 2-2h8A1.5 1.5 0 0 1 15 5v.5'),
    // ekspresi & gerakan
    nod: duo(circle(9, 12, 6), 'M19 5v14M16.8 7.2L19 5l2.2 2.2M16.8 16.8L19 19l2.2-2.2'),
    shake: duo(circle(12, 9, 6), 'M5 19h14M7.2 16.8L5 19l2.2 2.2M16.8 16.8L19 19l-2.2 2.2'),
    clap: duo('M4 20l4.5-11 6.5 6.5z', 'M14 8c0-2 1-3.5 3-4M16 11c1.5-1 3-1 4.5 0M11 6V3.5M19.5 7.5v.2'),
    laugh: duo(face, 'M8 10l1.5-1.2L11 10M13 10l1.5-1.2L16 10M7.5 13.5h9a4.5 4.5 0 0 1-9 0z'),
    smile: duo(face, eyes + 'M8 14.5c2.2 2.7 5.8 2.7 8 0'),
    meh: duo(face, eyes + 'M8.5 15h7'),
    frown: duo(face, eyes + 'M8 16.5c2.2-2.7 5.8-2.7 8 0'),
    angry: duo(face, 'M7.5 8.5l3 1.5M16.5 8.5l-3 1.5M9.5 11.5v.3M14.5 11.5v.3M8.5 16.5c2-2 5-2 7 0'),
    surprise: duo(face, eyes + circle(12, 15.5, 2)),
    think: duo('M7 17a4.5 4.5 0 0 1-.8-8.9 6 6 0 0 1 11.3-.6A4.8 4.8 0 0 1 17 17z', circle(7, 20.5, 1) + 'M9 12.5h.2M12 12.5h.2M15 12.5h.2'),
    question: duo(face, 'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 16.8v.2'),
    thumb: duo('M8 11l3.5-7c1.5 0 2.5 1 2.5 2.5V10h4.5a2 2 0 0 1 2 2.3l-1.2 6.5a2 2 0 0 1-2 1.7H8z', box(3, 11, 5, 9.5, 1)),
    music: duo(circle(7, 18, 2.7) + circle(17, 16, 2.7), 'M9.7 18V6l10-2v12M9.7 9.5l10-2'),
    heart: duo('M12 20c-7-4.5-9-8-9-11.2A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 1.8c0 3.2-2 6.7-9 11.2z'),
    // kebutuhan
    drumstick: duo('M10 14c-2.5-3-2-7 .5-9s6.5-1.7 8.5.8 1.5 6.5-1.5 8.5c-2.2 1.5-5 1.7-6 1.2z', 'M10.5 13.5l-4 4M6.5 17.5a1.7 1.7 0 1 0-2.2.2 1.7 1.7 0 1 0 2 2 1.7 1.7 0 1 0 .2-2.2'),
    drop: duo('M12 3s6.5 7 6.5 11.5a6.5 6.5 0 0 1-13 0C5.5 10 12 3 12 3z', 'M9 15a3 3 0 0 0 2.5 2.8'),
    bolt: duo('M13 2.5l-8 11h6l-1 8 8.5-11.5h-6z'),
    toilet: duo('M5 11h14c0 3.5-2 5.8-4.5 6.5l.8 3.5H8.7l.8-3.5C7 16.8 5 14.5 5 11z', box(6, 3, 5, 8, 1)),
    shower: duo('M6 13a6 6 0 0 1 12 0z', 'M12 7V4.5a2 2 0 0 0-4 0M8 16.5v.5M12 16.5V18M16 16.5v.5M10 20v.5M14 20v.5'),
    moon: duo('M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z'),
    // katalog
    dice: duo(box(4, 4, 16, 16, 3.5), 'M8.5 8.5v.1M15.5 8.5v.1M12 12v.1M8.5 15.5v.1M15.5 15.5v.1'),
    sofa: duo('M3 11a2 2 0 0 1 4 0v2h10v-2a2 2 0 0 1 4 0v7H3z', 'M5 9V7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v2M5 18v2M19 18v2'),
    pot: duo('M5 10h14v7a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z', 'M3 10h18M9 7c-1-1.5 1-2 0-3.5M15 7c-1-1.5 1-2 0-3.5'),
    bed: duo(box(3, 11, 18, 6, 1.5), 'M3 20V5M21 17v3M6.5 11V8.5h5V11'),
    window: duo(box(4, 3, 16, 18, 1.5), 'M12 3v18M4 12h16'),
    lamp: duo('M8 3h8l3 9H5z', 'M12 12v8M8 21h8'),
    cat: duo('M5 10L4.5 3.5 9 6.5q3-1 6 0l4.500-3L19 10c1 1.5 1 3 1 4 0 4.5-3.5 7-8 7s-8-2.5-8-7c0-1 0-2.5 1-4z', 'M9 12.5v.5M15 12.5v.5M11 16l1 1 1-1'),
    tv: duo(box(2.5, 6, 19, 13, 2), 'M8 2.5L12 6l4-3.5'),
    power: solo('M12 3v9M7 6a8 8 0 1 0 10 0'),
    // halaman luar & permainan
    scissors: duo(circle(6, 6.5, 2.5) + circle(6, 17.5, 2.5), 'M8 8l12 9M8 16l12-9'),
    grass: solo('M3 20h18M7 20c0-5-1.5-8-4-10M11 20c0-7 .5-11 2.5-15M13 20c.5-5 3-8.5 7-9.5M9 20c0-3-.5-5-1.5-7'),
    rock: duo('M3 19l3-8 5-4.5 6 2 4 6.5-1.5 4z', 'M11 6.5l1.5 5.5L6 11M12.5 12l8.5 3'),
    clock: duo(face, 'M12 6.5V12l4 2'),
    cloud: duo('M7 18.500a4.500 4.500 0 0 1-.6-9 6 6 0 0 1 11.600 1.2A3.900 3.900 0 0 1 17 18.500z'),
    ball: duo(face, 'M12 8l3.8 2.8-1.45 4.5h-4.7L8.2 10.8zM12 8V3M15.8 10.8l4.7-1.6M14.35 15.3l2.9 4M9.65 15.3l-2.9 4M8.2 10.8L3.5 9.2'),
    trophy: duo('M7 4h10v5a5 5 0 0 1-10 0z', 'M7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 20.5h8M9.5 18h5'),
    target: duo(face, circle(12, 12, 5) + circle(12, 12, 1)),
    // bidak catur
    king: duo('M8 18c-2.5-2.5-4-4.2-4-6.5C4 9.5 5.5 8 7.5 8c2.2 0 3.7 1.5 4.5 3 .8-1.5 2.3-3 4.5-3 2 0 3.5 1.5 3.5 3.5 0 2.3-1.5 4-4 6.500z', base + 'M12 2.5V9M9.8 4.5h4.4'),
    queen: duo('M8 18L5.5 7.5l4 4L12 5l2.5 6.5 4-4L16 18z', base + circle(5.5, 6, 1.2) + circle(12, 3.6, 1.2) + circle(18.5, 6, 1.2)),
    rook: duo('M7 4v4.5h1.5L9 18h6l.5-9.5H17V4h-2.5v2h-1.2V4h-2.600v2H9.5V4z', base),
    bishop: duo('M12 5c3 2.2 4.5 4.6 4.5 7 0 2.3-1.7 3.7-4.5 3.7S7.5 14.3 7.5 12c0-2.4 1.5-4.8 4.5-7z', base + circle(12, 3.5, 1.2) + 'M14 8.5L11 12M10 15.5L9.5 18M14 15.5l.5 2.5'),
    knight: duo('M8 18c0-4 2-5.5 3.5-7L7 12.5 5.5 10l5-4.5.5-2.5 2.5 2c3.7 1.3 5.2 5 4.5 13z', base + 'M11.5 8.2v.2'),
    pawn: duo('M9 18c.4-3 1.2-5.5 3-7.5 1.8 2 2.6 4.5 3 7.5z', base + circle(12, 7.5, 3)),
  };
  const has = (name) => Object.prototype.hasOwnProperty.call(P, name);
  const inner = (name) => {
    const [line, tint] = P[has(name) ? name : 'dot'];
    return (tint ? '<path class="dic-t" d="' + tint + '"/>' : '') + '<path d="' + line + '"/>';
  };
  function DDIcon(name, cls) {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', 'dic' + (cls ? ' ' + cls : '')); s.setAttribute('aria-hidden', 'true');
    s.innerHTML = inner(name);
    return s;
  }
  DDIcon.has = has;
  DDIcon.names = Object.keys(P);
  DDIcon.html = (name) => '<svg class="dic" viewBox="0 0 24 24" aria-hidden="true">' + inner(name) + '</svg>';
  // ikon + teks, untuk dipasang sebagai anak elemen
  DDIcon.label = (name, text) => { const t = document.createElement('span'); t.textContent = text; return [DDIcon(name), t]; };
  DDIcon.set = (el, name, text) => { el.replaceChildren(...(text ? DDIcon.label(name, text) : [DDIcon(name)])); };
  // untuk kanvas (label 3D); (x, y) = titik tengah
  DDIcon.draw = (g, name, x, y, size, color) => {
    if (typeof Path2D === 'undefined' || !has(name)) return;
    const [line, tint] = P[name];
    g.save(); g.translate(x - size / 2, y - size / 2); g.scale(size / 24, size / 24);
    g.strokeStyle = g.fillStyle = color; g.lineWidth = 1.9; g.lineCap = g.lineJoin = 'round';
    if (tint) { g.globalAlpha = 0.25; g.fill(new Path2D(tint)); g.globalAlpha = 1; }
    g.stroke(new Path2D(line)); g.restore();
  };
  const css = document.createElement('style');
  css.textContent = '.dic{width:1.15em;height:1.15em;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;vertical-align:-.22em;pointer-events:none}.dic .dic-t{fill:currentColor;fill-opacity:.18;stroke:none}.dic+span{margin-left:.4em}';
  document.head.append(css);
  window.DDIcon = DDIcon;
  // tombol statis di HTML cukup diberi atribut data-icon
  const apply = () => document.querySelectorAll?.('[data-icon]').forEach((el) => DDIcon.set(el, el.dataset.icon, el.textContent.trim()));
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', apply); else apply();
})();
