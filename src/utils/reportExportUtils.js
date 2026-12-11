import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

/**
 * Report Export Utility
 * Provides professional Excel (.xlsx) and PDF (.pdf) exports for Cashier Reports.
 */

export function exportToExcel({ filename = 'report.xlsx', sheets = [] }) {
  try {
    const workbook = XLSX.utils.book_new();

    sheets.forEach((sheet) => {
      const { sheetName = 'Sheet1', headers = [], data = [], totals = null } = sheet;

      // Construct 2D array: [headers, ...dataRows, totalsRow]
      const rows = [];

      // Add headers
      rows.push(headers);

      // Add data rows
      data.forEach((item) => {
        if (Array.isArray(item)) {
          rows.push(item);
        } else if (typeof item === 'object') {
          rows.push(Object.values(item));
        }
      });

      // Add totals row if present
      if (totals && Array.isArray(totals)) {
        rows.push(totals);
      }

      const worksheet = XLSX.utils.aoa_to_sheet(rows);

      // Auto-fit column widths
      const colWidths = headers.map((header, colIdx) => {
        let maxLen = String(header || '').length;
        rows.forEach((row) => {
          const val = row[colIdx];
          const len = val !== null && val !== undefined ? String(val).length : 0;
          if (len > maxLen) maxLen = len;
        });
        return { wch: Math.min(Math.max(maxLen + 3, 10), 40) };
      });
      worksheet['!cols'] = colWidths;

      XLSX.utils.book_append_sheet(workbook, worksheet, sheetName.substring(0, 31));
    });

    const safeFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;
    XLSX.writeFile(workbook, safeFilename);
    return true;
  } catch (error) {
    console.error('exportToExcel error:', error);
    throw error;
  }
}

function resolveCashierAgencyName(explicitName) {
  if (explicitName && String(explicitName).trim()) {
    return String(explicitName).trim();
  }
  try {
    const raw = typeof window !== 'undefined' ? localStorage.getItem('cashier_auth_user') : null;
    if (raw) {
      const parsed = JSON.parse(raw);
      const name = parsed?.agency_name || parsed?.company_name || parsed?.agencyName;
      if (name && String(name).trim()) {
        return String(name).trim();
      }
    }
  } catch {
    // Ignore storage read error gracefully
  }
  return 'Gas Agency';
}

export function exportToPdf({
  filename = 'report.pdf',
  title = 'Report',
  subtitle = '',
  dateRange = '',
  agencyName = undefined,
  headers = [],
  data = [],
  totals = null,
  orientation = 'portrait', // 'portrait' | 'landscape'
  notes = '',
}) {
  try {
    const doc = new jsPDF({
      orientation,
      unit: 'pt',
      format: 'a4',
    });

    const pageWidth = doc.internal.pageSize.getWidth();
    const resolvedAgencyName = resolveCashierAgencyName(agencyName);

    // Colorful brand header (Deep teal-navy + emerald accent strip)
    doc.setFillColor(15, 118, 110); // #0f766e rich teal
    doc.rect(0, 0, pageWidth, 56, 'F');
    doc.setFillColor(16, 185, 129); // #10b981 emerald accent strip
    doc.rect(0, 56, pageWidth, 4, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(255, 255, 255);
    doc.text(`${resolvedAgencyName.toUpperCase()} — CASHIER DASHBOARD`, 30, 26);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(209, 250, 229);
    doc.text('Cashier Dashboard - Official Financial Report', 30, 44);

    const generatedOn = new Date().toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    doc.setFontSize(8);
    doc.text(`Generated: ${generatedOn}`, pageWidth - 30, 44, { align: 'right' });

    // Report Title & Metadata Section
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 118, 110);
    doc.text(title, 30, 82);

    let currentY = 98;
    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(71, 85, 105);
      doc.text(subtitle, 30, currentY);
      currentY += 15;
    }

    if (dateRange) {
      doc.setFillColor(236, 253, 245);
      doc.setDrawColor(16, 185, 129);
      doc.roundedRect(30, currentY - 10, Math.min(260, pageWidth - 60), 17, 4, 4, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(4, 120, 87);
      doc.text(`Period: ${dateRange}`, 38, currentY + 2);
      currentY += 16;
    }

    // Prepare table body and foot
    const bodyRows = data.map((item) => (Array.isArray(item) ? item : Object.values(item)));
    const footRows = totals ? (Array.isArray(totals[0]) ? totals : [totals]) : undefined;

    autoTable(doc, {
      startY: currentY,
      head: [headers],
      body: bodyRows,
      foot: footRows,
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: orientation === 'landscape' ? 8 : 7.5,
        cellPadding: 4.5,
        overflow: 'linebreak',
        textColor: [30, 41, 59],
        lineColor: [203, 213, 225],
      },
      headStyles: {
        fillColor: [13, 148, 136], // vibrant teal #0d9488
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        halign: 'left',
      },
      footStyles: {
        fillColor: [204, 251, 241], // #ccfbf1 soft teal total band
        textColor: [15, 118, 110],
        fontStyle: 'bold',
      },
      alternateRowStyles: {
        fillColor: [240, 253, 250], // subtle mint zebra row
      },
      didParseCell: (hookData) => {
        if (hookData.section === 'body') {
          const textVal = String(hookData.cell.text?.[0] || '').trim().toUpperCase();
          if (['SETTLED', 'APPROVED', 'PAID', 'ONLINE', 'UPI', 'COMPLETED'].includes(textVal)) {
            hookData.cell.styles.textColor = [21, 128, 61];
            hookData.cell.styles.fillColor = [220, 252, 231];
            hookData.cell.styles.fontStyle = 'bold';
          } else if (['PENDING', 'DUE', 'UNPAID'].includes(textVal)) {
            hookData.cell.styles.textColor = [180, 83, 9];
            hookData.cell.styles.fillColor = [254, 243, 199];
            hookData.cell.styles.fontStyle = 'bold';
          }
        }
      },
      margin: { left: 30, right: 30 },
      didDrawPage: (dataObj) => {
        // Page footer
        const pageCount = doc.internal.getNumberOfPages();
        doc.setFontSize(7.5);
        doc.setTextColor(148, 163, 184);
        doc.text(
          `Page ${dataObj.pageNumber} of ${pageCount}`,
          pageWidth / 2,
          doc.internal.pageSize.getHeight() - 15,
          { align: 'center' }
        );
      },
    });

    if (notes) {
      const finalY = doc.lastAutoTable.finalY + 20;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(`Note: ${notes}`, 30, finalY);
    }

    const safeFilename = filename.endsWith('.pdf') ? filename : `${filename}.pdf`;
    doc.save(safeFilename);
    return true;
  } catch (error) {
    console.error('exportToPdf error:', error);
    throw error;
  }
}
