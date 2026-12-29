import React, { useState } from 'react';
import { Bluetooth, Check, Coffee, FileDown, MessageCircle, Printer, Wifi, X } from 'lucide-react';
import type { AppSettings, LaundryOrder, SideOrder } from '../types';
import { formatDateTime, formatMoney, paymentMethodLabel, statusLabel } from '../types';
import type { SideBusinessIdentity } from '../lib/sideBusinessTheme';
import { BrandLogoMark } from './BrandLogo';
import { QrCodeView } from './QrCodeView';
import {
  buildWhatsAppLink,
  exportLaundryReceiptPDF,
  exportSideReceiptPDF,
  formatLaundryReceiptText,
  formatSideReceiptText,
} from '../lib/exportUtils';

interface ReceiptModalProps {
  order?: LaundryOrder | null;
  sideOrder?: SideOrder | null;
  settings: AppSettings;
  loginLogoUrl?: string;
  sideIdentity?: SideBusinessIdentity;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  order,
  sideOrder,
  settings,
  loginLogoUrl,
  sideIdentity,
  onClose,
}) => {
  const [printerNotice, setPrinterNotice] = useState<string | null>(null);
  if (!order && !sideOrder) return null;

  const sym = settings.currencySymbol || 'Rp';
  const isLaundry = Boolean(order);
  const laundryLogo = loginLogoUrl || settings.customLogoUrl || '';
  const sideBizName =
    sideIdentity?.businessName?.trim() ||
    settings.sideBusinessName?.trim() ||
    'FlipFold Kafe & Ritel';
  const sideBizLogo = sideIdentity?.logoUrl || settings.sideBusinessLogoUrl || '';

  const handlePrint = (mode: 'browser' | 'bluetooth' | 'wifi') => {
    if (mode === 'bluetooth') {
      const target = settings.bluetoothPrinterName || 'FlipFold BT-80 Thermal';
      setPrinterNotice(`Struk ESC/POS siap untuk printer Bluetooth "${target}". Membuka dialog cetak...`);
      setTimeout(() => window.print(), 280);
    } else if (mode === 'wifi') {
      const host = `${settings.wifiPrinterHost || '192.168.1.50'}:${settings.wifiPrinterPort || 9100}`;
      setPrinterNotice(`Format termal 80mm siap untuk printer Wi-Fi (${host}). Membuka dialog cetak...`);
      setTimeout(() => window.print(), 280);
    } else {
      window.print();
    }
  };

  const handlePDF = async () => {
    if (order) await exportLaundryReceiptPDF(order, settings, laundryLogo);
    else if (sideOrder) await exportSideReceiptPDF(sideOrder, settings, sideBizName, sideBizLogo);
  };

  const waMessage = order
    ? formatLaundryReceiptText(order, settings)
    : sideOrder
      ? formatSideReceiptText(sideOrder, settings, sideBizName)
      : '';
  const waLink = buildWhatsAppLink(order?.customerPhone, waMessage);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 backdrop-blur-[2px] p-4">
      <div className="w-full max-w-md bg-white rounded-2xl border border-[#E2EAF3] shadow-xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2EAF3]">
          <div>
            <h3 className="font-display font-semibold text-[#142033]">
              {isLaundry ? 'Struk Kasir Laundry' : 'Struk Usaha Sampingan'}
            </h3>
            <p className="text-xs text-[#5A6B82]">
              {isLaundry
                ? 'Format termal 80mm dengan logo utama & kode QR'
                : 'Desain struk khusus kafe/ritel dengan logo usaha & kode QR'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC] transition-colors"
            aria-label="Tutup struk"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 bg-[#F6F9FC] flex-1">
          {order ? (
            /* ═══ DESAIN STRUK POS LAUNDRY (Biru bersih + Logo Halaman Login + QR Code) ═══ */
            <div
              id="thermal-receipt-print"
              className="mx-auto w-full max-w-[308px] bg-white rounded-xl overflow-hidden border border-[#CFE0F5] shadow-sm font-mono text-xs text-[#142033]"
            >
              <div className="h-2 bg-gradient-to-r from-[#2F80ED] via-[#5B7CFA] to-[#2F80ED]" />
              <div className="p-4 space-y-2.5">
                <div className="flex flex-col items-center text-center space-y-1.5 pb-2.5 border-b border-dashed border-[#BFD4F0]">
                  {laundryLogo ? (
                    <div className="w-14 h-14 rounded-xl bg-white border border-[#E2EAF3] p-1 flex items-center justify-center overflow-hidden">
                      <img
                        src={laundryLogo}
                        alt={`${settings.appName} logo`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-contain rounded-lg"
                      />
                    </div>
                  ) : (
                    <BrandLogoMark size={50} />
                  )}
                  <div className="font-display text-base font-bold text-[#142033] leading-tight">
                    {settings.appName}
                  </div>
                  <div className="text-[11px] text-[#2F80ED] font-sans font-medium">
                    {settings.tagline}
                  </div>
                  {settings.receiptHeader && (
                    <div className="text-[10px] text-[#5A6B82] font-sans">{settings.receiptHeader}</div>
                  )}
                </div>

                <div className="space-y-1 pb-2.5 border-b border-dashed border-[#BFD4F0] tabular-nums">
                  <div className="flex justify-between"><span>No. TX</span><span className="font-bold text-[#2F80ED]">{order.txNumber}</span></div>
                  <div className="flex justify-between"><span>Outlet</span><span>{order.outletName || order.outletId}</span></div>
                  <div className="flex justify-between"><span>Kasir</span><span>{order.cashierName || 'Staf'}</span></div>
                  <div className="flex justify-between"><span>Tanggal</span><span>{formatDateTime(order.createdAt)}</span></div>
                </div>

                <div className="space-y-1 pb-2.5 border-b border-dashed border-[#BFD4F0] tabular-nums">
                  <div className="flex justify-between font-semibold"><span>Pelanggan</span><span>{order.customerName}</span></div>
                  {order.customerPhone && <div className="flex justify-between"><span>Telepon</span><span>{order.customerPhone}</span></div>}
                  <div className="flex justify-between"><span>Berat</span><span>{order.weightKg} kg</span></div>
                  {order.packageName && (
                    <div className="flex justify-between gap-2"><span className="truncate">{order.packageName}</span><span className="shrink-0">{formatMoney(order.packagePrice || 0, sym)}</span></div>
                  )}
                  {order.monthlyPackageName && (
                    <div className="flex justify-between"><span>Langganan</span><span>{order.monthlyPackageName}</span></div>
                  )}
                  {order.addonsSummary && (
                    <div className="flex justify-between gap-2"><span className="truncate">{order.addonsSummary}</span><span className="shrink-0">{formatMoney(order.addonsTotal || 0, sym)}</span></div>
                  )}
                  {(order.discountAmount || 0) > 0 && (
                    <div className="flex justify-between text-[#16A37A]"><span>Diskon</span><span>-{formatMoney(order.discountAmount || 0, sym)}</span></div>
                  )}
                  {(order.surchargeAmount || 0) > 0 && (
                    <div className="flex justify-between"><span>Tambahan</span><span>+{formatMoney(order.surchargeAmount || 0, sym)}</span></div>
                  )}
                </div>

                <div className="space-y-1 rounded-lg bg-[#F3F8FF] border border-[#DCEBFC] p-2.5 tabular-nums">
                  <div className="flex justify-between text-sm font-bold text-[#142033]">
                    <span>TOTAL</span>
                    <span className="text-[#2F80ED]">{formatMoney(order.totalAmount, sym)}</span>
                  </div>
                  <div className="flex justify-between"><span>Dibayar ({order.paymentType === 'dp' ? 'DP' : 'Lunas'})</span><span>{formatMoney(order.paidAmount, sym)}</span></div>
                  <div className="flex justify-between font-semibold">
                    <span>Sisa</span>
                    <span className={order.remainingBalance > 0 ? 'text-[#C97A10]' : 'text-[#16A37A]'}>
                      {order.remainingBalance > 0 ? formatMoney(order.remainingBalance, sym) : 'Lunas'}
                    </span>
                  </div>
                </div>

                <div className="space-y-1 pb-2 border-b border-dashed border-[#BFD4F0] text-[11px]">
                  <div className="flex justify-between"><span>Metode</span><span>{paymentMethodLabel(order.paymentMethod)}</span></div>
                  <div className="flex justify-between"><span>Status</span><span className="font-semibold">{statusLabel(order.status)}</span></div>
                  {order.storageLocation && <div className="flex justify-between"><span>Rak</span><span>{order.storageLocation}</span></div>}
                  {order.estimatedCompletion && <div className="flex justify-between"><span>Est. selesai</span><span>{order.estimatedCompletion}</span></div>}
                </div>

                <div className="pt-1 flex justify-center">
                  <QrCodeView
                    value={order.barcode || order.txNumber}
                    size={112}
                    darkColor="#142033"
                    label="Pindai QR untuk cek status & pengambilan"
                  />
                </div>

                <p className="text-center text-[10px] font-sans text-[#5A6B82] pt-2 border-t border-dashed border-[#BFD4F0]">
                  {settings.receiptFooter || 'Terima kasih telah memilih FlipFold Laundry!'}
                </p>
              </div>
            </div>
          ) : sideOrder ? (
            /* ═══ DESAIN STRUK POS USAHA SAMPINGAN (Ungu-Hangat + Logo Kustom + QR Code) ═══ */
            <div
              id="thermal-receipt-print"
              className="mx-auto w-full max-w-[308px] bg-white rounded-xl overflow-hidden border border-[#DDD4FF] shadow-sm text-xs text-[#142033]"
            >
              <div className="bg-gradient-to-br from-[#5B3DF5] to-[#8C6BFF] px-4 py-4 text-center text-white space-y-2">
                <div className="flex justify-center">
                  {sideBizLogo ? (
                    <div className="w-14 h-14 rounded-full bg-white p-1 border-2 border-white/80 flex items-center justify-center overflow-hidden shadow-sm">
                      <img
                        src={sideBizLogo}
                        alt={sideBizName}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover rounded-full"
                      />
                    </div>
                  ) : (
                    <div className="w-12 h-12 rounded-full bg-white/20 border border-white/40 flex items-center justify-center">
                      <Coffee className="w-6 h-6 text-white" />
                    </div>
                  )}
                </div>
                <div>
                  <div className="font-display text-base font-bold leading-tight">{sideBizName}</div>
                  <div className="text-[10px] tracking-widest uppercase text-white/85 mt-0.5">
                    Struk Usaha Sampingan
                  </div>
                </div>
              </div>

              <div className="p-4 space-y-3">
                <div className="grid grid-cols-2 gap-y-1 text-[11px] pb-2.5 border-b border-dotted border-[#CFC4F7]">
                  <span className="text-[#5A6B82]">No. Struk</span>
                  <span className="text-right font-mono font-semibold text-[#5B3DF5]">{sideOrder.txNumber}</span>
                  <span className="text-[#5A6B82]">Outlet</span>
                  <span className="text-right font-medium">{sideOrder.outletName || sideOrder.outletId}</span>
                  <span className="text-[#5A6B82]">Kasir</span>
                  <span className="text-right">{sideOrder.cashierName || 'Staf'}</span>
                  <span className="text-[#5A6B82]">Pelanggan</span>
                  <span className="text-right">{sideOrder.customerName || 'Pelanggan Umum'}</span>
                  <span className="text-[#5A6B82]">Waktu</span>
                  <span className="text-right tabular-nums">{formatDateTime(sideOrder.createdAt)}</span>
                </div>

                <div className="rounded-lg bg-[#F7F4FF] border border-[#E6DFFF] p-3 space-y-1.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#5B3DF5]">
                    Pesanan ({sideOrder.itemCount} item)
                  </div>
                  <div className="text-xs leading-relaxed text-[#142033] font-medium">
                    {sideOrder.itemsSummary}
                  </div>
                </div>

                <div className="space-y-1.5 pb-2.5 border-b border-dotted border-[#CFC4F7] tabular-nums">
                  {typeof sideOrder.subtotal === 'number' && (
                    <div className="flex justify-between text-[11px] text-[#5A6B82]">
                      <span>Subtotal</span>
                      <span>{formatMoney(sideOrder.subtotal, sym)}</span>
                    </div>
                  )}
                  {(sideOrder.discountAmount || 0) > 0 && (
                    <div className="flex justify-between text-[11px] text-[#16A37A]">
                      <span>Diskon</span>
                      <span>-{formatMoney(sideOrder.discountAmount || 0, sym)}</span>
                    </div>
                  )}
                  <div className="flex justify-between items-baseline text-sm font-bold pt-1">
                    <span>TOTAL BAYAR</span>
                    <span className="text-[#5B3DF5] text-base">{formatMoney(sideOrder.totalAmount, sym)}</span>
                  </div>
                  <div className="flex justify-between text-[11px]">
                    <span className="text-[#5A6B82]">Metode Pembayaran</span>
                    <span className="font-semibold">{paymentMethodLabel(sideOrder.paymentMethod)}</span>
                  </div>
                </div>

                <div className="flex justify-center pt-0.5">
                  <QrCodeView
                    value={sideOrder.txNumber}
                    size={104}
                    darkColor="#4C2EC4"
                    label="Kode QR transaksi usaha sampingan"
                  />
                </div>

                <p className="text-center text-[10px] text-[#5A6B82] pt-2 border-t border-dotted border-[#CFC4F7] italic">
                  Terima kasih & selamat menikmati!
                </p>
              </div>
            </div>
          ) : null}

          {printerNotice && (
            <div className="mt-3 flex items-start gap-2 rounded-lg bg-[#E7F7F1] px-3 py-2 text-xs text-[#16654D]">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{printerNotice}</span>
            </div>
          )}
        </div>

        <div className="p-4 bg-white border-t border-[#E2EAF3] grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handlePrint('bluetooth')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] transition-colors whitespace-nowrap"
          >
            <Bluetooth className="w-3.5 h-3.5 text-[#2F80ED]" />
            Cetak Bluetooth
          </button>
          <button
            type="button"
            onClick={() => handlePrint('wifi')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] transition-colors whitespace-nowrap"
          >
            <Wifi className="w-3.5 h-3.5 text-[#7C5CFA]" />
            Cetak Wi-Fi
          </button>
          <button
            type="button"
            onClick={handlePDF}
            className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium text-white transition-colors whitespace-nowrap ${
              isLaundry ? 'bg-[#2F80ED] hover:bg-[#256BD1]' : 'bg-[#7C5CFA] hover:bg-[#6948E8]'
            }`}
          >
            <FileDown className="w-3.5 h-3.5" />
            Simpan PDF
          </button>
          <a
            href={waLink}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-lg bg-[#16A37A] text-xs font-medium text-white hover:bg-[#128765] transition-colors whitespace-nowrap"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            Kirim WhatsApp
          </a>
          <button
            type="button"
            onClick={() => handlePrint('browser')}
            className="col-span-2 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium text-[#5A6B82] hover:bg-[#F6F9FC] transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak standar browser
          </button>
        </div>
      </div>
    </div>
  );
};
