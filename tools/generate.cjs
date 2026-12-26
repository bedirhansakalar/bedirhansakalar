// Generates the animated SVGs used in README.md.  Usage: npm i fontkit && node generate.cjs <outDir>
const fs = require('fs'), path = require('path'), fontkit = require('fontkit');
const out = process.argv[2] || 'assets'; fs.mkdirSync(out, { recursive: true });
const base = fontkit.openSync(process.env.FONT || 'C:/Windows/Fonts/bahnschrift.ttf');
const faces = {}; const face = (w, d) => faces[w + '-' + d] ??= base.getVariation({ wght: w, wdth: d });
const r1 = n => +n.toFixed(1), TAU = Math.PI * 2;

// Colours follow aeronautical charts: magenta route, blue water, navy ink.
const themes = {
  light: { ground: '#E8F0E7', contour: '#C2D3C0', contourHi: '#A9C0A8', water: '#BBD8E8', shore: '#7FAFC9', ink: '#17294A', muted: '#4A5B72', route: '#B01E6B', body: '#FFFFFF', solid: '#8FA79A', sky: '#E4EDF4' },
  dark: { ground: '#111E27', contour: '#22353F', contourHi: '#2F4954', water: '#15394E', shore: '#2F6685', ink: '#E9F0F2', muted: '#9DB0BA', route: '#FF72B2', body: '#0B151C', solid: '#3F5A66', sky: '#0F1A2A' },
};

function text(str, x, y, size, fill, { w = 600, d = 100, anchor = 'start', extra = '', track = 0 } = {}) {
  const f = face(w, d), run = f.layout(str), k = size / f.unitsPerEm;
  const width = run.positions.reduce((a, p) => a + p.xAdvance * k + track, 0) - track;
  let cx = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x, dd = '';
  run.glyphs.forEach((g, i) => {
    for (const c of g.path.commands) {
      const L = { moveTo: 'M', lineTo: 'L', quadraticCurveTo: 'Q', bezierCurveTo: 'C', closePath: 'Z' }[c.command];
      dd += L + c.args.map((v, j) => r1(j % 2 ? y - v * k : cx + v * k)).join(' ');
    }
    cx += run.positions[i].xAdvance * k + track;
  });
  return { svg: `<path fill="${fill}" d="${dd}"${extra ? '>' + extra + '</path>' : '/>'}`, width };
}

function spline(P, per = 60) { // closed Catmull-Rom, resampled by arc length
  const n = P.length, pts = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < per; j++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map(o => P[(i + o + n) % n]), t = j / per;
    pts.push([0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t ** 3)));
  }
  const cum = [0]; pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; cum.push(cum[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); });
  const len = cum.at(-1);
  const at = s => { s = ((s % len) + len) % len; let i = 0, hi = cum.length - 1; while (hi - i > 1) { const m = (i + hi) >> 1; cum[m] <= s ? i = m : hi = m; }
    const a = pts[i], b = pts[(i + 1) % pts.length], u = (s - cum[i]) / (cum[i + 1] - cum[i]); return [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; };
  const heading = s => { const a = at(s - 5), b = at(s + 5); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  return { len, at, heading, knot: i => cum[i * per], d: 'M' + pts.filter((_, i) => i % 5 === 0).map(p => p.map(r1).join(' ')).join('L') + 'Z' };
}
const unwrap = a => { for (let i = 1; i < a.length; i++) { while (a[i] - a[i - 1] > 180) a[i] -= 360; while (a[i] - a[i - 1] < -180) a[i] += 360; } return a; };
const anim = (attr, values, dur, x = '') => `<animate attributeName="${attr}" values="${values.join(';')}" dur="${dur}s" repeatCount="indefinite"${x}/>`;
const xf = (type, values, dur) => `<animateTransform attributeName="transform" type="${type}" values="${values.join(';')}" dur="${dur}s" repeatCount="indefinite"/>`;
// keyed animation: pairs [time 0..1, value]
const keyed = (attr, pairs, dur) => anim(attr, pairs.map(p => p[1]), dur, ` keyTimes="${pairs.map(p => +p[0].toFixed(4)).join(';')}"`);

const doc = (w, h, title, bg, defs, body, moving, still) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" role="img" aria-label="${title}"><title>${title}</title><style>.s{display:none}@media(prefers-reduced-motion:reduce){.m{display:none}.s{display:inline}}</style><defs><clipPath id="c"><rect width="${w}" height="${h}" rx="${w > 600 ? 14 : 12}"/></clipPath>${defs}</defs><g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="${bg}"/>${body}<g class="m">${moving}</g><g class="s">${still}</g></g></svg>`;

// ---------- hero: a three-drone swarm flying a chart route ----------
const field = (() => {
  const hills = [[1010, 250, 150, 1.15], [760, 235, 110, .8], [1190, 40, 150, .9], [560, 20, 130, .6], [330, 470, 170, .75], [40, 30, 150, .45]];
  return (x, y) => { let v = .08 * Math.sin(x / 90) * Math.cos(y / 70);
    for (const [a, b, s, h] of hills) v += h * Math.exp(-((x - a) ** 2 + ((y - b) * 1.25) ** 2) / (2 * s * s));
    const u = (x - 690) * .94 + (y - 430) * -.34, w = (x - 690) * .34 + (y - 430) * .94; // lake, long axis SW-NE
    return v - 1.1 * Math.exp(-(u * u) / (2 * 120 ** 2) - (w * w) / (2 * 34 ** 2)); };
})();
function contour(level, W, H, g = 10) {
  const segs = new Map(), key = p => p.map(v => v.toFixed(2)).join();
  const add = (a, b) => { for (const [p, q] of [[a, b], [b, a]]) { const k = key(p); segs.has(k) ? segs.get(k).push(q) : segs.set(k, [q]); } };
  for (let x = -20; x < W + 20; x += g) for (let y = -20; y < H + 20; y += g) {
    const c = [[x, y], [x + g, y], [x + g, y + g], [x, y + g]], v = c.map(p => field(...p) - level), hit = [];
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; if (v[i] > 0 !== v[j] > 0) { let [p, q, a, b] = i < 2 ? [c[i], c[j], v[i], v[j]] : [c[j], c[i], v[j], v[i]]; const t = a / (a - b); hit.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    for (let i = 0; i + 1 < hit.length; i += 2) add(hit[i], hit[i + 1]);
  }
  let d = ''; const used = new Set();
  const walk = start => { const line = [start]; let cur = start; used.add(key(cur));
    for (;;) { const nx = segs.get(key(cur)).find(p => !used.has(key(p))); if (!nx) break; line.push(nx); used.add(key(nx)); cur = nx; }
    if (line.length < 6) return; const closed = segs.get(key(cur)).some(p => key(p) === key(start));
    const p = line.filter((_, i) => i % 2 === 0); d += 'M' + p[0].map(Math.round).join(' ');
    for (let i = 1; i < p.length - 1; i++) d += 'Q' + p[i].map(Math.round).join(' ') + ' ' + [(p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2].map(Math.round).join(' ');
    d += closed ? 'Z' : 'L' + p.at(-1).map(Math.round).join(' '); };
  const pt = k => k.split(',').map(Number);
  for (const [k, n] of segs) if (n.length === 1 && !used.has(k)) walk(pt(k));
  for (const k of segs.keys()) if (!used.has(k)) walk(pt(k));
  return d;
}
const levels = [.12, .24, .36, .48, .6, .72, .84, .96, 1.08].map(l => contour(l, 1200, 440)), lake = contour(-.3, 1200, 440);

function hero(c) {
  const W = 1200, H = 440, dur = 28, N = 168;
  const wp = [['Backend', 624, 330, -30, 20, 'end'], ['Mobile', 700, 146, -24, -20, 'end'], ['AI models', 868, 86, 0, -32], ['Embedded', 1034, 190, 32, 9, 'start'], ['Robotics', 880, 336, 0, 54]];
  const R = spline(wp.map(p => [p[1], p[2]])), t0 = .06; // leader reaches Backend at t0
  const pose = i => { const t = i / N, s = (t - t0) * R.len, col = (1 - Math.cos(TAU * t * 2)) / 2; // echelon inside the loop <-> column, so labels stay clear
    const mate = (lag, side) => { const h = R.heading(s - lag), p = R.at(s - lag); return [p[0] - Math.sin(h) * side, p[1] + Math.cos(h) * side, h]; };
    const p = R.at(s); return [[...p, R.heading(s)], mate(56, 12 * (1 - col)), mate(24 + 88 * col, 74 * (1 - col))]; };
  const F = Array.from({ length: N + 1 }, (_, i) => pose(i));
  const drone = (k, still) => {
    const lead = k === 0, col = lead ? c.route : c.ink, arms = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    const inner = `<path d="M-10-10L10 10M10-10L-10 10" stroke="${col}" stroke-width="3" stroke-linecap="round"/><rect x="-7" y="-4.5" width="15" height="9" rx="3.5" fill="${col}"/>` +
      arms.map(([x, y], i) => `<g transform="translate(${x * 11} ${y * 11})"><circle r="7.5" fill="${c.ground}" fill-opacity=".85" stroke="${col}" stroke-width="1.6"/><path d="M-6 0H6" stroke="${col}" stroke-width="1.8">${still ? '' : xf('rotate', i % 2 ? [360, 0] : [0, 360], .5)}</path></g>`).join('');
    const S = lead ? 1 : .82;
    if (still) { const p = F[60][k]; return `<g transform="translate(${r1(p[0])} ${r1(p[1])}) rotate(${r1(p[2] * 360 / TAU)}) scale(${S})">${inner}</g>`; }
    const rot = unwrap(F.map(f => f[k][2] * 360 / TAU));
    return `<g>${xf('translate', F.map(f => r1(f[k][0]) + ' ' + r1(f[k][1])), dur)}<g>${xf('rotate', rot.map(r1), dur)}<g transform="scale(${S})">${inner}</g></g></g>`; };
  const tri = f => f.map(p => r1(p[0]) + ',' + r1(p[1])).join(' ');
  const link = still => `<polygon points="${tri(F[60])}" fill="${c.route}" fill-opacity=".1" stroke="${c.route}" stroke-width="1.6" stroke-dasharray="5 5" stroke-linejoin="round">${still ? '' : anim('points', F.map(tri), dur) + anim('stroke-dashoffset', [0, -20], 1)}</polygon>`;
  const off = i => r1(-100 * (((i / N - t0) % 1 + 1) % 1));
  const trail = `<path d="${R.d}" pathLength="100" fill="none" stroke="${c.route}" stroke-width="4" stroke-linecap="round" stroke-dasharray="13 87"><animate attributeName="stroke-dashoffset" values="${r1(13 + 100 * t0)};${r1(13 + 100 * t0 - 100)}" dur="${dur}s" repeatCount="indefinite"/></path>`;
  let marks = '', pulses = '', labels = '', stillLabels = '';
  wp.forEach(([name, x, y, dx, dy, an = 'middle'], i) => {
    const t = t0 + R.knot(i) / R.len;
    marks += `<path d="M${x} ${y - 11}L${x + 10} ${y + 7}H${x - 10}Z" fill="${c.ground}" stroke="${c.route}" stroke-width="2.6" stroke-linejoin="round"/>`;
    pulses += `<circle cx="${x}" cy="${y}" r="8" fill="none" stroke="${c.route}" stroke-width="2.5" opacity="0">${keyed('r', [[0, 8], [t, 8], [t + .07, 44], [1, 44]], dur)}${keyed('opacity', [[0, 0], [t - .001, 0], [t, .9], [t + .07, 0], [1, 0]], dur)}</circle>` +
      `<path d="M${x} ${y - 11}L${x + 10} ${y + 7}H${x - 10}Z" fill="${c.route}" opacity="0">${keyed('opacity', [[0, 0], [t - .015, 0], [t, 1], [t + .07, 1], [t + .12, 0], [1, 0]], dur)}</path>`;
    labels += text(name, x + dx, y + dy, 25, c.ink, { anchor: an, w: 600, extra: keyed('fill', [[0, c.ink], [t - .02, c.ink], [t, c.route], [t + .08, c.route], [t + .13, c.ink], [1, c.ink]], dur) }).svg;
    stillLabels += text(name, x + dx, y + dy, 25, c.ink, { anchor: an, w: 600 }).svg;
  });
  const body = `<path d="${lake}" fill="${c.water}" stroke="${c.shore}" stroke-width="1.5"/>` +
    levels.map((d, i) => `<path d="${d}" fill="none" stroke="${i % 3 === 2 ? c.contourHi : c.contour}" stroke-width="${i % 3 === 2 ? 1.8 : 1.1}"/>`).join('') +
    text('Bedirhan', 56, 178, 116, c.ink, { w: 700, d: 88 }).svg + text('Şakalar', 56, 290, 116, c.ink, { w: 700, d: 88 }).svg +
    text('Computer engineering student', 60, 346, 27, c.muted, { w: 500 }).svg + text('and software developer', 60, 380, 27, c.muted, { w: 500 }).svg +
    `<path d="${R.d}" fill="none" stroke="${c.route}" stroke-width="2" stroke-opacity=".55" stroke-dasharray="9 7"/>` + marks;
  return doc(W, H, 'Bedirhan Şakalar, computer engineering student and software developer', c.ground, '', body,
    trail + pulses + labels + link() + drone(1) + drone(2) + drone(0), stillLabels + link(1) + drone(1, 1) + drone(2, 1) + drone(0, 1));
}

// ---------- Afet Mash: a message reroutes when a device drops out ----------
function mesh(c) {
  const dur = 10, n = [[44, 146], [118, 96], [112, 196], [196, 146], [274, 94], [280, 198], [356, 146]];
  const E = [[0, 1], [0, 2], [1, 3], [2, 3], [3, 4], [3, 5], [4, 6], [5, 6], [2, 5]];
  const down = [[0, 1], [.44, 1], [.47, 0], [.93, 0], [.97, 1], [1, 1]];
  const phone = ([x, y], col) => `<rect x="${x - 9}" y="${y - 15}" width="18" height="30" rx="4" fill="${c.body}" stroke="${col}" stroke-width="2.6"/><path d="M${x - 3} ${y + 10}H${x + 3}" stroke="${col}" stroke-width="2" stroke-linecap="round"/>`;
  const seg = ([a, b]) => `M${n[a].join(' ')}L${n[b].join(' ')}`;
  const edges = E.filter(e => !e.includes(3)).map(seg).join(''), hub = E.filter(e => e.includes(3)).map(seg).join('');
  const msg = (route, a, b) => { const step = (b - a) / (route.length - 1), k = route.map((v, i) => [a + i * step, n[v]]);
    const full = [[0, k[0][1]], ...k, [1, k.at(-1)[1]]];
    let s = ''; for (let i = 0; i < route.length - 1; i++) { const t = a + i * step, L = Math.hypot(n[route[i]][0] - n[route[i + 1]][0], n[route[i]][1] - n[route[i + 1]][1]);
      s += `<path d="${seg([route[i], route[i + 1]])}" stroke="${c.route}" stroke-width="4" stroke-linecap="butt" stroke-dasharray="${r1(L)}" stroke-dashoffset="${r1(L)}">${keyed('stroke-dashoffset', [[0, r1(L)], [t, r1(L)], [t + step, 0], [1, 0]], dur)}${keyed('opacity', [[0, 1], [b + .04, 1], [b + .08, 0], [1, 0]], dur)}</path>`; }
    const [ex, ey] = k.at(-1)[1];
    return { line: s, dot: `<circle r="7" fill="${c.route}" stroke="${c.ground}" stroke-width="2" opacity="0">${keyed('cx', full.map(p => [p[0], p[1][0]]), dur)}${keyed('cy', full.map(p => [p[0], p[1][1]]), dur)}${keyed('opacity', [[0, 0], [a - .02, 0], [a, 1], [b, 1], [b + .02, 0], [1, 0]], dur)}</circle><circle cx="${ex}" cy="${ey}" r="14" fill="none" stroke="${c.route}" stroke-width="2.5" opacity="0">${keyed('r', [[0, 14], [b, 14], [b + .08, 34], [1, 34]], dur)}${keyed('opacity', [[0, 0], [b - .001, 0], [b, .9], [b + .08, 0], [1, 0]], dur)}</circle>` }; };
  const m1 = msg([0, 1, 3, 4, 6], .05, .33), m2 = msg([0, 2, 5, 6], .56, .82);
  const others = n.filter((_, i) => i !== 3).map((p, i) => phone(p, i === 0 || i === 5 ? c.route : c.ink)).join('');
  const X = `<path d="M${n[3][0] - 8} ${n[3][1] - 8}l16 16m0-16l-16 16" stroke="${c.muted}" stroke-width="3" stroke-linecap="round"`;
  return doc(400, 240, 'Afet Mash: a message finds a new path when a device drops out', c.ground, '', text('Afet Mash', 22, 46, 31, c.ink, { w: 700 }).svg + `<path d="${edges}" stroke="${c.solid}" stroke-width="2"/>`,
    `<path d="${hub}" stroke="${c.solid}" stroke-width="2">${keyed('opacity', down, dur)}</path>${m1.line}${m2.line}<g>${phone(n[3], c.ink)}${keyed('opacity', down.map(([t, v]) => [t, v ? 1 : .22]), dur)}</g>${X} opacity="0">${keyed('opacity', down.map(([t, v]) => [t, 1 - v]), dur)}</path>${others}${m1.dot}${m2.dot}`,
    `<path d="${[[0, 2], [2, 5], [5, 6]].map(seg).join('')}" stroke="${c.route}" stroke-width="4"/><g opacity=".22">${phone(n[3], c.ink)}</g>${X}/>${others}`);
}

// ---------- Embedded LLM: tokens keep coming after ground contact is lost ----------
function space(c) {
  const dur = 12, cx = 200, cy = 432, Rp = 262, Ro = 318, A = 50, pt = (r, a) => [cx + r * Math.sin(a * TAU / 360), cy - r * Math.cos(a * TAU / 360)];
  const arc = (r, a, b) => `M${pt(r, a).map(r1).join(' ')}A${r} ${r} 0 0 1 ${pt(r, b).map(r1).join(' ')}`;
  const T = a => (a + A) / (2 * A) * .9; // satellite angle -> time; last 10% clears the line
  const sat = `<g transform="translate(${cx} ${cy - Ro})"><path d="M-30-7H-13V7H-30ZM13-7H30V7H13Z" fill="${c.shore}" stroke="${c.ink}" stroke-width="2" stroke-linejoin="round"/><path d="M-21.500-7V7M21.500-7V7" stroke="${c.ink}" stroke-width="1.400"/><rect x="-12" y="-12" width="24" height="24" rx="4" fill="${c.body}" stroke="${c.ink}" stroke-width="2.600"/><rect x="-5" y="-5" width="10" height="10" rx="2" fill="${c.route}"/></g>`;
  const lens = [4.4, 2.2, 5.6, 3, 1.8, 4.8, 3.4, 2.4, 5.2, 2.8, 4, 2]; let a = -39, tokens = '', stillT = '';
  for (const L of lens) { const b = a + L, t = T(b + 7); if (b > 37) break;
    const p = `<path d="${arc(Ro, a, b)}" fill="none" stroke="${c.route}" stroke-width="9" stroke-linecap="round"`;
    tokens += `${p} opacity="0">${keyed('opacity', [[0, 0], [t, 0], [t + .012, 1], [.94, 1], [.985, 0], [1, 0]], dur)}</path>`; if (b < 8) stillT += p + '/>'; a = b + 3.4; }
  const st = pt(Rp, -24), N = 40, beam = []; // ground link exists only near the station
  for (let i = 0; i <= N; i++) beam.push(pt(Ro - 14, Math.min(A, -A + 2 * A * i / N / .9)).map(r1));
  const on = T(-36), offT = T(-10);
  const link = `<line x1="${r1(st[0])}" y1="${r1(st[1] - 16)}" x2="0" y2="0" stroke="${c.ink}" stroke-width="2" stroke-dasharray="4 5" opacity="0">${anim('x2', beam.map(b => b[0]), dur)}${anim('y2', beam.map(b => b[1]), dur)}${anim('stroke-dashoffset', [0, -18], .8)}${keyed('opacity', [[0, 0], [on, 0], [on + .02, 1], [offT - .02, 1], [offT, 0], [1, 0]], dur)}</line>`;
  const station = `<g transform="translate(${st.map(r1).join(' ')}) rotate(-24)"><path d="M0 2V-9M-7 2H7" stroke="${c.ink}" stroke-width="3" stroke-linecap="round"/><path d="M-9-16A10 10 0 0 0 9-16Z" fill="${c.ink}"/></g>`;
  const stars = [[52, 92], [138, 78], [226, 66], [300, 88], [352, 60], [372, 122], [24, 130], [262, 40], [330, 28]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.5 : 2.2}" fill="${c.muted}" opacity=".6"/>`).join('');
  return doc(400, 240, 'Embedded LLM: a satellite keeps generating tokens after it loses ground contact', c.sky, '',
    stars + `<circle cx="${cx}" cy="${cy}" r="${Rp}" fill="${c.water}" stroke="${c.shore}" stroke-width="2"/><path d="${arc(Rp - 22, -40, -8)}${arc(Rp - 40, -26, 14)}${arc(Rp - 24, 10, 34)}" fill="none" stroke="${c.shore}" stroke-width="2" stroke-linecap="round" opacity=".6"/><path d="${arc(Ro, -48, 48)}" fill="none" stroke="${c.muted}" stroke-width="1.5" stroke-dasharray="2 6"/>` + station + text('Embedded LLM', 22, 46, 31, c.ink, { w: 700 }).svg,
    link + tokens + `<g><animateTransform attributeName="transform" type="rotate" values="${-A} ${cx} ${cy};${A} ${cx} ${cy};${A} ${cx} ${cy}" keyTimes="0;.9;1" dur="${dur}s" repeatCount="indefinite"/>${sat}</g>`,
    stillT + `<g transform="rotate(16 ${cx} ${cy})">${sat}</g>`);
}

// ---------- ROS robot: lidar computed by ray casting against the map ----------
const robot = (() => {
  const walls = [[14, 64, 372, 162], [98, 114, 72, 56], [236, 118, 84, 50]], R = spline([[56, 96], [134, 88], [204, 106], [280, 92], [350, 112], [348, 186], [278, 196], [204, 180], [134, 198], [56, 186]]);
  const segs = walls.flatMap(([x, y, w, h]) => [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]]);
  const cast = (x, y, a, max) => { let best = max; const dx = Math.cos(a), dy = Math.sin(a);
    for (const [x1, y1, x2, y2] of segs) { const ex = x2 - x1, ey = y2 - y1, den = dx * ey - dy * ex; if (Math.abs(den) < 1e-9) continue;
      const t = ((x1 - x) * ey - (y1 - y) * ex) / den, u = ((x1 - x) * dy - (y1 - y) * dx) / den; if (t > 0 && u >= 0 && u <= 1 && t < best) best = t; } return best; };
  const N = 96, K = 72, F = [];
  for (let i = 0; i <= N; i++) { const s = i / N * R.len, [x, y] = R.at(s); F.push({ x, y, h: R.heading(s), p: Array.from({ length: K }, (_, k) => { const a = k / K * TAU, t = cast(x, y, a, 96); return Math.round(x + Math.cos(a) * t) + ',' + Math.round(y + Math.sin(a) * t); }).join(' ') }); }
  return { walls, R, F };
})();
function ros(c) {
  const dur = 16, { walls, R, F } = robot, [room, ...boxes] = walls;
  const bot = `<circle r="11" fill="${c.route}" stroke="${c.ground}" stroke-width="2"/><path d="M-3-5L5 0L-3 5Z" fill="${c.ground}"/>`;
  const scan = (p, a = '') => `<polygon points="${p}" fill="${c.route}" fill-opacity=".16" stroke="${c.route}" stroke-width="1.6" stroke-linejoin="round">${a}</polygon>`;
  const h = unwrap(F.map(f => f.h * 360 / TAU)), S = F[20];
  const map = boxes.map(b => `<rect x="${b[0]}" y="${b[1]}" width="${b[2]}" height="${b[3]}" rx="3" fill="${c.solid}"/>`).join('');
  return doc(400, 240, 'ROS robot: lidar scan while following a planned path', c.ground, '',
    `<rect x="${room[0]}" y="${room[1]}" width="${room[2]}" height="${room[3]}" rx="3" fill="${c.body}" fill-opacity=".55" stroke="${c.solid}" stroke-width="4"/>` + text('ROS robot', 22, 46, 31, c.ink, { w: 700 }).svg + `<path d="${R.d}" fill="none" stroke="${c.muted}" stroke-width="2" stroke-dasharray="2 6" stroke-linecap="round"/>` + map,
    scan(F[0].p, anim('points', F.map(f => f.p), dur)) + `<g>${xf('translate', F.map(f => r1(f.x) + ' ' + r1(f.y)), dur)}<g>${xf('rotate', h.map(r1), dur)}${bot}</g></g>`,
    scan(S.p) + `<g transform="translate(${r1(S.x)} ${r1(S.y)}) rotate(${r1(h[20])})">${bot}</g>`);
}

for (const [mode, c] of Object.entries(themes)) for (const [name, fn] of Object.entries({ hero, 'afet-mash': mesh, 'embedded-llm': space, 'ros-robot': ros })) {
  const f = path.join(out, `${name}-${mode}.svg`); fs.writeFileSync(f, fn(c)); console.log(f, (fs.statSync(f).size / 1024).toFixed(0) + ' KB');
}
