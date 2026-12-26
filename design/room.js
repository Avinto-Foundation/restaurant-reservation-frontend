/* One little 3D restaurant, drawn as flat polygons on a canvas. Shared by every screen. */
var SweetRoom = (function () {
  var C = { ink: '#3b3e1f', olive: '#6b6f3a', moss: '#a9a44c', sage: '#dfe6cc', white: '#fffef8', pink: '#f4a9be', rose: '#d9628a', butter: '#f9db7a', sky: '#a9d3e6', deep: '#5b9dbb', leaf: '#7fa35a', wood: '#d9a86c', tomato: '#d9573b', blush: '#fbdde5' };
  var TABLES = [
    { id: 1, x: 4.2, y: 1.55, s: 'q', min: 2, max: 4, zone: 'Window', feat: 'Sofa seat, garden view', st: 'available', dep: 500, look: [4.2, 0, 1.3], from: [0, 1] },
    { id: 2, x: 7.4, y: 1.55, s: 'q', min: 2, max: 4, zone: 'Window', feat: 'Sofa seat, garden view', st: 'booked', dep: 500, look: [7.4, 0, 1.3], from: [0, 1] },
    { id: 3, x: 4.4, y: 4.4, s: 'r', min: 2, max: 4, zone: 'Indoor', feat: 'Near the counter', st: 'available', dep: 0, look: [6, 0, 1.2] },
    { id: 4, x: 7.4, y: 4.3, s: 'r', min: 2, max: 4, zone: 'Indoor', feat: 'Middle of the room', st: 'held', dep: 0, look: [9, 0, 1.2] },
    { id: 5, x: 10.6, y: 4.7, s: 'r', min: 2, max: 4, zone: 'Stage', feat: 'Front row, live music', st: 'available', dep: 800, look: [12, 0, 1.25] },
    { id: 6, x: 5.6, y: 7.2, s: 's', min: 1, max: 2, zone: 'Indoor', feat: 'Quiet corner for two', st: 'small', dep: 0, look: [7, 0, 1.2] },
    { id: 7, x: 9, y: 7.2, s: 'r', min: 2, max: 4, zone: 'Indoor', feat: 'Stage view', st: 'available', dep: 0, look: [11.6, 0, 1.2] },
    { id: 8, x: 12.5, y: 7.2, s: 'r', min: 2, max: 4, zone: 'Stage', feat: 'Stage view', st: 'booked', dep: 800, look: [12, 0, 1.2] },
    { id: 9, x: 2.6, y: 11.1, s: 'r', min: 2, max: 4, zone: 'Terrace', feat: 'Open air', st: 'available', dep: 0, look: [5, 5, 1.2] },
    { id: 10, x: 7, y: 11.2, s: 'r', min: 2, max: 4, zone: 'Terrace', feat: 'Under the umbrella', st: 'available', dep: 0, look: [7, 0, 1.4] },
    { id: 11, x: 11.4, y: 11.1, s: 'r', min: 2, max: 4, zone: 'Terrace', feat: 'Open air', st: 'blocked', dep: 0, look: [9, 5, 1.2] }
  ];
  var CAMS = {
    room: { e: [7, 24.5, 15.5], t: [7, 6.1, 0], f: 1.62 },
    top: { e: [7, 6.52, 46], t: [7, 6.5, 0], f: 3.1 },
    corner: { e: [19.5, 21, 13], t: [6.7, 5.6, 0], f: 1.72 },
    hero: { e: [18.5, 20.5, 12.5], t: [7.2, 6, 0], f: 1.62 }
  };
  function seatCam(t) {
    var dx = t.look[0] - t.x, dy = t.look[1] - t.y, l = Math.hypot(dx, dy) || 1;
    var k = 1.75;
    return { e: [t.x - dx / l * k, t.y - dy / l * k, 1.62], t: [t.x + dx / l * 3, t.y + dy / l * 3, 0.98], f: 0.92 };
  }
  var objs, O, M;
  function P(x, y, z) { var c = Math.cos(M[2]), s = Math.sin(M[2]); return [M[0] + x * c - y * s, M[1] + x * s + y * c, z]; }
  function at(x, y, a, fn) { var m = M; var p = P(x, y, 0); M = [p[0], p[1], m[2] + a]; fn(); M = m; }
  function obj(x, y, layer, fn) { O = { x: x, y: y, l: layer, f: [] }; objs.push(O); fn(); }
  function face(pts, col, ctr, line) { O.f.push({ p: pts, c: col, k: ctr, s: line !== false }); }
  function box(x, y, z, w, d, h, col, topc) {
    var a = P(x, y, z), b = P(x + w, y, z), c = P(x + w, y + d, z), e = P(x, y + d, z), u = function (p) { return [p[0], p[1], z + h]; };
    var k = P(x + w / 2, y + d / 2, z + h / 2);
    face([u(a), u(b), u(c), u(e)], topc || col, k); face([a, b, u(b), u(a)], col, k); face([b, c, u(c), u(b)], col, k); face([c, e, u(e), u(c)], col, k); face([e, a, u(a), u(e)], col, k);
  }
  function ring(x, y, z, r, n) { var o = []; for (var i = 0; i < n; i++) { var a = i / n * 6.28318 + 0.2; o.push(P(x + r * Math.cos(a), y + r * Math.sin(a), z)); } return o; }
  function cyl(x, y, z, r, h, col, topc, n, r2) {
    n = n || 14; var a = ring(x, y, z, r, n), b = ring(x, y, z + h, r2 === undefined ? r : r2, n), k = P(x, y, z + h / 2);
    for (var i = 0; i < n; i++) { var j = (i + 1) % n; face([a[i], a[j], b[j], b[i]], Array.isArray(col) ? col[i % col.length] : col, k, n < 10); }
    face(b, topc || (Array.isArray(col) ? col[0] : col), k);
  }
  function blob(x, y, z, r, col) {
    var n = 7, k = P(x, y, z), rs = [[-0.8, .6], [0, 1], [0.75, .66]].map(function (q) { return ring(x, y, z + q[0] * r, r * q[1], n); });
    for (var q = 0; q < 2; q++) for (var i = 0; i < n; i++) { var j = (i + 1) % n; face([rs[q][i], rs[q][j], rs[q + 1][j], rs[q + 1][i]], col, k, false); }
    face(rs[2], col, k, false);
  }
  function shadow(x, y, r) { O.f.push({ p: ring(x, y, 0.012, r, 16), c: 'rgba(59,62,31,.16)', raw: 1 }); }
  function chair(x, y, a, col) {
    var p = P(x, y, 0);
    obj(p[0], p[1], 2, function () {
      at(x, y, a, function () {
        [[-.19, -.19], [.15, -.19], [-.19, .15], [.15, .15]].forEach(function (l) { box(l[0], l[1], 0, .04, .04, .42, C.ink); });
        box(-.23, -.23, .42, .46, .46, .07, col); box(-.23, .19, .49, .46, .05, .42, col);
      });
    });
  }
  function place(x, y) { cyl(x, y, .79, .15, .015, C.white, C.white, 12); }
  function table(t, theme) {
    var hue = { Window: C.pink, Indoor: C.butter, Stage: C.sky, Terrace: C.white }[t.zone], seat = { Window: C.leaf, Indoor: C.rose, Stage: C.deep, Terrace: C.leaf }[t.zone];
    if (theme && t.zone !== 'Terrace') hue = theme;
    var i, n = t.max > 2 ? 4 : 2, w = t.s === 'q' ? 1.5 : t.s === 's' ? .8 : 0;
    obj(t.x, t.y, 1.5, function () { shadow(t.x, t.y, w ? w * .75 : 1.05); });
    if (t.s !== 'q') for (i = 0; i < n; i++) { var a = i / n * 6.28318 + (n === 4 ? .785 : 1.571); chair(t.x + Math.cos(a) * .92, t.y + Math.sin(a) * .92, a - 1.5708, seat); }
    else { chair(t.x - .36, t.y + .78, 0, seat); chair(t.x + .36, t.y + .78, 0, seat); }
    obj(t.x, t.y, 2, function () {
      if (w) { var d = t.s === 'q' ? .85 : .8; box(t.x - .06, t.y - .06, 0, .12, .12, .7, C.ink); box(t.x - w / 2, t.y - d / 2, .56, w, d, .22, hue); }
      else { cyl(t.x, t.y, 0, .3, .05, C.ink); cyl(t.x, t.y, .05, .06, .6, C.ink, C.ink, 6); cyl(t.x, t.y, .56, .64, .22, hue, hue, 18); }
    });
    obj(t.x, t.y, 2, function () {
      O.up = 1;
      if (t.st === 'booked' || t.st === 'blocked') { box(t.x - .16, t.y - .03, .79, .32, .07, .2, C.white); }
      else {
        for (i = 0; i < n; i++) { var b = i / n * 6.28318 + (n === 4 ? .785 : 1.571); place(t.x + Math.cos(b) * (w === 1.5 ? .5 : .42), t.y + Math.sin(b) * (w ? .24 : .42)); }
        cyl(t.x, t.y, .79, .055, .16, C.white, C.sky, 8); blob(t.x, t.y, 1.03, .11, t.id % 2 ? C.rose : C.tomato); blob(t.x + .1, t.y + .03, .99, .07, C.butter);
      }
    });
  }
  function plant(x, y, s) {
    obj(x, y, 1.5, function () { shadow(x, y, .42 * s); });
    obj(x, y, 2, function () { cyl(x, y, 0, .2 * s, .4 * s, C.rose, C.olive, 10, .27 * s); });
    obj(x, y, 2, function () { O.up = 1; blob(x - .13 * s, y, .72 * s, .3 * s, C.leaf); blob(x + .17 * s, y + .05, .86 * s, .27 * s, '#93b56a'); blob(x, y - .06, 1.12 * s, .24 * s, C.leaf); });
  }
  function umbrella(x, y) { obj(x, y + .02, 3, function () { cyl(x, y, .8, .04, 1.5, C.wood, C.wood, 6); cyl(x, y, 2.05, 1.35, .55, [C.pink, C.white], C.pink, 12, .06); }); }
  function shell(g, terr) {
    var i, j;
    obj(7, 6, 0, function () {
      for (i = 0; i < 14; i++) for (j = 0; j < 9; j++) face([[i, j, 0], [i + 1, j, 0], [i + 1, j + 1, 0], [i, j + 1, 0]], (i + j) % 2 ? g[1] : g[0], null, false);
      if (terr) for (j = 0; j < 8; j++) face([[0, 9 + j * .5, 0], [14, 9 + j * .5, 0], [14, 9.5 + j * .5, 0], [0, 9.5 + j * .5, 0]], j % 2 ? '#b9cc97' : '#c5d6a5', null, false);
      face([[0, terr ? 13 : 9, -.35], [14, terr ? 13 : 9, -.35], [14, terr ? 13 : 9, 0], [0, terr ? 13 : 9, 0]], C.olive);
    });
    obj(7, 0, 1, function () {
      face([[0, 0, 0], [14, 0, 0], [14, 0, 3], [0, 0, 3]], C.blush, [7, -1, 1]); face([[0, 0, 0], [14, 0, 0], [14, 0, .9], [0, 0, .9]], C.pink, [7, -1, 1]);
      face([[0, 0, 0], [0, 9, 0], [0, 9, 3], [0, 0, 3]], C.blush, [-1, 4, 1]); face([[0, 0, 0], [0, 9, 0], [0, 9, .9], [0, 0, .9]], C.pink, [-1, 4, 1]);
      face([[14, 0, 0], [14, 9, 0], [14, 9, 3], [14, 0, 3]], C.blush, [15, 4, 1]); face([[14, 0, 0], [14, 9, 0], [14, 9, .9], [14, 0, .9]], C.pink, [15, 4, 1]);
      [2.95, 6.15].forEach(function (x) {
        var y = .02, q = function (a, b, c, d, col, l) { face([[a, y, b], [c, y, b], [c, y, d], [a, y, d]], col, null, l); };
        q(x, 1.05, x + 2.5, 2.5, C.white); y = .03; q(x + .1, 1.15, x + 2.4, 2.4, C.sky, false); y = .035;
        face([[x + .1, y, 1.15], [x + 2.4, y, 1.15], [x + 2.4, y, 1.55], [x + 1.8, y, 1.75], [x + 1.1, y, 1.5], [x + .5, y, 1.7], [x + .1, y, 1.55]], C.leaf, null, false); y = .04;
        q(x + 1.2, 1.1, x + 1.3, 2.45, C.white, false);
      });
      for (i = 0; i < 28; i++) { var s = [], x0 = i * .5; for (j = 0; j <= 6; j++) { var a = j / 6 * 3.14159; s.push([x0 + .25 + .25 * Math.cos(a), .05, 2.95 - .2 * Math.sin(a)]); } face(s, i % 2 ? C.white : C.rose, null, false); }
      face([[0, .05, 2.93], [14, .05, 2.93], [14, .05, 3], [0, .05, 3]], C.rose, null, false);
    });
  }
  function stage() {
    obj(12.2, .3, 1.2, function () {
      for (var i = 0; i < 8; i++) face([[10.4 + i * .45, .06, .3], [10.85 + i * .45, .06, .3], [10.85 + i * .45, .06, 2.7], [10.4 + i * .45, .06, 2.7]], i % 2 ? C.deep : C.sky, null, false);
      box(10.4, .1, 0, 3.6, 2.3, .3, C.wood, '#edc791');
    });
    obj(12.2, 1.2, 2, function () { O.lift = 1; cyl(12.2, 1.2, .3, .16, .03, C.ink); cyl(12.2, 1.2, .33, .02, 1.15, C.ink, C.ink, 6); blob(12.2, 1.2, 1.55, .09, C.ink); });
    obj(13.2, 1, 2, function () { box(12.95, .7, .3, .55, .45, .8, C.ink); });
    obj(11.2, 1, 2, function () { cyl(11.2, .95, .3, .3, .42, C.tomato, C.white, 12); });
  }
  function counter() {
    [3.5, 4.5, 5.5, 6.5].forEach(function (y, k) {
      obj(.8, y + .5, 2, function () { box(.35, y, 0, .85, 1, .95, k % 2 ? C.white : C.sky, C.wood); });
      if (k < 4) { obj(1.75, y + .5, 2, function () { cyl(1.75, y + .5, 0, .05, .6, C.ink, C.ink, 6); cyl(1.75, y + .5, .6, .2, .08, C.rose, C.rose, 10); }); }
    });
    obj(.5, 4.4, 2, function () { O.up = 1; box(.45, 4.2, .95, .5, .6, .45, C.tomato); });
    obj(.5, 5.9, 2, function () { O.up = 1; cyl(.75, 5.9, .95, .2, .05, C.white); blob(.75, 5.9, 1.1, .14, C.butter); });
    obj(.3, 5.5, 3, function () { for (var i = 0; i < 9; i++) { var y = 3.3 + i * .5; face([[.05, y, 2.75], [.05, y + .5, 2.75], [1.25, y + .5, 2.2], [1.25, y, 2.2]], i % 2 ? C.white : C.leaf); } });
  }
  function washroom() { obj(1.2, 1.1, 2, function () { box(0, 0, 0, 2.3, 2.1, 2.2, C.sage, C.white); face([[.7, 2.12, 0], [1.6, 2.12, 0], [1.6, 2.12, 1.75], [.7, 2.12, 1.75]], C.deep); face([[1.4, 2.14, .8], [1.48, 2.14, .8], [1.48, 2.14, .9], [1.4, 2.14, .9]], C.butter); }); }
  function sofa(x) { obj(x, .45, 1.6, function () { box(x - 1.15, .08, 0, 2.3, .25, 1, C.leaf); box(x - 1.15, .33, 0, 2.3, .5, .45, '#93b56a'); }); }
  function rail() { for (var i = 0; i < 14; i++) if (i < 6 || i > 7) (function (i) { obj(i + .5, 9, 2, function () { box(i, 8.93, 0, 1, .14, .55, C.white, C.rose); }); })(i); }
  function shop(col, aw, seed) {
    obj(0, 0, 0, function () { M = [0, 0, 0]; face(ring(0, 1, 0, 4.4, 28), C.sage, null, false); });
    obj(0, 0, 2, function () { box(-2, -1.4, 0, 4, 2.8, 3, col, C.white); });
    obj(0, 1.4, 3, function () {
      var q = function (a, b, c, d, k, y) { face([[a, y || 1.42, b], [c, y || 1.42, b], [c, y || 1.42, d], [a, y || 1.42, d]], k); };
      q(-1.7, 0, -.8, 1.8, C.olive); q(-1.55, .8, -.95, 1.65, C.sky, 1.44); q(-.45, .6, 1.7, 1.8, C.white); q(-.33, .72, 1.58, 1.7, C.sky, 1.44); q(.58, .72, .67, 1.7, C.white, 1.45);
      for (var i = 0; i < 8; i++) { var x = -2.1 + i * .525, k = i % 2 ? C.white : aw; face([[x, 1.42, 2.65], [x + .525, 1.42, 2.65], [x + .525, 2.2, 2.05], [x, 2.2, 2.05]], k); var s = []; for (var j = 0; j <= 6; j++) { var a = j / 6 * 3.14159; s.push([x + .2625 + .2625 * Math.cos(a), 2.2, 2.05 - .24 * Math.sin(a)]); } face(s, k); }
    });
    plant(-2.5, 1.7, 1.1); plant(2.6, 1.6, seed ? .9 : 1.25);
    if (seed !== 1) { chair(1.2, 3.3, 0, C.rose); obj(1.2, 2.5, 2.5, function () { cyl(1.2, 2.5, 0, .05, .6, C.ink, C.ink, 6); cyl(1.2, 2.5, .6, .5, .1, C.butter); }); }
  }
  function build(name, opt) {
    objs = []; M = [0, 0, 0]; opt = opt || {};
    var a = name.split(':');
    if (a[0] === 'shop') { var S = [[C.butter, C.rose], [C.pink, C.leaf], [C.sky, C.tomato]][+a[1]]; shop(S[0], S[1], +a[1]); return objs; }
    if (a[0] === 'item') {
      var T = { x: 0, y: 0, id: 1, min: 2, max: 4, st: 'available', zone: 'Indoor', s: 'r' };
      ({ round: function () { table(T); }, stageround: function () { T.zone = 'Stage'; table(T); }, square: function () { T.s = 's'; T.max = 2; T.zone = 'Stage'; table(T); }, rect: function () { T.s = 'q'; T.zone = 'Window'; table(T); }, chair: function () { chair(0, 0, .5, C.rose); }, plant: function () { plant(0, 0, 1.2); }, umbrella: function () { umbrella(0, 0); }, washroom: function () { at(-1, -1, 0, function () { washroom(); }); }, counter: function () { obj(0, 0, 2, function () { box(-1, -.4, 0, 2, .8, .95, C.sky, C.wood); }); obj(0, 0, 2, function () { O.up = 1; box(-.6, -.25, .95, .5, .5, .45, C.tomato); }); }, stage: function () { obj(0, 0, 1, function () { box(-1.2, -.8, 0, 2.4, 1.6, .3, C.wood, '#edc791'); }); obj(0, 0, 2, function () { cyl(0, 0, .3, .02, 1.1, C.ink, C.ink, 6); blob(0, 0, 1.45, .12, C.ink); }); }, window: function () { obj(0, 0, 1, function () { box(-1, -.06, 0, 2, .12, 1.7, C.pink); face([[-.75, .07, .35], [.75, .07, .35], [.75, .07, 1.45], [-.75, .07, 1.45]], C.white); face([[-.65, .08, .45], [.65, .08, .45], [.65, .08, 1.35], [-.65, .08, 1.35]], C.sky); face([[-.65, .09, .45], [.65, .09, .45], [.65, .09, .7], [0, .09, .85], [-.65, .09, .65]], C.leaf); }); } })[a[1]]();
      return objs;
    }
    shell([C.white, '#fbe9ae'], true); stage(); washroom(); counter(); sofa(4.2); sofa(7.4); rail();
    TABLES.forEach(function (t) { table(t); }); umbrella(7, 11.2);
    plant(9.6, .7, 1); plant(13.4, 3.4, 1.2); plant(2.9, .8, .9); plant(.6, 8.5, 1); plant(.6, 9.7, 1.1); plant(13.4, 9.7, 1.1); plant(4.7, 12.5, .8); plant(9.3, 12.5, .8);
    return objs;
  }
  var cache = {};
  function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
  function norm(a) { var l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }
  function basis(cam) { var f = norm(sub(cam.t, cam.e)), r = norm(cross([0, 0, 1], f)), u = cross(f, r); return { f: f, r: r, u: u }; }
  function proj(cam, W, H, p) { var b = basis(cam), d = sub(p, cam.e), z = dot(d, b.f), s = cam.f * Math.min(H, W / 1.4) / z; return [W / 2 + (cam.ox || 0) + dot(d, b.r) * s, H / 2 + (cam.oy || 0) - dot(d, b.u) * s, z]; }
  function tint(c, k) { if (c[0] !== '#') return c; var n = parseInt(c.slice(1), 16), f = function (v) { return Math.max(0, Math.min(255, Math.round(v * k))); }; return 'rgb(' + f(n >> 16) + ',' + f(n >> 8 & 255) + ',' + f(n & 255) + ')'; }
  var L = norm([-.4, .55, .85]);
  function polys(name, cam, W, H) {
    var os = cache[name] || (cache[name] = build(name)), b = basis(cam), S = cam.f * Math.min(H, W / 1.4), out = [], cx = W / 2 + (cam.ox || 0), cy = H / 2 + (cam.oy || 0), near = .12;
    var list = os.map(function (o, i) { return { o: o, i: i, d: Math.hypot(o.x - cam.e[0], o.y - cam.e[1]) }; });
    list.sort(function (p, q) { return p.o.l - q.o.l || (Math.abs(q.d - p.d) > 1e-6 ? q.d - p.d : p.i - q.i); });
    list.forEach(function (it) {
      if (it.o.l === 2 && it.d < .95 && cam.e[2] < 2.4) { if (it.d < .5 || !it.o.up) return; }
      var fs = [];
      it.o.f.forEach(function (f) {
        var p = f.p, n = f.raw ? [0, 0, 1] : norm(cross(sub(p[1], p[0]), sub(p[2], p[0]))), m = [0, 0, 0];
        p.forEach(function (q) { m[0] += q[0] / p.length; m[1] += q[1] / p.length; m[2] += q[2] / p.length; });
        if (f.k) { if (dot(n, sub(m, f.k)) < 0) n = [-n[0], -n[1], -n[2]]; if (dot(n, sub(cam.e, m)) <= 0) return; } else if (dot(n, sub(cam.e, m)) < 0) n = [-n[0], -n[1], -n[2]];
        var v = p.map(function (q) { var d = sub(q, cam.e); return [dot(d, b.r), dot(d, b.u), dot(d, b.f)]; }), c = [], i;
        for (i = 0; i < v.length; i++) { var A = v[i], B = v[(i + 1) % v.length]; if (A[2] > near) c.push(A); if ((A[2] > near) !== (B[2] > near)) { var t = (near - A[2]) / (B[2] - A[2]); c.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, near]); } }
        if (c.length < 3) return;
        fs.push({ d: Math.hypot(m[0] - cam.e[0], m[1] - cam.e[1], m[2] - cam.e[2]), g: f, p: c.map(function (q) { return [cx + q[0] * S / q[2], cy - q[1] * S / q[2]]; }), fill: f.raw ? f.c : tint(f.c, .8 + .24 * Math.max(0, dot(n, L))), line: f.s });
      });
      if (it.o.l >= 2) fs.sort(function (p, q) { return q.d - p.d; });
      fs.forEach(function (q) { out.push(q); });
    });
    return out;
  }
  var PX = {
    free: ['..rr..rr..', '.rppr.pprr', 'rpwpprpppr', 'rppppppppr', 'rppppppppr', '.rppppppr.', '..rppppr..', '...rppr...', '....rr....'],
    star: ['....kk....', '....yy....', '...kyyk...', 'kkkyyyykkk', 'kyyyyyyyyk', '.kyyyyyyk.', '..kyyyyk..', '..kyyyyk..', '.kyykkyyk.', '.kkk..kkk.'],
    held: ['kkkkkkkk', '.kbbbbk.', '.kbyybk.', '..kyyk..', '...kk...', '..kbyk..', '.kbbybk.', '.kyyyyk.', 'kkkkkkkk'],
    booked: ['kk....kk', 'ktk..ktk', '.ktkktk.', '..kttk..', '..kttk..', '.ktkktk.', 'ktk..ktk', 'kk....kk'],
    blocked: ['..kkkk..', '.kk..kk.', '.k....k.', 'kkkkkkkk', 'ksssssssk'.slice(0, 8), 'ksskksk'.slice(0, 7) + 'k', 'kssskssk', 'kkkkkkkk'],
    small: ['.kk.....', 'kook....', '.kk.....', 'kppk.k..', 'kppk.kk.', 'kppkkkkk', '.kk..kk.', '.kk..k..'],
    window: ['kkkkkkkkkk', 'kwwwwwwwwk', 'kwbbwbbbwk', 'kwbbwbbbwk', 'kwwwwwwwwk', 'kwbgwbgbwk', 'kwggwgggwk', 'kwwwwwwwwk', 'kkkkkkkkkk'],
    plant: ['...gg.g...', '.ggdggdg..', 'gdggggggg.', '.ggdggdgg.', '..gggggg..', '...gddg...', '..rrrrrr..', '..rpppprr'.slice(0, 8) + '..', '...rppr...', '...rrrr...'],
    mic: ['..kkk...', '.ksssk..', '.kswsk..', '.ksssk..', '..kkk...', '...k....', '...k....', '...k....', '.kkkkk..'],
    umbrella: ['.....k.....', '...pppww...', '..ppwwppw..', '.ppwwwpppw.', 'pppwwwpppww', '.....o.....', '.....o.....', '.....o.....', '...ooooo...'],
    cup: ['..w..w....', '...w..w...', '..w..w....', 'kkkkkkkk..', 'krrrrrrkkk', 'krpprrrk.k', 'krprrrrkkk', '.krrrrk...', '..kkkk....']
  };
  function flat(name, W, H, a) {
    /* gingham:<edge colour>:<cell> and stripe:<colA>:<colB>:<size> patterns, optional scalloped foot */
    var o = [], i, q = name.split(':'), R = function (x, y, w, h, c) { o.push({ p: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], fill: c }); };
    if (q[0] === 'px') {
      var G = PX[q[1]], n0 = G.length, u = Math.min(W / G[0].length, H / n0), PAL = { k: '#3b3e1f', g: '#7fa35a', d: '#567a38', p: '#f4a9be', r: '#d9628a', y: '#f9db7a', b: '#a9d3e6', e: '#5b9dbb', w: '#fffef8', o: '#d9a86c', t: '#d9573b', s: '#9a9c84' };
      G.forEach(function (row, y) { for (var x = 0; x < row.length; x++) if (row[x] !== '.') R(x * u, y * u, u + .4, u + .4, PAL[row[x]]); }); return o;
    }
    if (q[0] === 'gingham') {
      R(0, 0, W, H, '#fffef8'); var c = +q[2] || 46, cols = ['rgba(169,164,76,.62)', 'rgba(107,111,58,.62)', 'rgba(244,169,190,.75)'];
      for (i = -2 * Math.ceil(H / c / 2); i * c < W + H; i += 2) { var x = i * c, k = cols[((i / 2) % 3 + 3) % 3]; o.push({ p: [[x, 0], [x + c, 0], [x + c + H, H], [x + H, H]], fill: k }); o.push({ p: [[x + H, 0], [x + H + c, 0], [x + c, H], [x, H]], fill: k }); }
    } else for (i = 0; i * +q[3] < W; i++) R(i * +q[3], 0, +q[3], H, i % 2 ? q[2] : q[1]);
    if (a) { var n = Math.round(W / 56), w = W / n, r = 18, pts = [[0, H - r]]; for (i = 0; i < n; i++) for (var j = 1; j <= 8; j++) { var t = 3.14159 * (1 - j / 8); pts.push([i * w + w / 2 + w / 2 * Math.cos(t), H - r + r * Math.sin(t)]); } pts.push([W, H + 2], [0, H + 2]); o.push({ p: pts, fill: a }); }
    return o;
  }
  function camOf(n, k) { return CAMS[k] || (n.indexOf('shop') === 0 ? { e: [4.2, 11, 5.2], t: [0, .6, 1.15], f: 2.05 } : { e: [2.4, 4.2, 3.4], t: [0, 0, { umbrella: 1.7, washroom: 1, plant: .75, window: .85 }[n.split(':')[1]] || .5], f: { chair: 5, plant: 3.6, umbrella: 2, washroom: 1.7, round: 2.6, stageround: 2.6, rect: 2.7, square: 3.1 }[n.split(':')[1]] || 2.5 }); }
  function specOf(cv, cam) {
    var n = cv.getAttribute('data-scene'), W = cv.clientWidth, H = cv.clientHeight;
    if (/^(gingham|stripe|px)/.test(n)) return flat(n, W, H, cv.getAttribute('data-foot'));
    return polys(n, cam || cv._cam || camOf(n, cv.getAttribute('data-cam')), W, H);
  }
  function draw(cv, cam) {
    var W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return;
    var d = Math.min(2, window.devicePixelRatio || 1), g = cv.getContext('2d');
    if (cv.width !== Math.round(W * d) || cv.height !== Math.round(H * d)) { cv.width = Math.round(W * d); cv.height = Math.round(H * d); }
    g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, W, H); g.lineJoin = 'round';
    cv._cam = cam || cv._cam;
    specOf(cv, cam).forEach(function (q) {
      g.beginPath(); q.p.forEach(function (p, i) { i ? g.lineTo(p[0], p[1]) : g.moveTo(p[0], p[1]); }); g.closePath(); g.fillStyle = q.fill; g.fill();
      g.strokeStyle = q.line ? 'rgba(59,62,31,.55)' : q.fill; g.lineWidth = q.line ? .9 : .6; if (q.line || q.fill[0] === 'r' && q.fill[3] === '(') g.stroke();
    });
  }
  function paint(root) {
    if (!root) return; var go = function () { root.querySelectorAll('canvas[data-scene]').forEach(function (c) { if (!c.hasAttribute('data-live')) draw(c); }); };
    go(); if (window.ResizeObserver && !root._ro) { root._ro = new ResizeObserver(go); root._ro.observe(root); }
  }
  function mix(a, b, k) { var m = function (p, q) { return p + (q - p) * k; }; return { e: a.e.map(function (v, i) { return m(v, b.e[i]); }), t: a.t.map(function (v, i) { return m(v, b.t[i]); }), f: m(a.f, b.f), ox: m(a.ox || 0, b.ox || 0), oy: m(a.oy || 0, b.oy || 0) }; }
  return { TABLES: TABLES, CAMS: CAMS, seatCam: seatCam, proj: proj, polys: polys, flat: flat, camOf: camOf, spec: specOf, draw: draw, paint: paint, mix: mix };
})();