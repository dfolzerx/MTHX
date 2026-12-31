/* geom_draw.js — SVG-чертёж по тексту условия (индивидуально для каждого вопроса) */
(function () {
  "use strict";

  const C = window.MTHX_CURRICULUM;
  if (!C) return;

  const SVG_ATTR = 'xmlns="http://www.w3.org/2000/svg" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" font-family="JetBrains Mono, monospace"';

  function wrap(w, h, body) { return '<svg viewBox="0 0 ' + w + ' ' + h + '" ' + SVG_ATTR + '>' + body + '</svg>'; }
  function T(x, y, t, a, s) { return '<text x="' + x + '" y="' + y + '" font-size="' + (s || 12) + '" text-anchor="' + (a || "middle") + '" fill="currentColor" stroke="none">' + t + '</text>'; }
  function D(x, y) { return '<circle cx="' + x + '" cy="' + y + '" r="2.2" fill="currentColor" stroke="none"/>'; }
  function R(x, y, dx, dy) { return '<path d="M' + (x + dx) + " " + y + " L" + (x + dx) + " " + (y + dy) + " L" + x + " " + (y + dy) + '"/>'; }

  function nums(t) {
    return (String(t).match(/-?\d+(?:[.,]\d+)?/g) || []).map(function (s) { return s.replace(",", "."); });
  }

  function rightTri(cat1, cat2, hyp) {
    return wrap(240, 190,
      '<path d="M35 160 L35 35 L205 160 Z"/>' + R(35, 160, 15, -15) +
      T(22, 174, "C", "start") + T(28, 28, "A", "start") + T(212, 174, "B", "end") +
      T(24, 100, cat1 || "b", "end") + T(120, 174, cat2 || "a") + T(128, 86, hyp || "c")
    );
  }

  function isoTri() {
    return wrap(220, 180,
      '<path d="M35 155 L110 30 L185 155 Z"/>' +
      '<path d="M64 100 l12 -6"/><path d="M156 100 l-12 -6"/>' +
      T(24, 170, "A", "start") + T(110, 22, "B") + T(196, 170, "C", "end") +
      T(46, 150, "α", "middle", 10) + T(174, 150, "α", "middle", 10)
    );
  }

  function adjacentAngles(a) {
    return wrap(220, 150,
      '<path d="M20 100 L200 100"/>' +
      '<path d="M110 100 L110 25"/>' +
      '<path d="M110 100 L185 40"/>' +
      T(85, 78, (a || "α") + "°", "middle", 11) +
      T(140, 62, "?", "middle", 11) +
      D(110, 100)
    );
  }

  function parallelAngles() {
    return wrap(220, 170,
      '<path d="M15 55 L205 55"/><path d="M15 125 L205 125"/><path d="M40 20 L185 160"/>' +
      T(66, 48, "1") + T(94, 70, "2") + T(66, 148, "3") + T(94, 118, "4") +
      T(200, 50, "a", "end") + T(200, 120, "b", "end")
    );
  }

  function circleInscr(cent) {
    return wrap(240, 200,
      '<circle cx="120" cy="100" r="70"/>' +
      '<path d="M45 100 L195 100"/><path d="M120 100 L120 30"/>' +
      D(120, 100) + T(130, 114, "O", "start", 10) +
      T(120, 20, (cent || "?") + "°", "middle", 11) +
      T(170, 60, "?", "middle", 11)
    );
  }

  function circleR(Rval) {
    return wrap(230, 190,
      '<circle cx="115" cy="95" r="65"/>' + '<path d="M115 95 L170 70"/>' + D(115, 95) +
      T(124, 108, "O", "start", 10) + T(148, 72, (Rval || "R"), "middle", 11)
    );
  }

  function quad(type) {
    if (type === "ромб") return wrap(230, 190, '<path d="M20 95 L115 30 L210 95 L115 160 Z"/><path d="M20 95 L210 95" stroke-dasharray="4 4" stroke-opacity="0.55"/><path d="M115 30 L115 160" stroke-dasharray="4 4" stroke-opacity="0.55"/>' + R(115, 95, 12, 12) + T(10, 110, "A", "start") + T(115, 22, "B") + T(220, 110, "C", "end") + T(115, 175, "D"));
    if (type === "трапец") return wrap(230, 180, '<path d="M20 155 L75 45 L170 45 L210 155 Z"/><path d="M122 45 L122 155" stroke-dasharray="4 4" stroke-opacity="0.55"/>' + T(128, 105, "h", "start", 10) + T(122, 38, "b") + T(115, 168, "a") + T(10, 170, "A", "start") + T(70, 37, "B") + T(176, 37, "C", "end") + T(220, 170, "D", "end"));
    if (type === "прямоуголь") return wrap(230, 180, '<path d="M30 45 L200 45 L200 155 L30 155 Z"/>' + R(30, 155, 14, -14) + T(20, 38, "A", "start") + T(210, 38, "B", "end") + T(210, 168, "C", "end") + T(20, 168, "D", "start"));
    return wrap(230, 190, '<path d="M25 155 L95 40 L205 40 L135 155 Z"/>' + '<path d="M25 155 L205 40" stroke-dasharray="4 4" stroke-opacity="0.55"/>' + T(14, 170, "A", "start") + T(92, 32, "B") + T(210, 32, "C", "end") + T(146, 170, "D", "end"));
  }

  function cube(a) {
    return wrap(220, 190,
      '<path d="M35 160 L110 160 L110 85 L35 85 Z"/>' +
      '<path d="M35 85 L70 60 L145 60 L110 85"/>' +
      '<path d="M110 160 L145 135 L145 60"/>' +
      '<path d="M35 160 L70 135 L70 60" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
      '<path d="M70 135 L145 135" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
      T(25, 175, "A", "start", 10) + T(116, 175, "B", "start", 10) + T(150, 150, "C", "start", 10) +
      T(72, 175, (a || "a"), "middle", 11) + T(128, 92, (a || "a"), "middle", 11)
    );
  }

  function cylinder(Rv, hv) {
    return wrap(220, 200,
      '<ellipse cx="110" cy="50" rx="65" ry="16"/>' +
      '<ellipse cx="110" cy="155" rx="65" ry="16"/>' +
      '<path d="M45 50 L45 155"/><path d="M175 50 L175 155"/>' +
      T(142, 44, Rv || "R", "middle", 11) + T(186, 106, hv || "h", "start", 11)
    );
  }

  function cone(Rv, hv) {
    return wrap(220, 200,
      '<ellipse cx="110" cy="160" rx="65" ry="16"/>' +
      '<path d="M110 30 L45 160"/><path d="M110 30 L175 160"/>' +
      '<path d="M110 30 L110 160" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
      T(142, 174, Rv || "R", "middle", 11) + T(116, 100, hv || "h", "start", 11)
    );
  }

  function sphere(Rv) {
    return wrap(230, 200,
      '<circle cx="115" cy="100" r="70"/>' +
      '<ellipse cx="115" cy="100" rx="70" ry="22" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
      '<path d="M115 100 L178 76"/>' + D(115, 100) +
      T(126, 114, "O", "start", 10) + T(152, 80, Rv || "R", "middle", 11)
    );
  }

  function linePlane() {
    return wrap(240, 190,
      '<path d="M20 160 L95 160 L210 130 L135 130 Z" stroke-opacity="0.7"/>' +
      '<path d="M95 145 L150 45"/>' +
      '<path d="M150 45 L150 145" stroke-dasharray="4 4" stroke-opacity="0.55"/>' +
      '<path d="M100 140 A35 35 0 0 1 128 118"/>' +
      D(95, 145) + D(150, 45) + D(150, 145) +
      T(150, 38, "P") + T(82, 160, "M", "end", 10) + T(160, 160, "H", "start", 10) + T(120, 126, "φ", "middle", 10)
    );
  }

  function dihedral() {
    return wrap(240, 200,
      '<path d="M120 30 L120 170"/><path d="M120 30 L210 60 L210 140 L120 170" stroke-opacity="0.8"/>' +
      '<path d="M120 30 L30 60 L30 140 L120 170" stroke-opacity="0.8"/>' +
      '<path d="M120 100 L160 112"/><path d="M120 100 L80 112"/>' +
      '<path d="M146 108 A28 28 0 0 1 94 108"/>' + D(120, 100) + T(120, 22, "ребро", "middle", 10) + T(130, 94, "φ", "start", 10)
    );
  }

  function triangleSides() {
    return wrap(220, 180,
      '<path d="M25 155 L110 25 L195 155 Z"/>' +
      T(68, 92, "c") + T(152, 92, "a") + T(110, 168, "b") +
      T(46, 148, "α", "middle", 10) + T(110, 46, "β", "middle", 10) + T(174, 148, "γ", "middle", 10)
    );
  }

  function triangleSumSvg() {
    return wrap(220, 180,
      '<path d="M25 155 L110 25 L195 155 Z"/>' +
      T(46, 148, "?", "middle", 11) + T(110, 46, "?", "middle", 11) + T(174, 148, "?", "middle", 11) +
      D(25, 155) + D(110, 25) + D(195, 155)
    );
  }

  function detectSvg(text) {
    const t = String(text || "");
    const ns = nums(t);
    if (/катет|гипотенуз|Пифагор/i.test(t)) {
      return rightTri(ns[0], ns[1], ns[2] || "?");
    }
    if (/равнобедрен/i.test(t) && /треугол/i.test(t)) return isoTri();
    if (/смежн/i.test(t)) return adjacentAngles(ns[0]);
    if (/вертикальн/i.test(t)) return parallelAngles();
    if (/параллельн/i.test(t) && /угол|секущ/i.test(t)) return parallelAngles();
    if (/вписанн/i.test(t) && /угол/i.test(t)) return circleInscr(ns[0]);
    if (/касательн/i.test(t)) return circleR("R");
    if (/окружност|круг/i.test(t)) return circleR(ns[0]);
    if (/ромб/i.test(t)) return quad("ромб");
    if (/трапец/i.test(t)) return quad("трапец");
    if (/прямоугольник/i.test(t)) return quad("прямоугольник");
    if (/параллелограмм/i.test(t)) return quad("параллелограмм");
    if (/куб/i.test(t)) return cube(ns[0]);
    if (/цилиндр/i.test(t)) return cylinder(ns[0], ns[1]);
    if (/конус/i.test(t)) return cone(ns[0], ns[1]);
    if (/шар|сфер/i.test(t)) return sphere(ns[0]);
    if (/двугранн/i.test(t)) return dihedral();
    if (/угол между прямой|прямой и плоскост/i.test(t)) return linePlane();
    if (/sin|cos|tg/i.test(t) && /треугол/i.test(t)) return rightTri(ns[0], ns[1], ns[2] || "?");
    if (/треугол/i.test(t) && /угл/i.test(t)) return triangleSumSvg();
    if (/треугол/i.test(t)) return triangleSides();
    return null;
  }

  ["geometry", "oge", "ege", "ege-base"].forEach(function (subj) {
    const grades = C[subj] || {};
    Object.keys(grades).forEach(function (g) {
      (grades[g] || []).forEach(function (lesson) {
        (lesson.practice || []).concat(lesson.test || []).forEach(function (q) {
          if (!q || !q.text) return;
          const svg = detectSvg(q.text);
          if (svg) q.svg = svg;
        });
      });
    });
  });
})();