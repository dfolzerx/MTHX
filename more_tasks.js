/* more_tasks.js — дополнительные задачи в каждый урок (с рандомизацией) */
(function () {
  "use strict";

  const C = window.MTHX_CURRICULUM;
  if (!C) return;

  function rng(seed) {
    let s = (seed >>> 0) || 1;
    return function () { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }
  function ri(r, a, b) { return Math.floor(r() * (b - a + 1)) + a; }
  function shuffle(r, arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function makeQ(factory) {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) { return factory(rng(seed)); };
    Object.assign(q, q.gen(1));
    return q;
  }

  function numQ(textFn, correctFn, hintFn, expFn) {
    return makeQ(function (r) {
      const d = {};
      const c = correctFn(r, d);
      return { type: "numeric", text: textFn(d), correct: String(c), hint: hintFn ? hintFn(d) : "", exp: expFn ? expFn(d) : "" };
    });
  }

  function choiceQ(textFn, optsFn, correctFn, hintFn, expFn) {
    return makeQ(function (r) {
      const d = optsFn(r);
      const c = correctFn(d);
      return { type: "choice", text: textFn(d), options: d.options, correct: c, hint: hintFn ? hintFn(d) : "", exp: expFn ? expFn(d) : "" };
    });
  }

  /* ===== ФАБРИКИ ===== */

  function fLinear() {
    return numQ(
      (d) => { return ""; },
      function (r, d) {
        d.a = ri(r, 2, 9); d.x = ri(r, 1, 12); d.b = ri(r, 1, 25);
        d.c = d.a * d.x + d.b;
        d.text = "Решите уравнение: " + d.a + "x + " + d.b + " = " + d.c;
        return d.x;
      },
      (d) => "Перенесите " + d.b + " вправо: " + d.a + "x = " + (d.c - d.b) + ".",
      (d) => d.a + "x = " + (d.c - d.b) + ", x = " + d.x + "."
    ).gen(1).text ? null : null;
  }

  // Переопределяем фабрики через универсальный шаблон (проще и короче)
  function makeLinear() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 2, 9), x = ri(r, 1, 12), b = ri(r, 1, 25), c = a * x + b;
      return {
        type: "numeric",
        text: "Решите уравнение: " + a + "x + " + b + " = " + c,
        correct: String(x),
        hint: "Перенесите " + b + " вправо: " + a + "x = " + (c - b) + ".",
        exp: a + "x = " + (c - b) + ", x = " + x + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeQuad() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const x1 = ri(r, 1, 9), x2 = ri(r, 2, 10);
      const b = -(x1 + x2), c = x1 * x2;
      return {
        type: "numeric",
        text: "Найдите больший корень уравнения x² " + (b >= 0 ? "+ " + b : "− " + Math.abs(b)) + "x + " + c + " = 0",
        correct: String(Math.max(x1, x2)),
        hint: "D = b² − 4ac. Виет: сумма = " + (x1 + x2) + ", произведение = " + c + ".",
        exp: "Корни: " + x1 + " и " + x2 + ". Больший — " + Math.max(x1, x2) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makePower() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 2, 5), m = ri(r, 2, 4), n = ri(r, 2, 4);
      return {
        type: "numeric",
        text: "Вычислите: " + a + "^" + m + " · " + a + "^" + n,
        correct: String(Math.pow(a, m + n)),
        hint: "Показатели складываются: " + m + " + " + n + " = " + (m + n) + ".",
        exp: a + "^" + (m + n) + " = " + Math.pow(a, m + n) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeSqrt() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const n = ri(r, 4, 20);
      return {
        type: "numeric",
        text: "Вычислите: √" + (n * n),
        correct: String(n),
        hint: "Какое число в квадрате даёт " + (n * n) + "?",
        exp: n + "² = " + (n * n) + ", значит √" + (n * n) + " = " + n + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makePifagor() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const triplets = [[3, 4, 5], [6, 8, 10], [5, 12, 13], [8, 15, 17], [9, 12, 15], [7, 24, 25]];
      const t = triplets[ri(r, 0, triplets.length - 1)];
      const a = t[0], b = t[1], c = t[2];
      return {
        type: "numeric",
        text: "Катеты прямоугольного треугольника равны " + a + " и " + b + ". Найдите гипотенузу.",
        correct: String(c),
        hint: "c² = a² + b².",
        exp: "c = √(" + a + "² + " + b + "²) = √" + (a * a + b * b) + " = " + c + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeTriangleSum() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 20, 80), b = ri(r, 20, 80);
      return {
        type: "numeric",
        text: "Два угла треугольника равны " + a + "° и " + b + "°. Найдите третий угол (в градусах).",
        correct: String(180 - a - b),
        hint: "Сумма углов треугольника 180°.",
        exp: "180 − " + a + " − " + b + " = " + (180 - a - b) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeAdjacent() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 20, 150);
      return {
        type: "numeric",
        text: "Один из смежных углов равен " + a + "°. Найдите второй (в градусах).",
        correct: String(180 - a),
        hint: "Сумма смежных 180°.",
        exp: "180 − " + a + " = " + (180 - a) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeArea() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 3, 15), h = ri(r, 2, 10);
      return {
        type: "numeric",
        text: "Основание треугольника " + a + ", высота " + h + ". Найдите площадь.",
        correct: String(a * h / 2),
        hint: "S = ½·a·h.",
        exp: "½ · " + a + " · " + h + " = " + (a * h / 2) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeProb() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const red = ri(r, 1, 8), blue = ri(r, 1, 8);
      const p = (red / (red + blue)).toFixed(2).replace(/0$/, "");
      return {
        type: "numeric",
        text: "В урне " + red + " красных и " + blue + " синих шаров. Какова вероятность вытащить красный? (десятичной дробью)",
        correct: p,
        hint: "P = m / n.",
        exp: red + " / (" + red + " + " + blue + ") = " + p + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeInscribed() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const c = ri(r, 40, 160) * 2 / 2;
      const cent = Math.round(c / 2) * 2;
      return {
        type: "numeric",
        text: "Центральный угол равен " + cent + "°. Найдите вписанный угол, опирающийся на ту же дугу (в градусах).",
        correct: String(cent / 2),
        hint: "Вписанный = половина центрального.",
        exp: cent + " / 2 = " + (cent / 2) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeCircle() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const R = ri(r, 2, 12);
      const mode = ri(r, 0, 1);
      if (mode === 0) {
        return {
          type: "numeric",
          text: "Радиус окружности равен " + R + ". Найдите C/π.",
          correct: String(2 * R),
          hint: "C = 2πR.",
          exp: "C/π = 2R = " + (2 * R) + "."
        };
      }
      return {
        type: "numeric",
        text: "Радиус круга равен " + R + ". Найдите S/π.",
        correct: String(R * R),
        hint: "S = πR².",
        exp: "S/π = R² = " + (R * R) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeFuncValue() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const k = ri(r, 2, 7), b = ri(r, 1, 9), x = ri(r, 2, 8);
      return {
        type: "numeric",
        text: "Найдите значение функции y = " + k + "x + " + b + " при x = " + x + ".",
        correct: String(k * x + b),
        hint: "Подставьте x = " + x + ".",
        exp: k + "·" + x + " + " + b + " = " + (k * x + b) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeDerivative() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const n = ri(r, 2, 4), x = ri(r, 2, 5);
      return {
        type: "numeric",
        text: "f(x) = x^" + n + ". Найдите f′(" + x + ").",
        correct: String(n * Math.pow(x, n - 1)),
        hint: "(xⁿ)′ = n·xⁿ⁻¹.",
        exp: "f′(x) = " + n + "x^" + (n - 1) + ", f′(" + x + ") = " + (n * Math.pow(x, n - 1)) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeLog() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 2, 5), b = ri(r, 2, 4);
      return {
        type: "numeric",
        text: "Вычислите: log_" + a + " " + Math.pow(a, b) + ".",
        correct: String(b),
        hint: a + " в какой степени даёт " + Math.pow(a, b) + "?",
        exp: a + "^" + b + " = " + Math.pow(a, b) + ", значит log = " + b + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeVolume() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const R = ri(r, 1, 5), h = ri(r, 2, 8);
      return {
        type: "numeric",
        text: "Цилиндр: R = " + R + ", h = " + h + ". Найдите V/π.",
        correct: String(R * R * h),
        hint: "V = πR²h.",
        exp: "V/π = " + R + "² · " + h + " = " + (R * R * h) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeWord() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const v = ri(r, 6, 14), t = ri(r, 2, 5), S = v * t;
      return {
        type: "numeric",
        text: "Лодка идёт со скоростью " + v + " км/ч. Путь " + S + " км. Найдите время (ч).",
        correct: String(t),
        hint: "t = S / V.",
        exp: S + " / " + v + " = " + t + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeStereom() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const a = ri(r, 2, 6);
      return {
        type: "numeric",
        text: "Куб с ребром " + a + ". Найдите объём.",
        correct: String(a * a * a),
        hint: "V = a³.",
        exp: "V = " + a + "³ = " + (a * a * a) + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  function makeTrig() {
    const q = { type: "numeric", text: "", correct: "", hint: "", exp: "" };
    q.gen = function (seed) {
      const r = rng(seed);
      const vals = [
        { q: "sin 30°", a: "0.5", h: "Половина гипотенузы." },
        { q: "cos 60°", a: "0.5", h: "1/2." },
        { q: "sin 90°", a: "1", h: "Максимум." },
        { q: "cos 0°", a: "1", h: "1." },
        { q: "sin 0°", a: "0", h: "0." },
        { q: "cos 90°", a: "0", h: "0." }
      ];
      const v = vals[ri(r, 0, vals.length - 1)];
      return {
        type: "numeric",
        text: "Чему равен " + v.q + " (десятичной дробью)?",
        correct: v.a,
        hint: v.h,
        exp: v.q + " = " + v.a + "."
      };
    };
    Object.assign(q, q.gen(1));
    return q;
  }

  /* ===== ПРИВЯЗКА ===== */

  const ADD = {
    "a7-1": { p: [makeProb, makeFuncValue], t: [makeProb] },
    "a7-2": { p: [makeFuncValue, makeLinear], t: [makeFuncValue] },
    "a7-3": { p: [makeLinear, makeLinear], t: [makeLinear] },
    "a7-4": { p: [makeWord, makeLinear], t: [makeWord] },
    "a7-5": { p: [makeFuncValue, makeFuncValue], t: [makeFuncValue] },
    "a7-6": { p: [makePower, makePower], t: [makePower] },
    "a7-7": { p: [makePower, makeFuncValue], t: [makePower] },
    "a7-8": { p: [makeFuncValue, makeLinear], t: [makeFuncValue] },
    "a7-9": { p: [makeFuncValue, makeLinear], t: [makeFuncValue] },
    "a7-10": { p: [makePower, makeLinear], t: [makePower] },
    "a7-11": { p: [makeLinear, makeWord], t: [makeLinear] },
    "a7-12": { p: [makeLinear, makeLinear], t: [makeLinear] },
    "a7-extra-1": { p: [makeFuncValue, makeLinear], t: [makeFuncValue] },

    "a8-1": { p: [makeLinear, makePower], t: [makeLinear] },
    "a8-2": { p: [makePower, makeFuncValue], t: [makePower] },
    "a8-3": { p: [makePower, makeLinear], t: [makePower] },
    "a8-4": { p: [makeLinear, makeQuad], t: [makeLinear] },
    "a8-5": { p: [makeSqrt, makeSqrt], t: [makeSqrt] },
    "a8-6": { p: [makeQuad, makeQuad], t: [makeQuad] },
    "a8-7": { p: [makeQuad, makeLinear], t: [makeQuad] },
    "a8-8": { p: [makePower, makeFuncValue], t: [makePower] },
    "a8-extra-1": { p: [makeLinear, makeFuncValue], t: [makeLinear] },

    "a9-1": { p: [makeQuad, makeLinear], t: [makeQuad] },
    "a9-2": { p: [makeLinear, makeWord], t: [makeLinear] },
    "a9-3": { p: [makePower, makeLinear], t: [makePower] },
    "a9-4": { p: [makeFuncValue, makePifagor], t: [makeFuncValue] },

    "a10-1": { p: [makeTrig, makeTrig], t: [makeTrig] },
    "a10-2": { p: [makeLog, makePower], t: [makeLog] },
    "a10-3": { p: [makeDerivative, makeDerivative], t: [makeDerivative] },
    "a10-4": { p: [makeSqrt, makeQuad], t: [makeSqrt] },

    "a11-1": { p: [makeDerivative, makeFuncValue], t: [makeDerivative] },
    "a11-2": { p: [makeProb, makeProb], t: [makeProb] },
    "a11-3": { p: [makeLog, makePower], t: [makeLog] },
    "a11-4": { p: [makeWord, makeWord], t: [makeWord] },

    "g7-1": { p: [makeAdjacent, makeTriangleSum], t: [makeAdjacent] },
    "g7-2": { p: [makeAdjacent, makeAdjacent], t: [makeAdjacent] },
    "g7-3": { p: [makeTriangleSum, makePifagor], t: [makeTriangleSum] },
    "g7-4": { p: [makeTriangleSum, makeAdjacent], t: [makeTriangleSum] },
    "g7-5": { p: [makeTriangleSum, makeTriangleSum], t: [makeTriangleSum] },
    "g7-6": { p: [makeTriangleSum, makeAdjacent], t: [makeTriangleSum] },
    "g7-7": { p: [makeAdjacent, makeTriangleSum], t: [makeAdjacent] },
    "g7-extra-1": { p: [makeTriangleSum, makePifagor], t: [makeTriangleSum] },

    "g8-1": { p: [makeTriangleSum, makeArea], t: [makeArea] },
    "g8-2": { p: [makeArea, makeArea], t: [makeArea] },
    "g8-3": { p: [makePifagor, makePifagor], t: [makePifagor] },
    "g8-4": { p: [makePifagor, makeTriangleSum], t: [makePifagor] },
    "g8-5": { p: [makeInscribed, makeInscribed], t: [makeInscribed] },
    "g8-6": { p: [makeTrig, makePifagor], t: [makeTrig] },
    "g8-extra-1": { p: [makeInscribed, makeArea], t: [makeInscribed] },

    "g9-1": { p: [makeTrig, makeInscribed], t: [makeTrig] },
    "g9-2": { p: [makeArea, makePifagor], t: [makeArea] },
    "g9-3": { p: [makeCircle, makeCircle], t: [makeCircle] },

    "g10-1": { p: [makeVolume, makeStereom], t: [makeVolume] },
    "g10-2": { p: [makeStereom, makeVolume], t: [makeStereom] },
    "g10-3": { p: [makeStereom, makeStereom], t: [makeStereom] },
    "g10-4": { p: [makeVolume, makeStereom], t: [makeVolume] },

    "g11-1": { p: [makeVolume, makeStereom], t: [makeVolume] },
    "g11-2": { p: [makeVolume, makeVolume], t: [makeVolume] }
  };

  function append(subj, grade, id, add) {
    const lessons = C[subj] && C[subj][grade];
    if (!lessons) return;
    const lesson = lessons.find(function (l) { return l.id === id; });
    if (!lesson) return;
    if (add.p) add.p.forEach(function (f) { lesson.practice.push(f()); });
    if (add.t) add.t.forEach(function (f) { lesson.test.push(f()); });
  }

  // Проходим по всем предметам/классам и добавляем по id
  ["algebra", "geometry", "probability"].forEach(function (subj) {
    const grades = C[subj] || {};
    Object.keys(grades).forEach(function (g) {
      (grades[g] || []).forEach(function (lesson) {
        const add = ADD[lesson.id];
        if (add) append(subj, Number(g), lesson.id, add);
      });
    });
  });

})();