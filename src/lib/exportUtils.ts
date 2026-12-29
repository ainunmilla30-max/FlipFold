import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import QRCode from 'qrcode';
import * as XLSX from 'xlsx';
import type { AppSettings, LaundryOrder, SideOrder } from '../types';
import { formatDateTime, formatMoney, paymentMethodLabel, statusLabel } from '../types';

export function buildWhatsAppLink(phone: string | undefined, message: string): string {
  let cleanPhone = (phone || '').replace(/[^\d]/g, '');
  if (cleanPhone.startsWith('0')) {
    cleanPhone = `62${cleanPhone.slice(1)}`;
  }
  const encoded = encodeURIComponent(message);
  return cleanPhone ? `https://wa.me/${cleanPhone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function formatLaundryReceiptText(order: LaundryOrder, settings: AppSettings): string {
  const sym = settings.currencySymbol || 'Rp';
  const lines = [
    settings.appName || 'FlipFold Laundry',
    settings.tagline || 'Clean. Folded. Delivered.',
    settings.receiptHeader ? settings.receiptHeader : '',
    '--------------------------------',
    `No. Transaksi: ${order.txNumber}`,
    `Kode QR: ${order.barcode}`,
    `Cabang: ${order.outletName || order.outletId}`,
    `Kasir: ${order.cashierName || 'Staf'}`,
    `Tanggal: ${formatDateTime(order.createdAt)}`,
    '--------------------------------',
    `Pelanggan: ${order.customerName}`,
    order.customerPhone ? `Telepon: ${order.customerPhone}` : '',
    `Berat: ${order.weightKg} kg`,
    order.packageName ? `Paket: ${order.packageName} (${formatMoney(order.packagePrice || 0, sym)})` : '',
    order.monthlyPackageName ? `Paket Bulanan: ${order.monthlyPackageName}` : '',
    order.addonsSummary ? `Tambahan: ${order.addonsSummary} (${formatMoney(order.addonsTotal || 0, sym)})` : '',
    order.discountAmount ? `Diskon: -${formatMoney(order.discountAmount, sym)}` : '',
    order.surchargeAmount ? `Biaya Tambahan: +${formatMoney(order.surchargeAmount, sym)}` : '',
    '--------------------------------',
    `TOTAL: ${formatMoney(order.totalAmount, sym)}`,
    `Dibayar (${order.paymentType === 'dp' ? 'DP' : 'Lunas'} · ${paymentMethodLabel(order.paymentMethod)}): ${formatMoney(order.paidAmount, sym)}`,
    `Sisa Tagihan: ${formatMoney(order.remainingBalance, sym)}`,
    `Status: ${statusLabel(order.status)}`,
    order.storageLocation ? `Rak/Lokasi: ${order.storageLocation}` : '',
    order.estimatedCompletion ? `Est. Selesai: ${order.estimatedCompletion}` : '',
    order.notes ? `Catatan: ${order.notes}` : '',
    '--------------------------------',
    settings.receiptFooter || 'Terima kasih telah memilih FlipFold Laundry!',
  ];
  return lines.filter(Boolean).join('\n');
}

export function formatSideReceiptText(
  order: SideOrder,
  settings: AppSettings,
  sideBusinessName?: string,
): string {
  const sym = settings.currencySymbol || 'Rp';
  const bizName = sideBusinessName?.trim() || settings.sideBusinessName?.trim() || 'FlipFold Kafe & Ritel';
  const lines = [
    bizName,
    'Struk Kasir · Usaha Sampingan',
    '================================',
    `No. Transaksi: ${order.txNumber}`,
    `Cabang: ${order.outletName || order.outletId}`,
    `Kasir: ${order.cashierName || 'Staf'}`,
    `Tanggal: ${formatDateTime(order.createdAt)}`,
    order.customerName ? `Pelanggan: ${order.customerName}` : '',
    '================================',
    order.itemsSummary,
    '================================',
    `Subtotal: ${formatMoney(order.subtotal ?? order.totalAmount, sym)}`,
    order.discountAmount ? `Diskon: -${formatMoney(order.discountAmount, sym)}` : '',
    `TOTAL: ${formatMoney(order.totalAmount, sym)}`,
    `Pembayaran: ${paymentMethodLabel(order.paymentMethod)}`,
    '================================',
    'Terima kasih & selamat menikmati!',
  ];
  return lines.filter(Boolean).join('\n');
}

async function generatePdfQrDataUrl(value: string, dark = '#142033'): Promise<string | null> {
  try {
    return await QRCode.toDataURL(value, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark, light: '#FFFFFF' },
    });
  } catch {
    return null;
  }
}

export async function exportLaundryReceiptPDF(
  order: LaundryOrder,
  settings: AppSettings,
  logoDataUrl?: string,
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: [80, 210] });
  const sym = settings.currencySymbol || 'Rp';

  // Blue accent header bar (Laundry POS identity)
  doc.setFillColor(47, 128, 237);
  doc.rect(0, 0, 80, 4, 'F');

  let y = 10;
  if (logoDataUrl && logoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = logoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(logoDataUrl, fmt, 32, y, 16, 16);
      y += 20;
    } catch {
      // skip logo if image format unsupported
    }
  }

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(20, 32, 51);
  doc.text(settings.appName || 'FlipFold Laundry', 40, y, { align: 'center' });
  y += 4.5;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(90, 107, 130);
  doc.text(settings.tagline || 'Clean. Folded. Delivered.', 40, y, { align: 'center' });
  y += 5;
  doc.setDrawColor(190, 214, 248);
  doc.line(6, y, 74, y);
  y += 5;

  doc.setTextColor(20, 32, 51);
  const row = (label: string, val: string, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal');
    doc.setFontSize(8);
    doc.text(label, 6, y);
    doc.text(val, 74, y, { align: 'right' });
    y += 4.4;
  };

  row('No. Transaksi', order.txNumber, true);
  row('Cabang', order.outletName || order.outletId);
  row('Kasir', order.cashierName || 'Staf');
  row('Tanggal', formatDateTime(order.createdAt));
  y += 1.5;
  doc.line(6, y, 74, y);
  y += 4.5;

  row('Pelanggan', order.customerName, true);
  if (order.customerPhone) row('Telepon', order.customerPhone);
  row('Berat', `${order.weightKg} kg`);
  if (order.packageName) row(order.packageName, formatMoney(order.packagePrice || 0, sym));
  if (order.monthlyPackageName) row('Paket Bulanan', order.monthlyPackageName);
  if (order.addonsTotal) row('Tambahan', formatMoney(order.addonsTotal, sym));
  if (order.discountAmount) row('Diskon', `-${formatMoney(order.discountAmount, sym)}`);
  if (order.surchargeAmount) row('Biaya Tambahan', `+${formatMoney(order.surchargeAmount, sym)}`);
  y += 1.5;
  doc.line(6, y, 74, y);
  y += 4.8;

  row('TOTAL', formatMoney(order.totalAmount, sym), true);
  row(`Dibayar (${order.paymentType === 'dp' ? 'DP' : 'Lunas'})`, formatMoney(order.paidAmount, sym));
  row('Sisa Tagihan', formatMoney(order.remainingBalance, sym));
  row('Metode', paymentMethodLabel(order.paymentMethod));
  row('Status', statusLabel(order.status));
  if (order.storageLocation) row('Rak', order.storageLocation);
  if (order.estimatedCompletion) row('Est. Selesai', order.estimatedCompletion);

  const qrUrl = await generatePdfQrDataUrl(order.barcode || order.txNumber, '#142033');
  if (qrUrl) {
    y += 3;
    doc.addImage(qrUrl, 'PNG', 26, y, 28, 28);
    y += 31;
    doc.setFontSize(7.5);
    doc.setFont('courier', 'bold');
    doc.text(order.barcode || order.txNumber, 40, y, { align: 'center' });
    y += 4;
  }

  y += 2;
  doc.setFontSize(7.2);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(90, 107, 130);
  doc.text(settings.receiptFooter || 'Terima kasih telah memilih FlipFold Laundry!', 40, y, { align: 'center', maxWidth: 68 });

  doc.save(`${order.txNumber}.pdf`);
}

export async function exportSideReceiptPDF(
  order: SideOrder,
  settings: AppSettings,
  sideBusinessName?: string,
  sideLogoDataUrl?: string,
): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: [80, 175] });
  const sym = settings.currencySymbol || 'Rp';
  const bizName = sideBusinessName?.trim() || settings.sideBusinessName?.trim() || 'FlipFold Kafe & Ritel';

  // Purple accent header block (distinct Side-Business POS identity)
  doc.setFillColor(124, 92, 250);
  doc.rect(0, 0, 80, 5, 'F');

  let y = 11;
  if (sideLogoDataUrl && sideLogoDataUrl.startsWith('data:image/')) {
    try {
      const fmt = sideLogoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
      doc.addImage(sideLogoDataUrl, fmt, 32, y, 16, 16);
      y += 20;
    } catch {
      // skip logo if unsupported
    }
  }

  doc.setFontSize(13);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(76, 46, 196);
  doc.text(bizName, 40, y, { align: 'center', maxWidth: 68 });
  y += 5;
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(90, 107, 130);
  doc.text('STRUK USAHA SAMPINGAN', 40, y, { align: 'center' });
  y += 5;
  doc.setDrawColor(214, 204, 255);
  doc.line(6, y, 74, y);
  y += 5;

  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(20, 32, 51);
  doc.text(`No. Transaksi: ${order.txNumber}`, 6, y);
  y += 4.5;
  doc.text(`Cabang: ${order.outletName || order.outletId}`, 6, y);
  y += 4.5;
  doc.text(`Kasir: ${order.cashierName || 'Staf'}`, 6, y);
  y += 4.5;
  doc.text(`Tanggal: ${formatDateTime(order.createdAt)}`, 6, y);
  if (order.customerName) {
    y += 4.5;
    doc.text(`Pelanggan: ${order.customerName}`, 6, y);
  }
  y += 5;
  doc.line(6, y, 74, y);
  y += 5;

  const wrapped = doc.splitTextToSize(order.itemsSummary, 68);
  doc.text(wrapped, 6, y);
  y += wrapped.length * 4.5 + 3;
  doc.line(6, y, 74, y);
  y += 5;

  if (order.discountAmount && order.discountAmount > 0) {
    doc.text(`Subtotal: ${formatMoney(order.subtotal ?? order.totalAmount, sym)}`, 6, y);
    y += 4.5;
    doc.text(`Diskon: -${formatMoney(order.discountAmount, sym)}`, 6, y);
    y += 4.5;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`TOTAL: ${formatMoney(order.totalAmount, sym)}`, 6, y);
  y += 5;
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Pembayaran: ${paymentMethodLabel(order.paymentMethod)}`, 6, y);

  const qrUrl = await generatePdfQrDataUrl(order.txNumber, '#4C2EC4');
  if (qrUrl) {
    y += 5;
    doc.addImage(qrUrl, 'PNG', 26, y, 26, 26);
    y += 29;
    doc.setFontSize(7.5);
    doc.setFont('courier', 'bold');
    doc.text(order.txNumber, 40, y, { align: 'center' });
    y += 5;
  } else {
    y += 8;
  }

  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'italic');
  doc.setTextColor(90, 107, 130);
  doc.text('Terima kasih & selamat menikmati!', 40, y, { align: 'center' });
  doc.save(`${order.txNumber}.pdf`);
}

export interface ReportExportSummary {
  title: string;
  rangeLabel: string;
  outletLabel: string;
  currencySymbol: string;
  totalSales: number;
  totalCash: number;
  fullPaidCount: number;
  dpCount: number;
  remainingBalance: number;
  totalWeightKg: number;
  sideSales: number;
  orders: LaundryOrder[];
  sideOrders: SideOrder[];
}

export function exportReportPDF(summary: ReportExportSummary): void {
  const doc = new jsPDF({ orientation: 'landscape' });
  const sym = summary.currencySymbol || 'Rp';

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.text(summary.title, 14, 16);
  doc.setFontSize(9.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`Periode: ${summary.rangeLabel}  |  Cabang: ${summary.outletLabel}  |  Dibuat: ${new Date().toLocaleString('id-ID')}`, 14, 22);

  autoTable(doc, {
    startY: 28,
    head: [['Total Penjualan Laundry', 'Kas Diterima', 'Order Lunas', 'Order DP', 'Sisa Tagihan', 'Total Berat', 'Penjualan Sampingan']],
    body: [[
      formatMoney(summary.totalSales, sym),
      formatMoney(summary.totalCash, sym),
      String(summary.fullPaidCount),
      String(summary.dpCount),
      formatMoney(summary.remainingBalance, sym),
      `${summary.totalWeightKg.toFixed(1)} kg`,
      formatMoney(summary.sideSales, sym),
    ]],
    theme: 'grid',
    headStyles: { fillColor: [47, 128, 237] },
  });

  const afterKpi = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 50;

  autoTable(doc, {
    startY: afterKpi + 8,
    head: [['No. TX', 'Cabang', 'Pelanggan', 'Paket', 'Berat (kg)', 'Total', 'Dibayar', 'Sisa', 'Metode', 'Status']],
    body: summary.orders.map((o) => [
      o.txNumber,
      o.outletName || o.outletId,
      o.customerName,
      o.packageName || o.monthlyPackageName || 'Reguler',
      o.weightKg.toFixed(1),
      formatMoney(o.totalAmount, sym),
      formatMoney(o.paidAmount, sym),
      formatMoney(o.remainingBalance, sym),
      paymentMethodLabel(o.paymentMethod),
      statusLabel(o.status),
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [124, 92, 250] },
  });

  doc.save(`Laporan_FlipFold_${summary.rangeLabel.replace(/\s+/g, '_')}.pdf`);
}

export function exportReportExcel(summary: ReportExportSummary): void {
  const wb = XLSX.utils.book_new();
  const kpiSheet = XLSX.utils.json_to_sheet([
    { Metrik: 'Periode Laporan', Nilai: summary.rangeLabel },
    { Metrik: 'Cabang', Nilai: summary.outletLabel },
    { Metrik: 'Total Penjualan Laundry (IDR)', Nilai: summary.totalSales },
    { Metrik: 'Total Kas Diterima (IDR)', Nilai: summary.totalCash },
    { Metrik: 'Pesanan Lunas', Nilai: summary.fullPaidCount },
    { Metrik: 'Pesanan DP / Sebagian', Nilai: summary.dpCount },
    { Metrik: 'Sisa Tagihan (IDR)', Nilai: summary.remainingBalance },
    { Metrik: 'Total Berat Laundry (kg)', Nilai: summary.totalWeightKg },
    { Metrik: 'Penjualan Bisnis Sampingan (IDR)', Nilai: summary.sideSales },
  ]);
  XLSX.utils.book_append_sheet(wb, kpiSheet, 'Ringkasan');

  const ordersSheet = XLSX.utils.json_to_sheet(
    summary.orders.map((o) => ({
      NoTransaksi: o.txNumber,
      Barcode: o.barcode,
      Cabang: o.outletName || o.outletId,
      Kasir: o.cashierName || '',
      Pelanggan: o.customerName,
      Telepon: o.customerPhone || '',
      Paket: o.packageName || o.monthlyPackageName || '',
      BeratKg: o.weightKg,
      Total: o.totalAmount,
      JenisBayar: o.paymentType === 'dp' ? 'DP' : 'Lunas',
      Dibayar: o.paidAmount,
      SisaTagihan: o.remainingBalance,
      MetodeBayar: paymentMethodLabel(o.paymentMethod),
      StatusBayar: o.paymentStatus,
      StatusLaundry: statusLabel(o.status),
      RakSimpan: o.storageLocation || '',
    })),
  );
  XLSX.utils.book_append_sheet(wb, ordersSheet, 'Pesanan Laundry');

  const sideSheet = XLSX.utils.json_to_sheet(
    summary.sideOrders.map((s) => ({
      NoTransaksi: s.txNumber,
      Cabang: s.outletName || s.outletId,
      Kasir: s.cashierName || '',
      Pelanggan: s.customerName || 'Pelanggan Umum',
      Item: s.itemsSummary,
      Jumlah: s.itemCount,
      Total: s.totalAmount,
      MetodeBayar: paymentMethodLabel(s.paymentMethod),
    })),
  );
  XLSX.utils.book_append_sheet(wb, sideSheet, 'Bisnis Sampingan');

  XLSX.writeFile(wb, `Laporan_FlipFold_${summary.rangeLabel.replace(/\s+/g, '_')}.xlsx`);
}

export function downloadJSONBackup(payload: Record<string, unknown>): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cadangan-flipfold-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Mengompresi file gambar menjadi DataURL JPEG ringan untuk Firestore (< 200KB).
 */
export function compressImageToDataUrl(file: File, maxDim = 640, quality = 0.65): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Gagal menginisialisasi kanvas'));
        ctx.drawImage(img, 0, 0, w, h);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.onerror = () => reject(new Error('File gambar tidak valid'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file'));
    reader.readAsDataURL(file);
  });
}
