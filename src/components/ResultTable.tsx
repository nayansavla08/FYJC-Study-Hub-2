import { Lock } from 'lucide-react';
import {
  ColumnTotalsComputation,
  EditableExamColumnKey,
  ExamColumnKey,
  SubjectRowComputation,
  TableMarksState,
  TableSubjectId,
} from '../types/result';
import {
  DEFAULT_INTERNAL_MARKS,
  EXAM_COLUMNS,
  formatNum,
  formatPct1Decimal,
} from '../utils/calculator';

interface ResultTableProps {
  rows: SubjectRowComputation[];
  totals: ColumnTotalsComputation;
  marks: TableMarksState;
  unlockAll?: boolean;
  onChangeCell: (
    subjectId: TableSubjectId,
    examKey: ExamColumnKey,
    value: string
  ) => void;
}

export function ResultTable({
  rows,
  totals,
  marks,
  unlockAll = false,
  onChangeCell,
}: ResultTableProps) {
  return (
    <div className="bg-white rounded-xl shadow-[0_12px_32px_rgba(3,10,30,0.32)] border border-slate-300 overflow-hidden w-full">
      <div className="w-full overflow-x-hidden">
        <table className="w-full table-fixed border-collapse text-[10.5px] sm:text-[12.5px] lg:text-[13.5px]">
          <colgroup>
            <col className="w-[23%]" />
            <col className="w-[9.5%]" />
            <col className="w-[9.5%]" />
            <col className="w-[9.5%]" />
            <col className="w-[9.5%]" />
            <col className="w-[9.5%]" />
            <col className="w-[13%]" />
            <col className="w-[16.5%]" />
          </colgroup>
          <thead>
            <tr className="bg-[#0A1633] text-white font-bold leading-tight">
              <th
                rowSpan={2}
                scope="col"
                className="border border-slate-400/50 px-1.5 sm:px-3 py-1.5 text-left align-middle"
              >
                Subject
              </th>
              {EXAM_COLUMNS.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className="border border-slate-400/50 px-1 sm:px-2 py-1 text-center align-middle break-words"
                >
                  {col.title}
                </th>
              ))}
              <th
                rowSpan={2}
                scope="col"
                className="border border-slate-400/50 px-1 sm:px-2 py-1.5 text-center align-middle leading-tight"
              >
                <div>Total Marks Scored</div>
                <div className="text-[9px] sm:text-[11px] font-medium text-blue-200 mt-0.5">
                  Out of 200
                </div>
              </th>
              <th
                rowSpan={2}
                scope="col"
                className="border border-slate-400/50 px-1 sm:px-2 py-1.5 text-center align-middle leading-tight"
              >
                Marks Still Needed to Qualify for SYJC
              </th>
            </tr>
            <tr className="bg-[#12224B] text-blue-100 text-[9px] sm:text-[11px] lg:text-[12px] font-semibold">
              {EXAM_COLUMNS.map((col) => (
                <th
                  key={`${col.key}-sub`}
                  scope="col"
                  className="border border-slate-400/50 px-0.5 sm:px-2 py-1 text-center"
                >
                  {col.subtitle}
                </th>
              ))}
            </tr>
          </thead>

          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className="bg-white hover:bg-slate-50/70 transition-colors"
              >
                {/* Column 1: Subject */}
                <th
                  scope="row"
                  className="border border-slate-300 px-1.5 sm:px-3 py-1 text-left font-semibold text-slate-900 leading-tight break-words"
                >
                  {row.label}
                </th>

                {/* Columns 2 to 6 */}
                {EXAM_COLUMNS.map((col) => {
                  const isLockedForViewer = !unlockAll && Boolean(col.locked);
                  const rawCellValue = marks[row.id]?.[col.key] ?? '';

                  if (col.key === 'internal' && isLockedForViewer) {
                    const parsedInternal = Number(rawCellValue);
                    const internalDisplay =
                      rawCellValue !== '' &&
                      Number.isFinite(parsedInternal) &&
                      parsedInternal <= col.maxMarks
                        ? rawCellValue
                        : String(DEFAULT_INTERNAL_MARKS);
                    return (
                      <td
                        key={col.key}
                        className="border border-slate-300 px-0.5 sm:px-1.5 py-1 text-center align-middle bg-slate-100"
                      >
                        <div
                          aria-label={`${row.label} Internal Marks locked at ${internalDisplay}`}
                          title="Internal marks are locked"
                          className="w-full h-[26px] sm:h-[30px] rounded-md border border-slate-300 bg-slate-200/85 px-0.5 sm:px-1.5 flex items-center justify-center gap-0.5 sm:gap-1 font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] font-bold text-slate-700 select-none cursor-not-allowed"
                        >
                          <Lock
                            className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-slate-500 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{internalDisplay}</span>
                        </div>
                      </td>
                    );
                  }

                  if (isLockedForViewer) {
                    const displayValue =
                      rawCellValue.trim() !== '' ? rawCellValue : '--';
                    return (
                      <td
                        key={col.key}
                        className="border border-slate-300 px-0.5 sm:px-1.5 py-1 text-center align-middle bg-slate-100"
                      >
                        <div className="relative flex items-center">
                          <Lock
                            className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-slate-400 absolute left-1 sm:left-2 pointer-events-none hidden sm:block"
                            aria-hidden="true"
                          />
                          <input
                            type="text"
                            value={displayValue}
                            disabled
                            readOnly
                            aria-label={`${row.label} ${col.title} locked`}
                            title={`${col.title} is currently locked`}
                            className="w-full h-[26px] sm:h-[30px] rounded-md border border-slate-300 bg-slate-200/85 px-1 sm:pl-5 sm:pr-2 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] font-bold text-slate-500 select-none cursor-not-allowed"
                          />
                        </div>
                      </td>
                    );
                  }

                  const cell = row.cells[col.key];
                  const inputId = `${unlockAll ? 'admin-' : ''}${row.id}-${col.key}`;
                  const displayCellValue =
                    rawCellValue !== '' && /^\d+(\.\d+)?$/.test(rawCellValue.trim())
                      ? String(Math.round(Number(rawCellValue.trim())))
                      : rawCellValue;

                  return (
                    <td
                      key={col.key}
                      className={`border border-slate-300 px-0.5 sm:px-1.5 py-1 text-center align-middle ${
                        !cell.valid ? 'bg-red-50/60' : ''
                      }`}
                    >
                      <input
                        id={inputId}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={String(col.maxMarks).length}
                        placeholder=" - "
                        value={displayCellValue}
                        aria-label={`${row.label} ${col.title}`}
                        aria-invalid={!cell.valid}
                        onWheel={(e) => e.currentTarget.blur()}
                        onKeyDown={(e) => {
                          if (
                            e.key === 'ArrowUp' ||
                            e.key === 'ArrowDown' ||
                            e.key === '.' ||
                            e.key === ',' ||
                            e.key === '-' ||
                            e.key === '+' ||
                            e.key === 'e' ||
                            e.key === 'E'
                          ) {
                            e.preventDefault();
                          }
                        }}
                        onPaste={(e) => {
                          const pasted = e.clipboardData.getData('text').trim();
                          if (!/^\d+$/.test(pasted) || Number(pasted) > col.maxMarks) {
                            e.preventDefault();
                          }
                        }}
                        onChange={(e) => {
                          const raw = e.target.value;
                          if (raw === '') {
                            onChangeCell(row.id, col.key, '');
                            return;
                          }
                          if (!/^\d+$/.test(raw)) {
                            return;
                          }
                          const num = Number(raw);
                          if (!Number.isFinite(num) || num < 0 || num > col.maxMarks) {
                            return;
                          }
                          const normalizedVal = String(Math.round(num));
                          onChangeCell(row.id, col.key, normalizedVal);
                        }}
                        className={`no-spinner w-full h-[26px] sm:h-[30px] rounded-md border px-1 sm:px-2 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] font-semibold outline-none transition-colors placeholder:text-slate-400 ${
                          !cell.valid
                            ? 'border-2 border-red-600 bg-red-50 text-red-700 focus:ring-1 focus:ring-red-400'
                            : 'border-slate-200 bg-slate-50/60 text-slate-900 focus:border-[#0A1633] focus:bg-white'
                        }`}
                      />
                      {!cell.valid && cell.error && (
                        <div
                          role="alert"
                          className="text-[10px] sm:text-[11px] font-bold text-red-600 mt-0.5 leading-tight"
                        >
                          {cell.error}
                        </div>
                      )}
                    </td>
                  );
                })}

                {/* Column 7: Auto-Calculated Total Marks Scored - Out of 200 */}
                <td className="border border-slate-300 px-1 sm:px-2 py-1 text-center font-mono tabular-nums font-bold text-[11px] sm:text-[13px] lg:text-[14px] bg-slate-50/50">
                  {row.hasError ? (
                    <span className="text-red-600 text-[10px] sm:text-xs font-bold">
                      Error
                    </span>
                  ) : (
                    <span
                      className={
                        row.isPass ? 'text-emerald-700' : 'text-slate-900'
                      }
                    >
                      {formatNum(row.total200)}
                    </span>
                  )}
                </td>

                {/* Column 8: Auto-Calculated Marks Still Needed to Qualify for SYJC */}
                <td className="border border-slate-300 px-1 sm:px-2 py-1 text-center font-mono tabular-nums font-bold text-[11px] sm:text-[13px] lg:text-[14px] bg-slate-50/50 leading-tight">
                  {row.hasError ? (
                    <span className="text-red-600 text-[10px] sm:text-xs font-bold">
                      Invalid Input
                    </span>
                  ) : row.total200 === null ? (
                    <span className="text-slate-500">--</span>
                  ) : row.isPass ? (
                    <span className="text-emerald-700 font-bold">PASS</span>
                  ) : (
                    <span className="text-emerald-700 font-extrabold">
                      {formatNum(row.marksRequiredToPass)}
                    </span>
                  )}
                </td>
              </tr>
            ))}

            {/* Total Score Row: Bold, Light Yellow Background */}
            <tr className="bg-yellow-50 font-bold text-slate-900">
              <th
                scope="row"
                className="border border-slate-300 px-1.5 sm:px-3 py-1.5 text-left font-extrabold text-slate-900 leading-tight"
              >
                Total Score
              </th>

              {EXAM_COLUMNS.map((col) => {
                const colTotal = totals.columns[col.key];
                const shouldHideTotal =
                  !unlockAll &&
                  (col.key === 'internal' ||
                    (col.locked && !colTotal.hasAnyValue));

                if (shouldHideTotal) {
                  return (
                    <td
                      key={`total-${col.key}`}
                      className="border border-slate-300 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500"
                    >
                      --
                    </td>
                  );
                }

                return (
                  <td
                    key={`total-${col.key}`}
                    className="border border-slate-300 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px]"
                  >
                    {colTotal.hasError ? (
                      <span className="text-red-600 text-[10px] sm:text-xs">
                        Error
                      </span>
                    ) : (
                      formatNum(colTotal.sum)
                    )}
                  </td>
                );
              })}

              {/* Total Marks Scored Column */}
              <td className="border border-slate-300 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500">
                {unlockAll
                  ? totals.grandTotal.hasError
                    ? 'Error'
                    : formatNum(totals.grandTotal.sum)
                  : '--'}
              </td>

              {/* Marks Still Needed to Qualify for SYJC Column */}
              <td className="border border-slate-300 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500">
                --
              </td>
            </tr>

            {/* Visual separation spacer so Percentage Secured looks like a separate Box Row */}
            <tr aria-hidden="true" className="h-1.5 bg-white">
              <td colSpan={8} className="p-0 border-x border-slate-300" />
            </tr>

            {/* Percentage Secured Row: Separate Box Style, Bold Text, Light Blue Background */}
            <tr className="bg-blue-50 font-bold text-[#0A1633] border-t-2 border-blue-200">
              <th
                scope="row"
                className="border border-blue-200 px-1.5 sm:px-3 py-1.5 text-left font-extrabold text-[#0A1633] leading-tight"
              >
                Percentage Secured
              </th>

              {EXAM_COLUMNS.map((col) => {
                if (col.key === 'internal') {
                  return (
                    <td
                      key="pct-internal"
                      className="border border-blue-200 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500"
                    >
                      --
                    </td>
                  );
                }

                const editableKey = col.key as EditableExamColumnKey;
                const pct = totals.columnPercentages[editableKey];
                const colTotal = totals.columns[col.key];
                const isFrozenEmpty =
                  !unlockAll && col.locked && !colTotal.hasAnyValue;

                if (isFrozenEmpty) {
                  return (
                    <td
                      key={`pct-${col.key}`}
                      className="border border-blue-200 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500"
                    >
                      --
                    </td>
                  );
                }

                return (
                  <td
                    key={`pct-${col.key}`}
                    className="border border-blue-200 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] font-extrabold text-[#0A1633]"
                  >
                    {colTotal.hasError ? (
                      <span className="text-red-600 text-[10px] sm:text-xs">
                        Error
                      </span>
                    ) : pct === null ? (
                      <span className="text-slate-500">--</span>
                    ) : (
                      formatPct1Decimal(pct)
                    )}
                  </td>
                );
              })}

              {/* Total Marks Scored Column -> -- */}
              <td className="border border-blue-200 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500">
                --
              </td>

              {/* Marks Still Needed to Qualify for SYJC Column -> -- */}
              <td className="border border-blue-200 px-1 sm:px-2 py-1.5 text-center font-mono tabular-nums text-[11px] sm:text-[13px] lg:text-[14px] text-slate-500">
                --
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
