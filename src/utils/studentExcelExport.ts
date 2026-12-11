import { calculateProgressPercent, type StudentProfile } from '../lib/supabase';
import {
  isStudentBlockedInStore,
  type BlockedStudentsStore,
} from '../lib/blockedStudents';
import { formatSeatNoFromRoll } from './examStorage';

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

function formatDateTimeDisplay(raw?: string | null): string {
  if (!raw) return '--';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function resolveSeatDisplay(student: StudentProfile): string {
  const roll = (student.roll_no || '').trim();
  const explicitSeat = (student.seat_no || '').trim();
  const digits = roll.replace(/\D/g, '');
  const computedSeat = digits ? formatSeatNoFromRoll(digits) : '';
  return explicitSeat || computedSeat || '--';
}

function resolveProfileCompletedStatus(student: StudentProfile): 'Completed' | 'Pending' {
  if (student.profile_completed || student.is_profile_saved || student.profile_locked) {
    return 'Completed';
  }
  const hasCoreDetails = Boolean(
    (student.first_name || '').trim() &&
      (student.surname || '').trim() &&
      (student.division || student.class_name || '').trim() &&
      (student.roll_no || '').trim() &&
      (student.phone || '').trim()
  );
  return hasCoreDetails ? 'Completed' : 'Pending';
}

function resolveApprovalLabel(raw?: string): 'Approved' | 'Rejected' | 'Pending' {
  const val = (raw || 'pending').trim().toLowerCase();
  if (val === 'approved') return 'Approved';
  if (val === 'rejected') return 'Rejected';
  return 'Pending';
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

const STYLES_XML = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="4">
    <font><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF0F172A"/><name val="Calibri"/></font>
    <font><b/><sz val="11"/><color rgb="FF166534"/><name val="Calibri"/></font>
  </fonts>
  <fills count="4">
    <fill><patternFill patternType="none"/></fill>
    <fill><patternFill patternType="gray125"/></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FF1E1B4B"/></patternFill></fill>
    <fill><patternFill patternType="solid"><fgColor rgb="FFDCFCE7"/></patternFill></fill>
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
  <cellXfs count="5">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center" wrapText="1"/>
    </xf>
    <xf numFmtId="0" fontId="2" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="left" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
    <xf numFmtId="0" fontId="3" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">
      <alignment horizontal="center" vertical="center"/>
    </xf>
  </cellXfs>
</styleSheet>`;

function buildStudentsWorksheetXml(
  students: StudentProfile[],
  blockedStore?: BlockedStudentsStore
): string {
  const headers = [
    'Name',
    'Surname',
    'Full Name',
    'Email ID',
    'Mobile Number',
    'Division',
    'Batch',
    'Roll No',
    'Seat No',
    'Profile Status',
    'Approval Status',
    'Account Block Status',
    'Registration Date & Time',
    'Profile Saved Date & Time',
    'Profile Locked',
    'Study Progress',
    'Student ID',
  ];

  const colWidths = [18, 18, 24, 30, 16, 12, 10, 14, 14, 16, 16, 18, 24, 24, 14, 16, 36];
  const colsXml = colWidths
    .map(
      (width, idx) =>
        `<col min="${idx + 1}" max="${idx + 1}" width="${width}" customWidth="1"/>`
    )
    .join('');

  const rowsXml: string[] = [];
  rowsXml.push(
    `<row r="1" ht="28" customHeight="1">${headers
      .map((h, idx) => makeCellXml(1, idx + 1, h, 1))
      .join('')}</row>`
  );

  students.forEach((student, idx) => {
    const rowNum = idx + 2;
    const firstName = (student.first_name || '').trim() || '--';
    const surname = (student.surname || '').trim() || '--';
    const fullName =
      [student.first_name, student.surname].filter(Boolean).join(' ').trim() ||
      (student.full_name || '').trim() ||
      '--';
    const email = (student.email || '').trim() || '--';
    const phone = (student.phone || '').trim() || '--';
    const division = (student.division || student.class_name || '').trim() || '--';
    const batch = (student.batch || '').trim() || '--';
    const rollNo = (student.roll_no || '').trim() || '--';
    const seatNo = resolveSeatDisplay(student);
    const profileStatus = resolveProfileCompletedStatus(student);
    const approvalStatus = resolveApprovalLabel(student.approval_status);
    const isBlocked = blockedStore
      ? isStudentBlockedInStore(
          blockedStore,
          student.id,
          student.email,
          student.is_blocked,
          student.license_status
        )
      : Boolean(student.is_blocked || student.license_status === 'deactivated');
    const blockStatus = isBlocked ? 'Blocked' : 'Active';
    const regDate = formatDateTimeDisplay(student.created_at);
    const savedDate = formatDateTimeDisplay(student.saved_date);
    const locked = student.profile_locked || student.is_profile_saved ? 'Yes' : 'No';
    const pct = calculateProgressPercent(
      student.completed_chapters,
      student.total_chapters
    );
    const progress = `${student.completed_chapters}/${student.total_chapters} (${pct}%)`;
    const studentId =
      student.id !== undefined && student.id !== null ? String(student.id) : '--';

    const values: string[] = [
      firstName,
      surname,
      fullName,
      email,
      phone,
      division,
      batch,
      rollNo,
      seatNo,
      profileStatus,
      approvalStatus,
      blockStatus,
      regDate,
      savedDate,
      locked,
      progress,
      studentId,
    ];

    const cellsXml = values
      .map((val, cIdx) => {
        let styleId = 3;
        if (cIdx <= 3) styleId = 2;
        if (cIdx === 9 && val === 'Completed') styleId = 4;
        if (cIdx === 10 && val === 'Approved') styleId = 4;
        if (cIdx === 11 && val === 'Active') styleId = 4;
        return makeCellXml(rowNum, cIdx + 1, val, styleId);
      })
      .join('');

    rowsXml.push(`<row r="${rowNum}" ht="22" customHeight="1">${cellsXml}</row>`);
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetViews>
    <sheetView workbookViewId="0">
      <pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>
    </sheetView>
  </sheetViews>
  <cols>${colsXml}</cols>
  <sheetData>${rowsXml.join('')}</sheetData>
</worksheet>`;
}

export function downloadStudentsWorkbookExcel(
  students: StudentProfile[],
  blockedStore?: BlockedStudentsStore
): void {
  const sorted = [...students].sort((a, b) => {
    const aTime = a.created_at ? new Date(a.created_at).getTime() : 0;
    const bTime = b.created_at ? new Date(b.created_at).getTime() : 0;
    return bTime - aTime;
  });

  const contentTypesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-officedocument.relationships+xml"/>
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
    <sheet name="Registered Students" sheetId="1" r:id="rId1"/>
  </sheets>
</workbook>`;

  const workbookRelsXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

  const zipBytes = buildZipBuffer([
    { name: '[Content_Types].xml', content: contentTypesXml },
    { name: '_rels/.rels', content: rootRelsXml },
    { name: 'xl/workbook.xml', content: workbookXml },
    { name: 'xl/_rels/workbook.xml.rels', content: workbookRelsXml },
    { name: 'xl/styles.xml', content: STYLES_XML },
    { name: 'xl/worksheets/sheet1.xml', content: buildStudentsWorksheetXml(sorted, blockedStore) },
  ]);

  const blob = new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `FYJC_Registered_Students_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
