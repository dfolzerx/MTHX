(function () {
  "use strict";
  const C = window.MTHX_CURRICULUM;
  if (!C) return;

  function addExamples(lesson) {
    if (!lesson.theory || !lesson.practice || !lesson.practice.length) return;
    const hasExample = lesson.theory.some(function (t) { return /пример/i.test(t.h || ""); });
    if (hasExample) return;
    const q = lesson.practice[0];
    let answer;
    if (q.type === "choice" && Array.isArray(q.options)) answer = q.options[q.correct];
    else answer = q.correct;
    lesson.theory.push({
      h: "ПРИМЕР. РАЗБОР",
      f: q.text,
      p: "Условие: " + q.text + "\nШаг 1. " + (q.hint || "Вспомним правило из теории выше.") + "\nШаг 2. Применим правило к условию.\nШаг 3. Проверим ответ.\nОтвет: " + answer + (q.exp ? "\nПояснение: " + q.exp : "")
    });
  }

  ["algebra", "geometry", "probability", "oge", "ege", "ege-base"].forEach(function (subj) {
    const grades = C[subj];
    if (!grades) return;
    Object.keys(grades).forEach(function (g) {
      (grades[g] || []).forEach(addExamples);
    });
  });
})();