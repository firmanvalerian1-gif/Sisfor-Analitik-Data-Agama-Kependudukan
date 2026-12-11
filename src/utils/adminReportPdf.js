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

async function drawKemenagLetterhead(doc, { logoSrc, title, subtitle }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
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

  doc.setDrawColor(6, 78, 59);
  doc.setLineWidth(0.7);
  doc.line(marginX, 27, pageWidth - marginX, 27);
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.25);
  doc.line(marginX, 28.2, pageWidth - marginX, 28.2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(15, 23, 42);
  doc.text(title, marginX, 35);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, marginX, 40);
}

function drawPdfPageFooters(doc) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;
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
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const isProvince = reportType === 'province';

  const reportTitle = isProvince
    ? `LAPORAN REKAPITULASI DATA MENURUT PROVINSI (TAHUN ${selectedTahun})`
    : `LAPORAN REKAPITULASI DATA MENURUT AGAMA (TAHUN ${selectedTahun})`;
  const scopeNote = isProvince && selectedProvinsiName
    ? `Cakupan: Nasional (Sorotan Peta: ${selectedProvinsiName}) • ${reportData.length} Provinsi`
    : isProvince
      ? `Cakupan: Seluruh Indonesia • ${reportData.length} Provinsi`
      : `Cakupan: Seluruh Indonesia • ${reportData.length} Kelompok Agama`;

  await drawKemenagLetterhead(doc, { logoSrc, title: reportTitle, subtitle: scopeNote });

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

  drawPdfPageFooters(doc);

  const filename = isProvince
    ? `laporan_kemenag_provinsi_${selectedTahun}.pdf`
    : `laporan_kemenag_agama_${selectedTahun}.pdf`;
  doc.save(filename);
  return filename;
}

export async function generatePimpinanVisualisasiPdf({
  selectedYear,
  wilayahLabel,
  summary,
  korelasi,
  agamaList = [],
  worshipStats = [],
  regionalData = [],
  allMapProvinces = [],
  selectedHeatmapAgama = 'Semua',
  selectedJenisRumah = 'Semua',
  logoSrc
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const totalPenduduk = Number(summary?.totalPenduduk || 0);
  const totalRumah = Number(summary?.totalRumahIbadah || 0);
  const rasio = totalRumah > 0 ? Math.round(totalPenduduk / totalRumah) : 0;

  await drawKemenagLetterhead(doc, {
    logoSrc,
    title: `LAPORAN VISUALISASI DATA KEPENDUDUKAN & RUMAH IBADAH (TAHUN ${selectedYear})`,
    subtitle: `Wilayah: ${wilayahLabel} • Heatmap: ${selectedHeatmapAgama} • Jenis Rumah Ibadah: ${selectedJenisRumah}`
  });

  // 4 Summary KPI Boxes
  const kpiTop = 44;
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 16;
  const korelasiText =
    korelasi !== null && korelasi !== undefined
      ? Number(korelasi).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
      : '-';

  const kpis = [
    { label: 'TOTAL PENDUDUK', value: `${totalPenduduk.toLocaleString('id-ID')} jiwa` },
    { label: 'TOTAL RUMAH IBADAH', value: `${totalRumah.toLocaleString('id-ID')} unit` },
    { label: 'RASIO KECUKUPAN', value: rasio > 0 ? `1 : ${rasio.toLocaleString('id-ID')}` : '-' },
    { label: 'KORELASI (r)', value: korelasiText }
  ];

  kpis.forEach((kpi, i) => {
    const x = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiTop, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, kpiTop + 5.2);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(6, 78, 59);
    doc.text(kpi.value, x + 3, kpiTop + 11.8);
  });

  const sharedTableStyles = {
    theme: 'grid',
    margin: { left: marginX, right: marginX, bottom: 16 },
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: { top: 2.1, right: 2.5, bottom: 2.1, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    }
  };

  let cursorY = kpiTop + kpiH + 7;

  // 1. Komposisi Penduduk Berdasarkan Agama
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text('1. Distribusi Penduduk Berdasarkan Agama', marginX, cursorY);

  autoTable(doc, {
    ...sharedTableStyles,
    startY: cursorY + 2.5,
    head: [['No', 'Agama', 'Jumlah Pemeluk (Jiwa)', 'Persentase']],
    body: agamaList.map((a, idx) => [
      idx + 1,
      a.agama,
      Number(a.total || 0).toLocaleString('id-ID'),
      `${Number(a.percentage || 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
    ]),
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      1: { halign: 'left', fontStyle: 'bold' },
      2: { halign: 'right', cellWidth: 48 },
      3: { halign: 'right', cellWidth: 28 }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY + 35) + 6;

  // 2. Komposisi Rumah Ibadah
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text('2. Komposisi Rumah Ibadah', marginX, cursorY);

  autoTable(doc, {
    ...sharedTableStyles,
    startY: cursorY + 2.5,
    head: [['No', 'Jenis Rumah Ibadah', 'Jumlah Unit', 'Persentase']],
    body: worshipStats.map((w, idx) => [
      idx + 1,
      w.jenis,
      `${Number(w.total || 0).toLocaleString('id-ID')} unit`,
      `${Number(w.percentage || 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
    ]),
    columnStyles: {
      0: { halign: 'center', cellWidth: 12 },
      1: { halign: 'left', fontStyle: 'bold' },
      2: { halign: 'right', cellWidth: 48 },
      3: { halign: 'right', cellWidth: 28 }
    }
  });

  cursorY = (doc.lastAutoTable?.finalY || cursorY + 35) + 6;

  // 3. Perbandingan Antarwilayah
  if (regionalData.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 78, 59);
    doc.text('3. Perbandingan Antarwilayah', marginX, cursorY);

    autoTable(doc, {
      ...sharedTableStyles,
      startY: cursorY + 2.5,
      head: [['No', 'Wilayah', 'Jumlah Penduduk (Jiwa)', 'Jumlah Rumah Ibadah (Unit)']],
      body: regionalData.map((r, idx) => [
        idx + 1,
        r.wilayah,
        Number(r.penduduk || 0).toLocaleString('id-ID'),
        Number(r.rumahIbadah || 0).toLocaleString('id-ID')
      ]),
      columnStyles: {
        0: { halign: 'center', cellWidth: 12 },
        1: { halign: 'left', fontStyle: 'bold' },
        2: { halign: 'right', cellWidth: 48 },
        3: { halign: 'right', cellWidth: 48 }
      }
    });
  }

  // 4. Rincian Persebaran per Provinsi
  if (allMapProvinces.length > 0) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 78, 59);
    doc.text(`4. Rincian Persebaran per Provinsi (Tahun ${selectedYear})`, marginX, 16);

    autoTable(doc, {
      ...sharedTableStyles,
      startY: 19,
      head: [['No', 'Kode', 'Provinsi', 'Gugus Wilayah', 'Penduduk (Jiwa)', 'Rumah Ibadah (Unit)', 'Rasio']],
      body: allMapProvinces.map((p, idx) => [
        idx + 1,
        p.kode_wilayah || '-',
        p.provinsi || '-',
        p.gugus_wilayah || '-',
        Number(p.totalPenduduk || 0).toLocaleString('id-ID'),
        Number(p.totalRumahIbadah || 0).toLocaleString('id-ID'),
        p.rasioFormatted || '-'
      ]),
      columnStyles: {
        0: { halign: 'center', cellWidth: 10 },
        1: { halign: 'center', cellWidth: 12 },
        2: { halign: 'left', fontStyle: 'bold' },
        3: { halign: 'left', cellWidth: 32 },
        4: { halign: 'right', cellWidth: 30 },
        5: { halign: 'right', cellWidth: 30 },
        6: { halign: 'center', cellWidth: 20 }
      }
    });
  }

  drawPdfPageFooters(doc);

  const filename = `Laporan_Visualisasi_Kemenag_${selectedYear}.pdf`;
  doc.save(filename);
  return filename;
}

async function svgElementToPngDataUrl(svgNode, width = 900, height = 215) {
  if (!svgNode || typeof window === 'undefined') return null;
  try {
    const clone = svgNode.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(width));
    clone.setAttribute('height', String(height));
    const bgRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bgRect.setAttribute('x', '0');
    bgRect.setAttribute('y', '0');
    bgRect.setAttribute('width', String(width));
    bgRect.setAttribute('height', String(height));
    bgRect.setAttribute('fill', '#FFFFFF');
    clone.insertBefore(bgRect, clone.firstChild);

    const svgStr = new XMLSerializer().serializeToString(clone);
    const svgBlob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = url;
      });
      const scale = 2;
      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/png');
    } finally {
      URL.revokeObjectURL(url);
    }
  } catch {
    return null;
  }
}

export async function generatePimpinanPrediksiPdf({
  wilayahLabel = 'Indonesia',
  forecastHorizon = 5,
  chartSeries = [],
  growthMetrics = { avgPendGrowth: 0, avgRumahGrowth: 0 },
  activePredPoint = null,
  lastPredPoint = null,
  chartSvgNode = null,
  logoSrc
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const startYr = chartSeries[0]?.tahun || 2021;
  const endYr = chartSeries[chartSeries.length - 1]?.tahun || 2030;
  const targetPoint = lastPredPoint || activePredPoint;

  await drawKemenagLetterhead(doc, {
    logoSrc,
    title: `LAPORAN ANALISIS & PREDIKSI TREN (${startYr}–${endYr})`,
    subtitle: `Wilayah: ${wilayahLabel} • Metode: Regresi Linier (${forecastHorizon} Tahun ke Depan)`
  });

  // 3 Summary KPI Boxes
  const kpiTop = 44;
  const kpiGap = 4;
  const kpiW = (contentWidth - kpiGap * 2) / 3;
  const kpiH = 16;

  const pendGrowthVal = Number(growthMetrics?.avgPendGrowth || 0);
  const rumGrowthVal = Number(growthMetrics?.avgRumahGrowth || 0);
  const targetYrLabel = targetPoint?.tahun || endYr;

  const kpis = [
    {
      label: `PROYEKSI PENDUDUK (${targetYrLabel})`,
      value: `${Number(targetPoint?.penduduk || 0).toLocaleString('id-ID')} jiwa`,
      sub: `Pertumbuhan: ${pendGrowthVal >= 0 ? '+' : ''}${pendGrowthVal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%/thn`
    },
    {
      label: `PROYEKSI RUMAH IBADAH (${targetYrLabel})`,
      value: `${Number(targetPoint?.rumahIbadah || 0).toLocaleString('id-ID')} unit`,
      sub: `Pertumbuhan: ${rumGrowthVal >= 0 ? '+' : ''}${rumGrowthVal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%/thn`
    },
    {
      label: `ESTIMASI RASIO (${targetYrLabel})`,
      value: targetPoint?.rasio ? `1 : ${Number(targetPoint.rasio).toLocaleString('id-ID')}` : '-',
      sub: 'Rasio kecukupan (Jiwa : Unit)'
    }
  ];

  kpis.forEach((kpi, i) => {
    const x = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiTop, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, kpiTop + 4.8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.setTextColor(6, 78, 59);
    doc.text(kpi.value, x + 3, kpiTop + 10.2);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.6);
    doc.setTextColor(71, 85, 105);
    doc.text(kpi.sub, x + 3, kpiTop + 14.2);
  });

  let cursorY = kpiTop + kpiH + 6;

  // Embedded Vector-to-PNG Chart Preview
  const chartPng = await svgElementToPngDataUrl(chartSvgNode, 900, 215);
  if (chartPng) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(6, 78, 59);
    doc.text('1. Grafik Tren Aktual & Proyeksi Regresi Linier', marginX, cursorY);

    const imgW = contentWidth;
    const imgH = (imgW * 215) / 900;
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, cursorY + 2, imgW, imgH + 4, 2, 2, 'D');
    doc.addImage(chartPng, 'PNG', marginX + 1, cursorY + 3.5, imgW - 2, imgH + 1);
    cursorY += imgH + 11;
  }

  // Projection Data Table
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text(
    `${chartPng ? '2' : '1'}. Tabel Data Aktual & Proyeksi Tahunan (${startYr}–${endYr})`,
    marginX,
    cursorY
  );

  autoTable(doc, {
    startY: cursorY + 3,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    head: [['Tahun', 'Kategori Data', 'Penduduk (Jiwa)', 'Juta Jiwa', 'Rumah Ibadah (Unit)', 'Ribu Unit', 'Rasio']],
    body: chartSeries.map((pt) => [
      pt.tahun,
      pt.isForecast ? 'Prediksi Regresi Linier' : 'Data Aktual Database',
      Number(pt.penduduk || 0).toLocaleString('id-ID'),
      Number(pt.pendudukJuta || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      Number(pt.rumahIbadah || 0).toLocaleString('id-ID'),
      Number(pt.rumahRibu || 0).toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      pt.rasio ? `1 : ${Number(pt.rasio).toLocaleString('id-ID')}` : '-'
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: { top: 2.2, right: 2.5, bottom: 2.2, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', fontStyle: 'bold', cellWidth: 16 },
      1: { halign: 'left' },
      2: { halign: 'right', cellWidth: 32 },
      3: { halign: 'right', cellWidth: 20 },
      4: { halign: 'right', cellWidth: 30 },
      5: { halign: 'right', cellWidth: 20 },
      6: { halign: 'center', cellWidth: 20 }
    },
    didParseCell: (data) => {
      if (data.section === 'body') {
        const kategori = data.row?.raw?.[1];
        if (kategori === 'Prediksi Regresi Linier') {
          data.cell.styles.fillColor = [236, 253, 245];
          if (data.column.index === 0 || data.column.index === 1) {
            data.cell.styles.textColor = [6, 78, 59];
          }
        }
      }
    }
  });

  // Insight box below table
  const afterTableY = (doc.lastAutoTable?.finalY || cursorY + 60) + 7;
  const pageH = doc.internal.pageSize.getHeight();
  const insightY = afterTableY + 24 > pageH - 14 ? (doc.addPage(), 18) : afterTableY;
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(167, 243, 208);
  doc.setLineWidth(0.35);
  doc.roundedRect(marginX, insightY, contentWidth, 20, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(6, 78, 59);
  doc.text('Insight Analisis Proyeksi', marginX + 4, insightY + 6);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(30, 41, 59);
  const insightText =
    `Berdasarkan tren historis database (2021–2025), jumlah penduduk ${wilayahLabel} diproyeksikan ${pendGrowthVal < 0 ? 'mengalami penurunan' : 'tumbuh'} rata-rata ` +
    `${pendGrowthVal > 0 ? '+' : ''}${pendGrowthVal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% per tahun, ` +
    `sementara jumlah rumah ibadah diproyeksikan berubah ${rumGrowthVal > 0 ? '+' : ''}${rumGrowthVal.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}% per tahun.`;
  const wrappedInsight = doc.splitTextToSize(insightText, contentWidth - 8);
  doc.text(wrappedInsight, marginX + 4, insightY + 11.5);

  drawPdfPageFooters(doc);

  const safeWilayah = String(wilayahLabel || 'Indonesia').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `Analisis_Prediksi_${safeWilayah}_${startYr}_${endYr}.pdf`;
  doc.save(filename);
  return filename;
}

export async function generatePimpinanLaporanStatistikPdf({
  selectedYear,
  wilayahLabel = 'Indonesia',
  summary = null,
  agamaList = [],
  worshipStats = [],
  provinceTableData = [],
  logoSrc
}) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const tahunLabel = selectedYear || new Date().getFullYear();

  await drawKemenagLetterhead(doc, {
    logoSrc,
    title: `LAPORAN STATISTIK KEPENDUDUKAN & RUMAH IBADAH (TAHUN ${tahunLabel})`,
    subtitle: `Wilayah: ${wilayahLabel} • Sumber Data: Database Aktual Kementerian Agama RI`
  });

  // 4 Summary KPI Boxes
  const kpiTop = 44;
  const kpiGap = 3.5;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 16;
  const topAgama = agamaList[0];

  const kpis = [
    {
      label: 'TOTAL PENDUDUK',
      value: summary?.totalPendudukFormatted || `${Number(summary?.totalPenduduk || 0).toLocaleString('id-ID')} Jiwa`,
      sub: summary?.pendudukGrowthFormatted || 'Data aktual tahun berjalan'
    },
    {
      label: 'RUMAH IBADAH',
      value: summary?.totalRumahIbadahFormatted || `${Number(summary?.totalRumahIbadah || 0).toLocaleString('id-ID')} Unit`,
      sub: summary?.rumahGrowthFormatted || 'Total seluruh jenis'
    },
    {
      label: 'RASIO KECUKUPAN',
      value: summary?.rasioKecukupanFormatted || '-',
      sub: summary?.statusKecukupan || 'Jiwa per Rumah Ibadah'
    },
    {
      label: 'AGAMA TERBESAR',
      value: topAgama ? `${topAgama.agama} (${Number(topAgama.percentage || 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%)` : '-',
      sub: topAgama ? `${Number(topAgama.total || 0).toLocaleString('id-ID')} jiwa` : '-'
    }
  ];

  kpis.forEach((kpi, i) => {
    const x = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiTop, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.2);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 2.5, kpiTop + 4.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.4);
    doc.setTextColor(6, 78, 59);
    doc.text(String(kpi.value), x + 2.5, kpiTop + 9.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.1);
    doc.setTextColor(71, 85, 105);
    doc.text(String(kpi.sub).slice(0, 28), x + 2.5, kpiTop + 13.9);
  });

  // 1. Komposisi Rumah Ibadah
  let cursorY = kpiTop + kpiH + 6;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text(`1. Ringkasan Komposisi Rumah Ibadah (${tahunLabel})`, marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    head: [['Jenis Rumah Ibadah', 'Agama Terkait', 'Jumlah (Unit)', 'Persentase']],
    body: worshipStats.map((w) => [
      w.jenis,
      w.jenis === 'Gereja'
        ? `Kristen (${Number(w.protestanTotal || 0).toLocaleString('id-ID')}) & Katolik (${Number(w.katolikTotal || 0).toLocaleString('id-ID')})`
        : w.agama,
      Number(w.total || 0).toLocaleString('id-ID'),
      `${Number(w.percentage || 0).toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.8
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { fontStyle: 'bold', cellWidth: 38 },
      2: { halign: 'right', cellWidth: 30 },
      3: { halign: 'right', cellWidth: 26 }
    }
  });

  // 2. Tabel Ringkasan Statistik per Provinsi
  cursorY = (doc.lastAutoTable?.finalY || cursorY + 35) + 7;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(6, 78, 59);
  doc.text(`2. Ringkasan Statistik per Provinsi (${provinceTableData.length} Wilayah • Tahun ${tahunLabel})`, marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX, bottom: 16 },
    theme: 'grid',
    head: [['No', 'Provinsi', 'Gugus Wilayah', 'Total Penduduk (Jiwa)', 'Rumah Ibadah (Unit)', 'Rasio']],
    body: provinceTableData.map((row) => [
      row.no,
      row.provinsi,
      row.gugus_wilayah || '-',
      Number(row.totalPenduduk || 0).toLocaleString('id-ID'),
      Number(row.totalRumahIbadah || 0).toLocaleString('id-ID'),
      row.rasioFormatted || '-'
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: { top: 1.9, right: 2.5, bottom: 1.9, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      1: { fontStyle: 'bold' },
      2: { cellWidth: 32 },
      3: { halign: 'right', cellWidth: 34 },
      4: { halign: 'right', cellWidth: 30 },
      5: { halign: 'center', cellWidth: 22 }
    }
  });

  drawPdfPageFooters(doc);

  const safeWilayah = String(wilayahLabel || 'Indonesia').replace(/[^a-zA-Z0-9_-]+/g, '_');
  const filename = `Laporan_Statistik_${safeWilayah}_${tahunLabel}.pdf`;
  doc.save(filename);
  return filename;
}

export async function generatePimpinanLogsPdf({
  logsRows = [],
  stats = {},
  filterSummary = 'Semua Periode & Filter',
  logoSrc
}) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4'
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;

  await drawKemenagLetterhead(doc, {
    logoSrc,
    title: 'LAPORAN LOG AKTIVITAS & AUDIT SISTEM',
    subtitle: `Filter: ${filterSummary} • Sumber Data: Audit Trail MySQL Kementerian Agama RI`
  });

  const kpiTop = 44;
  const kpiGap = 4;
  const kpiW = (contentWidth - kpiGap * 2) / 3;
  const kpiH = 15;
  const failedCount = logsRows.filter((r) => r.status === 'Gagal').length;
  const kpis = [
    {
      label: 'TOTAL AKTIVITAS SESUAI FILTER',
      value: `${logsRows.length.toLocaleString('id-ID')} Baris`,
      sub: `Total seluruh rekaman: ${Number(stats?.totalAktivitas ?? logsRows.length).toLocaleString('id-ID')}`
    },
    {
      label: 'AKTIVITAS HARI INI',
      value: `${Number(stats?.aktivitasHariIni ?? 0).toLocaleString('id-ID')} Aktivitas`,
      sub: `Pengguna aktif: ${Number(stats?.aktivitasPengguna ?? 0).toLocaleString('id-ID')} akun`
    },
    {
      label: 'STATUS KEAMANAN & EKSEKUSI',
      value: `${(logsRows.length - failedCount).toLocaleString('id-ID')} Berhasil`,
      sub: `${failedCount.toLocaleString('id-ID')} percobaan gagal`
    }
  ];

  kpis.forEach((kpi, i) => {
    const x = marginX + i * (kpiW + kpiGap);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, kpiTop, kpiW, kpiH, 2, 2, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x + 3, kpiTop + 4.6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(6, 78, 59);
    doc.text(String(kpi.value), x + 3, kpiTop + 9.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.4);
    doc.setTextColor(71, 85, 105);
    doc.text(String(kpi.sub), x + 3, kpiTop + 13.4);
  });

  autoTable(doc, {
    startY: kpiTop + kpiH + 6,
    margin: { left: marginX, right: marginX, bottom: 14 },
    theme: 'grid',
    head: [['No', 'Waktu', 'Pengguna', 'Aktivitas', 'Menu', 'IP Address', 'Status']],
    body: logsRows.map((row, idx) => [
      idx + 1,
      row.waktu || '-',
      row.pengguna || '-',
      row.aktivitas || '-',
      row.menu || '-',
      row.ipAddress || '-',
      row.status || 'Berhasil'
    ]),
    styles: {
      font: 'helvetica',
      fontSize: 7.4,
      cellPadding: { top: 2, right: 2.5, bottom: 2, left: 2.5 },
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      textColor: [30, 41, 59],
      valign: 'middle'
    },
    headStyles: {
      fillColor: [6, 78, 59],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7.6
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252]
    },
    columnStyles: {
      0: { halign: 'center', cellWidth: 11 },
      1: { cellWidth: 33 },
      2: { cellWidth: 32, fontStyle: 'bold' },
      3: { cellWidth: 'auto' },
      4: { cellWidth: 30 },
      5: { halign: 'center', cellWidth: 26 },
      6: { halign: 'center', cellWidth: 22 }
    }
  });

  drawPdfPageFooters(doc);

  const dateTag = new Date().toISOString().slice(0, 10);
  const filename = `Laporan_Log_Aktivitas_${dateTag}.pdf`;
  doc.save(filename);
  return filename;
}
