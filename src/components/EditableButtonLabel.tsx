import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pencil, RotateCcw, Save, X } from 'lucide-react';
import {
  MAX_BUTTON_LABEL_LENGTH,
  fetchButtonLabels,
  getInstantButtonLabels,
  resetButtonLabel,
  resolveButtonLabelText,
  sanitizeButtonLabelInput,
  saveButtonLabel,
  subscribeButtonLabels,
  type ButtonLabelsMap,
} from '../lib/buttonLabels';

export interface EditButtonTarget {
  buttonId: string;
  section: string;
  pdfId?: string | null;
  defaultLabel: string;
  currentLabel: string;
}

interface ButtonLabelsContextValue {
  labels: ButtonLabelsMap;
  isAdmin: boolean;
  getLabel: (buttonId: string, defaultLabel: string) => string;
  openEditor: (target: EditButtonTarget) => void;
}

const fallbackContextValue: ButtonLabelsContextValue = {
  labels: {},
  isAdmin: false,
  getLabel: (buttonId: string, defaultLabel: string) =>
    resolveButtonLabelText(getInstantButtonLabels(), buttonId, defaultLabel),
  openEditor: () => {},
};

const ButtonLabelsContext = createContext<ButtonLabelsContextValue>(fallbackContextValue);

export function useButtonLabels(): ButtonLabelsContextValue {
  return useContext(ButtonLabelsContext);
}

export function useResolvedButtonLabel(buttonId: string, defaultLabel: string): string {
  const { getLabel } = useButtonLabels();
  return getLabel(buttonId, defaultLabel);
}

interface EditButtonLabelModalProps {
  target: EditButtonTarget | null;
  isCustomized: boolean;
  onClose: () => void;
  onSaved: (nextLabels: ButtonLabelsMap) => void;
}

function EditButtonLabelModal({
  target,
  isCustomized,
  onClose,
  onSaved,
}: EditButtonLabelModalProps) {
  const [newName, setNewName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!target) return;
    setNewName(target.currentLabel);
    setError(null);
    setSaving(false);
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
      inputRef.current?.select();
    }, 30);
    return () => window.clearTimeout(timer);
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [target, saving, onClose]);

  if (!target) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleaned = sanitizeButtonLabelInput(newName);
    if (!cleaned) {
      setError('Please enter a new button name.');
      return;
    }

    setSaving(true);
    setError(null);
    const res = await saveButtonLabel({
      buttonId: target.buttonId,
      section: target.section,
      pdfId: target.pdfId ?? null,
      buttonName: cleaned,
    });
    setSaving(false);
    onSaved(res.labels);

    if (!res.ok) {
      setError(res.error || 'Unable to save button name.');
      return;
    }
    onClose();
  };

  const handleReset = async () => {
    if (saving) return;
    setSaving(true);
    setError(null);
    const res = await resetButtonLabel(target.buttonId);
    setSaving(false);
    onSaved(res.labels);

    if (!res.ok) {
      setError(res.error || 'Unable to reset button name.');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-button-label-title"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden text-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-900 text-white border-b border-slate-800">
          <div className="flex items-center gap-2 min-w-0">
            <Pencil className="w-4 h-4 text-amber-300 shrink-0" />
            <h3 id="edit-button-label-title" className="text-sm font-bold truncate">
              Edit Button Name
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close edit button popup"
            className="p-1 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSave} className="p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-indigo-50 text-indigo-700 border border-indigo-200">
              Section: {target.section || 'General'}
            </span>
            {target.pdfId && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                Linked Item
              </span>
            )}
          </div>

          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-slate-500 mb-1.5">
              Current Button Name
            </p>
            <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-700 break-words">
              {target.currentLabel}
            </div>
          </div>

          <div>
            <label
              htmlFor="new-button-label-input"
              className="block text-xs font-bold uppercase tracking-wide text-slate-700 mb-1.5"
            >
              New Button Name
            </label>
            <input
              ref={inputRef}
              id="new-button-label-input"
              type="text"
              value={newName}
              maxLength={MAX_BUTTON_LABEL_LENGTH}
              onChange={(e) => {
                setNewName(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. View Instructions, Download Guidelines..."
              disabled={saving}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 disabled:opacity-60"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
              <span>Updates instantly for all students</span>
              <span>
                {newName.trim().length}/{MAX_BUTTON_LABEL_LENGTH}
              </span>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
              {error}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <div>
              {isCustomized && (
                <button
                  type="button"
                  onClick={() => void handleReset()}
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset Default</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                disabled={saving}
                className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving...' : 'Save'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

interface ButtonLabelsProviderProps {
  isAdmin: boolean;
  children: React.ReactNode;
}

export function ButtonLabelsProvider({ isAdmin, children }: ButtonLabelsProviderProps) {
  const [labels, setLabels] = useState<ButtonLabelsMap>(() => getInstantButtonLabels());
  const [editingTarget, setEditingTarget] = useState<EditButtonTarget | null>(null);

  const syncFromSupabase = useCallback(async () => {
    const res = await fetchButtonLabels();
    setLabels(res.labels);
  }, []);

  useEffect(() => {
    void syncFromSupabase();
    const unsubscribe = subscribeButtonLabels(() => {
      // Immediately pick up local cache first, then reconcile with Supabase
      setLabels(getInstantButtonLabels());
      void syncFromSupabase();
    });
    return unsubscribe;
  }, [syncFromSupabase]);

  const getLabel = useCallback(
    (buttonId: string, defaultLabel: string) =>
      resolveButtonLabelText(labels, buttonId, defaultLabel),
    [labels]
  );

  const openEditor = useCallback(
    (target: EditButtonTarget) => {
      if (!isAdmin) return;
      const currentLabel = resolveButtonLabelText(labels, target.buttonId, target.currentLabel);
      setEditingTarget({
        ...target,
        currentLabel,
      });
    },
    [isAdmin, labels]
  );

  const value = useMemo<ButtonLabelsContextValue>(
    () => ({
      labels,
      isAdmin,
      getLabel,
      openEditor,
    }),
    [labels, isAdmin, getLabel, openEditor]
  );

  return (
    <ButtonLabelsContext.Provider value={value}>
      {children}
      {isAdmin && editingTarget && (
        <EditButtonLabelModal
          target={editingTarget}
          isCustomized={Boolean(labels[editingTarget.buttonId])}
          onClose={() => setEditingTarget(null)}
          onSaved={(nextLabels) => setLabels(nextLabels)}
        />
      )}
    </ButtonLabelsContext.Provider>
  );
}

interface AdminButtonEditTriggerProps {
  buttonId: string;
  section: string;
  pdfId?: string | null;
  defaultLabel: string;
  currentLabel?: string;
  className?: string;
  title?: string;
}

export function AdminButtonEditTrigger({
  buttonId,
  section,
  pdfId,
  defaultLabel,
  currentLabel,
  className,
  title,
}: AdminButtonEditTriggerProps) {
  const { isAdmin, getLabel, openEditor } = useButtonLabels();
  if (!isAdmin) return null;

  const resolvedLabel = getLabel(buttonId, currentLabel ?? defaultLabel);

  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        openEditor({
          buttonId,
          section,
          pdfId: pdfId ?? null,
          defaultLabel,
          currentLabel: resolvedLabel,
        });
      }}
      title={title || `Edit button name (${resolvedLabel})`}
      aria-label={`Edit button name for ${resolvedLabel}`}
      className={
        className ||
        'inline-flex items-center justify-center shrink-0 w-6 h-6 rounded-md border border-slate-300/90 bg-white text-slate-600 hover:text-indigo-700 hover:border-indigo-400 hover:bg-indigo-50 shadow-xs transition cursor-pointer'
      }
    >
      <Pencil className="w-3 h-3" />
    </button>
  );
}

interface EditableButtonControlProps {
  buttonId: string;
  section: string;
  pdfId?: string | null;
  defaultLabel: string;
  wrapperClassName?: string;
  pencilClassName?: string;
  children: (label: string) => React.ReactNode;
}

export function EditableButtonControl({
  buttonId,
  section,
  pdfId,
  defaultLabel,
  wrapperClassName,
  pencilClassName,
  children,
}: EditableButtonControlProps) {
  const { isAdmin, getLabel } = useButtonLabels();
  const label = getLabel(buttonId, defaultLabel);

  if (!isAdmin) {
    return <>{children(label)}</>;
  }

  return (
    <span className={wrapperClassName || 'inline-flex items-center gap-1'}>
      {children(label)}
      <AdminButtonEditTrigger
        buttonId={buttonId}
        section={section}
        pdfId={pdfId}
        defaultLabel={defaultLabel}
        currentLabel={label}
        className={pencilClassName}
      />
    </span>
  );
}
