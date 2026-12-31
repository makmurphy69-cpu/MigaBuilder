/* Visual puzzles for reasoning-test.html: original 3×3 picture grids with the last picture missing.
 *
 * Every puzzle is made from rules, so the answer is known and can be explained. A puzzle is thrown
 * away when another simple rule (along the rows or down the columns) would point to a different choice.
 *
 * options: {shuffled: levels in any order, type: only this kind (one of TYPES), kids: colours, easy rules, four choices}
 *   MigaVisual.make(total, random, options) → [{visual:true, cells:[8 svg], options:[6 svg], correct:'0'…'5', …}]
 */
(function (root) {
  'use strict';
  var INK = '#16202b', GREY = '#9fb0ba', PAPER = '#fff';
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'plus', 'diamond'];
  // 0–2 white, grey and black; 3–5 the children's colours.
  var FILLS = [PAPER, GREY, INK, '#e4502e', '#ffd23f', '#2e86de'], SIZES = [15, 25, 36];
  // The eight squares round the edge of a 3×3 board, clockwise from the top left.
  var RING = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2], [1, 2], [0, 2], [0, 1]];
  var LINES = [[15, 15, 85, 15], [85, 15, 85, 85], [15, 85, 85, 85], [15, 15, 15, 85], [15, 15, 85, 85], [85, 15, 15, 85], [50, 15, 50, 85], [15, 50, 85, 50]];
  var TYPES = ['Shapes and shading', 'Turning', 'Moving', 'Combining pictures'];
  var METHOD = [
    'Look at one thing at a time: first the shape, then the shading, the size and the number.',
    'Follow one arrow along a finished row and measure how far it turns each time.',
    'Follow one mark at a time and count the squares it moves.',
    'Lay the first two pictures of a row on top of each other and check which parts are left in the third.'
  ];

  // ---- drawing ----
  function shape(name, x, y, s, fill) {
    var a = ' fill="' + fill + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"';
    function poly(pts) { return '<polygon points="' + pts.map(function (p) { return (x + p[0] * s).toFixed(1) + ',' + (y + p[1] * s).toFixed(1); }).join(' ') + '"' + a + '/>'; }
    if (name === 'circle') return '<circle cx="' + x + '" cy="' + y + '" r="' + s * .92 + '"' + a + '/>';
    if (name === 'square') return poly([[-.85, -.85], [.85, -.85], [.85, .85], [-.85, .85]]);
    if (name === 'triangle') return poly([[0, -1], [.98, .8], [-.98, .8]]);
    if (name === 'diamond') return poly([[0, -1.1], [.75, 0], [0, 1.1], [-.75, 0]]);
    if (name === 'plus') return poly([[-.35, -1], [.35, -1], [.35, -.35], [1, -.35], [1, .35], [.35, .35], [.35, 1], [-.35, 1], [-.35, .35], [-1, .35], [-1, -.35], [-.35, -.35]]);
    var star = []; for (var i = 0; i < 10; i++) { var t = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? .45 : 1.08; star.push([Math.cos(t) * q, Math.sin(t) * q]); }
    return poly(star);
  }
  var DRAW = {
    figure: function (v) {
      var n = v.count || 1;
      if (n === 1) return shape(SHAPES[v.shape], 50, 50, v.count ? 13 : SIZES[v.size], FILLS[v.fill]);
      var perRow = n <= 4 ? 2 : 3, rows = Math.ceil(n / perRow), gap = perRow === 2 ? 38 : 29, out = '';
      for (var i = 0; i < n; i++) {
        var r = Math.floor(i / perRow), inRow = Math.min(perRow, n - r * perRow);
        out += shape(SHAPES[v.shape], 50 + (i % perRow - (inRow - 1) / 2) * gap, 50 + (r - (rows - 1) / 2) * gap, perRow === 2 ? 13 : 11, FILLS[v.fill]);
      }
      return out;
    },
    arrow: function (v) {
      return '<g transform="rotate(' + v.turn + ' 50 50)"><polygon points="50,10 78,46 60,46 60,88 40,88 40,46 22,46" fill="' + FILLS[v.fill] + '" stroke="' + INK + '" stroke-width="3" stroke-linejoin="round"/></g>';
    },
    hands: function (v) {
      return '<circle cx="50" cy="50" r="43" fill="' + PAPER + '" stroke="' + GREY + '" stroke-width="2"/>' +
        '<g transform="rotate(' + v.long + ' 50 50)"><path d="M50 50V20" stroke="' + INK + '" stroke-width="5"/><polygon points="50,8 59,25 41,25" fill="' + INK + '"/></g>' +
        '<g transform="rotate(' + v.short + ' 50 50)"><path d="M50 50V34" stroke="' + INK + '" stroke-width="4"/><circle cx="50" cy="28" r="7" fill="' + PAPER + '" stroke="' + INK + '" stroke-width="3"/></g>' +
        '<circle cx="50" cy="50" r="4" fill="' + INK + '"/>';
    },
    board: function (v) {
      var out = '<path d="M11 11H89V89H11ZM37 11V89M63 11V89M11 37H89M11 63H89" fill="' + PAPER + '" stroke="' + GREY + '" stroke-width="2"/>';
      function at(i, fill) { return shape('circle', 24 + RING[i][0] * 26, 24 + RING[i][1] * 26, 9, fill); }
      return out + at(v.black, INK) + (v.white == null ? '' : at(v.white, PAPER));
    },
    lines: function (v) {
      return LINES.map(function (l, i) { return v.set >> i & 1 ? '<path d="M' + l[0] + ' ' + l[1] + 'L' + l[2] + ' ' + l[3] + '" stroke="' + INK + '" stroke-width="5" stroke-linecap="round"/>' : ''; }).join('');
    },
    marks: function (v) {
      var out = '';
      for (var i = 0; i < 9; i++) if (v.set >> i & 1) out += shape(SHAPES[v.shape], 21 + (i % 3) * 29, 21 + Math.floor(i / 3) * 29, 11, INK);
      return out;
    }
  };
  function svg(kind, v) { return '<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">' + DRAW[kind](v) + '</svg>'; }

  // ---- checking that only one choice fits ----
  function mod(n, m) { return ((n % m) + m) % m; }
  function guesses(lines, numeric, wrap) { // lines: two finished lines of three and the first two of the last line
    var a = lines[0], b = lines[1], c = lines[2], out = [];
    function same(l) { return l[0] === l[1] && l[1] === l[2]; }
    function step(x, y) { return wrap ? mod(y - x, wrap) : y - x; }
    if (same(a) && same(b) && c[0] === c[1]) out.push(c[0]);
    if (numeric) {
      var d = step(a[0], a[1]);
      if ([[a[1], a[2]], [b[0], b[1]], [b[1], b[2]], [c[0], c[1]]].every(function (p) { return step(p[0], p[1]) === d; })) out.push(wrap ? mod(c[1] + d, wrap) : c[1] + d);
    }
    if (numeric && !wrap) {
      if (a[0] + a[1] === a[2] && b[0] + b[1] === b[2]) out.push(c[0] + c[1]);
      if (a[0] - a[1] === a[2] && b[0] - b[1] === b[2]) out.push(c[0] - c[1]);
    }
    var set = a.slice().sort().join(), left = a.filter(function (x) { return c.indexOf(x) < 0; });
    if (!same(a) && set === b.slice().sort().join() && left.length === 1 && c[0] !== c[1]) out.push(left[0]);
    return out;
  }
  var OPS = {
    or: function (x, y) { return x | y; }, xor: function (x, y) { return x ^ y; }, and: function (x, y) { return x & y; },
    minus: function (x, y) { return x & ~y; }, back: function (x, y) { return y & ~x; }
  };
  function rowsAndColumns(g) { return [[g.slice(0, 3), g.slice(3, 6), g.slice(6, 8)], [[g[0], g[3], g[6]], [g[1], g[4], g[7]], [g[2], g[5]]]]; }
  function oneAnswer(p) {
    return Object.keys(p.cells[0]).every(function (key) {
      var grid = p.cells.map(function (c) { return c[key]; }), right = p.answer[key], found = [];
      rowsAndColumns(grid).forEach(function (lines) {
        if (key === 'set') Object.keys(OPS).forEach(function (o) {
          var f = OPS[o]; if (f(lines[0][0], lines[0][1]) === lines[0][2] && f(lines[1][0], lines[1][1]) === lines[1][2]) found.push(f(lines[2][0], lines[2][1]));
        });
        else found = found.concat(guesses(lines, key !== 'shape' && key !== 'fill', { turn: 360, long: 360, short: 360, black: 8, white: 8 }[key]));
      });
      return found.length > 0 && found.every(function (x) { return x === right; });
    });
  }

  // ---- making puzzles ----
  function maker(random, kids) {
    var CHOICES = kids ? 4 : 6, TONES = kids ? [3, 4, 5] : [0, 1, 2];
    function int(n) { return Math.floor(random() * n); }
    function pick(list) { return list[int(list.length)]; }
    function shuffle(list) { list = list.slice(); for (var i = list.length - 1; i > 0; i--) { var j = int(i + 1), t = list[i]; list[i] = list[j]; list[j] = t; } return list; }
    function grid(fn) { var out = []; for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) out.push(fn(r, c)); return out; }
    function rule(name, d) { return name === 'row' ? function (r) { return r; } : name === 'col' ? function (r, c) { return c; } : function (r, c) { return (r * d + c) % 3; }; }
    var WORD = { shape: 'shape', fill: 'shading', size: 'size', count: 'number of shapes' };
    if (kids) WORD.fill = 'colour';
    function say(key, how) {
      return how === 'row' ? 'Every row keeps its own ' + WORD[key] + '.' : how === 'col' ? 'Every column keeps its own ' + WORD[key] + '.' : 'Every row uses each ' + WORD[key] + ' once.';
    }
    // Choices are made by mixing right and wrong values, so the right one does not stand out as the "most common" picture.
    function mix(answer, pools) {
      var keys = shuffle(Object.keys(pools)), sizes = keys.length > 2 ? [2, 2, 2] : keys.length === 2 ? [kids ? 2 : 3, 2] : [CHOICES];
      var list = [{}];
      keys.forEach(function (k, i) {
        var values = [answer[k]].concat(shuffle(pools[k].filter(function (x) { return x !== answer[k]; })).slice(0, sizes[i] - 1)), next = [];
        list.forEach(function (o) { values.forEach(function (v) { var n = Object.assign({}, o); n[k] = v; next.push(n); }); });
        list = next;
      });
      list = list.map(function (o) { return Object.assign({}, answer, o); });
      return [list[0]].concat(shuffle(list.slice(1)).slice(0, CHOICES - 1));
    }
    function figure(rules) {
      var values = { shape: shuffle([0, 1, 2, 3, 4, 5]).slice(0, 3), fill: shuffle(TONES), size: shuffle([0, 1, 2]) }, fixed = { shape: int(6), fill: pick(TONES), size: 2 }, dir = 1 + int(2), fns = {}, why = [], pools = {};
      var low = 1 + int(3), sums = null;
      if (rules.count) { values.count = rules.count === 'latin' ? shuffle([low, low + 1, low + 2]) : [low, low + 1, low + 2]; delete fixed.size; }
      Object.keys(rules).forEach(function (k) {
        if (rules[k] === 'sum') { sums = [0, 1, 2].map(function () { return [1 + int(4), 1 + int(4)]; }); why.push('In every row, the third picture has as many shapes as the first two together.'); return; }
        fns[k] = rule(rules[k], dir); if (rules[k] === 'latin') dir = 3 - dir;
        why.push(say(k, rules[k]));
      });
      var all = grid(function (r, c) {
        var v = Object.assign({}, fixed);
        Object.keys(fns).forEach(function (k) { v[k] = values[k][fns[k](r, c)]; });
        if (sums) v.count = c < 2 ? sums[r][c] : sums[r][0] + sums[r][1];
        return v;
      });
      Object.keys(rules).forEach(function (k) { pools[k] = k === 'count' ? [-2, -1, 1, 2].map(function (d) { return all[8].count + d; }).filter(function (n) { return n > 0 && n < 10; }) : k === 'shape' && kids ? [0, 1, 2, 3, 4, 5] : values[k]; });
      return { type: 0, kind: 'figure', all: all, why: why, options: mix(all[8], pools) };
    }
    function near(value, step, m) { var out = []; for (var i = 1; i * step < m; i++) out.push(mod(value + i * step, m)); return out; }
    function turnText(who, step) { return 'The ' + who + ' turns ' + Math.abs(step) + '° ' + (step > 0 ? 'clockwise' : 'counter-clockwise') + ' at each step.'; }
    function moveText(who, step) { return 'The ' + who + ' dot moves ' + (step > 0 ? 'clockwise' : 'counter-clockwise') + ' round the edge. Squares at each step: ' + Math.abs(step) + '.'; }
    function starts(n) { return shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, n); }
    function arrow(fillRule, steps) {
      var step = pick(steps), s = starts(3), f = shuffle(TONES), fn = rule(fillRule, 1 + int(2));
      var all = grid(function (r, c) { return { turn: mod(s[r] * 45 + step * c, 360), fill: f[fn(r, c)] }; });
      return { type: 1, kind: 'arrow', all: all, why: [turnText('arrow', step), say('fill', fillRule)], options: mix(all[8], { turn: near(all[8].turn, 45, 360), fill: f }) };
    }
    function hands() {
      var a = pick([45, 90, -45, -90, 135]), b = pick([45, 90, -45, -90, -135].filter(function (x) { return x !== a; })), s = starts(3), t = starts(3);
      var all = grid(function (r, c) { return { long: mod(s[r] * 45 + a * c, 360), short: mod(t[r] * 45 + b * c, 360) }; });
      return { type: 1, kind: 'hands', all: all, why: [turnText('long hand', a), turnText('short hand', b)], options: mix(all[8], { long: near(all[8].long, 45, 360), short: near(all[8].short, 45, 360) }), apart: ['long', 'short'] };
    }
    function board(two) {
      var a = pick(two ? [1, 2, 3, -1, -2, -3] : [1, 2, -1, -2]), b = pick([1, 2, 3, -1, -2, -3].filter(function (x) { return x !== a; })), s = starts(3), t = starts(3);
      var all = grid(function (r, c) { var v = { black: mod(s[r] + a * c, 8) }; if (two) v.white = mod(t[r] + b * c, 8); return v; });
      var pools = { black: near(all[8].black, 1, 8) }; if (two) pools.white = near(all[8].white, 1, 8);
      return { type: 2, kind: 'board', all: all, why: [moveText('black', a)].concat(two ? [moveText('white', b)] : []), options: mix(all[8], pools), apart: two ? ['black', 'white'] : null };
    }
    var OP_TEXT = {
      or: 'The third picture is the first two laid on top of each other.',
      xor: 'Lay the first two pictures on top of each other: parts that are in both disappear.',
      and: 'Only the parts that are in both of the first two pictures stay.',
      minus: 'Take the parts of the second picture away from the first.'
    };
    function bits(n) { var k = 0; while (n) { k += n & 1; n >>= 1; } return k; }
    function combine(kind, op, withShape) {
      var size = kind === 'lines' ? 8 : 9, f = OPS[op];
      function some() { var n = 3 + int(3); return shuffle(Array.from({ length: size }, function (x, i) { return i; })).slice(0, n).reduce(function (s, i) { return s | 1 << i; }, 0); }
      var pairs = [0, 1, 2].map(function () { return [some(), some()]; }), s = shuffle([0, 1, 2, 3, 4, 5]).slice(0, 3), fn = rule('latin', 1 + int(2)), one = int(6);
      var all = grid(function (r, c) {
        var v = { set: c < 2 ? pairs[r][c] : f(pairs[r][0], pairs[r][1]) };
        if (kind === 'marks') v.shape = withShape ? s[fn(r, c)] : one;
        return v;
      });
      if (all.some(function (v) { return bits(v.set) < 1 || bits(v.set) > 7; })) return null;
      if (pairs.some(function (p) { var out = f(p[0], p[1]); return p[0] === p[1] || out === p[0] || out === p[1]; })) return null;
      var x = pairs[2][0], y = pairs[2][1], right = all[8].set, wrong = [];
      // Wrong choices: the other ways of combining, and pictures with one part too many or too few.
      shuffle([OPS.or(x, y), OPS.xor(x, y), OPS.and(x, y), OPS.minus(x, y), OPS.back(x, y)]).slice(0, 3).concat(shuffle(Array.from({ length: size }, function (q, i) { return right ^ 1 << i; })))
        .forEach(function (w) { if (w && w !== right && wrong.indexOf(w) < 0) wrong.push(w); });
      return { type: 3, kind: kind, all: all, why: [OP_TEXT[op]].concat(withShape ? [say('shape', 'latin')] : []),
        options: withShape ? mix(all[8], { set: wrong.slice(0, 2), shape: s }) : [all[8]].concat(wrong.slice(0, 5).map(function (w) { return Object.assign({}, all[8], { set: w }); })) };
    }
    var LEVELS = [
      [function () { return figure(pick([{ shape: 'row', fill: 'col' }, { shape: 'col', fill: 'row' }])); }, function () { return figure({ count: 'col', shape: 'row' }); }, function () { return figure({ size: 'col', shape: 'row' }); }],
      [function () { return arrow('row', [90, -90, 45, -45]); }, function () { return figure({ shape: 'latin', fill: pick(['row', 'col']) }); }, function () { return board(false); }],
      [function () { return figure({ shape: 'latin', fill: 'latin' }); }, function () { return board(false); }, function () { return figure({ count: 'latin', fill: 'latin' }); }, function () { return combine('lines', 'or'); }],
      [function () { return arrow('latin', [45, -45, 90, -90, 135, -135]); }, function () { return figure({ count: 'sum', shape: 'latin' }); }, function () { return combine(pick(['lines', 'marks']), pick(['or', 'minus'])); }, function () { return board(true); }],
      [function () { return figure({ shape: 'latin', fill: 'latin', size: pick(['row', 'col']) }); }, function () { return combine('lines', pick(['minus', 'and'])); }, function () { return board(true); }],
      [function () { return combine('lines', 'xor'); }, function () { return hands(); }, function () { return combine('marks', pick(['and', 'xor'])); }, function () { return figure({ count: 'sum', shape: 'latin', fill: 'latin' }); }],
      [function () { return combine('marks', 'xor', true); }, function () { return hands(); }, function () { return combine('marks', pick(['and', 'minus']), true); }, function () { return board(true); }]
    ];
    if (kids) LEVELS = [
      [function () { return figure({ shape: 'row' }); }],
      [function () { return figure({ shape: 'row', fill: 'col' }); }],
      [function () { return figure({ count: 'col', shape: 'row' }); }, function () { return figure({ size: 'col', fill: 'row' }); }],
      [function () { return figure({ shape: 'latin' }); }, function () { return figure({ count: 'col', fill: 'row' }); }],
      [function () { return arrow('row', [90, -90]); }, function () { return figure({ shape: 'latin', fill: 'row' }); }],
      [function () { return figure({ shape: 'latin', fill: 'col' }); }, function () { return arrow('row', [90, -90]); }],
      [function () { return figure({ shape: 'latin', fill: 'latin' }); }]
    ];
    // Practising one kind: which makers of a level give that kind?
    function only(level, type) {
      return LEVELS[level - 1].filter(function (make) { for (var i = 0, p; i < 50; i++) if ((p = make())) return TYPES[p.type] === type; return false; });
    }
    function build(level, turn, seen, chosen) {
      var kinds = chosen || LEVELS[level - 1], make = kinds[turn % kinds.length];
      for (var tries = 0; tries < 5000; tries++) {
        var p = make(); if (!p) continue;
        p.cells = p.all.slice(0, 8); p.answer = p.all[8];
        if (p.apart && p.all.concat(p.options).some(function (v) { return v[p.apart[0]] === v[p.apart[1]]; })) continue;
        var pics = p.options.map(function (v) { return svg(p.kind, v); }), cells = p.cells.map(function (v) { return svg(p.kind, v); }), key = cells.join('');
        if (pics.length !== CHOICES || new Set(pics).size !== CHOICES || seen.has(key) || !oneAnswer(p)) continue;
        seen.add(key);
        var order = shuffle(pics.map(function (x, i) { return i; }));
        return { visual: true, text: 'Which picture completes the grid?', level: level, type: TYPES[p.type], method: METHOD[p.type], why: p.why, cells: cells,
          options: order.map(function (i) { return pics[i]; }), correct: String(order.indexOf(0)), kind: p.kind, data: { cells: p.cells, answer: p.answer, options: order.map(function (i) { return p.options[i]; }) } };
      }
      throw new Error('No puzzle found for level ' + level);
    }
    return { build: build, only: only, shuffle: shuffle };
  }

  root.MigaVisual = {
    TYPES: TYPES,
    make: function (total, random, options) {
      options = options || {};
      var m = maker(random || Math.random, options.kids), seen = new Set(), out = [], levels = [1, 2, 3, 4, 5, 6, 7], makers = {};
      // Not every level has every kind: the test is then spread over the levels that do.
      if (options.type && !options.kids) levels = levels.filter(function (n) { return (makers[n] = m.only(n, options.type)).length; });
      for (var i = 0; i < total; i++) { var at = Math.floor(i * levels.length / total), first = Math.ceil(at * total / levels.length); out.push(m.build(levels[at], i - first, seen, makers[levels[at]])); }
      return options.shuffled ? m.shuffle(out) : out;
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
