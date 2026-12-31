/* geom_draw.js — умные SVG-чертежи под конкретное условие задачи */
(function () {
  "use strict";

  const C = window.MTHX_CURRICULUM;
  if (!C) return;

  const ATTR = 'xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" font-family="JetBrains Mono, monospace"';

  function S(w, h, inner) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" ' + ATTR + '>' + inner + '</svg>'; }
  function T(x, y, t, a, sz) { return '<text x="' + x + '" y="' + y + '" font-size="' + (sz || 12) + '" text-anchor="' + (a || "middle") + '" fill="currentColor" stroke="none">' + String(t) + '</text>'; }
  function D(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="2.5" fill="currentColor" stroke="none"/>'; }
  function R(x, y, dx, dy) { return '<path d="M' + (x + dx) + ' ' + y + ' L' + (x + dx) + ' ' + (y + dy) + ' L' + x + ' ' + (y + dy) + '"/>'; }

  function nums(t) {
    const m = String(t).match(/-?\d+(?:[.,]\d+)?/g) || [];
    return m.map(function (s) { return parseFloat(s.replace(",", ".")); });
  }
  function rad(d) { return d * Math.PI / 180; }

  /* ===== 1. Виды углов (сравнительная схема) ===== */
  function angleTypesChart(highlight) {
    function isHl(name) { return highlight && highlight.indexOf(name) !== -1; }
    function sw(name) { return isHl(name) ? "2.8" : "1.5"; }

    const body =
      // Острый
      '<g><path d="M70 75 L30 35" stroke-width="' + sw("острый") + '"/><path d="M70 75 L108 38" stroke-width="' + sw("острый") + '"/>' +
      '<path d="M50 55 A25 25 0 0 1 90 56"/>' + D(70, 75) +
      T(70, 96, "острый < 90°", "middle", 10) + '</g>' +

      // Прямой
      '<g><path d="M190 30 L190 80" stroke-width="' + sw("прямой") + '"/><path d="M190 80 L240 80" stroke-width="' + sw("прямой") + '"/>' +
      R(190, 80, 12, -12) + D(190, 80) + T(215, 100, "прямой = 90°", "middle", 10) + '</g>' +

      // Тупой
      '<g><path d="M70 170 L22 128" stroke-width="' + sw("тупой") + '"/><path d="M70 170 L106 118" stroke-width="' + sw("тупой") + '"/>' +
      '<path d="M42 150 A28 28 0 0 1 87 141"/>' + D(70, 170) +
      T(70, 194, "тупой 90°–180°", "middle", 10) + '</g>' +

      // Развёрнутый
      '<g><path d="M160 160 L250 160" stroke-width="' + sw("развёрнутый") + '"/>' +
      '<path d="M185 160 A25 25 0 0 1 225 160"/>' + D(205, 160) +
      T(205, 186, "развёрнутый = 180°", "middle", 10) + '</g>';

    return S(280, 210, body);
  }

  /* ===== 2. Биссектриса ===== */
  function bisectorSvg(deg) {
    const d = (deg != null) ? deg : 80;
    const half = d / 2;
    const cx = 140, cy = 160, r = 95, arcR = 45;
    const a1 = 90 + half, a2 = 90 - half;
    const x1 = cx + r * Math.cos(rad(a1)), y1 = cy - r * Math.sin(rad(a1));
    const x2 = cx + r * Math.cos(rad(a2)), y2 = cy - r * Math.sin(rad(a2));
    const by = cy - r;
    const sx = cx + arcR * Math.cos(rad(a1)), sy = cy - arcR * Math.sin(rad(a1));
    const ex = cx + arcR * Math.cos(rad(a2)), ey = cy - arcR * Math.sin(rad(a2));
    return S(280, 200,
      '<path d="M' + cx + ' ' + cy + ' L' + x1.toFixed(1) + ' ' + y1.toFixed(1) + '"/>' +
      '<path d="M' + cx + ' ' + cy + ' L' + x2.toFixed(1) + ' ' + y2.toFixed(1) + '"/>' +
      '<path d="M' + cx + ' ' + cy + ' L' + cx + ' ' + by + '" stroke-dasharray="5 4"/>' +
      '<path d="M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' A' + arcR + ' ' + arcR + ' 0 0 1 ' + ex.toFixed(1) + ' ' + ey.toFixed(1) + '"/>' +
      D(cx, cy) + T(cx + 8, cy + 16, "O", "start", 11) +
      T(cx, cy - 20, d + "°", "middle", 13) +
      T(cx - 52, cy - 62, half + "°", "middle", 11) +
      T(cx + 52, cy - 62, half + "°", "middle", 11)
    );
  }

  /* ===== 3. Смежные углы ===== */
  function adjacentSvg(a) {
    const deg = (a != null) ? a : 65;
    const cx = 140, cy = 110, rRay = 95, rArc = 38;
    const angR = 180 + deg;
    const xRay = cx + rRay * Math.cos(rad(angR));
    const yRay = cy + rRay * Math.sin(rad(angR));
    const arcL1x = cx + rArc * Math.cos(rad(180)), arcL1y = cy + rArc * Math.sin(rad(180));
    const arcL2x = cx + rArc * Math.cos(rad(angR)), arcL2y = cy + rArc * Math.sin(rad(angR));
    const arcR2x = cx + rArc * Math.cos(rad(360)), arcR2y = cy + rArc * Math.sin(rad(360));
    return S(280, 160,
      '<path d="M25 ' + cy + ' L255 ' + cy + '"/>' +
      '<path d="M' + cx + ' ' + cy + ' L' + xRay.toFixed(1) + ' ' + yRay.toFixed(1) + '"/>' +
      '<path d="M' + arcL1x.toFixed(1) + ' ' + arcL1y.toFixed(1) + ' A' + rArc + ' ' + rArc + ' 0 0 1 ' + arcL2x.toFixed(1) + ' ' + arcL2y.toFixed(1) + '"/>' +
      '<path d="M' + arcL2x.toFixed(1) + ' ' + arcL2y.toFixed(1) + ' A' + rArc + ' ' + rArc + ' 0 0 1 ' + arcR2x.toFixed(1) + ' ' + arcR2y.toFixed(1) + '"/>' +
      D(cx, cy) + T(cx + 8, cy + 16, "O", "start", 11) +
      T(cx - 55, cy - 10, deg + "°", "middle", 12) +
      T(cx + 55, cy - 10, "?", "middle", 12) +
      T(25, cy - 8, "A", "start", 10) + T(255, cy - 8, "B", "end", 10)
    );
  }

  /* ===== 4. Вертикальные углы ===== */
  function verticalSvg(a) {
    const deg = (a != null) ? a : 75;
    const cx = 140, cy = 100, r = 95;
    const dx1 = r * Math.cos(rad(25)), dy1 = r * Math.sin(rad(25));
    const dx2 = r * Math.cos(rad(155)), dy2 = r * Math.sin(rad(155));
    return S(280, 190,
      '<path d="M' + (cx - dx1).toFixed(1) + ' ' + (cy - dy1).toFixed(1) + ' L' + (cx + dx1).toFixed(1) + ' ' + (cy + dy1).toFixed(1) + '"/>' +
      '<path d="M' + (cx - dx2).toFixed(1) + ' ' + (cy - dy2).toFixed(1) + ' L' + (cx + dx2).toFixed(1) + ' ' + (cy + dy2).toFixed(1) + '"/>' +
      D(cx, cy) +
      T(cx - 35, cy - 25, deg + "°", "middle", 12) +
      T(cx + 35, cy + 38, deg + "°", "middle", 12) +
      T(cx + 35, cy - 25, "?", "middle", 12) +
      T(cx - 35, cy + 38, "?", "middle", 12)
    );
  }

  /* ===== 5. Параллельные прямые и секущая ===== */
  function parallelSvg(deg) {
    const d = (deg != null) ? deg : null;
    return S(280, 190,
      '<path d="M20 55 L260 55"/>' +
      '<path d="M20 135 L260 135"/>' +
      '<path d="M55 15 L215 175"/>' +
      D(85, 55) + D(145, 135) +
      T(60, 42, (d != null ? d + "°" : "1"), "end", 11) +
      T(108, 42, "?", "start", 12) +
      T(108, 122, (d != null ? d + "°" : "3"), "start", 11) +
      T(165, 122, "?", "start", 12) +
      T(252, 48, "a", "end", 11) + T(252, 128, "b", "end", 11)
    );
  }

  /* ===== 6. Треугольник по двум углам ===== */
  function triangleAnglesSvg(a, b) {
    return S(280, 190,
      '<path d="M30 160 L140 30 L250 160 Z"/>' +
      D(30, 160) + D(140, 30) + D(250, 160) +
      T(18, 172, "A", "start", 11) + T(140, 20, "B", "middle", 11) + T(262, 172, "C", "end", 11) +
      T(60, 145, (a != null ? a + "°" : "α"), "middle", 11) +
      T(140, 65, (b != null ? b + "°" : "β"), "middle", 11) +
      T(220, 145, "?", "middle", 12)
    );
  }

  /* ===== 7. Равнобедренный треугольник ===== */
  function isoSvg(mode, deg) {
    const topLabel = (mode === "vertex" && deg != null) ? deg + "°" : "?";
    const baseLabel = (mode === "base" && deg != null) ? deg + "°" : "?";
    return S(260, 180,
      '<path d="M30 155 L130 30 L230 155 Z"/>' +
      '<path d="M58 100 l12 -6"/><path d="M202 100 l-12 -6"/>' +
      D(30, 155) + D(130, 30) + D(230, 155) +
      T(18, 168, "A", "start", 11) + T(130, 20, "B", "middle", 11) + T(242, 168, "C", "end", 11) +
      T(130, 58, topLabel, "middle", 11) +
      T(58, 142, baseLabel, "middle", 11) +
      T(202, 142, baseLabel, "middle", 11)
    );
  }

  /* ===== 8. Неравенство треугольника ===== */
  function triangleIneqSvg(a, b, c) {
    return S(280, 130,
      '<path d="M20 40 L80 40"/>' + T(50, 32, (a != null ? a : "a"), "middle", 11) +
      '<path d="M100 40 L180 40"/>' + T(140, 32, (b != null ? b : "b"), "middle", 11) +
      '<path d="M200 40 L260 40"/>' + T(230, 32, (c != null ? c : "c"), "middle", 11) +
      T(140, 95, "каждая сторона < суммы двух других", "middle", 11)
    );
  }

  /* ===== 9. Прямоугольный треугольник ===== */
  function rightTriSvg(cat1, cat2, hyp, mode) {
    let lblV, lblH, lblHyp;
    if (mode === "cat") {
      lblV = (cat1 != null) ? String(cat1) : "b";
      lblH = (cat2 != null) ? String(cat2) : "a";
      lblHyp = "?";
    } else if (mode === "hyp") {
      lblV = (cat1 != null) ? String(cat1) : "b";
      lblH = "?";
      lblHyp = (hyp != null) ? String(hyp) : "c";
    } else {
      lblV = (cat1 != null) ? String(cat1) : "b";
      lblH = (cat2 != null) ? String(cat2) : "a";
      lblHyp = (hyp != null) ? String(hyp) : "c";
    }
    return S(280, 200,
      '<path d="M40 165 L40 35 L230 165 Z"/>' + R(40, 165, 15, -15) +
      D(40, 165) + D(40, 35) + D(230, 165) +
      T(26, 178, "C", "start", 11) + T(40, 24, "A", "start", 11) + T(242, 178, "B", "end", 11) +
      T(28, 105, lblV, "end", 12) +
      T(135, 180, lblH, "middle", 12) +
      T(150, 88, lblHyp, "middle", 12) +
      T(75, 55, "α", "middle", 11)
    );
  }

  /* ===== 10. Площади ===== */
  function rectangleSvg(a, b) {
    return S(260, 180,
      '<path d="M40 40 L220 40 L220 140 L40 140 Z"/>' + R(40, 140, 14, -14) +
      T(130, 30, "a = " + (a != null ? a : "a"), "middle", 11) +
      T(235, 95, "b = " + (b != null ? b : "b"), "start", 11) +
      T(130, 165, "S = a · b", "middle", 11)
    );
  }

  function triangleAreaSvg(a, h) {
    return S(280, 200,
      '<path d="M30 160 L250 160 L170 40 Z"/>' +
      '<path d="M170 40 L170 160" stroke-dasharray="5 4"/>' + R(170, 160, -12, -12) +
      T(140, 178, "a = " + (a != null ? a : "a"), "middle", 11) +
      T(180, 100, "h = " + (h != null ? h : "h"), "start", 11) +
      T(150, 195, "S = ½ · a · h", "middle", 11)
    );
  }

  function trapezoidSvg(a, b, h) {
    return S(280, 190,
      '<path d="M30 150 L80 40 L200 40 L250 150 Z"/>' +
      '<path d="M140 40 L140 150" stroke-dasharray="5 4"/>' + R(140, 150, -12, -12) +
      T(140, 30, "b = " + (b != null ? b : "b"), "middle", 11) +
      T(140, 172, "a = " + (a != null ? a : "a"), "middle", 11) +
      T(152, 100, "h = " + (h != null ? h : "h"), "start", 11) +
      T(140, 185, "S = (a+b)/2 · h", "middle", 10)
    );
  }

  /* ===== 11. Четырёхугольники ===== */
  function parallelogramSvg(deg) {
    return S(260, 180,
      '<path d="M30 140 L90 40 L230 40 L170 140 Z"/>' +
      D(30, 140) + D(90, 40) + D(230, 40) + D(170, 140) +
      T(22, 155, "A", "start", 10) + T(90, 32, "B", "middle", 10) +
      T(238, 32, "C", "end", 10) + T(178, 155, "D", "end", 10) +
      T(62, 125, (deg != null ? deg + "°" : "α"), "middle", 11) +
      T(140, 80, "?", "middle", 11)
    );
  }

  function rhombusSvg() {
    return S(260, 180,
      '<path d="M30 90 L130 30 L230 90 L130 150 Z"/>' +
      '<path d="M30 90 L230 90" stroke-dasharray="5 4"/>' +
      '<path d="M130 30 L130 150" stroke-dasharray="5 4"/>' +
      R(130, 90, 12, 12) + D(130, 90) +
      T(15, 100, "A", "start", 10) + T(130, 22, "B", "middle", 10) +
      T(245, 100, "C", "end", 10) + T(130, 165, "D", "middle", 10)
    );
  }

  /* ===== 12. Окружность: углы, касательная, радиус ===== */
  function circleAngleSvg(mode, deg) {
    const cx = 130, cy = 100, Rr = 70;
    const d = (deg != null) ? deg : 80;
    const half = d / 2;
    const aL = 270 - half, aR = 270 + half;
    const pL = [cx + Rr * Math.cos(rad(aL)), cy + Rr * Math.sin(rad(aL))];
    const pR = [cx + Rr * Math.cos(rad(aR)), cy + Rr * Math.sin(rad(aR))];
    if (mode === "central") {
      return S(260, 200,
        '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rr + '"/>' +
        '<path d="M' + cx + ' ' + cy + ' L' + pL[0].toFixed(1) + ' ' + pL[1].toFixed(1) + '"/>' +
        '<path d="M' + cx + ' ' + cy + ' L' + pR[0].toFixed(1) + ' ' + pR[1].toFixed(1) + '"/>' +
        D(cx, cy) + T(cx + 8, cy + 14, "O", "start", 10) +
        T(cx, cy - 32, d + "°", "middle", 12) +
        T(pL[0] - 8, pL[1] - 8, "A", "end", 10) + T(pR[0] + 8, pR[1] - 8, "B", "start", 10)
      );
    }
    const pV = [cx, cy + Rr];
    return S(260, 210,
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + Rr + '"/>' +
      '<path d="M' + pV[0] + ' ' + pV[1] + ' L' + pL[0].toFixed(1) + ' ' + pL[1].toFixed(1) + '"/>' +
      '<path d="M' + pV[0] + ' ' + pV[1] + ' L' + pR[0].toFixed(1) + ' ' + pR[1].toFixed(1) + '"/>' +
      D(pV[0], pV[1]) + T(pV[0], pV[1] + 16, "B", "middle", 10) +
      T(pL[0] - 8, pL[1] - 8, "A", "end", 10) + T(pR[0] + 8, pR[1] - 8, "C", "start", 10) +
      T(cx, cy + 25, (deg != null ? deg + "°" : "?") + " (впис.)", "middle", 11) +
      T(cx, cy - 32, d + "° (центр.)", "middle", 10)
    );
  }

  function circleTangentSvg() {
    return S(260, 190,
      '<circle cx="120" cy="95" r="60"/>' +
      '<path d="M180 20 L180 170"/>' +
      '<path d="M120 95 L180 95"/>' +
      R(180, 95, -14, -14) +
      D(120, 95) + D(180, 95) +
      T(110, 110, "O", "end", 10) + T(190, 92, "A", "start", 10) +
      T(215, 95, "касат.", "start", 10)
    );
  }

  function circleRadiusSvg(Rval, mode) {
    return S(250, 190,
      '<circle cx="125" cy="95" r="60"/>' +
      '<path d="M125 95 L170 63"/>' + D(125, 95) +
      T(133, 108, "O", "start", 10) +
      T(155, 62, (Rval != null ? "R = " + Rval : "R"), "middle", 11) +
      T(125, 175, mode === "area" ? "S = πR²" : "C = 2πR", "middle", 11)
    );
  }

  /* ===== 13. Стереометрия ===== */
  function cubeSvg(a) {
    const lbl = (a != null) ? "a = " + a : "a";
    return S(250, 200,
      '<path d="M40 160 L115 160 L115 85 L40 85 Z"/>' +
      '<path d="M40 85 L75 55 L150 55 L115 85"/>' +
      '<path d="M115 160 L150 130 L150 55"/>' +
      '<path d="M40 160 L75 130 L75 55" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      '<path d="M75 130 L150 130" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      T(78, 176, lbl, "middle", 11) + T(136, 98, lbl, "middle", 11) +
      T(180, 110, "V = a³", "start", 11)
    );
  }

  function prismSvg(Sval, hval) {
    const lblS = (Sval != null) ? "S = " + Sval : "S";
    const lblH = (hval != null) ? "h = " + hval : "h";
    return S(260, 210,
      '<path d="M35 175 L130 175 L185 145 L90 145 Z"/>' +
      '<path d="M35 175 L35 80 L130 80 L130 175"/>' +
      '<path d="M130 80 L185 50 L185 145"/>' +
      '<path d="M35 80 L90 50 L185 50"/>' +
      '<path d="M90 50 L90 145" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      '<path d="M90 145 L185 145" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      T(82, 196, lblS, "middle", 11) + T(195, 115, lblH, "start", 11) +
      T(130, 208, "V = S · h", "middle", 10)
    );
  }

  function pyramidSvg(Sval, hval) {
    const lblS = (Sval != null) ? "S = " + Sval : "S";
    const lblH = (hval != null) ? "h = " + hval : "h";
    return S(260, 210,
      '<path d="M30 175 L100 188 L220 170 L150 155 Z"/>' +
      '<path d="M120 25 L30 175"/><path d="M120 25 L100 188"/><path d="M120 25 L220 170"/>' +
      '<path d="M120 25 L150 155" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      '<path d="M120 25 L120 165" stroke-dasharray="5 4"/>' + D(120, 25) +
      T(120, 18, "S", "middle", 11) + T(125, 110, lblH, "start", 11) +
      T(125, 196, lblS, "middle", 11) + T(125, 208, "V = ⅓ S · h", "middle", 10)
    );
  }

  function cylinderSvg(Rval, hval) {
    return S(240, 210,
      '<ellipse cx="120" cy="50" rx="65" ry="15"/>' +
      '<ellipse cx="120" cy="160" rx="65" ry="15"/>' +
      '<path d="M55 50 L55 160"/><path d="M185 50 L185 160"/>' +
      '<path d="M120 50 L185 50" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      T(155, 44, (Rval != null ? "R = " + Rval : "R"), "middle", 11) +
      T(196, 105, (hval != null ? "h = " + hval : "h"), "start", 11) +
      T(120, 205, "V = πR²h", "middle", 11)
    );
  }

  function coneSvg(Rval, hval) {
    return S(240, 210,
      '<ellipse cx="120" cy="165" rx="65" ry="15"/>' +
      '<path d="M120 35 L55 165"/><path d="M120 35 L185 165"/>' +
      '<path d="M120 35 L120 165" stroke-dasharray="5 4"/>' +
      '<path d="M120 165 L185 165" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      T(120, 28, "S", "middle", 11) + T(150, 180, (Rval != null ? "R = " + Rval : "R"), "middle", 11) +
      T(126, 105, (hval != null ? "h = " + hval : "h"), "start", 11) +
      T(120, 205, "V = ⅓πR²h", "middle", 10)
    );
  }

  function sphereSvg(Rval) {
    return S(250, 210,
      '<circle cx="125" cy="100" r="65"/>' +
      '<ellipse cx="125" cy="100" rx="65" ry="20" stroke-dasharray="5 4" stroke-opacity="0.5"/>' +
      '<path d="M125 100 L185 76"/>' + D(125, 100) +
      T(133, 114, "O", "start", 10) +
      T(160, 78, (Rval != null ? "R = " + Rval : "R"), "middle", 11) +
      T(125, 195, "V = 4/3·πR³", "middle", 10)
    );
  }

  /* ===== 14. Векторы и координаты ===== */
  function vectorSvg(x, y) {
    const ox = 60, oy = 140, sc = 20;
    const ex = ox + x * sc, ey = oy - y * sc;
    return S(260, 180,
      '<path d="M20 140 L240 140"/><path d="M60 20 L60 160"/>' +
      '<path d="M' + ox + ' ' + oy + ' L' + ex + ' ' + ey + '"/>' +
      '<path d="M' + ex + ' ' + ey + ' l-10 -4 m10 4 l-4 10"/>' +
      D(ox, oy) + D(ex, ey) +
      T(50, 155, "O", "end", 10) +
      T(ex + 8, ey - 6, "(" + x + "; " + y + ")", "start", 10) +
      T(150, 170, "|a| = √(x² + y²)", "middle", 11)
    );
  }

  function pointsDistSvg(x1, y1, x2, y2) {
    const ox = 70, oy = 140, sc = 14;
    const px1 = ox + x1 * sc, py1 = oy - y1 * sc;
    const px2 = ox + x2 * sc, py2 = oy - y2 * sc;
    return S(260, 180,
      '<path d="M20 140 L240 140"/><path d="M50 20 L50 160"/>' +
      '<path d="M' + px1 + ' ' + py1 + ' L' + px2 + ' ' + py2 + '"/>' +
      D(px1, py1) + D(px2, py2) +
      T(px1 - 8, py1 - 6, "A", "end", 10) + T(px2 + 8, py2 - 6, "B", "start", 10) +
      T(150, 170, "AB = √((x₂−x₁)² + (y₂−y₁)²)", "middle", 10)
    );
  }

  /* ===== ДИСПЕТЧЕР ===== */
  function detectSvg(text) {
    const t = String(text || "");

    if (/какой\s+угол.*(развёрнут|острый|прямой|тупой|называет)/i.test(t) || /какой\s+угол\s+называется/i.test(t)) {
      let hl = "";
      if (/развёрнут/i.test(t)) hl = "развёрнутый";
      else if (/острый/i.test(t)) hl = "острый";
      else if (/прямой/i.test(t)) hl = "прямой";
      else if (/тупой/i.test(t)) hl = "тупой";
      return angleTypesChart(hl);
    }
    if (/биссектрис/i.test(t)) {
      const n = nums(t)[0];
      return bisectorSvg(n != null ? n : 80);
    }
    if (/смежн/i.test(t)) {
      const n = nums(t)[0];
      return adjacentSvg(n != null ? n : 65);
    }
    if (/вертикальн/i.test(t)) {
      const n = nums(t)[0];
      return verticalSvg(n != null ? n : 75);
    }
    if (/параллельн|секущ|накрест|соответственн|односторонн/i.test(t)) {
      const n = nums(t)[0];
      return parallelSvg(n != null ? n : null);
    }
    if (/неравенств.*треугол|существует.*треугол|отрезк.*\d+.*\d+.*\d+|стороны\s+\d+.*\d+.*\d+/i.test(t)) {
      const n = nums(t);
      return triangleIneqSvg(n[0], n[1], n[2]);
    }
    if (/равнобедренн/i.test(t) && /треугол/i.test(t)) {
      let m = t.match(/угол\s+при\s+вершине\s+(\d+)/i);
      if (m) return isoSvg("vertex", m[1]);
      m = t.match(/угол\s+при\s+основании\s+(\d+)/i);
      if (m) return isoSvg("base", m[1]);
      const n = nums(t)[0];
      return isoSvg(n != null ? "vertex" : null, n);
    }
    if (/треугол/i.test(t) && /(\d+)\s*°\s*и\s*(\d+)\s*°/i.test(t)) {
      const m = t.match(/(\d+)\s*°\s*и\s*(\d+)\s*°/i);
      return triangleAnglesSvg(m[1], m[2]);
    }
    if (/катет|гипотенуз|Пифагор|прямоугольн|sin|cos|tg/i.test(t)) {
      let m = t.match(/катеты\s+(\d+(?:[.,]\d+)?)\s+и\s+(\d+(?:[.,]\d+)?)/i);
      if (m) return rightTriSvg(m[1], m[2], null, "cat");
      m = t.match(/гипотенуз\w*\s+(\d+(?:[.,]\d+)?)[,\s]+катет\s+(\d+(?:[.,]\d+)?)/i);
      if (m) return rightTriSvg(m[2], null, m[1], "hyp");
      const n = nums(t);
      return rightTriSvg(n[0] != null ? n[0] : null, n[1] != null ? n[1] : null, n[2] != null ? n[2] : null, "trig");
    }
    if (/прямоугольник/i.test(t) && /(\d+)/.test(t)) {
      const n = nums(t);
      if (n.length >= 2) return rectangleSvg(n[0], n[1]);
    }
    if (/трапец/i.test(t)) {
      const n = nums(t);
      return trapezoidSvg(n[0], n[1], n[2]);
    }
    if (/ромб/i.test(t)) return rhombusSvg();
    if (/параллелограмм/i.test(t)) return parallelogramSvg(nums(t)[0]);
    if (/треугол/i.test(t) && /площад|основани|высот/i.test(t)) {
      const n = nums(t);
      return triangleAreaSvg(n[0], n[1]);
    }
    if (/центральн.*(\d+)/i.test(t)) {
      const m = t.match(/центральн.*?(\d+)/i);
      return circleAngleSvg("central", m ? m[1] : 80);
    }
    if (/вписанн.*(\d+)/i.test(t) || /вписанн/i.test(t)) {
      const m = t.match(/вписанн.*?(\d+)/i);
      return circleAngleSvg("inscribed", m ? m[1] : 90);
    }
    if (/касательн/i.test(t)) return circleTangentSvg();
    if (/R\s*=\s*(\d+)/i.test(t) && /S\/π|площад.*круг/i.test(t)) {
      const m = t.match(/R\s*=\s*(\d+)/i);
      return circleRadiusSvg(m[1], "area");
    }
    if (/R\s*=\s*(\d+)/i.test(t) && /C\/π|длин.*окруж/i.test(t)) {
      const m = t.match(/R\s*=\s*(\d+)/i);
      return circleRadiusSvg(m[1], "circ");
    }
    if (/окружност|круг|радиус/i.test(t)) return circleRadiusSvg(nums(t)[0] != null ? nums(t)[0] : null);
    if (/куб/i.test(t)) {
      const m = t.match(/ребр\w*\s+(\d+)/i);
      return cubeSvg(m ? m[1] : (nums(t)[0] != null ? nums(t)[0] : null));
    }
    if (/призм/i.test(t)) {
      const m = t.match(/S\s*=\s*(\d+)[,\s]+h\s*=\s*(\d+)/i);
      const n = nums(t);
      return prismSvg(m ? m[1] : n[0], m ? m[2] : n[1]);
    }
    if (/пирамид/i.test(t)) {
      const m = t.match(/S\s*=\s*(\d+)[,\s]+h\s*=\s*(\d+)/i);
      const n = nums(t);
      return pyramidSvg(m ? m[1] : n[0], m ? m[2] : n[1]);
    }
    if (/цилиндр/i.test(t)) {
      const m = t.match(/R\s*=\s*(\d+)[,\s]+h\s*=\s*(\d+)/i);
      const n = nums(t);
      return cylinderSvg(m ? m[1] : n[0], m ? m[2] : n[1]);
    }
    if (/конус/i.test(t)) {
      const m = t.match(/R\s*=\s*(\d+)[,\s]+h\s*=\s*(\d+)/i);
      const n = nums(t);
      return coneSvg(m ? m[1] : n[0], m ? m[2] : n[1]);
    }
    if (/шар|сфер/i.test(t)) {
      const m = t.match(/R\s*=\s*(\d+)/i);
      return sphereSvg(m ? m[1] : (nums(t)[0] != null ? nums(t)[0] : null));
    }
    if (/вектор\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)/i.test(t)) {
      const m = t.match(/вектор\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)/i);
      return vectorSvg(m[1], m[2]);
    }
    if (/A\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)[^B]*B\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)/i.test(t)) {
      const m = t.match(/A\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)[^B]*B\s*\(\s*(-?\d+)\s*;\s*(-?\d+)\s*\)/i);
      return pointsDistSvg(m[1], m[2], m[3], m[4]);
    }
    return null;
  }

  ["geometry", "oge", "ege", "ege-base"].forEach(function (subj) {
    const grades = C[subj];
    if (!grades) return;
    Object.keys(grades).forEach(function (g) {
      (grades[g] || []).forEach(function (lesson) {
        (lesson.practice || []).concat(lesson.test || []).forEach(function (q) {
          if (!q || !q.text) return;
          const svg = detectSvg(q.text);
          if (svg) q.svg = svg;
          else delete q.svg;
        });
      });
    });
  });
})();