export function gradeSum(subject) {
  const grades = subject.grades || [];
  const graded = grades.filter(grade => grade.score != null);
  const w = grades.reduce((sum, grade) => sum + grade.weight, 0);
  const wd = graded.reduce((sum, grade) => sum + grade.weight, 0);
  const points = graded.reduce((sum, grade) => sum + grade.weight * grade.score, 0);
  const avg = subject.avgMin ?? 7;
  const left = w - wd;
  return {
    w, wd, avg, left,
    cur: wd ? points / wd : null,
    need: left ? Math.max(0, (avg * w - points) / left) : null
  };
}

export function attendance(subject) {
  const ab = subject.absences || 0;
  const lim = subject.absLimit || 0;
  return { ab, lim, rest: lim ? lim - ab : null };
}
