const round = (value) => Math.round((value + Number.EPSILON) * 100) / 100;
const score = (value) => {
  if (value === null || value === undefined || String(value).trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 && number <= 20 ? number : null;
};
const average = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/** Assessment rules mirrored by database/schema.sql:calc_subject_avg. */
const GradeCalculator = {
  calculateSubjectAverage(interro1, interro2, interro3, dw, d1, d2) {
    const interrogations = [interro1, interro2, interro3]
      .map(score)
      .filter((value) => value !== null);
    const coursework = [];
    if (interrogations.length) coursework.push(average(interrogations));
    if (score(dw) !== null) coursework.push(score(dw));
    const assessments = [score(d1), score(d2)].filter((value) => value !== null);
    if (coursework.length) assessments.unshift(average(coursework));
    return assessments.length ? round(average(assessments)) : 0;
  },

  calculateStepGrade(noteCM, noteCP) {
    return round(Math.min(20, (score(noteCM) ?? 0) + (score(noteCP) ?? 0)));
  },

  getMoyenneByCycle(grade, cycle) {
    if (!grade) return 0;
    if (Array.isArray(grade.grades) && grade.grades.length) {
      return round(average(grade.grades.map((item) => this.getMoyenneByCycle(item, cycle))));
    }
    if (['primaire', 'maternelle'].includes(cycle?.toLowerCase())) {
      if (grade.evaluation_type === 'etape')
        return this.calculateStepGrade(grade.note_cm, grade.note_cp);
      const compositions = (Array.isArray(grade.compositions) ? grade.compositions : [])
        .map(score)
        .filter((value) => value !== null);
      if (compositions.length) return round(average(compositions));
      if (score(grade.composition) !== null) return score(grade.composition);
      const legacy = [grade.interro1, grade.interro2, grade.interro3]
        .map(score)
        .filter((value) => value !== null);
      return legacy.length ? round(average(legacy)) : 0;
    }
    return this.calculateSubjectAverage(
      grade.interro1,
      grade.interro2,
      grade.interro3,
      grade.dw,
      grade.d1,
      grade.d2,
    );
  },

  calculateValidatedCount(grades, cycle) {
    return Array.isArray(grades)
      ? grades.filter((grade) => this.getMoyenneByCycle(grade, cycle) >= 10).length
      : 0;
  },

  calculateMoyennePondere(averages, coefficients = []) {
    let points = 0;
    let weight = 0;
    (averages || []).forEach((value, index) => {
      const mark = score(value);
      if (mark === null) return;
      const coefficient = Number(coefficients[index] ?? 1);
      if (!Number.isFinite(coefficient) || coefficient <= 0) return;
      points += mark * coefficient;
      weight += coefficient;
    });
    return weight ? round(points / weight) : 0;
  },

  getAppreciation(value) {
    if (value >= 18) return 'Excellent';
    if (value >= 16) return 'Très Bien';
    if (value >= 14) return 'Bien';
    if (value >= 12) return 'Assez Bien';
    if (value >= 10) return 'Passable';
    return 'Insuffisant';
  },
};

export default GradeCalculator;
