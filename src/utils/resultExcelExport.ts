import type { EditableExamColumnKey, StoredStudentRecord } from '../types/result';
import {
  DEFAULT_INTERNAL_MARKS,
  EXAM_COLUMNS,
  RESULT_TABLE_SUBJECTS,
  normalizeMarksState,
} from './calculator';

const INTERNAL_MAX_MARKS =
  EXAM_COLUMNS.find((c) => c.key === 'internal')?.maxMarks ?? 20;

interface ExamSheetConfig {
  key: EditableExamColumnKey;
  sheetName: string;
  outOfLabel: string;
}

const EXCEL_EXAM_SHEETS: readonly ExamSheetConfig[] = [
  { key: 'ut1', sheetName: 'Unit Test 1', outOfLabel: 'Out of 25' },
  { key: 'terminal', sheetName: 'Terminal Exam', outOfLabel: 'Out of 50' },
  { key: 'ut2', sheetName: 'Unit Test 2', outOfLabel: 'Out of 25' },
  { key: 'annual', sheetName: 'Annual Exam', outOfLabel: 'Out of 80' },
] as const;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colIndexToLetter(index1Based: number): string {
  let n = index1Based;
  let result = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    result = String.fromCharCode(65 + rem) + result;
    n = Math.floor((n - 1) / 26);
  }
  return result;
}

function parseNumericOrDash(raw: string): number | string {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return '--';
  const num = Number(trimmed);
  return Number.isFinite(num) ? Math.round(num) : '--';
}

function resolveBatchDisplay(rec: StoredStudentRecord): string {
  if (rec.student.batch && rec.student.batch.trim()) {
    return rec.student.batch.trim();
  }
  return 'B1 / B2';
}

function resolveInternalSummary(
  normalized: ReturnType<typeof normalizeMarksState>
): number {
  const values = RESULT_TABLE_SUBJECTS.map((subj) => {
    const raw = (normalized[subj.id]?.internal ?? '').trim();
    const num = raw ? Number(raw) : DEFAULT_INTERNAL_MARKS;
    return Number.isFinite(num)
      ? Math.min(INTERNAL_MAX_MARKS, Math.round(num))
      : DEFAULT_INTERNAL_MARKS;
  });
  const first = values[0] ?? DEFAULT_INTERNAL_MARKS;
  if (values.every((v) => v === first)) return first;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round(sum / values.length);
}

function makeCellXml(
  row1Based: number,
  col1Based: number,
  value: string | number,
  styleId: number
): string {
  const ref = `${colIndexToLetter(col1Based)}${row1Based}`;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return `<c r="${ref}" t="n" s="${styleId}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" t="inlineStr" s="${styleId}"><is><t>${escapeXml(
    String(value)
  )}</t></is></c>`;
}

function buildWorksheetXml(
  sheetCfg: ExamSheetConfig,
  sortedStudents: StoredStudentRecord[]
): string {
  const headerRow1 = [
    'Student Name',
    'Roll No',
    'Division',
    'Batch',
    'Last Updated Date & Time',
    ...RESULT_TABLE_SUBJECTS.map((s) => s.label),
    'Internal',
  ];

  const headerRow2 = [
    '',
    '',
    '',
    'B1 / B2',
    '',
    ...RESULT_TABLE_SUBJECTS.map(() => sheetCfg.outOfLabel),
    `Out of ${INTERNAL_MAX_MARKS}`,
  ];

  const colWidths = [
    26,
    14,
    12,
    16,
    25,
    ...RESULT_TABLE_SUBJECTS.map((s) =>
      Math.max(18, Math.min(34, s.label.length + 4))
    ),
    15,
  ];

  const colsXml = colWidths
    .map(
      (width, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const rowsXml: string[] = [];

  rowsXml.push(
    `<row r="1" ht="28" customHeight="1">${headerRow1
      .map((val, idx) => makeCellXml(1, idx + 1, val, 1))
      .join('')}</row>`
  );

  rowsXml.push(
    `<row r="2" ht="20" customHeight="1">${headerRow2
      .map((val, idx) => makeCellXml(2, idx + 1, val, 2))
      .join('')}</row>`
  );

  sortedStudents.forEach((rec, sIdx) => {
    const rowNum = sIdx + 3;
    const normalized = normalizeMarksState(rec.marks);
    const values: Array<string | number> = [
      rec.student.name || 'Student',
      rec.student.rollNo || '--',
      rec.student.division || '--',
      resolveBatchDisplay(rec),
      rec.lastUpdatedAt || '--',
      ...RESULT_TABLE_SUBJECTS.map((subj) =>
        parseNumericOrDash(normalized[subj.id]?.[sheetCfg.key] ?? '')
      ),
      resolveInternalSummary(normalized),
    ];

    const cellsXml = values
      .map((val, idx) => makeCellXml(rowNum, idx + 1, val, idx === 0 ? 3 : 4))
      .join('');
    rowsXml.push(`<row r="${rowNum}" ht="22" customHeight="1">${cellsXml}</row>`);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="2" topLeftCell="A3" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join('')}</sheetData>
  <mergeCells count="4">
    <mergeCell ref="A1:A2"/>
    <mergeCell ref="B1:B2"/>
    <mergeCell ref="C1:C2"/>
    <mergeCell ref="E1:E2"/>
  </mergeCells>
</worksheet>`;
}

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="10"/><color rgb="FFE0E7FF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0A1633"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF12224B"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FF94A3B8"/></left>
      <right style="thin"><color rgb="FF94A3B8"/></right>
      <top style="thin"><color rgb="FF94A3B8"/></top>
      <bottom style="thin"><color rgb="FF94A3B8"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`;

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: Array<{ name: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const localChunks: Uint8Array[] = [];
  const centralChunks: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const dataBytes = encoder.encode(entry.content);
    const sum = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(localHeader.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true);
    lv.setUint16(10, 0, true);
    lv.setUint16(12, 0, true);
    lv.setUint32(14, sum, true);
    lv.setUint32(18, dataBytes.length, true);
    lv.setUint32(22, dataBytes.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true);
    localHeader.set(nameBytes, 30);

    localChunks.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(centralHeader.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(10, 0, true);
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, sum, true);
    cv.setUint32(20, dataBytes.length, true);
    cv.setUint32(24, dataBytes.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralChunks.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + eocd.length;
  const output = new Uint8Array(totalSize);
  let pos = 0;
  for (const chunk of localChunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  for (const chunk of centralChunks) {
    output.set(chunk, pos);
    pos += chunk.length;
  }
  output.set(eocd, pos);
  return output;
}

export async function downloadResultWorkbookExcel(
  students: StoredStudentRecord[]
): Promise<void> {
  const sortedStudents = [...students].sort((a, b) => {
    const divCmp = (a.student.division || '').localeCompare(
      b.student.division || ''
    );
    if (divCmp !== 0) return divCmp;
    return (a.student.rollNo || '').localeCompare(
      b.student.rollNo || '',
      undefined,
      { numeric: true }
    );
  });

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  ${EXCEL_EXAM_SHEETS.map(
    (_, idx) =>
      `<Override PartName="/xl/worksheets/sheet${idx + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`
  ).join('\n  ')}
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    ${EXCEL_EXAM_SHEETS.map(
      (cfg, idx) =>
        `<sheet name="${escapeXml(cfg.sheetName)}" sheetId="${idx + 1}" r:id="rId${idx + 1}"/>`
    ).join('\n    ')}
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  ${EXCEL_EXAM_SHEETS.map(
    (_, idx) =>
      `<Relationship Id="rId${idx + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${idx + 1}.xml"/>`
  ).join('\n  ')}
  <Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipEntries: Array<{ name: string; content: string }> = [
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: STYLES_XML },
    ...EXCEL_EXAM_SHEETS.map((cfg, idx) => ({
      name: `xl/worksheets/sheet${idx + 1}.xml`,
      content: buildWorksheetXml(cfg, sortedStudents),
    })),
  ];

  const zipBytes = buildZipBuffer(zipEntries);
  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `FYJC_Student_Results_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
