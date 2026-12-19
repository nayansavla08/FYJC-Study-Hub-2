import React, { useState } from 'react';
import {
  Plus,
  Trash2,
  Eye,
  Send,
  Save,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import type {
  ExamPaper,
  ExamSection,
  QuestionSectionType,
  SubQuestion,
} from '../../types/exam';
import { EditableButtonControl } from '../EditableButtonLabel';

interface AdminExamBuilderProps {
  initialPaper: ExamPaper | null;
  isNew: boolean;
  onSavePaper: (paper: ExamPaper, publishNow?: boolean) => Promise<void>;
  onPreviewPaper: (paper: ExamPaper) => void;
  onCancel: () => void;
}

const QUESTION_TYPE_LABELS: Record<QuestionSectionType, string> = {
  'fill-blank': 'Fill In The Blanks',
  'mcq-single': 'MCQ (Single Correct - 4 Options)',
  'mcq-two': 'MCQ (Two Correct - 4 Options)',
  'mcq-three': 'MCQ (Three Correct - 6 Options)',
  'true-false': 'True / False',
  match: 'Match The Pair',
  'short-answer': 'Short Answer',
  'long-answer': 'Long Answer',
  program: 'Write a Program',
};

function defaultSubQuestion(
  sectionId: string,
  index: number,
  type: QuestionSectionType
): SubQuestion {
  const qNum = index + 1;
  const id = `${sectionId.toLowerCase()}_q${qNum}_${Date.now().toString().slice(-4)}`;
  if (type === 'fill-blank') {
    return {
      id,
      label: `Q${qNum}`,
      prompt: `Enter fill-in-the-blank question ${qNum} with _______ .`,
      correctText: ['answer'],
    };
  }
  if (type === 'true-false') {
    return {
      id,
      label: `Q${qNum}`,
      prompt: `Enter True/False statement ${qNum}.`,
      correctBoolean: 'True',
    };
  }
  if (type === 'mcq-single') {
    return {
      id,
      label: `Q${qNum}`,
      prompt: `Enter MCQ question ${qNum}.`,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctOptionIndex: 0,
    };
  }
  if (type === 'mcq-two') {
    return {
      id,
      label: `Q${qNum}`,
      prompt: `Enter MCQ (2 correct) question ${qNum}.`,
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctOptionIndices: [0, 1],
    };
  }
  if (type === 'mcq-three') {
    return {
      id,
      label: `Q${qNum}`,
      prompt: `Enter MCQ (3 correct) question ${qNum}.`,
      options: [
        'Option A',
        'Option B',
        'Option C',
        'Option D',
        'Option E',
        'Option F',
      ],
      correctOptionIndices: [0, 1, 2],
    };
  }
  if (type === 'match') {
    return {
      id,
      label: 'Q1',
      prompt: 'Match the following pairs from Column A with Column B.',
      matchLeft: [
        { key: 'A', text: 'Item A' },
        { key: 'B', text: 'Item B' },
        { key: 'C', text: 'Item C' },
        { key: 'D', text: 'Item D' },
      ],
      matchRight: [
        { num: '1', text: 'Match 1' },
        { num: '2', text: 'Match 2' },
        { num: '3', text: 'Match 3' },
        { num: '4', text: 'Match 4' },
      ],
      correctMatches: { A: '1', B: '2', C: '3', D: '4' },
    };
  }
  return {
    id,
    label: `Q${qNum}`,
    prompt: `Enter ${type === 'long-answer' ? 'long answer' : type === 'program' ? 'programming' : 'short answer'} question ${qNum}.`,
    modelAnswer: 'Enter reference answer here.',
  };
}

function createEmptySection(index: number, type: QuestionSectionType): ExamSection {
  const num = index + 1;
  const id = `Q${num}`;
  const defaultCount = type === 'match' ? 1 : 5;
  const questions = Array.from({ length: defaultCount }, (_, idx) =>
    defaultSubQuestion(id, idx, type)
  );
  const marksPerQ = type === 'long-answer' || type === 'program' ? 5 : type === 'short-answer' ? 2 : 1;
  const count = type === 'match' ? 4 : questions.length;
  const totalMarks = count * marksPerQ;

  return {
    id,
    shortLabel: id,
    title: `Question No ${num}. ${QUESTION_TYPE_LABELS[type].toUpperCase()}`,
    type,
    marksPerQuestion: marksPerQ,
    questionCount: count,
    totalMarks,
    marksFormula: `${count} x ${marksPerQ} = ${totalMarks} Marks`,
    markingScheme: {
      marksPerCorrect: marksPerQ,
      wrongMarks: 0,
      negativeMarkingEnabled: false,
      negativeMarks: 0.25,
    },
    questions,
  };
}

function createBlankPaper(): ExamPaper {
  const firstSection = createEmptySection(0, 'fill-blank');
  return {
    paperId: `FYJC_IT_TEST_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`,
    title: 'FYJC PRACTICE PAPER',
    subtitle: 'FYJC Information Technology Examination Paper',
    boardTitle: 'Maharashtra State Board of Secondary & Higher Secondary Education',
    examHeading: 'Online Examination Std-XI (FYJC)',
    board: 'HSC',
    className: 'FYJC',
    subject: 'IT',
    subjectCode: '99',
    collegeIndexNo: '3304004',
    batch: 'B1',
    batchPrefix: 'B1',
    placementSection: 'Unit Tests',
    durationMinutes: 120,
    totalMarks: firstSection.totalMarks,
    passPercentage: 35,
    invigilatorCode: 'INV2026',
    invigilatorPassword: '1234',
    status: 'draft',
    isPublished: false,
    isActive: true,
    visibleToStudents: false,
    sections: [firstSection],
  };
}

function recalcPaper(paper: ExamPaper): ExamPaper {
  let paperTotal = 0;
  const sections = paper.sections.map((sec, idx) => {
    const shortLabel = `Q${idx + 1}`;
    const marksPerQ = Math.max(
      0.5,
      Number(sec.markingScheme?.marksPerCorrect ?? sec.marksPerQuestion) || 1
    );
    const count = sec.type === 'match' ? 4 : sec.questions.length;
    const total = Number((count * marksPerQ).toFixed(2));
    paperTotal += total;
    return {
      ...sec,
      id: sec.id || shortLabel,
      shortLabel,
      marksPerQuestion: marksPerQ,
      questionCount: count,
      totalMarks: total,
      marksFormula: `${count} x ${marksPerQ} = ${total} Marks`,
      markingScheme: {
        marksPerCorrect: marksPerQ,
        wrongMarks: Number(sec.markingScheme?.wrongMarks ?? 0),
        negativeMarkingEnabled: Boolean(sec.markingScheme?.negativeMarkingEnabled),
        negativeMarks: Math.abs(Number(sec.markingScheme?.negativeMarks ?? 0)),
      },
      questions: sec.questions.map((q, qIdx) => ({
        ...q,
        label: `Q${qIdx + 1}`,
      })),
    };
  });

  return {
    ...paper,
    batch: paper.batchPrefix || paper.batch || 'B1',
    totalMarks: Number(paperTotal.toFixed(2)),
    sections,
  };
}

export const AdminExamBuilder: React.FC<AdminExamBuilderProps> = ({
  initialPaper,
  isNew,
  onSavePaper,
  onPreviewPaper,
  onCancel,
}) => {
  const [paper, setPaper] = useState<ExamPaper>(() =>
    recalcPaper(initialPaper ? JSON.parse(JSON.stringify(initialPaper)) : createBlankPaper())
  );
  const [expandedSectionIdx, setExpandedSectionIdx] = useState<number>(0);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const updatePaper = (updater: (prev: ExamPaper) => ExamPaper) => {
    setPaper((prev) => recalcPaper(updater(prev)));
  };

  const handleSectionChange = (
    secIdx: number,
    patch: Partial<ExamSection>
  ) => {
    updatePaper((prev) => ({
      ...prev,
      sections: prev.sections.map((s, i) => (i === secIdx ? { ...s, ...patch } : s)),
    }));
  };

  const handleChangeSectionType = (secIdx: number, newType: QuestionSectionType) => {
    updatePaper((prev) => {
      const target = prev.sections[secIdx];
      const replacement = createEmptySection(secIdx, newType);
      replacement.id = target.id;
      return {
        ...prev,
        sections: prev.sections.map((s, i) => (i === secIdx ? replacement : s)),
      };
    });
  };

  const handleSetSubQuestionCount = (secIdx: number, targetCount: number) => {
    const safeCount = Math.max(1, Math.min(50, targetCount));
    updatePaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, i) => {
        if (i !== secIdx || sec.type === 'match') return sec;
        const current = [...sec.questions];
        if (safeCount > current.length) {
          for (let k = current.length; k < safeCount; k++) {
            current.push(defaultSubQuestion(sec.id, k, sec.type));
          }
        } else if (safeCount < current.length) {
          current.length = safeCount;
        }
        return { ...sec, questions: current };
      }),
    }));
  };

  const handleSubQuestionChange = (
    secIdx: number,
    qIdx: number,
    patch: Partial<SubQuestion>
  ) => {
    updatePaper((prev) => ({
      ...prev,
      sections: prev.sections.map((sec, i) => {
        if (i !== secIdx) return sec;
        return {
          ...sec,
          questions: sec.questions.map((q, j) =>
            j === qIdx ? { ...q, ...patch } : q
          ),
        };
      }),
    }));
  };

  const handleAddSection = () => {
    const newSec = createEmptySection(paper.sections.length, 'fill-blank');
    updatePaper((prev) => ({
      ...prev,
      sections: [...prev.sections, newSec],
    }));
    setExpandedSectionIdx(paper.sections.length);
  };

  const handleDeleteSection = (secIdx: number) => {
    if (paper.sections.length <= 1) return;
    updatePaper((prev) => ({
      ...prev,
      sections: prev.sections.filter((_, i) => i !== secIdx),
    }));
    setExpandedSectionIdx(Math.max(0, secIdx - 1));
  };

  const handleSave = async (publishNow?: boolean) => {
    setErrorMsg('');
    if (!paper.paperId.trim()) {
      setErrorMsg('Paper ID is required.');
      return;
    }
    if (!paper.invigilatorCode?.trim()) {
      setErrorMsg('Invigilator Code is required.');
      return;
    }
    setSaving(true);
    try {
      await onSavePaper(paper, publishNow);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save exam paper.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Sticky Editor Action Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="p-2 border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
            title="Back to Exams List"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                {isNew ? 'Create New Examination Paper' : `Edit Paper: ${paper.paperId}`}
              </h2>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
                  paper.status === 'published'
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-300'
                    : 'bg-amber-50 text-amber-800 border-amber-300'
                }`}
              >
                {paper.status === 'published' ? 'PUBLISHED' : 'DRAFT (HIDDEN)'}
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {paper.sections.length} Question Number(s) · Total Marks: <strong>{paper.totalMarks}</strong> · Duration: <strong>{paper.durationMinutes} mins</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <EditableButtonControl
            buttonId="exam_builder__preview_paper"
            section="IT Exam Builder"
            defaultLabel="Preview / Review Paper"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => onPreviewPaper(paper)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-[#0a368a] text-[#0a368a] bg-white hover:bg-blue-50 text-xs font-bold rounded-md cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId="exam_builder__save_draft"
            section="IT Exam Builder"
            defaultLabel="Save Draft"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(false)}
                className="inline-flex items-center gap-1.5 px-4 py-2 border border-slate-300 bg-slate-100 hover:bg-slate-200 text-slate-900 text-xs font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : label}</span>
              </button>
            )}
          </EditableButtonControl>

          <EditableButtonControl
            buttonId={
              paper.status === 'published'
                ? 'exam_builder__save_republish'
                : 'exam_builder__publish_students'
            }
            section="IT Exam Builder"
            defaultLabel={
              paper.status === 'published' ? 'Save & Re-Publish' : 'Publish to Students'
            }
          >
            {(label) => (
              <button
                type="button"
                disabled={saving}
                onClick={() => handleSave(true)}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#16a34a] hover:bg-[#15803d] text-white text-xs font-bold rounded-md cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>

      {errorMsg && (
        <div className="bg-red-50 border border-red-300 text-red-800 text-xs font-semibold px-4 py-3 rounded-md">
          {errorMsg}
        </div>
      )}

      {/* Paper Metadata & Settings */}
      <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
        <h3 className="text-sm font-bold text-[#0a368a] border-b border-slate-200 pb-2">
          1. Paper Details, Schedule, Batch &amp; Invigilator Security
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Paper ID (Unique)
            </label>
            <input
              type="text"
              value={paper.paperId}
              onChange={(e) =>
                updatePaper((p) => ({ ...p, paperId: e.target.value.toUpperCase() }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
              placeholder="FYJC_IT_MOCK_TEST"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Paper Name / Heading
            </label>
            <input
              type="text"
              value={paper.title}
              onChange={(e) => updatePaper((p) => ({ ...p, title: e.target.value }))}
              className="w-full h-9 px-3 border border-slate-300 rounded focus:outline-none focus:border-[#0a368a]"
              placeholder="FYJC PRACTICE PAPER"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Subject &amp; IT Subject Tab (Student Placement)
            </label>
            <div className="grid grid-cols-[65px_1fr] gap-2">
              <input
                type="text"
                value={paper.subject || 'IT'}
                onChange={(e) => updatePaper((p) => ({ ...p, subject: e.target.value }))}
                className="h-9 px-2.5 border border-slate-300 rounded font-bold focus:outline-none focus:border-[#0a368a]"
                placeholder="IT"
              />
              <select
                value={paper.placementSection || 'Mock Tests'}
                onChange={(e) =>
                  updatePaper((p) => ({ ...p, placementSection: e.target.value }))
                }
                className="h-9 px-2.5 border border-slate-300 rounded bg-white font-semibold focus:outline-none focus:border-[#0a368a]"
              >
                <option value="Mock Tests">Mock Tests</option>
                <option value="Board Practice Papers">Board Practice Papers</option>
                <option value="Unit Tests">Unit Tests</option>
                <option value="Prelim Exams">Prelim Exams</option>
                <option value="Chapter Tests">Chapter Tests</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Batch (e.g. B1, B2, B3)
            </label>
            <select
              value={paper.batchPrefix || 'B1'}
              onChange={(e) =>
                updatePaper((p) => ({ ...p, batchPrefix: e.target.value, batch: e.target.value }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-bold focus:outline-none focus:border-[#0a368a]"
            >
              <option value="B1">B1</option>
              <option value="B2">B2</option>
              <option value="B3">B3</option>
              <option value="B4">B4</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Time Duration (Minutes)
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="number"
                min={5}
                max={360}
                value={paper.durationMinutes}
                onChange={(e) =>
                  updatePaper((p) => ({
                    ...p,
                    durationMinutes: Math.max(5, Number(e.target.value) || 60),
                  }))
                }
                className="w-full h-9 px-3 border border-slate-300 rounded font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
              />
              <EditableButtonControl
                buttonId="exam_builder__duration_2h"
                section="IT Exam Builder"
                defaultLabel="2h"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => updatePaper((p) => ({ ...p, durationMinutes: 120 }))}
                    className="px-2 h-9 border border-slate-300 rounded bg-slate-50 hover:bg-slate-100 font-semibold shrink-0 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="exam_builder__duration_3h"
                section="IT Exam Builder"
                defaultLabel="3h"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => updatePaper((p) => ({ ...p, durationMinutes: 180 }))}
                    className="px-2 h-9 border border-slate-300 rounded bg-slate-50 hover:bg-slate-100 font-semibold shrink-0 cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Invigilator Login Code
            </label>
            <input
              type="text"
              value={paper.invigilatorCode || ''}
              onChange={(e) =>
                updatePaper((p) => ({ ...p, invigilatorCode: e.target.value }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
              placeholder="INV2026"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Finish Exam Invigilator Password
            </label>
            <input
              type="text"
              value={paper.invigilatorPassword}
              onChange={(e) =>
                updatePaper((p) => ({ ...p, invigilatorPassword: e.target.value }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
              placeholder="1234"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Passing Percentage (%)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={paper.passPercentage ?? 35}
              onChange={(e) =>
                updatePaper((p) => ({
                  ...p,
                  passPercentage: Math.min(100, Math.max(1, Number(e.target.value) || 35)),
                }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Board Mapping
            </label>
            <select
              value={(paper.board || 'HSC').toUpperCase()}
              onChange={(e) => updatePaper((p) => ({ ...p, board: e.target.value }))}
              className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-bold focus:outline-none focus:border-[#0a368a]"
            >
              <option value="HSC">HSC (Maharashtra State Board)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Class Mapping
            </label>
            <select
              value={(paper.className || 'FYJC').toUpperCase()}
              onChange={(e) => updatePaper((p) => ({ ...p, className: e.target.value }))}
              className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-bold focus:outline-none focus:border-[#0a368a]"
            >
              <option value="FYJC">FYJC (Std-XI)</option>
            </select>
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Student Active Status
            </label>
            <select
              value={paper.isActive === false ? 'inactive' : 'active'}
              onChange={(e) =>
                updatePaper((p) => ({
                  ...p,
                  isActive: e.target.value === 'active',
                  visibleToStudents:
                    (p.status === 'published' || p.isPublished === true) &&
                    e.target.value === 'active',
                }))
              }
              className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-bold focus:outline-none focus:border-[#0a368a]"
            >
              <option value="active">Active (Show when Published)</option>
              <option value="inactive">Inactive (Hidden from Students)</option>
            </select>
          </div>
        </div>
      </section>

      {/* Question Numbers & Sub-Questions Builder */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#0a368a]">
            2. Question Numbers (Q1 to Q{paper.sections.length}) &amp; Marking Scheme
          </h3>
          <EditableButtonControl
            buttonId="exam_builder__add_section"
            section="IT Exam Builder"
            defaultLabel="Add Question Number"
          >
            {(label) => (
              <button
                type="button"
                onClick={handleAddSection}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#0a368a] hover:bg-[#082c70] text-white text-xs font-bold rounded-md cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {label} (Q{paper.sections.length + 1})
                </span>
              </button>
            )}
          </EditableButtonControl>
        </div>

        {paper.sections.map((sec, secIdx) => {
          const isOpen = expandedSectionIdx === secIdx;
          const scheme = sec.markingScheme || {
            marksPerCorrect: sec.marksPerQuestion,
            wrongMarks: 0,
            negativeMarkingEnabled: false,
            negativeMarks: 0.25,
          };

          return (
            <div
              key={`${sec.id}_${secIdx}`}
              className="bg-white border border-slate-200 rounded-lg overflow-hidden"
            >
              {/* Accordion Header */}
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setExpandedSectionIdx(isOpen ? -1 : secIdx)}
                  className="flex items-center gap-3 text-left cursor-pointer flex-1 min-w-0"
                >
                  <span className="px-2.5 py-1 bg-[#0a368a] text-white text-xs font-bold rounded">
                    {sec.shortLabel}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {sec.title}
                    </div>
                    <div className="text-xs text-slate-500">
                      {QUESTION_TYPE_LABELS[sec.type]} · {sec.marksFormula}
                      {scheme.negativeMarkingEnabled
                        ? ` · Negative: -${scheme.negativeMarks}`
                        : ' · No Negative Marking'}
                    </div>
                  </div>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-slate-500 ml-auto shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-slate-500 ml-auto shrink-0" />
                  )}
                </button>

                {paper.sections.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteSection(secIdx)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded cursor-pointer"
                    title="Delete Question Number"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              {isOpen && (
                <div className="p-4 sm:p-5 space-y-5">
                  {/* Question Number Config & Marking Scheme */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-md p-4">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold text-slate-700 mb-1">
                        Question Heading / Title
                      </label>
                      <input
                        type="text"
                        value={sec.title}
                        onChange={(e) =>
                          handleSectionChange(secIdx, { title: e.target.value })
                        }
                        className="w-full h-9 px-3 border border-slate-300 rounded bg-white focus:outline-none focus:border-[#0a368a]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Question Type
                      </label>
                      <select
                        value={sec.type}
                        onChange={(e) =>
                          handleChangeSectionType(
                            secIdx,
                            e.target.value as QuestionSectionType
                          )
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded bg-white font-semibold focus:outline-none focus:border-[#0a368a]"
                      >
                        {Object.entries(QUESTION_TYPE_LABELS).map(([k, lbl]) => (
                          <option key={k} value={k}>
                            {lbl}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Sub-Questions Count
                      </label>
                      {sec.type === 'match' ? (
                        <input
                          type="text"
                          value="4 Pairs (A-D)"
                          readOnly
                          className="w-full h-9 px-3 border border-slate-300 rounded bg-slate-100 text-slate-600 font-semibold"
                        />
                      ) : (
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={sec.questions.length}
                          onChange={(e) =>
                            handleSetSubQuestionCount(
                              secIdx,
                              Number(e.target.value) || 1
                            )
                          }
                          className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
                        />
                      )}
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Marks per Correct Sub-Question
                      </label>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={scheme.marksPerCorrect}
                        onChange={(e) =>
                          handleSectionChange(secIdx, {
                            marksPerQuestion: Number(e.target.value) || 1,
                            markingScheme: {
                              ...scheme,
                              marksPerCorrect: Number(e.target.value) || 1,
                            },
                          })
                        }
                        className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Negative Marking?
                      </label>
                      <select
                        value={scheme.negativeMarkingEnabled ? 'yes' : 'no'}
                        onChange={(e) =>
                          handleSectionChange(secIdx, {
                            markingScheme: {
                              ...scheme,
                              negativeMarkingEnabled: e.target.value === 'yes',
                            },
                          })
                        }
                        className="w-full h-9 px-2.5 border border-slate-300 rounded bg-white font-semibold focus:outline-none focus:border-[#0a368a]"
                      >
                        <option value="no">No (Zero for Wrong)</option>
                        <option value="yes">Yes (Deduct Marks)</option>
                      </select>
                    </div>

                    {scheme.negativeMarkingEnabled && (
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Deduct Marks per Wrong Answer
                        </label>
                        <input
                          type="number"
                          min={0.25}
                          step={0.25}
                          value={scheme.negativeMarks}
                          onChange={(e) =>
                            handleSectionChange(secIdx, {
                              markingScheme: {
                                ...scheme,
                                negativeMarks: Math.abs(Number(e.target.value) || 0.25),
                              },
                            })
                          }
                          className="w-full h-9 px-3 border border-slate-300 rounded bg-white font-mono-code font-bold focus:outline-none focus:border-[#0a368a]"
                        />
                      </div>
                    )}

                    <div className="flex items-end">
                      <div className="w-full h-9 px-3 bg-blue-50 border border-blue-200 rounded flex items-center justify-between font-bold text-[#0a368a]">
                        <span>Section Total:</span>
                        <span className="font-mono-code">{sec.totalMarks} Marks</span>
                      </div>
                    </div>
                  </div>

                  {/* Sub-Questions List */}
                  <div className="space-y-3">
                    {sec.questions.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className="border border-slate-200 rounded-md p-3.5 space-y-3 bg-white"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[#0a368a] bg-blue-50 px-2 py-0.5 rounded">
                            {sec.shortLabel} — Sub-Question {qIdx + 1}
                          </span>
                          {sec.type !== 'match' && sec.questions.length > 1 && (
                            <EditableButtonControl
                              buttonId="exam_builder__remove_sub_question"
                              section="IT Exam Builder"
                              defaultLabel="Remove"
                            >
                              {(label) => (
                                <button
                                  type="button"
                                  onClick={() => {
                                    updatePaper((prev) => ({
                                      ...prev,
                                      sections: prev.sections.map((s, i) =>
                                        i === secIdx
                                          ? {
                                              ...s,
                                              questions: s.questions.filter(
                                                (_, j) => j !== qIdx
                                              ),
                                            }
                                          : s
                                      ),
                                    }));
                                  }}
                                  className="text-xs text-red-600 hover:underline cursor-pointer"
                                >
                                  {label}
                                </button>
                              )}
                            </EditableButtonControl>
                          )}
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Question Text
                          </label>
                          <textarea
                            rows={2}
                            value={q.prompt}
                            onChange={(e) =>
                              handleSubQuestionChange(secIdx, qIdx, {
                                prompt: e.target.value,
                              })
                            }
                            className="w-full p-2.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-[#0a368a]"
                          />
                        </div>

                        {/* FILL IN THE BLANKS */}
                        {sec.type === 'fill-blank' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Correct Answer(s) — Case-Insensitive (comma-separated if multiple variants accepted, e.g. <code>DATA</code> or <code>primary, primary key</code>)
                            </label>
                            <input
                              type="text"
                              value={(q.correctText || []).join(', ')}
                              onChange={(e) =>
                                handleSubQuestionChange(secIdx, qIdx, {
                                  correctText: e.target.value
                                    .split(',')
                                    .map((s) => s.trim())
                                    .filter(Boolean),
                                })
                              }
                              className="w-full h-9 px-3 border border-slate-300 rounded text-xs font-mono-code focus:outline-none focus:border-[#0a368a]"
                              placeholder="DATA"
                            />
                          </div>
                        )}

                        {/* TRUE / FALSE */}
                        {sec.type === 'true-false' && (
                          <div className="flex items-center gap-4 text-xs">
                            <span className="font-semibold text-slate-700">
                              Correct Answer:
                            </span>
                            {(['True', 'False'] as const).map((opt) => (
                              <label
                                key={opt}
                                className="inline-flex items-center gap-1.5 font-semibold cursor-pointer"
                              >
                                <input
                                  type="radio"
                                  name={`admin-tf-${q.id}`}
                                  checked={q.correctBoolean === opt}
                                  onChange={() =>
                                    handleSubQuestionChange(secIdx, qIdx, {
                                      correctBoolean: opt,
                                    })
                                  }
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        )}

                        {/* MCQ SINGLE */}
                        {sec.type === 'mcq-single' && (
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              Options (A, B, C, D) — Select the Correct Option
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {[0, 1, 2, 3].map((optIdx) => {
                                const opts = q.options || ['', '', '', ''];
                                return (
                                  <div
                                    key={optIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <input
                                      type="radio"
                                      name={`admin-mcq-${q.id}`}
                                      checked={q.correctOptionIndex === optIdx}
                                      onChange={() =>
                                        handleSubQuestionChange(secIdx, qIdx, {
                                          correctOptionIndex: optIdx,
                                        })
                                      }
                                      title="Mark as correct option"
                                    />
                                    <span className="text-xs font-bold w-4">
                                      {String.fromCharCode(65 + optIdx)}
                                    </span>
                                    <input
                                      type="text"
                                      value={opts[optIdx] || ''}
                                      onChange={(e) => {
                                        const next = [...opts];
                                        next[optIdx] = e.target.value;
                                        handleSubQuestionChange(secIdx, qIdx, {
                                          options: next,
                                        });
                                      }}
                                      className="flex-1 h-8 px-2.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-[#0a368a]"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* MCQ TWO / THREE */}
                        {(sec.type === 'mcq-two' || sec.type === 'mcq-three') && (
                          <div className="space-y-2">
                            <label className="block text-xs font-semibold text-slate-700">
                              Options — Check{' '}
                              {sec.type === 'mcq-two' ? '2' : '3'} Correct
                              Options
                            </label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {(q.options || []).map((optText, optIdx) => {
                                const selected = (
                                  q.correctOptionIndices || []
                                ).includes(optIdx);
                                return (
                                  <div
                                    key={optIdx}
                                    className="flex items-center gap-2"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={selected}
                                      onChange={() => {
                                        const prevArr =
                                          q.correctOptionIndices || [];
                                        const nextArr = selected
                                          ? prevArr.filter((x) => x !== optIdx)
                                          : [...prevArr, optIdx];
                                        handleSubQuestionChange(secIdx, qIdx, {
                                          correctOptionIndices: nextArr,
                                        });
                                      }}
                                    />
                                    <span className="text-xs font-bold w-4">
                                      {String.fromCharCode(65 + optIdx)}
                                    </span>
                                    <input
                                      type="text"
                                      value={optText}
                                      onChange={(e) => {
                                        const next = [...(q.options || [])];
                                        next[optIdx] = e.target.value;
                                        handleSubQuestionChange(secIdx, qIdx, {
                                          options: next,
                                        });
                                      }}
                                      className="flex-1 h-8 px-2.5 border border-slate-300 rounded text-xs focus:outline-none focus:border-[#0a368a]"
                                    />
                                  </div>
                                );
                              })}
                            </div>
                          </div>
                        )}

                        {/* MATCH THE PAIR */}
                        {sec.type === 'match' && (
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="space-y-2">
                              <div className="font-bold text-[#0a368a]">
                                Column A &amp; Correct Match (1–4)
                              </div>
                              {(q.matchLeft || []).map((item, idx) => (
                                <div
                                  key={item.key}
                                  className="flex items-center gap-2"
                                >
                                  <span className="font-bold w-5">
                                    {item.key})
                                  </span>
                                  <input
                                    type="text"
                                    value={item.text}
                                    onChange={(e) => {
                                      const next = [...(q.matchLeft || [])];
                                      next[idx] = {
                                        ...item,
                                        text: e.target.value,
                                      };
                                      handleSubQuestionChange(secIdx, qIdx, {
                                        matchLeft: next,
                                      });
                                    }}
                                    className="flex-1 h-8 px-2 border border-slate-300 rounded"
                                  />
                                  <select
                                    value={q.correctMatches?.[item.key] || '1'}
                                    onChange={(e) =>
                                      handleSubQuestionChange(secIdx, qIdx, {
                                        correctMatches: {
                                          ...(q.correctMatches || {}),
                                          [item.key]: e.target.value,
                                        },
                                      })
                                    }
                                    className="h-8 px-2 border border-slate-300 rounded font-bold"
                                  >
                                    <option value="1">1</option>
                                    <option value="2">2</option>
                                    <option value="3">3</option>
                                    <option value="4">4</option>
                                  </select>
                                </div>
                              ))}
                            </div>
                            <div className="space-y-2">
                              <div className="font-bold text-[#0a368a]">
                                Column B Options
                              </div>
                              {(q.matchRight || []).map((item, idx) => (
                                <div
                                  key={item.num}
                                  className="flex items-center gap-2"
                                >
                                  <span className="font-bold w-5">
                                    {item.num})
                                  </span>
                                  <input
                                    type="text"
                                    value={item.text}
                                    onChange={(e) => {
                                      const next = [...(q.matchRight || [])];
                                      next[idx] = {
                                        ...item,
                                        text: e.target.value,
                                      };
                                      handleSubQuestionChange(secIdx, qIdx, {
                                        matchRight: next,
                                      });
                                    }}
                                    className="flex-1 h-8 px-2 border border-slate-300 rounded"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* SHORT / LONG / PROGRAM */}
                        {(sec.type === 'short-answer' ||
                          sec.type === 'long-answer' ||
                          sec.type === 'program') && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Reference / Model Answer
                            </label>
                            <textarea
                              rows={3}
                              value={q.modelAnswer || ''}
                              onChange={(e) =>
                                handleSubQuestionChange(secIdx, qIdx, {
                                  modelAnswer: e.target.value,
                                })
                              }
                              className="w-full p-2.5 border border-slate-300 rounded text-xs font-mono-code focus:outline-none focus:border-[#0a368a]"
                            />
                          </div>
                        )}
                      </div>
                    ))}

                    {sec.type !== 'match' && (
                      <EditableButtonControl
                        buttonId="exam_builder__add_sub_question"
                        section="IT Exam Builder"
                        defaultLabel="Add Sub-Question"
                      >
                        {(label) => (
                          <button
                            type="button"
                            onClick={() =>
                              handleSetSubQuestionCount(
                                secIdx,
                                sec.questions.length + 1
                              )
                            }
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-300 rounded text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>
                              {label} ({sec.shortLabel})
                            </span>
                          </button>
                        )}
                      </EditableButtonControl>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </section>
    </div>
  );
};
