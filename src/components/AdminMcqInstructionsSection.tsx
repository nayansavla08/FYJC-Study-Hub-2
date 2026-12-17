import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ClipboardList,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import {
  DEFAULT_MCQ_TEST_INSTRUCTIONS,
  fetchMcqTestInstructions,
  interpolateMcqInstructionText,
  saveMcqTestInstructions,
  type McqTestInstructionItem,
  type McqTestInstructionsConfig,
} from '../lib/subjectResources';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminMcqInstructionsSectionProps {
  isAdmin: boolean;
  onBack: () => void;
}

export default function AdminMcqInstructionsSection({
  isAdmin,
  onBack,
}: AdminMcqInstructionsSectionProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [titleTemplate, setTitleTemplate] = useState(
    DEFAULT_MCQ_TEST_INSTRUCTIONS.titleTemplate
  );
  const [introTemplate, setIntroTemplate] = useState(
    DEFAULT_MCQ_TEST_INSTRUCTIONS.introTemplate
  );
  const [summaryTemplate, setSummaryTemplate] = useState(
    DEFAULT_MCQ_TEST_INSTRUCTIONS.summaryTemplate
  );
  const [points, setPoints] = useState<McqTestInstructionItem[]>(() =>
    DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p }))
  );
  const [newPointText, setNewPointText] = useState('');
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const loadInstructions = useCallback(async () => {
    setLoading(true);
    const res = await fetchMcqTestInstructions();
    setTitleTemplate(res.config.titleTemplate);
    setIntroTemplate(res.config.introTemplate);
    setSummaryTemplate(res.config.summaryTemplate);
    setPoints(res.config.points.map((p) => ({ ...p })));
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    void loadInstructions();
  }, [isAdmin, loadInstructions]);

  if (!isAdmin) return null;

  const handleAddPoint = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = newPointText.trim();
    if (!trimmed) return;
    setPoints((prev) => [
      ...prev,
      {
        id: `inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        rowType: 'point',
        instructionText: trimmed,
        order: prev.length + 1,
        isActive: true,
      },
    ]);
    setNewPointText('');
    setFeedback(null);
  };

  const handleUpdatePoint = (id: string, nextText: string) => {
    setPoints((prev) =>
      prev.map((p) => (p.id === id ? { ...p, instructionText: nextText } : p))
    );
    setFeedback(null);
  };

  const handleDeletePoint = (id: string) => {
    setPoints((prev) =>
      prev
        .filter((p) => p.id !== id)
        .map((p, idx) => ({ ...p, order: idx + 1 }))
    );
    setFeedback(null);
  };

  const handleMovePoint = (idx: number, dir: -1 | 1) => {
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= points.length) return;
    setPoints((prev) => {
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next.map((p, i) => ({ ...p, order: i + 1 }));
    });
    setFeedback(null);
  };

  const handleResetDefaults = () => {
    setTitleTemplate(DEFAULT_MCQ_TEST_INSTRUCTIONS.titleTemplate);
    setIntroTemplate(DEFAULT_MCQ_TEST_INSTRUCTIONS.introTemplate);
    setSummaryTemplate(DEFAULT_MCQ_TEST_INSTRUCTIONS.summaryTemplate);
    setPoints(DEFAULT_MCQ_TEST_INSTRUCTIONS.points.map((p) => ({ ...p })));
    setFeedback(null);
  };

  const handleSave = async () => {
    setFeedback(null);
    const pendingPoint = newPointText.trim();
    const sourcePoints = pendingPoint
      ? [
          ...points,
          {
            id: `inst-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            rowType: 'point' as const,
            instructionText: pendingPoint,
            order: points.length + 1,
            isActive: true,
          },
        ]
      : points;

    const cleanedPoints = sourcePoints
      .map((p, idx) => ({
        ...p,
        instructionText: p.instructionText.trim(),
        order: idx + 1,
        isActive: true,
      }))
      .filter((p) => p.instructionText.length > 0);

    const payload: McqTestInstructionsConfig = {
      titleTemplate: titleTemplate.trim(),
      introTemplate: introTemplate.trim(),
      summaryTemplate: summaryTemplate.trim(),
      points: cleanedPoints,
    };

    setSaving(true);
    const res = await saveMcqTestInstructions(payload);
    setSaving(false);

    if (!res.ok) {
      setFeedback({
        type: 'error',
        text: res.error || 'Unable to save Online MCQ Test instructions.',
      });
      return;
    }

    if (pendingPoint) {
      setNewPointText('');
    }
    setPoints(res.config.points);
    setFeedback({
      type: 'success',
      text: 'Online MCQ Test instructions saved. All Students will see the updated Start Test popup immediately.',
    });
  };

  const previewVars = {
    studentName: 'Aarav Sharma',
    chapterTitle: 'Chapter 6: Population in India',
    questionsCount: 10,
    minutesCount: 10,
    marksCount: 10,
  };

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-4 overflow-y-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:opacity-80 cursor-pointer"
            aria-label="Back to Dashboard"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <div
              className="w-8 h-8 rounded-xl flex items-center justify-center text-white shrink-0"
              style={{
                background: 'linear-gradient(135deg, #7C3AED 0%, #9333EA 100%)',
              }}
            >
              <ClipboardList className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white leading-tight">
                Online MCQ Test Instructions
              </h2>
              <p className="text-[12px] text-[#64748B] dark:text-slate-300">
                Edit the Start Test popup shown to Students in Economics, OCM, and Secretarial Practice.
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <EditableButtonControl
            buttonId="mcq_inst__reset_default"
            section="MCQ Instructions"
            defaultLabel="Reset Default"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving || loading}
                onClick={handleResetDefaults}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>
          <EditableButtonControl
            buttonId="mcq_inst__save_changes"
            section="MCQ Instructions"
            defaultLabel="Save Changes"
          >
            {(label) => (
              <button
                type="button"
                disabled={saving || loading}
                onClick={() => void handleSave()}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60 shadow-sm"
                style={{
                  background: 'linear-gradient(90deg, #16A34A 0%, #15803D 100%)',
                }}
              >
                <Check className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : label}</span>
              </button>
            )}
          </EditableButtonControl>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-[12.5px] font-medium border shrink-0 ${
            feedback.type === 'error'
              ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-red-700 dark:text-red-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center text-[13px] text-[#64748B] dark:text-slate-300">
          Loading instructions...
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left: Editor */}
          <div className="xl:col-span-7 space-y-4">
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Popup Header &amp; Dynamic Test Info
              </div>
              <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                Available dynamic placeholders:{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]">
                  [Student Name]
                </code>{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]">
                  [Chapter]
                </code>{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]">
                  [Questions]
                </code>{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]">
                  [Minutes]
                </code>{' '}
                <code className="px-1 py-0.5 rounded bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#7C3AED] dark:text-[#C4B5FD]">
                  [Marks]
                </code>
              </div>

              <div>
                <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                  Title Line <span className="font-normal">(Optional — leave blank to hide)</span>
                </label>
                <input
                  type="text"
                  value={titleTemplate}
                  onChange={(e) => {
                    setTitleTemplate(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="Optional: e.g. Dear [Student Name],"
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                  Chapter Intro Line <span className="font-normal">(Optional — leave blank to hide)</span>
                </label>
                <input
                  type="text"
                  value={introTemplate}
                  onChange={(e) => {
                    setIntroTemplate(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="Optional: e.g. You are about to start the test for [Chapter]."
                  className="w-full h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
              </div>

              <div>
                <label className="block text-[11.5px] font-bold text-[#64748B] dark:text-slate-300 mb-1">
                  Questions / Minutes / Marks Line <span className="font-normal">(Optional — leave blank to hide)</span>
                </label>
                <textarea
                  rows={2}
                  value={summaryTemplate}
                  onChange={(e) => {
                    setSummaryTemplate(e.target.value);
                    setFeedback(null);
                  }}
                  placeholder="Optional: e.g. This test contains [Questions] Questions..."
                  className="w-full px-3 py-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
              </div>
            </div>

            {/* Numbered Instruction Points */}
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3">
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                Important Instructions (Editable Lines)
              </div>

              <div className="space-y-2">
                {points.length === 0 ? (
                  <div className="rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] px-3 py-3 text-[12px] text-[#64748B] dark:text-slate-300 text-center">
                    No instruction lines added yet. Add a line below.
                  </div>
                ) : (
                  points.map((pt, idx) => (
                    <div
                      key={pt.id}
                      className="flex items-center gap-2 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] p-2"
                    >
                      <span className="w-6 text-center text-[12px] font-bold text-[#7C3AED] dark:text-[#C4B5FD] tabular-nums shrink-0">
                        {idx + 1}.
                      </span>
                      <input
                        type="text"
                        value={pt.instructionText}
                        onChange={(e) => handleUpdatePoint(pt.id, e.target.value)}
                        aria-label={`Instruction ${idx + 1}`}
                        className="flex-1 min-w-0 h-8 px-2.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12.5px] text-[#0F172A] dark:text-white"
                      />
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMovePoint(idx, -1)}
                        aria-label={`Move instruction ${idx + 1} up`}
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-35"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === points.length - 1}
                        onClick={() => handleMovePoint(idx, 1)}
                        aria-label={`Move instruction ${idx + 1} down`}
                        className="p-1.5 rounded-md bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-35"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePoint(pt.id)}
                        aria-label={`Delete instruction ${idx + 1}`}
                        className="p-1.5 rounded-md bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[#EF4444] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))
                )}
              </div>

              <form onSubmit={handleAddPoint} className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  type="text"
                  value={newPointText}
                  onChange={(e) => setNewPointText(e.target.value)}
                  placeholder="Add new instruction line..."
                  className="flex-1 min-w-[200px] h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                />
                <EditableButtonControl
                  buttonId="mcq_inst__add_instruction"
                  section="MCQ Instructions"
                  defaultLabel="Add Instruction"
                >
                  {(label) => (
                    <button
                      type="submit"
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg text-[12px] font-bold text-white cursor-pointer hover:brightness-105"
                      style={{
                        background: 'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{label}</span>
                    </button>
                  )}
                </EditableButtonControl>
              </form>
            </div>
          </div>

          {/* Right: Live Popup Preview */}
          <div className="xl:col-span-5">
            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 space-y-3">
              <div className="text-[12.5px] font-bold uppercase tracking-wider text-[#7C3AED] dark:text-[#C4B5FD]">
                Live Student Popup Preview
              </div>

              {(() => {
                const previewTitle = interpolateMcqInstructionText(
                  titleTemplate,
                  previewVars
                ).trim();
                const rawPreviewIntro = interpolateMcqInstructionText(
                  introTemplate,
                  previewVars
                ).trim();
                const previewIntro = previewTitle
                  ? rawPreviewIntro
                      .replace(
                        new RegExp(
                          `^\\s*dear\\s+${previewVars.studentName.replace(
                            /[.*+?^${}()|[\]\\]/g,
                            '\\$&'
                          )}\\s*,?\\s*`,
                          'i'
                        ),
                        ''
                      )
                      .trim()
                  : rawPreviewIntro;
                const previewSummary = interpolateMcqInstructionText(
                  summaryTemplate,
                  previewVars
                ).trim();
                const previewPoints = points
                  .map((p) => ({
                    ...p,
                    text: interpolateMcqInstructionText(
                      p.instructionText,
                      previewVars
                    ).trim(),
                  }))
                  .filter((p) => p.text.length > 0);
                const hasBody = Boolean(
                  previewIntro || previewSummary || previewPoints.length > 0
                );

                return (
                  <div className="rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-md p-5 space-y-3.5">
                    {previewTitle && (
                      <h3 className="text-[16.5px] font-extrabold text-[#0F172A] dark:text-white">
                        {previewTitle}
                      </h3>
                    )}
                    {hasBody && (
                      <div className="space-y-2.5 text-[13px] text-[#334155] dark:text-slate-200 leading-relaxed">
                        {previewIntro && <p>{previewIntro}</p>}
                        {previewSummary && (
                          <p className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 font-medium text-[#0F172A] dark:text-white">
                            {previewSummary}
                          </p>
                        )}
                        {previewPoints.length > 0 && (
                          <div>
                            <div className="font-bold text-[#0F172A] dark:text-white mb-1">
                              Important Instructions:
                            </div>
                            <ol className="list-decimal list-inside space-y-1 text-[12.5px]">
                              {previewPoints.map((p) => (
                                <li key={p.id}>{p.text}</li>
                              ))}
                            </ol>
                          </div>
                        )}
                      </div>
                    )}
                    <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#253066]">
                      <span className="px-3.5 py-1.5 rounded-lg text-[12.5px] font-semibold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white">
                        Cancel
                      </span>
                      <span
                        className="px-4 py-1.5 rounded-lg text-[12.5px] font-extrabold text-white"
                        style={{
                          background:
                            'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                        }}
                      >
                        Begin Test
                      </span>
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
