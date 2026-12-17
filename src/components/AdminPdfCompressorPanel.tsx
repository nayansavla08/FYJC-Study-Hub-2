import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { type SubjectItem } from '../constants/studyData';
import { formatFileSize } from '../lib/pdfCompressor';
import {
  broadcastOldPdfCompressionRefresh,
  compressSingleOldPdf,
  scanAllSubjectOldPdfs,
  type OldPdfEntry,
  type SinglePdfCompressOutcome,
} from '../lib/oldPdfManager';
import { EditableButtonControl } from './EditableButtonLabel';

interface AdminPdfCompressorPanelProps {
  subjects: SubjectItem[];
  isAdmin: boolean;
}

type RowStatus =
  | { state: 'idle' }
  | { state: 'compressing' }
  | {
      state: 'compressed';
      beforeBytes: number;
      afterBytes: number;
      savedBytes: number;
      savedPercent: number;
    }
  | { state: 'already_optimized'; beforeBytes: number }
  | { state: 'failed'; error: string };

export default function AdminPdfCompressorPanel({
  subjects,
  isAdmin,
}: AdminPdfCompressorPanelProps) {
  const [entries, setEntries] = useState<OldPdfEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [searchTerm, setSearchTerm] = useState<string>('');

  const [rowStatusMap, setRowStatusMap] = useState<Record<string, RowStatus>>({});
  const [permissionModalOpen, setPermissionModalOpen] = useState(false);

  const [isCompressingAll, setIsCompressingAll] = useState(false);
  const [batchDoneCount, setBatchDoneCount] = useState(0);
  const [batchTotalCount, setBatchTotalCount] = useState(0);
  const [currentFileName, setCurrentFileName] = useState<string>('');
  const [batchSummary, setBatchSummary] = useState<{
    completedAt: string;
    totalProcessed: number;
    compressedCount: number;
    alreadyOptimizedCount: number;
    failedList: SinglePdfCompressOutcome[];
    totalBeforeBytes: number;
    totalAfterBytes: number;
    totalSavedBytes: number;
  } | null>(null);

  const cancelRequestedRef = useRef(false);

  const loadEntries = useCallback(async () => {
    if (!isAdmin) return;
    setLoading(true);
    setLoadError(null);
    const res = await scanAllSubjectOldPdfs(subjects);
    if (!res.ok) {
      setLoadError(res.error || 'Unable to scan existing PDFs.');
      setEntries([]);
    } else {
      setEntries(res.entries);
    }
    setLoading(false);
  }, [isAdmin, subjects]);

  useEffect(() => {
    if (isAdmin) {
      void loadEntries();
    }
  }, [isAdmin, loadEntries]);

  // Strict Admin-only guard
  if (!isAdmin) {
    return null;
  }

  const totalKnownBytes = useMemo(
    () => entries.reduce((sum, item) => sum + (item.sizeBytes ?? 0), 0),
    [entries]
  );

  const filteredEntries = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return entries.filter((item) => {
      if (subjectFilter !== 'all' && item.subjectId !== subjectFilter) {
        return false;
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.fileName.toLowerCase().includes(q) ||
        item.subjectName.toLowerCase().includes(q) ||
        item.sectionLabel.toLowerCase().includes(q)
      );
    });
  }, [entries, subjectFilter, searchTerm]);

  const subjectOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of entries) {
      if (!map.has(item.subjectId)) {
        map.set(item.subjectId, item.subjectName);
      }
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [entries]);

  const handleStartBatchCompression = async () => {
    if (!isAdmin || isCompressingAll || entries.length === 0) return;
    setPermissionModalOpen(false);
    cancelRequestedRef.current = false;

    const targetEntries = [...entries];
    setIsCompressingAll(true);
    setBatchDoneCount(0);
    setBatchTotalCount(targetEntries.length);
    setBatchSummary(null);

    const initialStatuses: Record<string, RowStatus> = {};
    for (const item of targetEntries) {
      initialStatuses[item.id] = { state: 'idle' };
    }
    setRowStatusMap(initialStatuses);

    let compressedCount = 0;
    let alreadyOptimizedCount = 0;
    const failedList: SinglePdfCompressOutcome[] = [];
    let totalBeforeBytes = 0;
    let totalAfterBytes = 0;
    let totalSavedBytes = 0;
    let processed = 0;

    for (const entry of targetEntries) {
      if (cancelRequestedRef.current) break;

      setCurrentFileName(`${entry.subjectName} — ${entry.title}`);
      setRowStatusMap((prev) => ({
        ...prev,
        [entry.id]: { state: 'compressing' },
      }));

      const outcome = await compressSingleOldPdf(entry);
      processed += 1;
      setBatchDoneCount(processed);

      totalBeforeBytes += outcome.beforeBytes;
      totalAfterBytes += outcome.afterBytes;

      if (outcome.status === 'compressed') {
        compressedCount += 1;
        totalSavedBytes += outcome.savedBytes;
        setRowStatusMap((prev) => ({
          ...prev,
          [entry.id]: {
            state: 'compressed',
            beforeBytes: outcome.beforeBytes,
            afterBytes: outcome.afterBytes,
            savedBytes: outcome.savedBytes,
            savedPercent: outcome.savedPercent,
          },
        }));
        // Update displayed size immediately
        setEntries((prev) =>
          prev.map((item) =>
            item.id === entry.id ? { ...item, sizeBytes: outcome.afterBytes } : item
          )
        );
      } else if (outcome.status === 'already_optimized') {
        alreadyOptimizedCount += 1;
        setRowStatusMap((prev) => ({
          ...prev,
          [entry.id]: {
            state: 'already_optimized',
            beforeBytes: outcome.beforeBytes,
          },
        }));
        if (entry.sizeBytes === null && outcome.beforeBytes > 0) {
          setEntries((prev) =>
            prev.map((item) =>
              item.id === entry.id ? { ...item, sizeBytes: outcome.beforeBytes } : item
            )
          );
        }
      } else {
        failedList.push(outcome);
        setRowStatusMap((prev) => ({
          ...prev,
          [entry.id]: {
            state: 'failed',
            error: outcome.error || 'Compression failed.',
          },
        }));
      }
    }

    setCurrentFileName('');
    setIsCompressingAll(false);
    setBatchSummary({
      completedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      totalProcessed: processed,
      compressedCount,
      alreadyOptimizedCount,
      failedList,
      totalBeforeBytes,
      totalAfterBytes,
      totalSavedBytes,
    });

    broadcastOldPdfCompressionRefresh();
  };

  const progressPct =
    batchTotalCount > 0 ? Math.min(100, Math.round((batchDoneCount / batchTotalCount) * 100)) : 0;

  return (
    <div className="space-y-4">
      {/* Top Admin Header + Action Strip */}
      <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#7C3AED]" />
            <h3 className="text-[14px] font-bold text-[#0F172A] dark:text-white">
              Old Subject PDFs &amp; Storage Compression
            </h3>
          </div>
          <p className="text-[12px] text-[#64748B] dark:text-slate-300">
            Lists all uploaded Subject PDFs with current file size. Compression keeps text sharp,
            updates the same Storage file path so student links never break, and skips failed files safely.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <EditableButtonControl
            buttonId="admin_pdf_compress__refresh"
            section="PDF Compressor"
            defaultLabel="Refresh List"
          >
            {(label) => (
              <button
                type="button"
                onClick={() => void loadEntries()}
                disabled={loading || isCompressingAll}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-bold bg-white dark:bg-[#11183C] border border-[#CBD5E1] dark:border-[#2C3A78] text-[#0F172A] dark:text-white hover:bg-slate-50 dark:hover:bg-[#1B2559] disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>{label}</span>
              </button>
            )}
          </EditableButtonControl>

          {isCompressingAll ? (
            <EditableButtonControl
              buttonId="admin_pdf_compress__stop"
              section="PDF Compressor"
              defaultLabel="Stop After Current"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => {
                    cancelRequestedRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[12px] font-bold bg-rose-600 hover:bg-rose-700 text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          ) : (
            <EditableButtonControl
              buttonId="admin_pdf_compress__compress_all"
              section="PDF Compressor"
              defaultLabel="Compress All Old PDFs"
            >
              {(label) => (
                <button
                  type="button"
                  onClick={() => setPermissionModalOpen(true)}
                  disabled={loading || entries.length === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12px] font-bold bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-sm disabled:opacity-50 cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{label}</span>
                </button>
              )}
            </EditableButtonControl>
          )}
        </div>
      </div>

      {/* Summary Stats Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
            Total Subject PDFs
          </div>
          <div className="mt-1 text-[18px] font-extrabold text-[#0F172A] dark:text-white">
            {loading ? '...' : entries.length}
          </div>
        </div>

        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
            Current Total Size
          </div>
          <div className="mt-1 text-[18px] font-extrabold text-[#0F172A] dark:text-white">
            {loading ? '...' : formatFileSize(totalKnownBytes)}
          </div>
        </div>

        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] px-4 py-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B] dark:text-slate-400">
            Last Batch Saved
          </div>
          <div className="mt-1 text-[18px] font-extrabold text-emerald-600 dark:text-emerald-400">
            {batchSummary ? formatFileSize(batchSummary.totalSavedBytes) : '—'}
          </div>
        </div>
      </div>

      {/* Live Progress Bar while Compressing All */}
      {isCompressingAll && (
        <div className="rounded-xl bg-[#7C3AED]/10 dark:bg-[#7C3AED]/20 border border-[#7C3AED]/30 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[13px] font-bold text-[#0F172A] dark:text-white">
              <Loader2 className="w-4 h-4 text-[#7C3AED] animate-spin" />
              <span>
                Compressing Old PDFs: {batchDoneCount}/{batchTotalCount} Done ({progressPct}%)
              </span>
            </div>
            {currentFileName && (
              <span className="text-[12px] font-medium text-[#475569] dark:text-slate-300 truncate max-w-full sm:max-w-[340px]">
                Processing: {currentFileName}
              </span>
            )}
          </div>
          <div className="w-full h-2.5 rounded-full bg-white/80 dark:bg-[#0D1333] overflow-hidden border border-[#7C3AED]/20">
            <div
              className="h-full bg-[#7C3AED] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Batch Result + Failed List */}
      {batchSummary && (
        <div className="space-y-3">
          <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/70 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 mt-0.5 shrink-0" />
              <div className="space-y-0.5">
                <div className="text-[13px] font-bold text-emerald-900 dark:text-emerald-200">
                  Compression Run Finished ({batchSummary.completedAt}) — {batchSummary.totalProcessed}{' '}
                  checked
                </div>
                <div className="text-[12px] text-emerald-800 dark:text-emerald-300">
                  {batchSummary.compressedCount} Compressed |{' '}
                  {batchSummary.alreadyOptimizedCount} Already Optimized |{' '}
                  {batchSummary.failedList.length} Failed
                  {batchSummary.totalSavedBytes > 0 && batchSummary.totalBeforeBytes > 0
                    ? ` | Before: ${formatFileSize(batchSummary.totalBeforeBytes)} -> After: ${formatFileSize(batchSummary.totalAfterBytes)} (Saved ${formatFileSize(batchSummary.totalSavedBytes)} / ${Math.max(1, Math.round((batchSummary.totalSavedBytes / batchSummary.totalBeforeBytes) * 100))}%)`
                    : ''}
                </div>
              </div>
            </div>
          </div>

          {batchSummary.failedList.length > 0 && (
            <div className="rounded-xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 p-4 space-y-2">
              <div className="flex items-center gap-2 text-[13px] font-bold text-rose-800 dark:text-rose-200">
                <XCircle className="w-4 h-4 shrink-0" />
                <span>
                  Failed List ({batchSummary.failedList.length} PDF
                  {batchSummary.failedList.length === 1 ? '' : 's'} — originals kept untouched)
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                {batchSummary.failedList.map((fail) => (
                  <div
                    key={fail.entry.id}
                    className="rounded-lg bg-white/80 dark:bg-[#11183C] border border-rose-200 dark:border-rose-900/60 px-3 py-2 text-[12px] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1"
                  >
                    <div className="font-semibold text-[#0F172A] dark:text-white truncate">
                      {fail.entry.subjectName} · {fail.entry.sectionLabel} · {fail.entry.title}
                    </div>
                    <div className="text-rose-700 dark:text-rose-300 font-medium">
                      {fail.error || 'Skipped safely'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {loadError && (
        <div className="rounded-xl px-4 py-3 text-[12px] font-semibold bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300">
          {loadError}
        </div>
      )}

      {/* Search & Subject Filter */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
        <input
          type="text"
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          placeholder="Search PDFs by title, file name, subject, or section..."
          className="flex-1 rounded-xl border border-[#CBD5E1] dark:border-[#2C3A78] bg-white dark:bg-[#0D1333] px-3 py-2 text-[13px] text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
        />
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="sm:w-56 rounded-xl border border-[#CBD5E1] dark:border-[#2C3A78] bg-white dark:bg-[#0D1333] px-3 py-2 text-[13px] font-medium text-[#0F172A] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#7C3AED]"
        >
          <option value="all">All Subjects ({entries.length})</option>
          {subjectOptions.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.name}
            </option>
          ))}
        </select>
      </div>

      {/* Existing PDFs List with Sizes */}
      {loading ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-8 flex items-center justify-center gap-2 text-[13px] text-[#64748B] dark:text-slate-300">
          <Loader2 className="w-4 h-4 animate-spin text-[#7C3AED]" />
          <span>Scanning all Subject PDFs and file sizes...</span>
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-8 text-center text-[13px] text-[#64748B] dark:text-slate-300">
          {entries.length === 0
            ? 'No Subject PDFs found in Storage yet.'
            : 'No PDFs match your current search or subject filter.'}
        </div>
      ) : (
        <div className="rounded-xl border border-[#E2E8F0] dark:border-[#253066] overflow-hidden bg-white dark:bg-[#0F1638]">
          <div className="max-h-[460px] overflow-y-auto divide-y divide-[#E2E8F0] dark:divide-[#232D61]">
            {filteredEntries.map((item) => {
              const status = rowStatusMap[item.id] ?? { state: 'idle' };
              return (
                <div
                  key={item.id}
                  className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 hover:bg-[#F8FAFC] dark:hover:bg-[#161F4D]/60 transition-colors"
                >
                  <div className="flex items-start gap-2.5 min-w-0">
                    <FileText className="w-4 h-4 text-[#7C3AED] shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-bold text-[#0F172A] dark:text-white truncate">
                        {item.title}
                      </div>
                      <div className="text-[11px] text-[#64748B] dark:text-slate-400 flex flex-wrap items-center gap-1.5 mt-0.5">
                        <span className="font-semibold text-[#475569] dark:text-slate-300">
                          {item.subjectName}
                        </span>
                        <span>•</span>
                        <span>{item.sectionLabel}</span>
                        <span>•</span>
                        <span className="truncate max-w-[220px]" title={item.filePath}>
                          {item.fileName}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-6 sm:pl-0">
                    <span className="text-[12px] font-extrabold text-[#0F172A] dark:text-white tabular-nums">
                      {item.sizeBytes !== null ? formatFileSize(item.sizeBytes) : 'Size N/A'}
                    </span>

                    {status.state === 'idle' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-[#1D275C] text-[#475569] dark:text-slate-300">
                        Ready
                      </span>
                    )}

                    {status.state === 'compressing' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#7C3AED]/15 text-[#7C3AED] dark:text-violet-300">
                        <Loader2 className="w-3 h-3 animate-spin" />
                        Compressing
                      </span>
                    )}

                    {status.state === 'compressed' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                        {formatFileSize(status.beforeBytes)} -&gt;{' '}
                        {formatFileSize(status.afterBytes)} (-{status.savedPercent}%)
                      </span>
                    )}

                    {status.state === 'already_optimized' && (
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300">
                        Already Optimized
                      </span>
                    )}

                    {status.state === 'failed' && (
                      <span
                        title={status.error}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300"
                      >
                        Failed (Original Kept)
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Admin Permission Confirmation Modal */}
      {permissionModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="compress-all-modal-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#11183C] border border-[#E2E8F0] dark:border-[#253066] shadow-2xl p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#7C3AED]/15 text-[#7C3AED] flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h4
                  id="compress-all-modal-title"
                  className="text-[16px] font-bold text-[#0F172A] dark:text-white"
                >
                  Compress All {entries.length} Old PDFs?
                </h4>
                <p className="text-[12.5px] text-[#475569] dark:text-slate-300 leading-relaxed">
                  Total listed size:{' '}
                  <strong className="text-[#0F172A] dark:text-white">
                    {formatFileSize(totalKnownBytes)}
                  </strong>
                  . Do you want to start compressing every existing Subject PDF one by one now?
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#F5F7FA] dark:bg-[#161F4D] border border-[#E2E8F0] dark:border-[#253066] p-3 text-[12px] text-[#475569] dark:text-slate-300 space-y-1">
              <div>• Text &amp; vector quality stays 100% sharp (only embedded images optimize).</div>
              <div>• Files overwrite the exact same Storage path so student links never break.</div>
              <div>• Originals are never deleted if compression fails or cannot shrink further.</div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
              <EditableButtonControl
                buttonId="admin_pdf_compress__modal_cancel"
                section="PDF Compressor"
                defaultLabel="Cancel"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => setPermissionModalOpen(false)}
                    className="px-4 py-2 rounded-xl text-[12.5px] font-bold border border-[#CBD5E1] dark:border-[#2C3A78] text-[#475569] dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1B2559] cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
              <EditableButtonControl
                buttonId="admin_pdf_compress__modal_confirm"
                section="PDF Compressor"
                defaultLabel="Yes, Compress All"
              >
                {(label) => (
                  <button
                    type="button"
                    onClick={() => void handleStartBatchCompression()}
                    className="px-4 py-2 rounded-xl text-[12.5px] font-bold bg-[#7C3AED] hover:bg-[#6D28D9] text-white shadow-sm cursor-pointer"
                  >
                    {label}
                  </button>
                )}
              </EditableButtonControl>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
