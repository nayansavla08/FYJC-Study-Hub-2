import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ExamAttemptResult } from '../types/exam';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

async function loadBoardLogoDataUrl(): Promise<string | null> {
  try {
    const res = await fetch('/assets/msbshse_logo.png');
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string | null>((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () =>
        resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadDetailedResultPdf(
  result: ExamAttemptResult
): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const logoData = await loadBoardLogoDataUrl();

  // Official Blue Header Band
  doc.setFillColor(10, 54, 138);
  doc.rect(0, 0, 210, 30, 'F');

  if (logoData) {
    doc.addImage(logoData, 'PNG', 10, 4, 21, 21);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    'Maharashtra State Board of Secondary & Higher Secondary Education',
    36,
    12
  );

  // Light Green Badge: Paper Title
  doc.setFillColor(187, 247, 208);
  doc.setDrawColor(22, 163, 74);
  doc.rect(36, 16, 48, 7, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(8.5);
  doc.text(result.paperTitle || 'FYJC PRACTICE PAPER', 60, 21, { align: 'center' });

  doc.setTextColor(219, 234, 254);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text('DETAILED EXAMINATION RESULT REPORT', 200, 21, { align: 'right' });

  // Student Metadata Grid Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(148, 163, 184);
  doc.rect(10, 34, 190, 26, 'FD');

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(9.5);
  const studentDisplay = result.studentName || 'Student';
  const batchDisplay = result.batch || `B1 (${studentDisplay})`;

  doc.setFont('helvetica', 'bold');
  doc.text('Student Name:', 14, 41);
  doc.setFont('helvetica', 'normal');
  doc.text(studentDisplay, 44, 41);

  doc.setFont('helvetica', 'bold');
  doc.text('Seat No:', 112, 41);
  doc.setFont('helvetica', 'normal');
  doc.text(result.seatNo, 136, 41);

  doc.setFont('helvetica', 'bold');
  doc.text('Index No:', 14, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(result.collegeIndexNo || '3304004', 44, 48);

  doc.setFont('helvetica', 'bold');
  doc.text('Paper ID:', 112, 48);
  doc.setFont('helvetica', 'normal');
  doc.text(result.paperId, 136, 48);

  doc.setFont('helvetica', 'bold');
  doc.text('Subject Code:', 14, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(result.subjectCode || '99', 44, 55);

  doc.setFont('helvetica', 'bold');
  doc.text('Batch:', 112, 55);
  doc.setFont('helvetica', 'normal');
  doc.text(batchDisplay, 136, 55);

  // Question-by-Question Table
  const rows = (result.questionEvaluations || []).map((row) => [
    row.questionNumber,
    row.questionText,
    row.studentResponse,
    row.correctAnswer,
    row.resultStatus,
    row.resultStatus === 'Pending Review'
      ? 'Review'
      : `${row.marksAwarded} Mark${Math.abs(row.marksAwarded) === 1 ? '' : 's'}`,
  ]);

  autoTable(doc, {
    startY: 64,
    head: [
      [
        'Question Number',
        'Question',
        'Student Response',
        'Correct Answer',
        'Result',
        'Marks Awarded',
      ],
    ],
    body: rows,
    styles: {
      fontSize: 8,
      cellPadding: 2.5,
      overflow: 'linebreak',
      textColor: [15, 23, 42],
    },
    headStyles: {
      fillColor: [10, 54, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 23, fontStyle: 'bold' },
      1: { cellWidth: 55 },
      2: { cellWidth: 32 },
      3: { cellWidth: 34 },
      4: { cellWidth: 22 },
      5: { cellWidth: 24, halign: 'right' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 3) {
        data.cell.styles.textColor = [21, 128, 61];
        data.cell.styles.fontStyle = 'bold';
      }
      if (data.section === 'body' && data.column.index === 4) {
        const val = String(data.cell.raw || '');
        if (val === 'Correct') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fontStyle = 'bold';
        } else if (val === 'Wrong') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
  });

  const lastY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? 70;
  let summaryY = lastY + 8;
  if (summaryY > 258) {
    doc.addPage();
    summaryY = 20;
  }

  // Final Result Summary Box
  doc.setFillColor(239, 246, 255);
  doc.setDrawColor(10, 54, 138);
  doc.rect(10, summaryY, 190, 26, 'FD');

  const maxEvaluated =
    result.autoGradedMax > 0 ? result.autoGradedMax : result.totalPaperMarks;
  const finalStatus = result.passed ? 'PASS' : 'FAIL';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(10, 54, 138);
  doc.text('FINAL RESULT SUMMARY', 15, summaryY + 7);

  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(
    `Total Marks Obtained: ${result.autoGradedScore} / ${maxEvaluated}${
      result.subjectiveMax > 0
        ? ` (Paper Total: ${result.totalPaperMarks} Marks)`
        : ''
    }`,
    15,
    summaryY + 14
  );
  doc.text(`Percentage: ${result.percentage}%`, 15, summaryY + 21);

  doc.setFontSize(12);
  if (result.passed) {
    doc.setTextColor(22, 163, 74);
  } else {
    doc.setTextColor(220, 38, 38);
  }
  doc.text(`Final Result: ${finalStatus}`, 195, summaryY + 18, {
    align: 'right',
  });

  const safeSeat = result.seatNo.replace(/[^A-Z0-9_-]/gi, '_');
  const safePaper = result.paperId.replace(/[^A-Z0-9_-]/gi, '_');
  doc.save(`${safeSeat}_${safePaper}_Detailed_Result.pdf`);
}

export function downloadAllResultsExcel(results: ExamAttemptResult[]): void {
  const headers = [
    'Student Name',
    'Roll No',
    'Seat Number',
    'Paper ID',
    'Batch',
    'Marks Obtained',
    'Total Marks',
    'Percentage (%)',
    'Status',
    'Submitted Time',
  ];

  const xmlRows = [
    `<Row>${headers
      .map(
        (h) =>
          `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`
      )
      .join('')}</Row>`,
    ...results.map((r) => {
      const maxScore = r.autoGradedMax > 0 ? r.autoGradedMax : r.totalPaperMarks;
      const cells: Array<{ type: 'String' | 'Number'; val: string | number }> = [
        { type: 'String', val: r.studentName || 'Student' },
        { type: 'String', val: r.rollNumber || r.seatNo.replace('FYJC_', '') },
        { type: 'String', val: r.seatNo },
        { type: 'String', val: r.paperId },
        { type: 'String', val: r.batch || `B1 (${r.studentName || 'Student'})` },
        { type: 'Number', val: r.autoGradedScore },
        { type: 'Number', val: maxScore },
        { type: 'Number', val: r.percentage },
        { type: 'String', val: r.passed ? 'PASS' : 'FAIL' },
        { type: 'String', val: new Date(r.completedAt).toLocaleString() },
      ];
      return `<Row>${cells
        .map(
          (c) =>
            `<Cell><Data ss:Type="${c.type}">${escapeXml(String(c.val))}</Data></Cell>`
        )
        .join('')}</Row>`;
    }),
  ].join('');

  const workbookXml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="FYJC Results">
  <Table>${xmlRows}</Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([workbookXml], {
    type: 'application/vnd.ms-excel;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `FYJC_All_Students_Results_${new Date().toISOString().slice(0, 10)}.xls`;
  a.click();
  URL.revokeObjectURL(url);
}

export async function downloadAllResultsPdf(
  results: ExamAttemptResult[]
): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const logoData = await loadBoardLogoDataUrl();

  doc.setFillColor(10, 54, 138);
  doc.rect(0, 0, 297, 24, 'F');

  if (logoData) {
    doc.addImage(logoData, 'PNG', 10, 3, 18, 18);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(
    'Maharashtra State Board — FYJC IT Consolidated Student Results Report',
    34,
    11
  );
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `Generated: ${new Date().toLocaleString()}   |   Total Submissions: ${
      results.length
    }`,
    34,
    18
  );

  const rows = results.map((r, idx) => {
    const maxScore = r.autoGradedMax > 0 ? r.autoGradedMax : r.totalPaperMarks;
    return [
      String(idx + 1),
      r.studentName || 'Student',
      r.seatNo,
      r.paperId,
      `${r.autoGradedScore} / ${maxScore}`,
      `${r.percentage}%`,
      r.passed ? 'PASS' : 'FAIL',
      new Date(r.completedAt).toLocaleString(),
    ];
  });

  autoTable(doc, {
    startY: 30,
    head: [
      [
        '#',
        'Student Name',
        'Roll / Seat No',
        'Paper ID',
        'Marks',
        'Percentage',
        'Status',
        'Submitted Time',
      ],
    ],
    body: rows,
    styles: { fontSize: 9, cellPadding: 3 },
    headStyles: {
      fillColor: [10, 54, 138],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
  });

  doc.save(
    `FYJC_All_Students_Results_${new Date().toISOString().slice(0, 10)}.pdf`
  );
}
