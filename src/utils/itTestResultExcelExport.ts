import type { ExamAttemptResult } from '../types/exam';
import type { McqResultRecord } from '../lib/subjectResources';

export interface ItTestExcelRow {
  studentKey: string;
  studentName: string;
  division: string;
  rollNumber: string;
  testName: string;
  submittedAt: string; // ISO string
  totalMarks: number;
  marksObtained: number;
  percentage: number;
  passed: boolean;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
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

export function formatItTestDateTime(rawIso: string): string {
  const date = new Date(rawIso);
  if (Number.isNaN(date.getTime())) return rawIso || '-';
  const day = String(date.getDate()).padStart(2, '0');
  const mon = MONTH_SHORT[date.getMonth()] || 'Jan';
  const year = date.getFullYear();
  let hours = date.getHours();
  const mins = String(date.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12;
  if (hours === 0) hours = 12;
  const hourStr = String(hours).padStart(2, '0');
  return `${day} ${mon} ${year}, ${hourStr}:${mins} ${ampm}`;
}

export function formatFileDateStamp(date: Date = new Date()): string {
  const day = String(date.getDate()).padStart(2, '0');
  const mon = MONTH_SHORT[date.getMonth()] || 'Jan';
  const year = date.getFullYear();
  return `${day}-${mon}-${year}`;
}

export function buildItTestExcelFileName(
  testName?: string | null,
  date: Date = new Date()
): string {
  const raw = (testName || 'IT_Online_Test').trim();
  const cleaned = raw
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 60);
  const safeBase = cleaned || 'IT_Online_Test';
  return `${safeBase}_Result_${formatFileDateStamp(date)}.xlsx`;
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

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="5">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF15803D"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFB91C1C"/><name val="Calibri"/></font>
  </fonts>
  <fills count="5">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF0A2463"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFFEE2E2"/></patternFill></fill>
  </fills>
  <borders count="2">
    <border><left/><right/><top/><bottom/><diagonal/></border>
    <border>
      <left style="thin"><color rgb="FFCBD5E1"/></left>
      <right style="thin"><color rgb="FFCBD5E1"/></right>
      <top style="thin"><color rgb="FFCBD5E1"/></top>
      <bottom style="thin"><color rgb="FFCBD5E1"/></bottom>
      <diagonal/>
    </border>
  </borders>
  <cellStyleXfs count="1">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0"/>
  </cellStyleXfs>
  <cellXfs count="6">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="4" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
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

export function buildItTestResultWorkbookBytes(
  rows: ItTestExcelRow[],
  sheetLabel = 'IT Test Results'
): Uint8Array {
  // Sort newest attempt first per student so the first encountered row is always Latest
  const sorted = [...rows].sort((a, b) => {
    const tA = new Date(a.submittedAt).getTime() || 0;
    const tB = new Date(b.submittedAt).getTime() || 0;
    return tB - tA;
  });

  // Count attempts per (studentKey + testName) so duplicate entries are preserved and Latest is clearly marked
  const attemptCounts = new Map<string, number>();
  for (const row of sorted) {
    const groupKey = `${row.studentKey.toLowerCase()}::${row.testName.trim().toLowerCase()}`;
    attemptCounts.set(groupKey, (attemptCounts.get(groupKey) || 0) + 1);
  }
  const seenLatest = new Set<string>();

  const headers = [
    'Student Name',
    'Division',
    'Roll Number',
    'Test Name',
    'Test Diya Kab (Date + Time)',
    'Total Marks',
    'Marks Obtained',
    'Percentage / Result',
  ];
  const colWidths = [26, 12, 14, 30, 26, 14, 16, 22];

  const colsXml = colWidths
    .map((w, idx) => `<col min="${idx + 1}" max="${idx + 1}" width="${w}" customWidth="1"/>`)
    .join('');

  const xmlRows: string[] = [];
  xmlRows.push(
    `<row r="1" ht="28" customHeight="1">${headers
      .map((h, i) => makeCellXml(1, i + 1, h, 1))
      .join('')}</row>`
  );

  if (sorted.length === 0) {
    xmlRows.push(
      `<row r="2" ht="24" customHeight="1">${makeCellXml(
        2,
        1,
        'No student submissions found for this test yet.',
        2
      )}</row>`
    );
  } else {
    sorted.forEach((row, idx) => {
      const rowNum = idx + 2;
      const groupKey = `${row.studentKey.toLowerCase()}::${row.testName.trim().toLowerCase()}`;
      const count = attemptCounts.get(groupKey) || 1;
      const isLatest = !seenLatest.has(groupKey);
      if (isLatest) seenLatest.add(groupKey);

      const displayTestName =
        count > 1 && isLatest ? `${row.testName} [Latest]` : row.testName;
      const resultText = `${row.percentage}% (${row.passed ? 'Pass' : 'Fail'})`;

      const cells = [
        makeCellXml(rowNum, 1, row.studentName || 'Student', 2),
        makeCellXml(rowNum, 2, row.division || '-', 3),
        makeCellXml(rowNum, 3, row.rollNumber || '-', 3),
        makeCellXml(rowNum, 4, displayTestName, 2),
        makeCellXml(rowNum, 5, formatItTestDateTime(row.submittedAt), 3),
        makeCellXml(rowNum, 6, Number(row.totalMarks) || 0, 3),
        makeCellXml(rowNum, 7, Number(row.marksObtained) || 0, 3),
        makeCellXml(rowNum, 8, resultText, row.passed ? 4 : 5),
      ].join('');

      xmlRows.push(`<row r="${rowNum}" ht="22" customHeight="1">${cells}</row>`);
    });
  }

  const safeSheetName = sheetLabel
    .replace(/[\[\]\*\?\/\\:]/g, ' ')
    .trim()
    .slice(0, 31) || 'IT Test Results';

  const worksheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${xmlRows.join('')}</sheetData>
</worksheet>`;

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
</Types>`;

  const rootRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets>
    <sheet name="${escapeXml(safeSheetName)}" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  return buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: STYLES_XML },
    { name: 'xl/worksheets/sheet1.xml', content: worksheetXml },
  ]);
}

function triggerXlsxDownload(bytes: Uint8Array, fileName: string): void {
  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadItExamSubmissionsExcel(
  submissions: ExamAttemptResult[],
  testName?: string | null
): void {
  const rows: ItTestExcelRow[] = submissions.map((s) => {
    const maxMarks = s.autoGradedMax > 0 ? s.autoGradedMax : s.totalPaperMarks;
    const roll = (s.rollNumber || s.seatNo || '-').replace(/^FYJC_/i, '') || '-';
    const name = (s.studentName || 'Student').trim();
    const div = (s.division || '-').trim() || '-';
    const studentKey = s.studentId || s.seatNo || `${name}_${div}_${roll}`;
    return {
      studentKey,
      studentName: name,
      division: div,
      rollNumber: roll,
      testName: testName || s.paperTitle || s.paperId || 'IT Online Test',
      submittedAt: s.completedAt,
      totalMarks: maxMarks,
      marksObtained: s.autoGradedScore,
      percentage: s.percentage,
      passed: Boolean(s.passed),
    };
  });

  const label = testName || (submissions.length === 1 ? submissions[0].paperTitle : 'IT_Online_Test');
  const bytes = buildItTestResultWorkbookBytes(rows, label || 'IT Test Results');
  triggerXlsxDownload(bytes, buildItTestExcelFileName(label));
}

export function downloadItMcqResultsExcel(
  results: McqResultRecord[],
  testName?: string | null
): void {
  const rows: ItTestExcelRow[] = results.map((r) => ({
    studentKey: r.studentId || r.studentEmail || `${r.studentName}_${r.division}_${r.rollNo}`,
    studentName: r.studentName || 'Student',
    division: r.division || '-',
    rollNumber: r.rollNo || '-',
    testName: testName || r.testTitle || 'IT Online Test',
    submittedAt: r.submittedAt,
    totalMarks: r.totalQuestions,
    marksObtained: r.correctCount,
    percentage: r.scorePercent,
    passed: Boolean(r.passed),
  }));

  const label = testName || (results.length === 1 ? results[0].testTitle : 'IT_Online_Test');
  const bytes = buildItTestResultWorkbookBytes(rows, label || 'IT Test Results');
  triggerXlsxDownload(bytes, buildItTestExcelFileName(label));
}
