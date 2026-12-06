import { useState, useEffect, useRef, type FormEvent, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  FileText,
  Upload,
  Eye,
  Download,
  Trash2,
  ClipboardList,
  Plus,
  Clock,
  CheckCircle2,
  XCircle,
  X,
  Play,
  Megaphone,
} from 'lucide-react';
import { type SubjectItem } from '../data/studyData';
import {
  type SubjectPaper,
  type McqTest,
  type McqQuestion,
  type McqSubmissionResult,
  fetchSubjectPapers,
  uploadSubjectPaper,
  deleteSubjectPaper,
  getPaperViewUrl,
  downloadSubjectPaper,
  fetchMcqTests,
  submitMcqTest,
  createMcqTest,
  deleteMcqTest,
  subscribeMcqTests,
} from '../lib/subjectResources';
import { createApprovedAnnouncement } from '../lib/announcements';

type DetailTab = 'pyq' | 'sample' | 'mcq';

interface SubjectDetailViewProps {
  subject: SubjectItem;
  isAdmin: boolean;
  onBack: () => void;
  onActivity?: () => void;
}

function createEmptyQuestion(): McqQuestion {
  return {
    id: `q-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    question: '',
    options: ['', '', '', ''],
    correctIndex: 0,
  };
}

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export default function SubjectDetailView({
  subject,
  isAdmin,
  onBack,
  onActivity,
}: SubjectDetailViewProps) {
  const [activeTab, setActiveTab] = useState<DetailTab>('pyq');

  // Papers state (PYQ & Sample)
  const [pyqPapers, setPyqPapers] = useState<SubjectPaper[]>([]);
  const [samplePapers, setSamplePapers] = useState<SubjectPaper[]>([]);
  const [papersLoading, setPapersLoading] = useState(false);
  const [paperError, setPaperError] = useState<string | null>(null);
  const [paperSuccess, setPaperSuccess] = useState<string | null>(null);

  // Admin PDF upload form state
  const [pyqYear, setPyqYear] = useState('');
  const [pyqTitle, setPyqTitle] = useState('');
  const [pyqFile, setPyqFile] = useState<File | null>(null);
  const [sampleTitle, setSampleTitle] = useState('');
  const [sampleFile, setSampleFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingPaperId, setDeletingPaperId] = useState<string | null>(null);

  // PDF viewer modal state
  const [viewingPaper, setViewingPaper] = useState<{
    title: string;
    url: string;
  } | null>(null);

  // MCQ tests state
  const [mcqTests, setMcqTests] = useState<McqTest[]>([]);
  const [mcqLoading, setMcqLoading] = useState(false);
  const [mcqError, setMcqError] = useState<string | null>(null);
  const [mcqSuccess, setMcqSuccess] = useState<string | null>(null);

  // Admin MCQ builder state
  const [showCreateMcq, setShowCreateMcq] = useState(false);
  const [testTitle, setTestTitle] = useState('');
  const [timeLimitMinutes, setTimeLimitMinutes] = useState('15');
  const [questions, setQuestions] = useState<McqQuestion[]>([
    createEmptyQuestion(),
  ]);
  const [creatingTest, setCreatingTest] = useState(false);
  const [deletingTestId, setDeletingTestId] = useState<string | null>(null);

  // Active MCQ test attempt state
  const [activeTest, setActiveTest] = useState<McqTest | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [testSubmitted, setTestSubmitted] = useState(false);
  const [submittingTest, setSubmittingTest] = useState(false);
  const [submittedResult, setSubmittedResult] = useState<McqSubmissionResult | null>(
    null
  );
  const submitInFlightRef = useRef(false);

  // Admin 2-step Announcement Popup state (for MCQ Test, New Paper, New Sample Paper)
  const [announcementPopup, setAnnouncementPopup] = useState<{
    step: 'ask' | 'edit';
    promptTitle: string;
    sectionName: string;
    message: string;
    targetTab: DetailTab;
  } | null>(null);
  const [announcementSubmitting, setAnnouncementSubmitting] = useState(false);
  const [announcementModalError, setAnnouncementModalError] = useState<string | null>(
    null
  );

  const loadAllPapers = async () => {
    setPapersLoading(true);
    setPaperError(null);
    const [pyqRes, sampleRes] = await Promise.all([
      fetchSubjectPapers(subject.id, 'pyq'),
      fetchSubjectPapers(subject.id, 'sample'),
    ]);
    if (pyqRes.ok) {
      setPyqPapers(pyqRes.papers);
    } else if (pyqRes.error) {
      setPaperError(pyqRes.error);
    }
    if (sampleRes.ok) {
      setSamplePapers(sampleRes.papers);
    } else if (sampleRes.error && !pyqRes.error) {
      setPaperError(sampleRes.error);
    }
    setPapersLoading(false);
  };

  const loadMcqTests = async () => {
    setMcqLoading(true);
    setMcqError(null);
    const res = await fetchMcqTests(subject.id);
    if (res.ok) {
      setMcqTests(res.tests);
    } else if (res.error) {
      setMcqError(res.error);
    }
    setMcqLoading(false);
  };

  useEffect(() => {
    setActiveTest(null);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    setPaperError(null);
    setPaperSuccess(null);
    setMcqError(null);
    setMcqSuccess(null);
  }, [subject.id]);

  // Load Papers bucket ONLY on Previous Year / Sample Paper tabs (never on MCQ tab)
  useEffect(() => {
    if (activeTab === 'mcq') return;
    void loadAllPapers();
  }, [subject.id, activeTab]);

  // Load MCQ tests ONLY from 'mcq_tests' table when on MCQ Test tab
  useEffect(() => {
    if (activeTab !== 'mcq') return;
    void loadMcqTests();
    const unsubscribe = subscribeMcqTests(() => {
      void loadMcqTests();
    });
    return unsubscribe;
  }, [subject.id, activeTab]);

  const handleSubmitTest = async () => {
    if (!activeTest || testSubmitted || submitInFlightRef.current) {
      return;
    }

    submitInFlightRef.current = true;
    setSubmittingTest(true);
    setMcqError(null);

    const res = await submitMcqTest({
      subjectId: subject.id,
      test: activeTest,
      selectedAnswers,
    });

    submitInFlightRef.current = false;
    setSubmittingTest(false);

    if (!res.ok || !res.result) {
      setMcqError(res.error || 'Failed to submit MCQ test.');
      return;
    }

    setSubmittedResult(res.result);
    setTestSubmitted(true);
  };

  // Countdown timer when student attempts an MCQ test
  useEffect(() => {
    if (!activeTest || testSubmitted || submittingTest) return;
    if (remainingSeconds <= 0) {
      void handleSubmitTest();
      return;
    }
    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeTest, testSubmitted, submittingTest, remainingSeconds]);

  const handleUploadPyq = async (e: FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    setPaperSuccess(null);

    if (!pyqYear.trim()) {
      setPaperError('Please enter the Year.');
      return;
    }
    if (!pyqTitle.trim()) {
      setPaperError('Please enter the Title.');
      return;
    }
    if (!pyqFile) {
      setPaperError('Please select a PDF file.');
      return;
    }

    setUploading(true);
    const res = await uploadSubjectPaper({
      subjectId: subject.id,
      category: 'pyq',
      year: pyqYear,
      title: pyqTitle,
      file: pyqFile,
    });
    setUploading(false);

    if (!res.ok) {
      setPaperError(res.error || 'Failed to upload PDF.');
      return;
    }

    setPyqYear('');
    setPyqTitle('');
    setPyqFile(null);
    setPaperSuccess('Previous Year Question Paper uploaded to Supabase Storage.');
    setAnnouncementModalError(null);
    setAnnouncementPopup({
      step: 'ask',
      promptTitle: 'Do you want to Announce this New Paper?',
      sectionName: 'Paper',
      message: 'New Previous Year Paper Added - Check Now!',
      targetTab: 'pyq',
    });
    await loadAllPapers();
  };

  const handleUploadSample = async (e: FormEvent) => {
    e.preventDefault();
    setPaperError(null);
    setPaperSuccess(null);

    if (!sampleTitle.trim()) {
      setPaperError('Please enter the Title.');
      return;
    }
    if (!sampleFile) {
      setPaperError('Please select a PDF file.');
      return;
    }

    setUploading(true);
    const res = await uploadSubjectPaper({
      subjectId: subject.id,
      category: 'sample',
      title: sampleTitle,
      file: sampleFile,
    });
    setUploading(false);

    if (!res.ok) {
      setPaperError(res.error || 'Failed to upload PDF.');
      return;
    }

    setSampleTitle('');
    setSampleFile(null);
    setPaperSuccess('Sample Practice Paper uploaded to Supabase Storage.');
    setAnnouncementModalError(null);
    setAnnouncementPopup({
      step: 'ask',
      promptTitle: 'Do you want to Announce this Sample Paper?',
      sectionName: 'Sample Paper',
      message: 'New Sample Practice Paper Added - Try Now!',
      targetTab: 'sample',
    });
    await loadAllPapers();
  };

  const handleViewPaper = async (paper: SubjectPaper) => {
    setPaperError(null);
    const res = await getPaperViewUrl(paper);
    if (!res.url) {
      setPaperError(res.error || 'Unable to open PDF.');
      return;
    }
    try {
      const parsed = new URL(res.url);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setPaperError('Invalid PDF URL.');
        return;
      }
      setViewingPaper({
        title: paper.year ? `${paper.title} (${paper.year})` : paper.title,
        url: res.url,
      });
    } catch {
      setPaperError('Invalid PDF URL.');
    }
  };

  const handleDownloadPaper = async (paper: SubjectPaper) => {
    setPaperError(null);
    const res = await downloadSubjectPaper(paper);
    if (!res.ok) {
      setPaperError(res.error || 'Unable to download PDF.');
    }
  };

  const handleDeletePaper = async (paper: SubjectPaper) => {
    setPaperError(null);
    setPaperSuccess(null);
    setDeletingPaperId(paper.id);
    const res = await deleteSubjectPaper(paper);
    setDeletingPaperId(null);
    if (!res.ok) {
      setPaperError(res.error || 'Unable to delete PDF.');
      return;
    }
    setPaperSuccess('PDF deleted from Supabase Storage.');
    await loadAllPapers();
  };

  const handleUpdateQuestion = (
    index: number,
    updater: (prev: McqQuestion) => McqQuestion
  ) => {
    setQuestions((prev) => prev.map((q, idx) => (idx === index ? updater(q) : q)));
  };

  const handleCreateTest = async (e: FormEvent) => {
    e.preventDefault();
    setMcqError(null);
    setMcqSuccess(null);

    if (!testTitle.trim()) {
      setMcqError('Please enter a test title.');
      return;
    }
    const parsedLimit = Number(timeLimitMinutes);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) {
      setMcqError('Please enter a valid time limit in minutes.');
      return;
    }
    if (questions.length === 0) {
      setMcqError('Add at least one question.');
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.question.trim()) {
        setMcqError(`Question ${i + 1} cannot be empty.`);
        return;
      }
      if (q.options.some((opt) => !opt.trim())) {
        setMcqError(`All 4 options for Question ${i + 1} are required.`);
        return;
      }
    }

    setCreatingTest(true);
    const res = await createMcqTest({
      subjectId: subject.id,
      title: testTitle,
      timeLimitMinutes: parsedLimit,
      questions: questions.map((q) => ({
        ...q,
        question: q.question.trim(),
        options: [
          q.options[0].trim(),
          q.options[1].trim(),
          q.options[2].trim(),
          q.options[3].trim(),
        ],
      })),
    });
    setCreatingTest(false);

    if (!res.ok) {
      setMcqError(res.error || 'Failed to create MCQ test.');
      return;
    }

    setTestTitle('');
    setTimeLimitMinutes('15');
    setQuestions([createEmptyQuestion()]);
    setShowCreateMcq(false);
    setMcqSuccess('MCQ Test saved successfully.');
    setAnnouncementModalError(null);
    setAnnouncementPopup({
      step: 'ask',
      promptTitle: 'Do you want to Announce this MCQ Test?',
      sectionName: 'MCQ Test',
      message: 'New Online MCQ Test Added - Try Now!',
      targetTab: 'mcq',
    });
    await loadMcqTests();
  };

  const handlePublishPopupAnnouncement = async () => {
    if (!announcementPopup) return;
    const trimmed = announcementPopup.message.trim();
    if (!trimmed) {
      setAnnouncementModalError('Please enter an announcement message.');
      return;
    }
    setAnnouncementSubmitting(true);
    setAnnouncementModalError(null);
    const res = await createApprovedAnnouncement({
      section_name: announcementPopup.sectionName,
      message: trimmed,
    });
    setAnnouncementSubmitting(false);

    if (!res.ok) {
      setAnnouncementModalError(res.error || 'Unable to publish announcement.');
      return;
    }

    if (announcementPopup.targetTab === 'mcq') {
      setMcqSuccess('MCQ Test saved and Announcement published to Students.');
    } else {
      setPaperSuccess('Paper uploaded and Announcement published to Students.');
    }
    setAnnouncementPopup(null);
  };

  const handleDeleteTest = async (test: McqTest) => {
    setMcqError(null);
    setMcqSuccess(null);
    setDeletingTestId(test.id);
    const res = await deleteMcqTest(test);
    setDeletingTestId(null);
    if (!res.ok) {
      setMcqError(res.error || 'Failed to delete MCQ test.');
      return;
    }
    setMcqSuccess('MCQ Test deleted.');
    await loadMcqTests();
  };

  const startTestAttempt = (test: McqTest) => {
    setActiveTest(test);
    setSelectedAnswers({});
    setRemainingSeconds(Math.max(1, test.timeLimitMinutes) * 60);
    setTestSubmitted(false);
    setSubmittedResult(null);
    setSubmittingTest(false);
    submitInFlightRef.current = false;
    setMcqError(null);
    onActivity?.();
  };

  const tabs: Array<{ id: DetailTab; label: string }> = [
    { id: 'pyq', label: 'Previous Year Question Paper' },
    { id: 'sample', label: 'Sample Practice Paper' },
    { id: 'mcq', label: 'Online MCQ Test' },
  ];

  const currentPapers = activeTab === 'pyq' ? pyqPapers : samplePapers;

  return (
    <section className="flex-1 min-h-0 rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] p-4 xl:p-5 flex flex-col gap-3.5 overflow-y-auto">
      {/* Header matching existing Subject Detail Page design */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white hover:opacity-80 cursor-pointer shrink-0"
            aria-label="Back"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h2 className="text-[17px] font-bold text-[#0F172A] dark:text-white truncate">
            {subject.name}
          </h2>
        </div>
      </div>

      {/* 3 Navigation Tabs side-by-side at the top */}
      <div
        role="tablist"
        aria-label={`${subject.name} resources`}
        className="grid grid-cols-1 sm:grid-cols-3 gap-2 p-1.5 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] shrink-0"
      >
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => {
                setActiveTab(tab.id);
                setPaperError(null);
                setPaperSuccess(null);
                setMcqError(null);
                setMcqSuccess(null);
              }}
              className={`px-3 py-2 rounded-lg text-[12px] xl:text-[12.5px] font-bold transition-all cursor-pointer text-center whitespace-nowrap truncate ${
                isActive
                  ? 'text-white shadow-[0_4px_12px_rgba(124,58,237,0.35)]'
                  : 'text-[#0F172A] dark:text-slate-200 hover:bg-white/70 dark:hover:bg-white/10'
              }`}
              style={
                isActive
                  ? {
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }
                  : undefined
              }
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1 & TAB 2: Previous Year Question Paper / Sample Practice Paper */}
      {activeTab !== 'mcq' ? (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {paperError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
              {paperError}
            </div>
          )}
          {paperSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
              {paperSuccess}
            </div>
          )}

          {/* Admin Upload Form */}
          {isAdmin && (
            <form
              onSubmit={activeTab === 'pyq' ? handleUploadPyq : handleUploadSample}
              className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5 shrink-0"
            >
              <div className="text-[13px] font-bold text-[#0F172A] dark:text-white">
                {activeTab === 'pyq'
                  ? 'Upload Previous Year Question Paper (PDF)'
                  : 'Upload Sample Practice Paper (PDF)'}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                {activeTab === 'pyq' && (
                  <input
                    type="text"
                    value={pyqYear}
                    onChange={(e) => setPyqYear(e.target.value)}
                    placeholder="Year (e.g. 2025)"
                    aria-label="Year"
                    className="sm:col-span-3 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                  />
                )}
                <input
                  type="text"
                  value={activeTab === 'pyq' ? pyqTitle : sampleTitle}
                  onChange={(e) =>
                    activeTab === 'pyq'
                      ? setPyqTitle(e.target.value)
                      : setSampleTitle(e.target.value)
                  }
                  placeholder="Title (e.g. Board Practice Paper 1)"
                  aria-label="Title"
                  className={`${
                    activeTab === 'pyq' ? 'sm:col-span-5' : 'sm:col-span-8'
                  } h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white`}
                />

                <label className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-medium text-[#64748B] dark:text-slate-300 flex items-center gap-2 cursor-pointer truncate">
                  <Upload className="w-3.5 h-3.5 text-[#7C3AED] shrink-0" />
                  <span className="truncate">
                    {activeTab === 'pyq'
                      ? pyqFile?.name || 'Choose PDF'
                      : sampleFile?.name || 'Choose PDF'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e: ChangeEvent<HTMLInputElement>) => {
                      const picked = e.target.files?.[0] || null;
                      if (activeTab === 'pyq') setPyqFile(picked);
                      else setSampleFile(picked);
                    }}
                    className="sr-only"
                  />
                </label>
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={uploading}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                  style={{
                    background:
                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  <Upload className="w-3.5 h-3.5" />
                  <span>{uploading ? 'Uploading...' : 'Upload PDF'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Paper List */}
          <div className="space-y-2">
            {papersLoading ? (
              <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                Loading PDFs from Supabase Storage...
              </div>
            ) : currentPapers.length === 0 ? (
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                {activeTab === 'pyq'
                  ? 'No Previous Year Question Papers uploaded yet.'
                  : 'No Sample Practice Papers uploaded yet.'}
              </div>
            ) : (
              currentPapers.map((paper) => (
                <div
                  key={paper.id}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-[#7C3AED]" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white truncate">
                        {paper.title}
                      </div>
                      {paper.year && (
                        <div className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
                          Year: {paper.year}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleViewPaper(paper)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white hover:border-[#7C3AED]/50 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>View</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDownloadPaper(paper)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer hover:brightness-105"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDeletePaper(paper)}
                        disabled={deletingPaperId === paper.id}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[12px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {deletingPaperId === paper.id ? 'Deleting...' : 'Delete'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      ) : (
        /* TAB 3: Online MCQ Test */
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {mcqError && (
            <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2 text-[12px] font-medium text-red-700 dark:text-red-300 shrink-0">
              {mcqError}
            </div>
          )}
          {mcqSuccess && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2 text-[12px] font-medium text-emerald-700 dark:text-emerald-300 shrink-0">
              {mcqSuccess}
            </div>
          )}

          {activeTest ? (
            /* Interactive Test Player & Score View */
            <div className="space-y-3">
              <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[14.5px] font-bold text-[#0F172A] dark:text-white">
                    {activeTest.title}
                  </h3>
                  <div className="text-[11.5px] text-[#64748B] dark:text-slate-300">
                    {activeTest.questions.length} Questions &bull;{' '}
                    {activeTest.timeLimitMinutes} min
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  {!testSubmitted && (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-bold text-[#7C3AED] tabular-nums">
                      <Clock className="w-3.5 h-3.5" />
                      <span>{formatTimer(remainingSeconds)}</span>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTest(null);
                      setTestSubmitted(false);
                      setSubmittedResult(null);
                      setSubmittingTest(false);
                      submitInFlightRef.current = false;
                    }}
                    className="px-3 py-1 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                  >
                    Back to Tests
                  </button>
                </div>
              </div>

              {testSubmitted && submittedResult && (() => {
                const score = submittedResult;
                return (
                  <div className="rounded-xl bg-purple-50 dark:bg-[#7C3AED]/20 border border-[#7C3AED]/40 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="text-[12px] font-semibold text-[#7C3AED] dark:text-[#C4B5FD]">
                        Test Completed
                      </div>
                      <div className="text-[20px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                        Your Score: {score.correct} / {score.total} ({score.percent}%)
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => startTestAttempt(activeTest)}
                      className="px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      Retake Test
                    </button>
                  </div>
                );
              })()}

              <div className="space-y-3">
                {activeTest.questions.map((q, qIdx) => {
                  const chosen = selectedAnswers[q.id];
                  const qResult = submittedResult?.questionResults[q.id];
                  return (
                    <div
                      key={q.id}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-2.5"
                    >
                      <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white">
                        Q{qIdx + 1}. {q.question}
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {q.options.map((opt, optIdx) => {
                          const isChosen = chosen === optIdx;
                          const isCorrectOption = qResult
                            ? qResult.correctIndex === optIdx
                            : false;
                          let optionClass =
                            'bg-white dark:bg-[#10173D] border-[#E2E8F0] dark:border-[#2A356B] text-[#0F172A] dark:text-white';
                          if (testSubmitted) {
                            if (isCorrectOption) {
                              optionClass =
                                'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-500 text-emerald-800 dark:text-emerald-200';
                            } else if (isChosen && !isCorrectOption) {
                              optionClass =
                                'bg-red-50 dark:bg-red-950/50 border-red-400 text-red-700 dark:text-red-200';
                            }
                          } else if (isChosen) {
                            optionClass =
                              'bg-purple-50 dark:bg-[#7C3AED]/25 border-[#7C3AED] text-[#0F172A] dark:text-white';
                          }

                          return (
                            <button
                              key={optIdx}
                              type="button"
                              disabled={testSubmitted || submittingTest}
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left text-[12.5px] font-medium transition-colors ${optionClass} ${
                                testSubmitted || submittingTest
                                  ? 'cursor-default'
                                  : 'cursor-pointer'
                              }`}
                            >
                              <span>
                                <strong className="mr-1.5">
                                  {String.fromCharCode(65 + optIdx)}.
                                </strong>
                                {opt}
                              </span>
                              {testSubmitted && isCorrectOption && (
                                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                              )}
                              {testSubmitted && isChosen && !isCorrectOption && (
                                <XCircle className="w-4 h-4 text-red-500 shrink-0" />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {!testSubmitted && (
                <div className="flex justify-end pt-1">
                  <button
                    type="button"
                    disabled={submittingTest}
                    onClick={() => void handleSubmitTest()}
                    className="px-5 py-2 rounded-full text-[13px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {submittingTest ? 'Submitting...' : 'Submit Test'}
                  </button>
                </div>
              )}
            </div>
          ) : (
            <>
              {isAdmin && (
                <div className="flex justify-end shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowCreateMcq((prev) => !prev)}
                    className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{showCreateMcq ? 'Close Builder' : 'Create MCQ Test'}</span>
                  </button>
                </div>
              )}

              {isAdmin && showCreateMcq && (
                <form
                  onSubmit={handleCreateTest}
                  className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3.5 space-y-3"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                    <input
                      type="text"
                      value={testTitle}
                      onChange={(e) => setTestTitle(e.target.value)}
                      placeholder="MCQ Test Title"
                      aria-label="MCQ Test Title"
                      className="sm:col-span-8 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                    />
                    <input
                      type="number"
                      min={1}
                      value={timeLimitMinutes}
                      onChange={(e) => setTimeLimitMinutes(e.target.value)}
                      placeholder="Time Limit (mins)"
                      aria-label="Time Limit in Minutes"
                      className="sm:col-span-4 h-9 px-3 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12.5px] text-[#0F172A] dark:text-white"
                    />
                  </div>

                  <div className="space-y-3">
                    {questions.map((q, qIdx) => (
                      <div
                        key={q.id}
                        className="rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[12px] font-bold text-[#7C3AED]">
                            Question {qIdx + 1}
                          </span>
                          {questions.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setQuestions((prev) =>
                                  prev.filter((_, idx) => idx !== qIdx)
                                )
                              }
                              className="text-[11.5px] font-semibold text-[#EF4444] cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>

                        <input
                          type="text"
                          value={q.question}
                          onChange={(e) =>
                            handleUpdateQuestion(qIdx, (prev) => ({
                              ...prev,
                              question: e.target.value,
                            }))
                          }
                          placeholder="Enter question"
                          className="w-full h-9 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12.5px] text-[#0F172A] dark:text-white"
                        />

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {[0, 1, 2, 3].map((optIdx) => (
                            <input
                              key={optIdx}
                              type="text"
                              value={q.options[optIdx]}
                              onChange={(e) =>
                                handleUpdateQuestion(qIdx, (prev) => {
                                  const nextOpts = [...prev.options] as [
                                    string,
                                    string,
                                    string,
                                    string,
                                  ];
                                  nextOpts[optIdx] = e.target.value;
                                  return { ...prev, options: nextOpts };
                                })
                              }
                              placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                              className="h-8 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] text-[#0F172A] dark:text-white"
                            />
                          ))}
                        </div>

                        <div className="flex items-center gap-2 pt-0.5">
                          <span className="text-[11.5px] font-semibold text-[#64748B] dark:text-slate-300">
                            Correct Answer:
                          </span>
                          <select
                            value={q.correctIndex ?? 0}
                            onChange={(e) =>
                              handleUpdateQuestion(qIdx, (prev) => ({
                                ...prev,
                                correctIndex: Number(e.target.value) as 0 | 1 | 2 | 3,
                              }))
                            }
                            className="h-8 px-2.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[12px] font-semibold text-[#0F172A] dark:text-white"
                          >
                            <option value={0}>Option A</option>
                            <option value={1}>Option B</option>
                            <option value={2}>Option C</option>
                            <option value={3}>Option D</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setQuestions((prev) => [...prev, createEmptyQuestion()])
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] text-[12px] font-semibold text-[#0F172A] dark:text-white cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#7C3AED]" />
                      <span>Add Question</span>
                    </button>
                    <button
                      type="submit"
                      disabled={creatingTest}
                      className="px-4 py-1.5 rounded-full text-[12.5px] font-bold text-white cursor-pointer disabled:opacity-60"
                      style={{
                        background:
                          'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                      }}
                    >
                      {creatingTest ? 'Saving...' : 'Save MCQ Test'}
                    </button>
                  </div>
                </form>
              )}

              {/* List of all MCQ Tests */}
              <div className="space-y-2">
                {mcqLoading ? (
                  <div className="py-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                    Loading MCQ tests...
                  </div>
                ) : mcqTests.length === 0 ? (
                  <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] py-8 px-4 text-center text-[13px] text-[#64748B] dark:text-slate-300">
                    No Online MCQ Tests available yet
                  </div>
                ) : (
                  mcqTests.map((test) => (
                    <div
                      key={test.id}
                      className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-white dark:bg-[#10173D] border border-[#E2E8F0] dark:border-[#2A356B] flex items-center justify-center shrink-0">
                          <ClipboardList className="w-4 h-4 text-[#7C3AED]" />
                        </div>
                        <div className="min-w-0">
                          <div className="text-[13.5px] font-bold text-[#0F172A] dark:text-white truncate">
                            {test.title}
                          </div>
                          <div className="text-[11.5px] font-medium text-[#64748B] dark:text-slate-300">
                            {test.questions.length} Questions &bull;{' '}
                            {test.timeLimitMinutes} min
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => startTestAttempt(test)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-[12px] font-semibold text-white cursor-pointer hover:brightness-105"
                          style={{
                            background:
                              'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                          }}
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Attempt Test</span>
                        </button>
                        {isAdmin && (
                          <button
                            type="button"
                            onClick={() => handleDeleteTest(test)}
                            disabled={deletingTestId === test.id}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 text-[12px] font-semibold text-[#EF4444] hover:bg-red-100 dark:hover:bg-red-900/50 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {deletingTestId === test.id ? 'Deleting...' : 'Delete'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* PDF Viewer Modal */}
      {viewingPaper && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={viewingPaper.title}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-4xl h-[85vh] rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[#E2E8F0] dark:border-[#232D61]">
              <div className="text-[14px] font-bold text-[#0F172A] dark:text-white truncate pr-3">
                {viewingPaper.title}
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <a
                  href={viewingPaper.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[12px] font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                >
                  Open in New Tab
                </a>
                <button
                  type="button"
                  onClick={() => setViewingPaper(null)}
                  aria-label="Close PDF viewer"
                  className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              title={viewingPaper.title}
              src={viewingPaper.url}
              className="w-full flex-1 bg-white"
            />
          </div>
        </div>
      )}

      {/* Admin Announcement Confirmation & Publish Popup */}
      {announcementPopup && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Announcement Confirmation"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#232D61] shadow-2xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] flex items-center justify-center shrink-0">
                  <Megaphone className="w-4 h-4 text-[#F97316]" />
                </div>
                <h3 className="text-[15.5px] font-bold text-[#0F172A] dark:text-white leading-snug">
                  {announcementPopup.promptTitle}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!announcementSubmitting) setAnnouncementPopup(null);
                }}
                aria-label="Close announcement popup"
                className="p-1.5 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] text-[#0F172A] dark:text-white cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {announcementPopup.step === 'ask' ? (
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAnnouncementPopup(null)}
                  className="px-4 py-2 rounded-full text-[12.5px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white cursor-pointer"
                >
                  NO, SKIP
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setAnnouncementPopup((prev) =>
                      prev ? { ...prev, step: 'edit' } : null
                    )
                  }
                  className="px-4 py-2 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105"
                  style={{
                    background:
                      'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                  }}
                >
                  YES, ANNOUNCE
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {announcementModalError && (
                  <div className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3 py-2 text-[12px] font-medium text-red-700 dark:text-red-300">
                    {announcementModalError}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-[12px] font-semibold text-[#64748B] dark:text-slate-300">
                    Announcement Line (Editable)
                  </label>
                  <input
                    type="text"
                    value={announcementPopup.message}
                    onChange={(e) =>
                      setAnnouncementPopup((prev) =>
                        prev ? { ...prev, message: e.target.value } : null
                      )
                    }
                    placeholder="Enter announcement text for students..."
                    className="w-full h-10 px-3 rounded-lg bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[13px] text-[#0F172A] dark:text-white"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={announcementSubmitting}
                    onClick={() => setAnnouncementPopup(null)}
                    className="px-4 py-2 rounded-full text-[12.5px] font-bold bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] text-[#0F172A] dark:text-white cursor-pointer disabled:opacity-60"
                  >
                    CANCEL
                  </button>
                  <button
                    type="button"
                    disabled={announcementSubmitting}
                    onClick={handlePublishPopupAnnouncement}
                    className="px-4 py-2 rounded-full text-[12.5px] font-bold text-white cursor-pointer hover:brightness-105 disabled:opacity-60"
                    style={{
                      background:
                        'linear-gradient(90deg, #7C3AED 0%, #9333EA 100%)',
                    }}
                  >
                    {announcementSubmitting
                      ? 'PUBLISHING...'
                      : 'APPROVE & PUBLISH'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
