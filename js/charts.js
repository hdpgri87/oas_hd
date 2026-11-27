/* OAS · charts.js — grafik SVG/HTML ringan (ring, area, batang, donut, histogram). */
(function () {
  'use strict';
  const { esc } = OAS;
  const C = {
    H: '#3FCB78', T: '#F5A03C', I: '#1FC4B5', S: '#14B8A6', D: '#9A90DE', A: '#F0584E', violet: '#6C5FC7', track: '#F0EBFF'
  };
  const r1 = (n) => Math.round(n * 10) / 10;

  function ring(pct, color, label) {
    const p = Math.max(0, Math.min(100, Number(pct) || 0));
    return `<div class="ring" role="img" aria-label="${esc(label || '')} ${r1(p)}%"><svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="15.9155" fill="none" stroke="${C.track}" stroke-width="3.6"/><circle cx="18" cy="18" r="15.9155" fill="none" stroke="${color}" stroke-width="3.6" stroke-linecap="round" stroke-dasharray="${p < 0.5 && p > 0 ? 0.5 : p} 100"/></svg><span class="lbl">${Math.round(p)}%</span></div>`;
  }

  /** Kurva halus melalui titik (spline kardinal). */
  function smooth(pts) {
    if (pts.length < 2) return '';
    let d = `M${pts[0][0]},${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const t = 0.18;
      const c1 = [p1[0] + (p2[0] - p0[0]) * t, p1[1] + (p2[1] - p0[1]) * t];
      const c2 = [p2[0] - (p3[0] - p1[0]) * t, p2[1] - (p3[1] - p1[1]) * t];
      d += ` C${r1(c1[0])},${r1(c1[1])} ${r1(c2[0])},${r1(c2[1])} ${p2[0]},${p2[1]}`;
    }
    return d;
  }

  /** Grafik area: points = [{label, value, sub, hl}] */
  function area(points, o) {
    o = o || {};
    const W = 400, H = o.h || 150, pad = 12;
    if (!points.length) return '<div class="empty">Belum ada data</div>';
    const vals = points.map((p) => Number(p.value) || 0);
    const max = o.max !== undefined ? o.max : Math.max(100, ...vals);
    let min = o.min !== undefined ? o.min : Math.max(0, Math.floor((Math.min(...vals) - 8) / 10) * 10);
    if (max - min < 5) min = Math.max(0, max - 10);
    const n = points.length;
    const xs = (i) => (n === 1 ? W / 2 : pad + (i * (W - pad * 2)) / (n - 1));
    const ys = (v) => r1(pad + (1 - (v - min) / (max - min || 1)) * (H - pad * 2));
    const pts = points.map((p, i) => [r1(xs(i)), ys(Number(p.value) || 0)]);
    const line = smooth(pts);
    const grid = [0.25, 0.5, 0.75].map((f) => `<line x1="0" x2="${W}" y1="${r1(pad + f * (H - pad * 2))}" y2="${r1(pad + f * (H - pad * 2))}" stroke="#F0EBFF" stroke-width="1"/>`).join('');
    const id = 'g' + Math.random().toString(36).slice(2, 7);
    const nodes = pts.map((p, i) => `<circle cx="${p[0]}" cy="${p[1]}" r="${points[i].hl ? 5.5 : 4}" fill="${points[i].hl ? C.H : '#fff'}" stroke="${points[i].hl ? '#fff' : (o.color || C.violet)}" stroke-width="2.5" vector-effect="non-scaling-stroke"><title>${esc(points[i].label)}: ${esc(points[i].tip || points[i].value)}</title></circle>`).join('');
    return `<div class="chart" style="height:${H}px"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${esc(o.aria || 'Grafik tren')}">
      <defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="${o.color || C.violet}" stop-opacity=".32"/><stop offset="100%" stop-color="${o.color || C.violet}" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${line} L${pts[pts.length - 1][0]},${H} L${pts[0][0]},${H} Z" fill="url(#${id})"/><path d="${line}" fill="none" stroke="${o.color || C.violet}" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/>${nodes}</svg></div>
      <div class="chart-x">${points.map((p) => `<span class="${p.hl ? 'hl' : ''}" style="text-align:center;flex:1">${esc(p.label)}${p.sub !== undefined ? `<br><b style="color:inherit">${esc(p.sub)}</b>` : ''}</span>`).join('')}</div>`;
  }

  /** Batang berkelompok: groups = [{label, vals:[{v, color, label}]}] (v dalam persen 0–100) */
  function bars(groups, o) {
    o = o || {};
    const max = o.max || Math.max(1, ...groups.flatMap((g) => g.vals.map((x) => x.v)));
    if (!groups.length) return '<div class="empty">Belum ada data</div>';
    return `<div class="bars" style="height:${o.h || 168}px">${groups.map((g) => `<div class="grp"><div class="cols">${g.vals.map((x) => `<div class="col" style="height:${Math.max(2, (x.v / max) * 100)}%;background:${x.color}" title="${esc(g.label)} · ${esc(x.label)}: ${esc(x.tip || x.v)}"></div>`).join('')}</div><span class="gl">${esc(g.label)}</span></div>`).join('')}</div>`;
  }

  /** Donut: segs = [{v, color, label}] */
  function donut(segs, center, sub) {
    const total = segs.reduce((a, s) => a + (Number(s.v) || 0), 0);
    let off = 0;
    const arcs = total ? segs.filter((s) => s.v > 0).map((s) => {
      const p = (s.v / total) * 100;
      const el = `<circle cx="21" cy="21" r="15.9155" fill="none" stroke="${s.color}" stroke-width="5" stroke-dasharray="${r1(p)} ${r1(100 - p)}" stroke-dashoffset="${r1(-off)}"><title>${esc(s.label)}: ${s.v}</title></circle>`;
      off += p;
      return el;
    }).join('') : '';
    return `<div class="donut-wrap" role="img" aria-label="${esc(segs.map((s) => s.label + ' ' + s.v).join(', '))}"><svg viewBox="0 0 42 42" style="transform:rotate(-90deg)"><circle cx="21" cy="21" r="15.9155" fill="none" stroke="${C.track}" stroke-width="5"/>${arcs}</svg><div class="center"><b>${esc(center)}</b><span>${esc(sub || '')}</span></div></div>`;
  }

  /** Histogram: bins = [{label, v, color, hl}] */
  function hist(bins) {
    const max = Math.max(1, ...bins.map((b) => b.v));
    return `<div class="hist">${bins.map((b) => `<div class="hb"><b>${b.v || ''}</b><i style="height:${Math.max(2, (b.v / max) * 100)}%;${b.color ? 'background:' + b.color : ''}" title="${esc(b.label)}: ${b.v}"></i><small>${esc(b.label)}</small></div>`).join('')}</div>`;
  }

  function legend(items) { return `<div class="legend">${items.map((x) => `<span><i style="background:${x.color}"></i>${esc(x.label)}</span>`).join('')}</div>`; }

  OAS.Charts = { C, ring, area, bars, donut, hist, legend };
})();
