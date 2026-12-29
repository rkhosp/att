import { jsPDF } from 'jspdf';
import { downloadBlobFile } from './formatters';

export interface A4ReportSpec {
  title: string;
  subtitle?: string;
  orientation: 'landscape' | 'portrait';
  headers: string[];
  rows: string[][];
  headerBgColor?: string;
  underlineTitle?: boolean;
}

export interface RenderedA4Page {
  pageNumber: number;
  dataUrl: string;
  widthPx: number;
  heightPx: number;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 1. Export Excel (.xls) pre-configured with A4 Portrait Page Setup (Fit to 1 page width)
 */
export function exportA4Xls(spec: A4ReportSpec, filename: string): void {
  const isLandscape = spec.orientation === 'landscape';
  const colCount = Math.max(1, spec.headers.length);
  const headerBg = spec.headerBgColor ?? '#F1F5F9';
  const bodyPt = colCount > 6 ? '8.5pt' : '10pt';

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office"
      xmlns:x="urn:schemas-microsoft-com:office:excel"
      xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <style>
    @page {
      size: A4 ${isLandscape ? 'landscape' : 'portrait'};
      margin: 0.35in;
    }
    body {
      font-family: "IBM Plex Sans Thai", Tahoma, sans-serif;
      font-size: ${bodyPt};
      color: #0f172a;
    }
    table {
      border-collapse: collapse;
      width: 100%;
    }
    th, td {
      border: 1px solid #94a3b8;
      padding: 4px 5px;
      white-space: nowrap;
      mso-number-format: "\\@";
    }
    .report-title {
      font-weight: bold;
      font-size: 12pt;
      border: none;
      padding: 4px 2px 6px 2px;
      ${spec.underlineTitle ? 'text-decoration: underline;' : ''}
    }
    .report-subtitle {
      font-size: 9pt;
      color: #475569;
      border: none;
      padding: 0 2px 8px 2px;
    }
  </style>
  <!--[if gte mso 9]>
  <xml>
    <x:ExcelWorkbook>
      <x:ExcelWorksheets>
        <x:ExcelWorksheet>
          <x:Name>${escapeHtml(spec.title.slice(0, 30))}</x:Name>
          <x:WorksheetOptions>
            <x:PageSetup>
              <x:Layout x:Orientation="${isLandscape ? 'Landscape' : 'Portrait'}"/>
              <x:Header x:Margin="0.2"/>
              <x:Footer x:Margin="0.2"/>
              <x:PageMargins x:Bottom="0.35" x:Left="0.3" x:Right="0.3" x:Top="0.35"/>
            </x:PageSetup>
            <x:FitToPage/>
            <x:Print>
              <x:ValidPrinterInfo/>
              <x:PaperSizeIndex>9</x:PaperSizeIndex>
              <x:FitWidth>1</x:FitWidth>
              <x:FitHeight>0</x:FitHeight>
            </x:Print>
          </x:WorksheetOptions>
        </x:ExcelWorksheet>
      </x:ExcelWorksheets>
    </x:ExcelWorkbook>
  </xml>
  <![endif]-->
</head>
<body>
  <table>
    <tr>
      <td colspan="${colCount}" class="report-title">${escapeHtml(spec.title)}</td>
    </tr>
    ${
      spec.subtitle
        ? `<tr><td colspan="${colCount}" class="report-subtitle">${escapeHtml(spec.subtitle)}</td></tr>`
        : ''
    }
    <tr style="background-color:${headerBg};font-weight:bold;text-align:center;">
      ${spec.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}
    </tr>
    ${spec.rows
      .map(
        (row) =>
          `<tr>${row
            .map((cell) => `<td>${escapeHtml(String(cell ?? ''))}</td>`)
            .join('')}</tr>`
      )
      .join('')}
  </table>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', html], {
    type: 'application/vnd.ms-excel;charset=utf-8;',
  });
  downloadBlobFile(blob, filename.endsWith('.xls') ? filename : `${filename}.xls`);
}

/**
 * 2. Export CSV (UTF-8 BOM)
 */
export function exportA4Csv(spec: A4ReportSpec, filename: string): void {
  const lines: string[][] = [[spec.title], spec.headers, ...spec.rows];
  const csv =
    '\uFEFF' +
    lines
      .map((line) => line.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  downloadBlobFile(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

/**
 * 3. Canvas A4 Renderer (150 DPI crisp Thai typography, auto-scales wide tables to fit A4 Portrait cleanly)
 */
export async function renderA4ReportPages(
  spec: A4ReportSpec,
  imageFormat: 'png' | 'jpeg'
): Promise<RenderedA4Page[]> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const isLandscape = spec.orientation === 'landscape';
  // A4 at 150 DPI (Portrait: 1240 x 1754)
  const pageWidth = isLandscape ? 1754 : 1240;
  const pageHeight = isLandscape ? 1240 : 1754;
  const marginX = 44;
  const marginY = 48;
  const contentWidth = pageWidth - marginX * 2;

  const fontFamily = '"IBM Plex Sans Thai", "Plus Jakarta Sans", Tahoma, sans-serif';
  const titleFontSize = 26;
  const subtitleFontSize = 16;
  const headerBlockHeight = spec.subtitle ? 78 : 50;
  const footerHeight = 38;

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) return [];

  const measureAtFont = (bSize: number, hSize: number, pad: number) => {
    mCtx.font = `700 ${hSize}px ${fontFamily}`;
    const widths = spec.headers.map((h) => mCtx.measureText(h).width + pad);

    mCtx.font = `400 ${bSize}px ${fontFamily}`;
    const sampleLimit = Math.min(spec.rows.length, 300);
    for (let r = 0; r < sampleLimit; r += 1) {
      const row = spec.rows[r];
      for (let c = 0; c < spec.headers.length; c += 1) {
        const w = mCtx.measureText(String(row[c] ?? '')).width + pad;
        if (w > widths[c]) widths[c] = w;
      }
    }
    return widths;
  };

  // Auto-scale font size downward for wide multi-column tables on A4 Portrait so all columns fit cleanly
  let bodyFontSize = isLandscape ? 18 : 19;
  let headerFontSize = isLandscape ? 19 : 20;
  let cellPad = 20;
  let rawWidths = measureAtFont(bodyFontSize, headerFontSize, cellPad);
  let totalRawWidth = rawWidths.reduce((acc, w) => acc + w, 0) || 1;

  while (totalRawWidth > contentWidth && bodyFontSize > 11) {
    bodyFontSize -= 1;
    headerFontSize = bodyFontSize + 1;
    cellPad = Math.max(10, Math.round(bodyFontSize * 0.9));
    rawWidths = measureAtFont(bodyFontSize, headerFontSize, cellPad);
    totalRawWidth = rawWidths.reduce((acc, w) => acc + w, 0) || 1;
  }

  const colWidths = rawWidths.map((w) => (w / totalRawWidth) * contentWidth);
  const rowHeight = Math.max(28, Math.round(bodyFontSize * 1.95));
  const thHeight = Math.max(34, Math.round(headerFontSize * 2.15));

  const availableTableBodyHeight =
    pageHeight - marginY * 2 - headerBlockHeight - thHeight - footerHeight;
  const rowsPerPage = Math.max(1, Math.floor(availableTableBodyHeight / rowHeight));
  const totalPages = Math.max(1, Math.ceil(spec.rows.length / rowsPerPage));

  const pages: RenderedA4Page[] = [];

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx += 1) {
    const canvas = document.createElement('canvas');
    canvas.width = pageWidth;
    canvas.height = pageHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;

    // Crisp white A4 paper background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, pageWidth, pageHeight);

    // Title
    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${titleFontSize}px ${fontFamily}`;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(spec.title, marginX, marginY);

    if (spec.underlineTitle) {
      const titleWidth = ctx.measureText(spec.title).width;
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginX, marginY + titleFontSize + 4);
      ctx.lineTo(marginX + titleWidth, marginY + titleFontSize + 4);
      ctx.stroke();
    }

    // Subtitle & Page indicator
    ctx.fillStyle = '#475569';
    ctx.font = `500 ${subtitleFontSize}px ${fontFamily}`;
    if (spec.subtitle) {
      ctx.fillText(spec.subtitle, marginX, marginY + 36);
    }

    ctx.textAlign = 'right';
    ctx.fillText(
      `หน้า ${pageIdx + 1} / ${totalPages}`,
      pageWidth - marginX,
      marginY + 6
    );
    ctx.textAlign = 'left';

    const tableTop = marginY + headerBlockHeight;

    // Draw Table Header Row
    let cursorX = marginX;
    ctx.fillStyle = spec.headerBgColor ?? '#F1F5F9';
    ctx.fillRect(marginX, tableTop, contentWidth, thHeight);

    ctx.strokeStyle = '#64748B';
    ctx.lineWidth = 1.25;
    ctx.strokeRect(marginX, tableTop, contentWidth, thHeight);

    ctx.fillStyle = '#0F172A';
    ctx.font = `700 ${headerFontSize}px ${fontFamily}`;
    ctx.textBaseline = 'middle';

    spec.headers.forEach((h, cIdx) => {
      const cw = colWidths[cIdx];
      if (cIdx > 0) {
        ctx.beginPath();
        ctx.moveTo(cursorX, tableTop);
        ctx.lineTo(cursorX, tableTop + thHeight);
        ctx.stroke();
      }
      ctx.save();
      ctx.beginPath();
      ctx.rect(cursorX + 2, tableTop, cw - 4, thHeight);
      ctx.clip();
      ctx.textAlign = 'center';
      ctx.fillText(h, cursorX + cw / 2, tableTop + thHeight / 2);
      ctx.restore();
      cursorX += cw;
    });

    // Draw Rows for this A4 page
    const slice = spec.rows.slice(pageIdx * rowsPerPage, (pageIdx + 1) * rowsPerPage);

    if (slice.length === 0) {
      ctx.strokeStyle = '#CBD5E1';
      ctx.strokeRect(marginX, tableTop + thHeight, contentWidth, rowHeight * 2);
      ctx.fillStyle = '#64748B';
      ctx.font = `400 ${bodyFontSize}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.fillText(
        'ไม่มีข้อมูลรายการในช่วงเวลาที่เลือก',
        marginX + contentWidth / 2,
        tableTop + thHeight + rowHeight
      );
    } else {
      slice.forEach((row, rIdx) => {
        const y = tableTop + thHeight + rIdx * rowHeight;

        if (rIdx % 2 === 1) {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(marginX, y, contentWidth, rowHeight);
        }

        ctx.strokeStyle = '#CBD5E1';
        ctx.lineWidth = 1;
        ctx.strokeRect(marginX, y, contentWidth, rowHeight);

        let rx = marginX;
        ctx.fillStyle = '#0F172A';
        ctx.font = `400 ${bodyFontSize}px ${fontFamily}`;
        ctx.textAlign = 'left';

        for (let c = 0; c < spec.headers.length; c += 1) {
          const cw = colWidths[c];
          if (c > 0) {
            ctx.beginPath();
            ctx.moveTo(rx, y);
            ctx.lineTo(rx, y + rowHeight);
            ctx.stroke();
          }

          const cellText = String(row[c] ?? '');
          ctx.save();
          ctx.beginPath();
          ctx.rect(rx + 3, y, cw - 6, rowHeight);
          ctx.clip();
          ctx.fillText(cellText, rx + 5, y + rowHeight / 2);
          ctx.restore();
          rx += cw;
        }
      });
    }

    // Footer Note
    ctx.fillStyle = '#64748B';
    ctx.font = `400 14px ${fontFamily}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(
      'ระบบตรวจสอบเวลาแสกนเข้า-ออกงาน รพ.ร้องกวาง · งานสารสนเทศ รพ.ร้องกวาง',
      marginX,
      pageHeight - 18
    );
    ctx.textAlign = 'right';
    ctx.fillText(
      `รวม ${spec.rows.length} รายการ (A4 แนวตั้ง)`,
      pageWidth - marginX,
      pageHeight - 18
    );

    const mime = imageFormat === 'png' ? 'image/png' : 'image/jpeg';
    const dataUrl =
      imageFormat === 'png'
        ? canvas.toDataURL(mime)
        : canvas.toDataURL(mime, 0.94);

    pages.push({
      pageNumber: pageIdx + 1,
      dataUrl,
      widthPx: pageWidth,
      heightPx: pageHeight,
    });
  }

  return pages;
}

/**
 * 4. Export Single Multi-Page A4 PDF
 */
export async function exportA4Pdf(spec: A4ReportSpec, filename: string): Promise<number> {
  const pages = await renderA4ReportPages(spec, 'jpeg');
  if (pages.length === 0) return 0;

  const isLandscape = spec.orientation === 'landscape';
  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pdfWidth = isLandscape ? 297 : 210;
  const pdfHeight = isLandscape ? 210 : 297;

  pages.forEach((p, idx) => {
    if (idx > 0) {
      pdf.addPage('a4', isLandscape ? 'landscape' : 'portrait');
    }
    pdf.addImage(p.dataUrl, 'JPEG', 0, 0, pdfWidth, pdfHeight, undefined, 'FAST');
  });

  pdf.save(filename.endsWith('.pdf') ? filename : `${filename}.pdf`);
  return pages.length;
}
