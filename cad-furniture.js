/* CAD Forge furniture, drawn to scale. Every piece has a real width, depth and height in millimetres.
 *   CadFurniture.LIST            [{ id, group, name, w, d, h, wall }]  wall: 1 = its back goes against a wall
 *   CadFurniture.symbol(f, u, ink, bg)   the plan drawing, centred on 0,0 with the back at the top (u = mm per pixel)
 *   CadFurniture.parts(f)        boxes for the 3D view: [x0, x1, y0, y1, z0, z1, colour, round]
 *   CadFurniture.corners(f)      the four corners in the plan
 *   CadFurniture.shapes(f), .meets(A, B)   the floor it covers as convex shapes, and whether two such lists overlap
 *   CadFurniture.overlap(a, b)   true when two convex shapes overlap by more than 15 mm */
(function () {
  'use strict';
  var LIST = [], G = '';
  function add(id, name, w, d, h, wall) { LIST.push({ id: id, group: G, name: name, w: w, d: d, h: h, wall: wall ? 1 : 0 }); }
  G = 'Living room';
  add('sofa2', 'Sofa, 2 seats', 1600, 900, 850, 1); add('sofa3', 'Sofa, 3 seats', 2200, 950, 850, 1); add('corner', 'Corner sofa', 2600, 1700, 850, 1); add('armchair', 'Armchair', 850, 850, 900);
  add('coffee', 'Coffee table', 1100, 600, 450); add('tv', 'TV bench', 1600, 400, 500, 1); add('shelf', 'Bookcase', 800, 300, 2000, 1); add('rug', 'Rug', 2000, 3000, 10); add('piano', 'Piano', 1500, 600, 1200, 1); add('plant', 'Plant', 500, 500, 1300);
  G = 'Bedroom';
  add('bed90', 'Single bed', 900, 2000, 500, 1); add('bed160', 'Double bed', 1600, 2000, 500, 1); add('bed180', 'Large double bed', 1800, 2000, 500, 1); add('cot', 'Cot', 700, 1300, 900, 1); add('night', 'Bedside table', 450, 400, 550, 1); add('wardrobe', 'Wardrobe', 1200, 600, 2100, 1); add('drawers', 'Chest of drawers', 900, 450, 900, 1);
  G = 'Dining and work';
  add('table4', 'Table for 4', 1200, 800, 740); add('table6', 'Table for 6', 1800, 900, 740); add('round', 'Round table', 1100, 1100, 740); add('chair', 'Chair', 450, 500, 850); add('desk', 'Desk', 1200, 600, 740, 1);
  G = 'Kitchen';
  add('counter', 'Kitchen counter', 600, 600, 900, 1); add('sink', 'Kitchen sink', 800, 600, 900, 1); add('stove', 'Stove', 600, 600, 900, 1); add('dish', 'Dishwasher', 600, 600, 850, 1); add('fridge', 'Fridge', 600, 650, 1850, 1); add('island', 'Kitchen island', 1800, 900, 900);
  G = 'Bathroom';
  add('toilet', 'Toilet', 380, 680, 800, 1); add('basin', 'Washbasin', 600, 480, 850, 1); add('shower', 'Shower', 900, 900, 2000, 1); add('bath', 'Bathtub', 1700, 750, 580, 1); add('washer', 'Washing machine', 600, 600, 850, 1);
  G = 'Space needed';
  add('turn', 'Wheelchair turning circle', 1500, 1500, 5); add('stairs', 'Stairs', 900, 2700, 2700, 1); add('car', 'Car', 1850, 4600, 1500);
  G = 'My own'; add('own', 'Own piece', 1000, 500, 800, 1);
  var BY = {}; LIST.forEach(function (t) { BY[t.id] = t; });

  function corners(f) { var a = f.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), x = f.w / 2, y = f.d / 2; return [[-x, -y], [x, -y], [x, y], [-x, y]].map(function (p) { return [f.x + p[0] * c - p[1] * s, f.y + p[0] * s + p[1] * c]; }); }
  // The floor it really covers: a corner sofa is an L, so a table fits in its corner.
  function shapes(f) {
    if (f.type !== 'corner') return [corners(f)];
    var q = Math.min(950, f.d * .56, f.w * .4), a = f.rot * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return [[-f.w / 2, -f.d / 2, f.w / 2, -f.d / 2 + q], [f.w / 2 - q, -f.d / 2, f.w / 2, f.d / 2]].map(function (r) { return [[r[0], r[1]], [r[2], r[1]], [r[2], r[3]], [r[0], r[3]]].map(function (p) { return [f.x + p[0] * c - p[1] * s, f.y + p[0] * s + p[1] * c]; }); });
  }
  function meets(A, B) { return A.some(function (a) { return B.some(function (b) { return overlap(a, b); }); }); }
  // Two convex shapes overlap when no line can be put between them.
  function overlap(a, b) {
    return ![a, b].some(function (P) { return P.some(function (p, i) { var q = P[(i + 1) % P.length], nx = q[1] - p[1], ny = p[0] - q[0], l = Math.hypot(nx, ny); if (l < 1) return false; nx /= l; ny /= l;
      function span(S) { var v = S.map(function (c) { return c[0] * nx + c[1] * ny; }); return [Math.min.apply(0, v), Math.max.apply(0, v)]; }
      var A = span(a), B = span(b); return A[1] <= B[0] + 15 || B[1] <= A[0] + 15; }); });
  }

  function symbol(f, u, ink, bg) {
    var w = f.w, d = f.d, X = -w / 2, Y = -d / 2, sw = 1.1 * u, s = '';
    function R(x, y, a, b, r, fill) { if (a > 0 && b > 0) s += '<rect x="' + x + '" y="' + y + '" width="' + a + '" height="' + b + '" rx="' + (r || 0) + '" fill="' + (fill || bg) + '" stroke="' + ink + '" stroke-width="' + sw + '"/>'; }
    function C(x, y, a, b, fill) { s += '<ellipse cx="' + x + '" cy="' + y + '" rx="' + a + '" ry="' + (b || a) + '" fill="' + (fill || bg) + '" stroke="' + ink + '" stroke-width="' + sw + '"/>'; }
    function P(p) { s += '<path d="' + p + '" fill="none" stroke="' + ink + '" stroke-width="' + sw + '"/>'; }
    var arm = Math.min(180, w * .14), back = Math.min(200, d * .24), m = Math.min(w, d), i, n;
    switch (f.type) {
      case 'sofa2': case 'sofa3': case 'armchair': R(X, Y, w, d, m * .1); R(X, Y, w, back, m * .08); R(X, Y, arm, d, m * .06); R(X + w - arm, Y, arm, d, m * .06); n = f.type === 'armchair' ? 1 : f.type === 'sofa2' ? 2 : 3; for (i = 0; i < n; i++) R(X + arm + (w - 2 * arm) / n * i, Y + back, (w - 2 * arm) / n, d - back, m * .05); break;
      case 'corner': var q = Math.min(950, d * .56, w * .4); s += '<path d="M' + X + ' ' + Y + 'h' + w + 'v' + d + 'h' + (-q) + 'v' + (-(d - q)) + 'h' + (-(w - q)) + 'z" fill="' + bg + '" stroke="' + ink + '" stroke-width="' + sw + '" stroke-linejoin="round"/>'; P('M' + X + ' ' + (Y + 200) + 'h' + (w - 200) + 'v' + (d - 200) + 'M' + (X + w - q) + ' ' + (Y + 200) + 'v' + (q - 200) + 'M' + (X + (w - q) / 2) + ' ' + (Y + 200) + 'v' + (q - 200) + 'M' + (X + w - q) + ' ' + (Y + q) + 'h' + (q - 200)); break;
      case 'bed90': case 'bed160': case 'bed180': case 'cot': R(X, Y, w, d, 40); n = w > 1300 ? 2 : 1; for (i = 0; i < n; i++) R(X + w / n * i + 70, Y + 90, w / n - 140, Math.min(380, d * .2), 70); P('M' + X + ' ' + (Y + d * .32) + 'h' + w + 'M' + X + ' ' + (Y + d * .42) + 'h' + w); break;
      case 'tv': R(X, Y, w, d); R(X + w * .12, Y + d * .3, w * .76, Math.min(70, d * .2), 0, ink); break;
      case 'shelf': case 'wardrobe': R(X, Y, w, d); P(f.type === 'shelf' ? 'M' + X + ' ' + Y + 'l' + w + ' ' + d + 'M' + (X + w) + ' ' + Y + 'l' + (-w) + ' ' + d : 'M' + X + ' 0h' + w + 'M' + [.12, .25, .4, .52, .68, .82].map(function (k) { return (X + w * k) + ' ' + (-d * .33) + 'l' + d * .06 + ' ' + d * .66; }).join('M')); break;
      case 'rug': R(X, Y, w, d, 0, 'rgba(226,166,59,0.16)'); R(X + 120, Y + 120, w - 240, d - 240, 0, 'none'); break;
      case 'piano': R(X, Y, w, d); R(X + w * .06, Y + d * .62, w * .88, d * .38, 0, '#fff'); n = 14; P('M' + Array.from({ length: n - 1 }, function (_, k) { return (X + w * .06 + w * .88 * (k + 1) / n) + ' ' + (Y + d * .62) + 'v' + d * .38; }).join('M')); break;
      case 'plant': C(0, 0, w / 2, d / 2, 'rgba(78,158,115,0.28)'); P(Array.from({ length: 7 }, function (_, k) { var a = k / 7 * 6.283; return 'M0 0L' + Math.cos(a) * w * .46 + ' ' + Math.sin(a) * d * .46; }).join('')); break;
      case 'round': C(0, 0, w / 2, d / 2); break;
      case 'chair': R(X, Y + d * .12, w, d * .88, m * .16); R(X, Y, w, d * .16, m * .06); break;
      case 'desk': R(X, Y, w, d); R(-w * .2, Y + d * .16, w * .4, d * .1, 0, ink); R(-w * .18, Y + d * .5, w * .36, d * .24, 20); break;
      case 'sink': R(X, Y, w, d); R(X + w * .08, Y + d * .22, w * .4, d * .62, 50); P([.6, .7, .8, .9].map(function (k) { return 'M' + (X + w * k) + ' ' + (Y + d * .25) + 'v' + d * .55; }).join('')); C(X + w * .28, Y + d * .12, 22); break;
      case 'stove': R(X, Y, w, d); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(function (p) { C(p[0] * w * .23, p[1] * d * .23, m * .15); }); break;
      case 'washer': R(X, Y, w, d); C(0, d * .04, m * .33); C(0, d * .04, m * .24); break;
      case 'dish': case 'fridge': R(X, Y, w, d); P('M' + X + ' ' + (Y + d * .88) + 'h' + w); s += '<text x="0" y="' + m * .09 + '" font-size="' + m * .3 + '" text-anchor="middle" font-family="IBM Plex Sans, sans-serif" fill="' + ink + '">' + (f.type === 'fridge' ? '❄' : '≋') + '</text>'; break;
      case 'counter': R(X, Y, w, d); P('M' + X + ' ' + (Y + d * .93) + 'h' + w); break;
      case 'toilet': R(X, Y, w, d * .27, 30); C(0, Y + d * .62, w * .46, d * .38); C(0, Y + d * .62, w * .32, d * .27); break;
      case 'basin': R(X, Y, w, d, 50); C(0, d * .06, w * .38, d * .32); C(0, Y + d * .12, 24); break;
      case 'shower': R(X, Y, w, d); P('M' + X + ' ' + Y + 'l' + w + ' ' + d + 'M' + (X + w) + ' ' + Y + 'l' + (-w) + ' ' + d); C(0, 0, 45); break;
      case 'bath': R(X, Y, w, d); R(X + 60, Y + 60, w - 120, d - 120, d * .3); C(X + w * .13, 0, 30); break;
      case 'turn': s += '<ellipse cx="0" cy="0" rx="' + w / 2 + '" ry="' + d / 2 + '" fill="rgba(111,209,224,0.18)" stroke="' + ink + '" stroke-width="' + sw + '" stroke-dasharray="' + 6 * u + ' ' + 4 * u + '"/><text x="0" y="' + m * .13 + '" font-size="' + m * .36 + '" text-anchor="middle" fill="' + ink + '">♿</text>'; break;
      case 'stairs': R(X, Y, w, d); n = Math.max(3, Math.round(d / 250)); P(Array.from({ length: n - 1 }, function (_, k) { return 'M' + X + ' ' + (Y + d * (k + 1) / n) + 'h' + w; }).join('') + 'M0 ' + (Y + d * .95) + 'V' + (Y + d * .06) + 'l' + (-w * .1) + ' ' + w * .14 + 'M0 ' + (Y + d * .06) + 'l' + w * .1 + ' ' + w * .14); break;
      case 'car': R(X, Y, w, d, w * .2); R(X + w * .1, Y + d * .26, w * .8, d * .13, w * .06); R(X + w * .1, Y + d * .76, w * .8, d * .09, w * .06); P('M' + (X + w * .1) + ' ' + (Y + d * .39) + 'v' + d * .37 + 'M' + (X + w * .9) + ' ' + (Y + d * .39) + 'v' + d * .37); break;
      case 'drawers': case 'night': R(X, Y, w, d); P('M' + (-w * .1) + ' ' + (Y + d * .85) + 'h' + w * .2); break;
      default: R(X, Y, w, d, m * .03);
    }
    return s;
  }

  var WOOD = 0xb98a58, DARK = 0x7a5533, CLOTH = 0x6f8aa3, WHITE = 0xf4f4f0, STEEL = 0xb4bcc2, GREEN = 0x5d9a5f;
  function parts(f) {
    var w = f.w, d = f.d, h = f.h, X = -w / 2, Y = -d / 2, x1 = w / 2, y1 = d / 2, o = [];
    function B(a, b, c, e, z0, z1, col, round) { o.push([a, b, c, e, z0, z1, col, round]); }
    function table(top, col) { B(X, x1, Y, y1, top - 40, top, col); [[X, Y], [x1 - 60, Y], [X, y1 - 60], [x1 - 60, y1 - 60]].forEach(function (p) { B(p[0], p[0] + 60, p[1], p[1] + 60, 0, top - 40, col); }); }
    switch (f.type) {
      case 'sofa2': case 'sofa3': case 'armchair': var a = Math.min(180, w * .14), b = Math.min(200, d * .24); B(X, x1, Y, y1, 60, 430, CLOTH); B(X, x1, Y, Y + b, 430, h, CLOTH); B(X, X + a, Y + b, y1, 430, 600, CLOTH); B(x1 - a, x1, Y + b, y1, 430, 600, CLOTH); break;
      case 'corner': var q = Math.min(950, d * .56, w * .4); B(X, x1, Y, Y + q, 60, 430, CLOTH); B(x1 - q, x1, Y + q, y1, 60, 430, CLOTH); B(X, x1, Y, Y + 200, 430, h, CLOTH); B(x1 - 200, x1, Y + 200, y1, 430, h, CLOTH); break;
      case 'bed90': case 'bed160': case 'bed180': B(X, x1, Y, y1, 60, h - 180, WOOD); B(X + 20, x1 - 20, Y + 30, y1 - 20, h - 180, h, WHITE); B(X + 20, x1 - 20, Y + d * .35, y1 - 20, h, h + 25, CLOTH); B(X, x1, Y, Y + 40, 0, h + 500, WOOD); B(X + 80, x1 - 80, Y + 80, Y + 440, h, h + 90, WHITE); break;
      case 'cot': B(X, x1, Y, y1, 250, 380, WHITE); B(X, X + 40, Y, y1, 0, h, WOOD); B(x1 - 40, x1, Y, y1, 0, h, WOOD); B(X, x1, Y, Y + 40, 0, h, WOOD); B(X, x1, y1 - 40, y1, 0, h, WOOD); break;
      case 'coffee': case 'table4': case 'table6': case 'desk': table(h, WOOD); break;
      case 'round': B(X, x1, Y, y1, h - 40, h, WOOD, 1); B(-60, 60, -60, 60, 0, h - 40, DARK, 1); break;
      case 'chair': table(450, DARK); B(X, x1, Y, Y + 45, 450, h, DARK); break;
      case 'tv': B(X, x1, Y, y1, 0, h, DARK); B(-w * .38, w * .38, Y + d * .3, Y + d * .45, h + 40, h + 40 + w * .43, 0x1b1f24); break;
      case 'shelf': case 'wardrobe': case 'night': case 'drawers': B(X, x1, Y, y1, 0, h, f.type === 'wardrobe' ? WHITE : WOOD); break;
      case 'rug': B(X, x1, Y, y1, 0, 12, 0xc9826b); break;
      case 'plant': B(-w * .28, w * .28, -d * .28, d * .28, 0, h * .3, 0xb5674a, 1); B(X, x1, Y, y1, h * .3, h, GREEN, 1); break;
      case 'piano': B(X, x1, Y, Y + d * .62, 0, h, 0x23201f); B(X, x1, Y + d * .62, y1, 620, 720, 0x23201f); B(X + 60, x1 - 60, Y + d * .66, y1 - 10, 720, 735, WHITE); break;
      case 'counter': case 'island': case 'sink': case 'stove': case 'dish': B(X, x1, Y, y1 - 20, 0, h - 40, f.type === 'dish' ? STEEL : WHITE); B(X, x1, Y, y1, h - 40, h, f.type === 'stove' ? 0x2a2d31 : 0x8c9196); if (f.type === 'sink') B(X + w * .08, X + w * .48, Y + d * .22, Y + d * .84, h, h + 6, STEEL); break;
      case 'fridge': B(X, x1, Y, y1, 0, h, STEEL); break;
      case 'washer': B(X, x1, Y, y1, 0, h, WHITE); B(-w * .28, w * .28, y1, y1 + 12, h * .25, h * .72, 0x55606a); break;
      case 'toilet': B(X, x1, Y, Y + d * .27, 0, h, WHITE); B(X + 10, x1 - 10, Y + d * .27, y1, 0, 420, WHITE); break;
      case 'basin': B(X, x1, Y, y1, h - 170, h, WHITE); B(-90, 90, Y, Y + 200, 0, h - 170, WHITE); break;
      case 'shower': B(X, x1, Y, y1, 0, 50, WHITE); B(x1 - 15, x1, Y, y1, 50, h, 0x9fd0e6); break;
      case 'bath': B(X, x1, Y, y1, 0, h - 60, WHITE); B(X, x1, Y, Y + 60, h - 60, h, WHITE); B(X, x1, y1 - 60, y1, h - 60, h, WHITE); B(X, X + 60, Y, y1, h - 60, h, WHITE); B(x1 - 60, x1, Y, y1, h - 60, h, WHITE); break;
      case 'turn': break;
      case 'stairs': var n = Math.max(3, Math.round(d / 250)); for (var i = 0; i < n; i++) B(X, x1, y1 - d * (i + 1) / n, y1 - d * i / n, 0, h * (i + 1) / n, WOOD); break;
      case 'car': B(X, x1, Y, y1, 250, h * .58, 0xb23b3b); B(X + w * .08, x1 - w * .08, Y + d * .28, Y + d * .85, h * .58, h, 0x34424d); [[X, .16], [x1 - 200, .16], [X, .76], [x1 - 200, .76]].forEach(function (p) { B(p[0], p[0] + 200, Y + d * p[1], Y + d * p[1] + 640, 0, 640, 0x1b1f24); }); break;
      default: B(X, x1, Y, y1, 0, h, WOOD);
    }
    return o;
  }
  window.CadFurniture = { LIST: LIST, get: function (id) { return BY[id]; }, symbol: symbol, parts: parts, corners: corners, shapes: shapes, meets: meets, overlap: overlap };
})();
