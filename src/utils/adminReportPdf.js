import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

async function loadImageDataUrl(src) {
  if (!src || typeof window === 'undefined') return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = reject;
      img.src = src;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || img.width || 128;
    canvas.height = img.naturalHeight || img.height || 128;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/png');
  } catch {
    return null;
  }
}

export async function generateAdminReportPdf({
  reportType,
  selectedTahun,
  reportData,
  totalPendudukAll,
  totalRumahAll,
  selectedProvinsiName,
  logoSrc
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const isProvince = reportType === 'province';

  // Letterhead with optional Garuda logo
  const logoDataUrl = await loadImageDataUrl(logoSrc);
  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', marginX, 11, 14, 14);
  }

  const textStartX = logoDataUrl ? marginX + 18 : marginX;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12.5);
  doc.setTextColor(6, 78, 59);
  doc.text('KEMENTERIAN AGAMA REPUBLIK INDONESIA', textStartX, 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text('Sistem Informasi Analitik Data Kependudukan Berdasarkan Agama dan Rumah Ibadah', textStartX, 21.2);

  const printedAt = new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
  doc.text(`Dicetak pada: ${printedAt} WIB`, pageWidth - marginX, 21.2, { align: 'right' });

  // Double divider under letterhead
  doc.setDrawColor(6, 78, 59);
  doc.setLineWidth(0.7);
  doc.line(marginX, 27, pageWidth - marginX, 27);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(marginX, 28.2, pageWidth - marginX, 28.2);

  // Report Heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  const reportTitle = isProvince
    ? `LAPORAN REKAPITULASI DATA MENURUT PROVINSI (TAHUN ${selectedTahun})`
    : `LAPORAN REKAPITULASI DATA MENURUT AGAMA (TAHUN ${selectedTahun})`;
  doc.text(reportTitle, marginX, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const scopeNote = isProvince && selectedProvinsiName
    ? `Cakupan: Nasional (Sorotan Peta: ${selectedProvinsiName}) • ${reportData.length} Provinsi`
    : isProvince
      ? `Cakupan: Seluruh Indonesia • ${reportData.length} Provinsi`
      : `Cakupan: Seluruh Indonesia • ${reportData.length} Kelompok Agama`;
  doc.text(scopeNote, marginX, 40);

  // Summary KPI Boxes (3 columns)
  const kpiTop = 44;
  const kpiGap = 4;
  const kpiW = (contentWidth - kpiGap * 2) / 3;
  const kpiH = 16;
  const ratioAll = totalRumahAll > 0 ? Math.round(totalPendudukAll / totalRumahAll) : 0;

  const kpis = [
    {
      label: 'TOTAL AGREGAT PENDUDUK',
      value: `${totalPendudukAll.toLocaleString('id-ID')} jiwa`
    },
    {
      label: 'TOTAL AGREGAT RUMAH IBADAH',
      value: `${totalRumahAll.toLocaleString('id-ID')} unit`
    },
    {
      label: 'RASIO NASIONAL',
      value: ratioAll > 0 ? `${ratioAll.toLocaleString('id-ID')} jiwa / unit` : '-'
    }
  ];

  kpis.forEach((kpi, i) => {
    const x = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiTop, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3.5, kpiTop + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(6, 78, 59);
    doc.text(kpi.value, x + 3.5, kpiTop + 11.8);
  });

  // Table Headers & Rows
  const head = isProvince
    ? [['No', 'Kode', 'Nama Provinsi', 'Gugus Wilayah', 'Total Pemeluk Agama', 'Total Rumah Ibadah', 'Rasio']]
    : [['No', 'Agama', 'Total Pemeluk Agama', 'Persentase', 'Total Rumah Ibadah', 'Rasio']];

  const body = isProvince
    ? reportData.map((row, idx) => {
        const rasio = row.total_rumah_ibadah > 0
          ? `${Math.round(row.total_penduduk / row.total_rumah_ibadah).toLocaleString('id-ID')} : 1`
          : '-';
        return [
          idx + 1,
          row.kode_wilayah,
          row.provinsi,
          row.gugus_wilayah || '-',
          Number(row.total_penduduk).toLocaleString('id-ID'),
          `${Number(row.total_rumah_ibadah).toLocaleString('id-ID')} unit`,
          rasio
        ];
      })
    : reportData.map((row, idx) => {
        const pct = totalPendudukAll > 0
          ? `${((Number(row.total_penduduk) / totalPendudukAll) * 100).toFixed(2)}%`
          : '0.00%';
        const rasio = row.total_rumah_ibadah > 0
          ? `${Math.round(row.total_penduduk / row.total_rumah_ibadah).toLocaleString('id-ID')} : 1`
          : '-';
        return [
          idx + 1,
          row.agama,
          Number(row.total_penduduk).toLocaleString('id-ID'),
          pct,
          `${Number(row.total_rumah_ibadah).toLocaleString('id-ID')} unit`,
          rasio
        ];
      });

  const foot = isProvince
    ? [[
        '',
        '',
        'Total Nasional',
        '',
        totalPendudukAll.toLocaleString('id-ID'),
        `${totalRumahAll.toLocaleString('id-ID')} unit`,
        ratioAll > 0 ? `${ratioAll.toLocaleString('id-ID')} : 1` : '-'
      ]]
    : [[
        '',
        'Total Nasional',
        totalPendudukAll.toLocaleString('id-ID'),
        totalPendudukAll > 0 ? '100%' : '0%',
        `${totalRumahAll.toLocaleString('id-ID')} unit`,
        ratioAll > 0 ? `${ratioAll.toLocaleString('id-ID')} : 1` : '-'
      ]];

  autoTable(doc, {
    startY: kpiTop + kpiH + 6,
    margin: { left: marginX, right: marginX, bottom: 16 },
    head,
    body,
    foot,
    showFoot: 'lastPage',
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: { top: 2.3, right: 2.6, bottom: 2.3, left: 2.6 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8
    },
    footStyles: {
      fillColor: [236, 253, 245],
      textColor: [6, 78, 59],
      fontStyle: 'bold',
      fontSize: 8.2
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: isProvince
      ? {
          0: { halign: 'center', cellWidth: 10 },
          1: { halign: 'center', cellWidth: 13 },
          2: { halign: 'left', fontStyle: 'bold' },
          3: { halign: 'left', cellWidth: 32 },
          4: { halign: 'right', cellWidth: 32 },
          5: { halign: 'right', cellWidth: 31 },
          6: { halign: 'right', cellWidth: 20 }
        }
      : {
          0: { halign: 'center', cellWidth: 11 },
          1: { halign: 'left', fontStyle: 'bold' },
          2: { halign: 'right', cellWidth: 36 },
          3: { halign: 'right', cellWidth: 22 },
          4: { halign: 'right', cellWidth: 36 },
          5: { halign: 'right', cellWidth: 24 }
        },
    didParseCell: (data) => {
      if (isProvince && data.section === 'body' && selectedProvinsiName) {
        const provName = data.row?.raw?.[2];
        if (provName === selectedProvinsiName) {
          data.cell.styles.fillColor = [220, 252, 231];
          data.cell.styles.textColor = [6, 78, 59];
        }
      }
    }
  });

  // Page numbers on all pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      'Dokumen Statistik Resmi — Sistem Informasi Analitik Data Kependudukan & Rumah Ibadah',
      marginX,
      pageHeight - 7
    );
    doc.text(`Halaman ${p} dari ${totalPages}`, pageWidth - marginX, pageHeight - 7, { align: 'right' });
  }

  const filename = isProvince
    ? `laporan_kemenag_provinsi_${selectedTahun}.pdf`
    : `laporan_kemenag_agama_${selectedTahun}.pdf`;
  doc.save(filename);
  return filename;
}
