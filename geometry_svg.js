/* geometry_svg.js — SVG-чертежи к задачам по геометрии */
(function () {
  "use strict";

  const S = {};

  const T = (x, y, txt, anchor, size) =>
    '<text x="' + x + '" y="' + y + '" font-size="' + (size || 11) +
    '" text-anchor="' + (anchor || "middle") + '" fill="currentColor" stroke="none">' + txt + "</text>";

  const DOT = (x, y) =>
    '<circle cx="' + x + '" cy="' + y + '" r="2.2" fill="currentColor" stroke="none"/>';

  const RIGHT = (x, y, dx, dy) =>
    '<path d="M' + (x + dx) + " " + y + " L" + (x + dx) + " " + (y + dy) + " L" + x + " " + (y + dy) + '"/>';

  const SVG = (w, h, inner) =>
    '<svg viewBox="0 0 ' + w + " " + h + '" xmlns="http://www.w3.org/2000/svg" ' +
    'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" ' +
    'font-family="JetBrains Mono, monospace">' + inner + "</svg>";

  /* ---------- УГЛЫ ---------- */

  S["angle-basic"] = SVG(220, 140,
    '<path d="M110 110 L30 40"/>' +
    '<path d="M110 110 L190 40"/>' +
    '<path d="M78 82 A42 42 0 0 1 142 82"/>' +
    T(110, 74, "α") +
    DOT(110, 110) + T(124, 126, "O", "start") +
    T(22, 38, "A") + T(198, 38, "B")
  );

  S["angles-vertical"] = SVG(220, 160,
    '<path d="M30 30 L190 130"/>' +
    '<path d="M30 130 L190 30"/>' +
    '<path d="M110 80 L78 68 A38 38 0 0 1 142 68" transform="rotate(180 110 80)"/>' +
    T(90, 62, "1") + T(130, 62, "2") +
    T(90, 100, "3") + T(130, 100, "4") +
    DOT(110, 80)
  );

  S["parallel-lines"] = SVG(220, 170,
    '<path d="M15 55 L205 55"/>' +
    '<path d="M15 125 L205 125"/>' +
    '<path d="M40 20 L185 160"/>' +
    T(70, 48, "1") + T(94, 70, "2") +
    T(70, 148, "3") + T(94, 118, "4") +
    T(200, 50, "a", "end") + T(200, 120, "b", "end")
  );

  /* ---------- ТРЕУГОЛЬНИКИ ---------- */

  S["triangle"] = SVG(220, 180,
    '<path d="M25 155 L110 25 L195 155 Z"/>' +
    DOT(25, 155) + DOT(110, 25) + DOT(195, 155) +
    T(14, 170, "A", "start") + T(110, 18, "B") + T(206, 170, "C", "end")
  );

  S["triangle-sides"] = SVG(220, 180,
    '<path d="M25 155 L110 25 L195 155 Z"/>' +
    T(68, 92, "c") + T(152, 92, "a") + T(110, 168, "b") +
    T(46, 148, "α", "middle", 10) + T(110, 46, "β", "middle", 10) + T(174, 148, "γ", "middle", 10)
  );

  S["triangle-right"] = SVG(230, 180,
    '<path d="M35 155 L35 35 L200 155 Z"/>' +
    RIGHT(35, 155, 14, -14) +
    T(28, 170, "C", "start") + T(28, 30, "A", "start") + T(206, 170, "B", "end") +
    T(28, 92, "b", "end") + T(118, 168, "a") + T(128, 86, "c") +
    T(56, 52, "α", "middle", 10) + T(186, 146, "β", "middle", 10)
  );

  S["triangle-isosceles"] = SVG(220, 180,
    '<path d="M35 155 L110 30 L185 155 Z"/>' +
    '<path d="M66 100 l12 -6"/>' +
    '<path d="M154 100 l-12 -6"/>' +
    '<path d="M58 143 A32 32 0 0 1 78 122"/>' +
    '<path d="M162 143 A32 32 0 0 0 142 122"/>' +
    DOT(35, 155) + DOT(110, 30) + DOT(185, 155) +
    T(24, 170, "A", "start") + T(110, 22, "B") + T(196, 170, "C", "end")
  );

  S["triangle-similar"] = SVG(240, 190,
    '<path d="M25 165 L75 95 L125 165 Z"/>' +
    '<path d="M125 160 L190 40 L225 160 Z" stroke-opacity="0.85"/>' +
    T(75, 84, "ABC", "middle", 10) +
    T(178, 30, "A′B′C′", "middle", 10)
  );

  /* ---------- ЧЕТЫРЁХУГОЛЬНИКИ ---------- */

  S["quad-parallelogram"] = SVG(230, 190,
    '<path d="M25 155 L95 40 L205 40 L135 155 Z"/>' +
    '<path d="M25 155 L205 40" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M95 40 L135 155" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    DOT(25, 155) + DOT(95, 40) + DOT(205, 40) + DOT(135, 155) +
    T(14, 170, "A", "start") + T(92, 32, "B") + T(210, 32, "C", "end") + T(146, 170, "D", "end")
  );

  S["quad-rhombus"] = SVG(230, 190,
    '<path d="M20 95 L115 30 L210 95 L115 160 Z"/>' +
    '<path d="M20 95 L210 95" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M115 30 L115 160" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    RIGHT(115, 95, 12, 12) +
    T(10, 110, "A", "start") + T(115, 22, "B") + T(220, 110, "C", "end") + T(115, 175, "D")
  );

  S["quad-rectangle"] = SVG(230, 180,
    '<path d="M30 45 L200 45 L200 155 L30 155 Z"/>' +
    '<path d="M30 45 L200 155" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M200 45 L30 155" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    RIGHT(30, 155, 14, -14) +
    T(20, 38, "A", "start") + T(210, 38, "B", "end") + T(210, 168, "C", "end") + T(20, 168, "D", "start")
  );

  S["quad-trapezoid"] = SVG(230, 180,
    '<path d="M20 155 L75 45 L170 45 L210 155 Z"/>' +
    '<path d="M122 45 L122 155" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    T(122, 100, "h", "start", 10) +
    T(122, 38, "b", "middle", 10) +
    T(115, 168, "a", "middle", 10) +
    T(10, 170, "A", "start") + T(70, 37, "B") + T(176, 37, "C", "end") + T(220, 170, "D", "end")
  );

  /* ---------- ОКРУЖНОСТЬ ---------- */

  S["circle"] = SVG(230, 190,
    '<circle cx="115" cy="95" r="65"/>' +
    '<path d="M115 95 L170 70"/>' +
    DOT(115, 95) +
    T(124, 108, "O", "start") + T(148, 74, "R", "middle", 10)
  );

  S["circle-inscribed"] = SVG(240, 200,
    '<circle cx="120" cy="100" r="70"/>' +
    '<path d="M55 85 L185 85"/>' +
    '<path d="M55 85 L120 172"/>' +
    '<path d="M185 85 L120 172"/>' +
    '<path d="M85 85 A30 30 0 0 1 155 85"/>' +
    DOT(120, 100) + DOT(55, 85) + DOT(185, 85) + DOT(120, 172) +
    T(120, 86, "O", "middle", 10) +
    T(42, 85, "A", "end", 10) + T(198, 85, "B", "start", 10) + T(120, 188, "C", 10)
  );

  S["circle-tangent"] = SVG(240, 190,
    '<circle cx="110" cy="95" r="55"/>' +
    '<path d="M165 30 L165 160"/>' +
    '<path d="M110 95 L165 95"/>' +
    RIGHT(165, 95, -14, -14) +
    DOT(110, 95) + DOT(165, 95) +
    T(100, 108, "O", "end") + T(174, 95, "A", "start", 10)
  );

  /* ---------- СТЕРЕОМЕТРИЯ ---------- */

  S["cube"] = SVG(220, 190,
    '<path d="M35 160 L110 160 L110 85 L35 85 Z"/>' +
    '<path d="M35 85 L70 60 L145 60 L110 85"/>' +
    '<path d="M110 160 L145 135 L145 60"/>' +
    '<path d="M35 160 L70 135 L70 60" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M70 135 L145 135" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    T(25, 175, "A", "start") + T(116, 175, "B") + T(150, 150, "C", "start") + T(26, 80, "D", "start") +
    T(72, 175, "a", "middle", 10) + T(128, 92, "a", "middle", 10)
  );

  S["prism"] = SVG(240, 200,
    '<path d="M30 170 L125 170 L175 140 L80 140 Z"/>' +
    '<path d="M30 170 L30 80 L125 80 L125 170"/>' +
    '<path d="M125 80 L175 50 L175 140"/>' +
    '<path d="M30 80 L80 50 L175 50"/>' +
    '<path d="M80 50 L80 140" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M80 140 L175 140" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    T(34, 186, "A", "start", 10) + T(130, 186, "B", "start", 10) + T(180, 155, "C", "start", 10) +
    T(26, 76, "A₁", "end", 10) + T(122, 76, "B₁", "end", 10) + T(180, 46, "C₁", "start", 10)
  );

  S["pyramid"] = SVG(230, 200,
    '<path d="M30 165 L95 175 L200 160 L135 145 Z"/>' +
    '<path d="M110 25 L30 165"/>' +
    '<path d="M110 25 L95 175"/>' +
    '<path d="M110 25 L200 160"/>' +
    '<path d="M110 25 L135 145" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    DOT(110, 25) +
    T(110, 17, "S") + T(18, 172, "A", "start", 10) + T(95, 190, "B", "start", 10) + T(206, 166, "C", "start", 10) + T(140, 140, "D", "start", 10)
  );

  S["cylinder"] = SVG(220, 200,
    '<ellipse cx="110" cy="50" rx="65" ry="16"/>' +
    '<ellipse cx="110" cy="155" rx="65" ry="16"/>' +
    '<path d="M45 50 L45 155"/>' +
    '<path d="M175 50 L175 155"/>' +
    '<path d="M110 50 L175 50" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    T(142, 44, "R", "middle", 10) +
    T(186, 106, "h", "start", 10)
  );

  S["cone"] = SVG(220, 200,
    '<ellipse cx="110" cy="160" rx="65" ry="16"/>' +
    '<path d="M110 30 L45 160"/>' +
    '<path d="M110 30 L175 160"/>' +
    '<path d="M110 30 L110 160" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M110 160 L175 160" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    T(106, 24, "S", "end") + T(142, 174, "R", "middle", 10) + T(116, 100, "h", "start", 10) + T(154, 92, "l", "start", 10)
  );

  S["sphere"] = SVG(230, 200,
    '<circle cx="115" cy="100" r="70"/>' +
    '<ellipse cx="115" cy="100" rx="70" ry="22" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M115 100 L178 76"/>' +
    DOT(115, 100) +
    T(126, 114, "O", "start", 10) + T(152, 80, "R", "middle", 10)
  );

  S["line-plane"] = SVG(240, 190,
    '<path d="M20 160 L95 160 L210 130 L135 130 Z" stroke-opacity="0.7"/>' +
    '<path d="M95 145 L150 45"/>' +
    '<path d="M150 45 L150 145" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
    '<path d="M100 140 A35 35 0 0 1 128 118"/>' +
    DOT(95, 145) + DOT(150, 45) + DOT(150, 145) +
    T(150, 38, "P") + T(82, 160, "M", "end", 10) + T(160, 160, "H", "start", 10) +
    T(120, 126, "φ", "middle", 10)
  );

  S["dihedral"] = SVG(240, 200,
    '<path d="M120 30 L120 170"/>' +
    '<path d="M120 30 L210 60 L210 140 L120 170" stroke-opacity="0.8"/>' +
    '<path d="M120 30 L30 60 L30 140 L120 170" stroke-opacity="0.8"/>' +
    '<path d="M120 100 L160 112"/>' +
    '<path d="M120 100 L80 112"/>' +
    '<path d="M146 108 A28 28 0 0 1 94 108"/>' +
    DOT(120, 100) +
    T(120, 22, "ребро", "middle", 10) + T(130, 94, "φ", "start", 10)
  );

  window.MTHX_SVG = S;

  /* ---------- авто-инъекция по урокам ---------- */

  const C = window.MTHX_CURRICULUM;
  if (!C || !C.geometry) return;

  const LESSON_SVG = {
    "g7-1": "angle-basic",
    "g7-2": "angles-vertical",
    "g7-3": "triangle",
    "g7-4": "triangle-sides",
    "g7-5": "triangle-sides",
    "g7-6": "triangle-isosceles",
    "g7-7": "parallel-lines",
    "g7-extra-1": "triangle",

    "g8-1": "quad-parallelogram",
    "g8-2": "quad-trapezoid",
    "g8-3": "triangle-right",
    "g8-4": "triangle-similar",
    "g8-5": "circle-inscribed",
    "g8-6": "triangle-right",

    "g9-1": "triangle-sides",
    "g9-2": "triangle-sides",
    "g9-3": "circle",

    "g10-1": "line-plane",
    "g10-2": "dihedral",
    "g10-3": "prism",
    "g10-4": "cube",

    "g11-1": "cylinder",
    "g11-2": "sphere"
  };

  [7, 8, 9, 10, 11].forEach(function (g) {
    (C.geometry[g] || []).forEach(function (l) {
      const key = LESSON_SVG[l.id];
      if (!key) return;
      const svg = S[key];
      if (!svg) return;
      (l.practice || []).forEach(function (q) { if (!q.svg) q.svg = svg; });
      (l.test || []).forEach(function (q) { if (!q.svg) q.svg = svg; });
    });
  });
})();