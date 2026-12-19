import type {
  ExamAnswersMap,
  ExamAttemptResult,
  ExamPaper,
  ExamSection,
  QuestionEvaluationRow,
  StreamOption,
} from '../types/exam.ts';

export function isSubQuestionAnswered(
  _sectionType: string,
  value: unknown
): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') {
    const vals = Object.values(value as Record<string, string>);
    return vals.some((v) => typeof v === 'string' && v.trim().length > 0);
  }
  return false;
}

/**
 * Fill In The Blanks Auto-Checking Rule:
 * TRIM spaces -> CONVERT TO UPPERCASE -> THEN COMPARE.
 */
export function isFillBlankAnswerCorrect(
  studentAnswer: unknown,
  correctOptions?: string[]
): boolean {
  if (
    typeof studentAnswer !== 'string' ||
    !correctOptions ||
    correctOptions.length === 0
  ) {
    return false;
  }
  const normalizedStudent = studentAnswer.trim().toUpperCase();
  if (!normalizedStudent) return false;
  return correctOptions.some(
    (correctAns) => correctAns.trim().toUpperCase() === normalizedStudent
  );
}

function getSectionScheme(section: ExamSection) {
  const fullMarks =
    section.markingScheme?.marksPerCorrect ?? section.marksPerQuestion;
  const wrongMarks = section.markingScheme?.wrongMarks ?? 0;
  const negativeEnabled = Boolean(section.markingScheme?.negativeMarkingEnabled);
  const negativeDeduction = negativeEnabled
    ? Math.abs(section.markingScheme?.negativeMarks ?? 0)
    : 0;
  return {
    fullMarks,
    wrongMarks,
    negativeEnabled,
    negativeDeduction,
  };
}

function computeMarksAwarded(
  attempted: boolean,
  isCorrect: boolean,
  scheme: ReturnType<typeof getSectionScheme>
): number {
  if (!attempted) return 0;
  if (isCorrect) return scheme.fullMarks;
  if (scheme.negativeEnabled && scheme.negativeDeduction > 0) {
    return -scheme.negativeDeduction;
  }
  return scheme.wrongMarks;
}

export function evaluateExamSubmission(
  paper: ExamPaper,
  answers: ExamAnswersMap,
  seatNo: string,
  stream: StreamOption,
  timeTakenSeconds: number,
  studentMeta?: {
    studentId?: string;
    studentName?: string;
    division?: string;
    rollNumber?: string;
    batch?: string;
  }
): ExamAttemptResult {
  let autoGradedScore = 0;
  let autoGradedMax = 0;
  let subjectiveMax = 0;

  const sectionBreakdown: ExamAttemptResult['sectionBreakdown'] = [];
  const questionEvaluations: QuestionEvaluationRow[] = [];

  for (const section of paper.sections) {
    const secAnswers = answers[section.id] || {};
    const scheme = getSectionScheme(section);
    let secEarned = 0;
    let answeredCount = 0;

    if (
      section.type === 'short-answer' ||
      section.type === 'long-answer' ||
      section.type === 'program'
    ) {
      subjectiveMax += section.totalMarks;
      for (const q of section.questions) {
        const rawVal = secAnswers[q.id];
        const textAns = typeof rawVal === 'string' ? rawVal.trim() : '';
        const answered = textAns.length > 0;
        if (answered) answeredCount += 1;

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} - ${q.label}`,
          questionText: q.prompt,
          studentResponse: textAns || 'Not Answered',
          correctAnswer: q.modelAnswer || 'Teacher Evaluation',
          resultStatus: answered ? 'Pending Review' : 'Not Attempted',
          marksAwarded: 0,
          maxMarks: scheme.fullMarks,
        });
      }
      sectionBreakdown.push({
        sectionId: section.id,
        title: section.title,
        earned: null,
        max: section.totalMarks,
        answeredCount,
        totalCount: section.questions.length,
      });
      continue;
    }

    autoGradedMax += section.totalMarks;

    if (section.type === 'match') {
      const q = section.questions[0];
      const userMap = (secAnswers[q?.id] as Record<string, string>) || {};
      const correctMap = q?.correctMatches || {};
      const keys = Object.keys(correctMap);
      for (const key of keys) {
        const leftText =
          q?.matchLeft?.find((item) => item.key === key)?.text || key;
        const userAns = (userMap[key] || '').trim();
        const rightAns = (correctMap[key] || '').trim();
        const attempted = userAns.length > 0;
        if (attempted) answeredCount += 1;
        const isCorrect = attempted && userAns === rightAns;
        const awarded = computeMarksAwarded(attempted, isCorrect, scheme);
        secEarned += awarded;

        const rightLabel =
          q?.matchRight?.find((r) => r.num === rightAns)?.text || rightAns;
        const userLabel = attempted
          ? `${userAns}${
              q?.matchRight?.find((r) => r.num === userAns)?.text
                ? ` (${q.matchRight.find((r) => r.num === userAns)?.text})`
                : ''
            }`
          : 'Not Answered';

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} (${key})`,
          questionText: `${q?.prompt || 'Match the pair'} — ${key}) ${leftText}`,
          studentResponse: userLabel,
          correctAnswer: `${rightAns} (${rightLabel})`,
          resultStatus: !attempted
            ? 'Not Attempted'
            : isCorrect
            ? 'Correct'
            : 'Wrong',
          marksAwarded: awarded,
          maxMarks: scheme.fullMarks,
        });
      }
      autoGradedScore += secEarned;
      sectionBreakdown.push({
        sectionId: section.id,
        title: section.title,
        earned: Number(secEarned.toFixed(2)),
        max: section.totalMarks,
        answeredCount,
        totalCount: keys.length,
      });
      continue;
    }

    for (const q of section.questions) {
      const val = secAnswers[q.id];
      const attempted = isSubQuestionAnswered(section.type, val);
      if (attempted) answeredCount += 1;

      if (section.type === 'fill-blank') {
        const rawText = typeof val === 'string' ? val.trim() : '';
        const isCorrect = isFillBlankAnswerCorrect(val, q.correctText);
        const awarded = computeMarksAwarded(attempted, isCorrect, scheme);
        secEarned += awarded;

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} - ${q.label}`,
          questionText: q.prompt,
          studentResponse: rawText || 'Not Answered',
          correctAnswer: (q.correctText || []).join(' / ').toUpperCase(),
          resultStatus: !attempted
            ? 'Not Attempted'
            : isCorrect
            ? 'Correct'
            : 'Wrong',
          marksAwarded: awarded,
          maxMarks: scheme.fullMarks,
        });
      } else if (section.type === 'true-false') {
        const rawText = typeof val === 'string' ? val.trim() : '';
        const isCorrect =
          attempted &&
          rawText.toLowerCase() === (q.correctBoolean || '').trim().toLowerCase();
        const awarded = computeMarksAwarded(attempted, isCorrect, scheme);
        secEarned += awarded;

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} - ${q.label}`,
          questionText: q.prompt,
          studentResponse: rawText || 'Not Answered',
          correctAnswer: q.correctBoolean || '',
          resultStatus: !attempted
            ? 'Not Attempted'
            : isCorrect
            ? 'Correct'
            : 'Wrong',
          marksAwarded: awarded,
          maxMarks: scheme.fullMarks,
        });
      } else if (section.type === 'mcq-single') {
        const idx =
          typeof val === 'number' && Number.isInteger(val) && val >= 0
            ? val
            : typeof val === 'string' && /^\d+$/.test(val.trim())
            ? Number(val.trim())
            : -1;
        const isCorrect = attempted && idx === q.correctOptionIndex;
        const awarded = computeMarksAwarded(attempted, isCorrect, scheme);
        secEarned += awarded;

        const studentText =
          idx >= 0 && q.options?.[idx] ? q.options[idx] : 'Not Answered';
        const correctText =
          q.correctOptionIndex !== undefined && q.options?.[q.correctOptionIndex]
            ? q.options[q.correctOptionIndex]
            : '';

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} - ${q.label}`,
          questionText: q.prompt,
          studentResponse: studentText,
          correctAnswer: correctText,
          resultStatus: !attempted
            ? 'Not Attempted'
            : isCorrect
            ? 'Correct'
            : 'Wrong',
          marksAwarded: awarded,
          maxMarks: scheme.fullMarks,
        });
      } else if (
        section.type === 'mcq-two' ||
        section.type === 'mcq-three'
      ) {
        const arr = Array.isArray(val) ? val.map(Number) : [];
        const expected = [...(q.correctOptionIndices || [])].sort().join(',');
        const actual = [...arr].sort().join(',');
        const isCorrect = attempted && expected === actual && actual.length > 0;
        const awarded = computeMarksAwarded(attempted, isCorrect, scheme);
        secEarned += awarded;

        const studentText =
          arr.length > 0 && q.options
            ? arr.map((i) => q.options?.[i] || String(i)).join(', ')
            : 'Not Answered';
        const correctText = q.options
          ? (q.correctOptionIndices || [])
              .map((i) => q.options?.[i] || String(i))
              .join(', ')
          : '';

        questionEvaluations.push({
          sectionId: section.id,
          sectionTitle: section.title,
          questionNumber: `${section.shortLabel} - ${q.label}`,
          questionText: q.prompt,
          studentResponse: studentText,
          correctAnswer: correctText,
          resultStatus: !attempted
            ? 'Not Attempted'
            : isCorrect
            ? 'Correct'
            : 'Wrong',
          marksAwarded: awarded,
          maxMarks: scheme.fullMarks,
        });
      }
    }

    autoGradedScore += secEarned;
    sectionBreakdown.push({
      sectionId: section.id,
      title: section.title,
      earned: Number(secEarned.toFixed(2)),
      max: section.totalMarks,
      answeredCount,
      totalCount: section.questions.length,
    });
  }

  const roundedScore = Number(Math.max(0, autoGradedScore).toFixed(2));
  const passPct = paper.passPercentage ?? 35;
  const pct =
    autoGradedMax > 0
      ? Math.round((roundedScore / autoGradedMax) * 100)
      : 0;
  const passed = pct >= passPct;

  const displayName = (studentMeta?.studentName || 'Student').trim();
  const batchPrefix = paper.batchPrefix || 'B1';
  const resolvedBatch = studentMeta?.batch || `${batchPrefix} (${displayName})`;

  return {
    attemptId: `ATT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    paperId: paper.paperId,
    paperTitle: paper.title,
    subject: paper.subject || 'IT',
    subjectCode: paper.subjectCode || '99',
    collegeIndexNo: paper.collegeIndexNo || '3304004',
    batch: resolvedBatch,
    studentId: studentMeta?.studentId,
    studentName: displayName,
    division: studentMeta?.division || '-',
    rollNumber: studentMeta?.rollNumber,
    seatNo,
    stream,
    completedAt: new Date().toISOString(),
    timeTakenSeconds,
    autoGradedScore: roundedScore,
    autoGradedMax,
    subjectiveMax,
    totalPaperMarks: paper.totalMarks,
    percentage: pct,
    passed,
    passPercentage: passPct,
    answers,
    sectionBreakdown,
    questionEvaluations,
  };
}
