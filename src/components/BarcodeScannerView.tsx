import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Camera, CameraOff, CheckCircle2, MessageCircle, Printer, Search } from 'lucide-react';
import { db, handleFirestoreError, OperationType, runWithVerifiedTokenRetry } from '../lib/firebase';
import { buildWhatsAppLink } from '../lib/exportUtils';
import type { AppSettings, LaundryOrder, OrderStatus, UserProfile } from '../types';
import { formatMoney, ORDER_STATUSES, statusColor, statusLabel } from '../types';
import { QrCodeView } from './QrCodeView';

interface BarcodeScannerViewProps {
  profile: UserProfile;
  settings: AppSettings;
  orders: LaundryOrder[];
  onOpenReceipt: (order: LaundryOrder) => void;
}

export const BarcodeScannerView: React.FC<BarcodeScannerViewProps> = ({
  profile,
  settings,
  orders,
  onOpenReceipt,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [manualCode, setManualCode] = useState('');
  const [scanning, setScanning] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [matchedOrder, setMatchedOrder] = useState<LaundryOrder | null>(null);
  const [lastScanned, setLastScanned] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const findByCode = (code: string) => {
    const clean = code.trim().toLowerCase();
    setLastScanned(code.trim());
    const found = orders.find(
      (o) =>
        o.barcode.toLowerCase() === clean ||
        o.txNumber.toLowerCase() === clean ||
        o.id.toLowerCase() === clean,
    );
    setMatchedOrder(found || null);
    setNotice(found ? null : `Tidak ditemukan pesanan dengan kode "${code.trim()}".`);
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // abaikan jika sudah tertutup
      }
      scannerRef.current = null;
    }
    setScanning(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    setNotice(null);
    try {
      const instance = new Html5Qrcode('ff-qr-reader', {
        formatsToSupport: [Html5QrcodeSupportedFormats.QR_CODE],
        verbose: false,
      });
      scannerRef.current = instance;
      setScanning(true);
      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => {
          findByCode(decodedText);
          setManualCode(decodedText);
          void stopCamera();
        },
        () => {},
      );
    } catch (err) {
      setScanning(false);
      setCameraError(
        err instanceof Error
          ? `Kamera tidak tersedia: ${err.message}. Silakan ketik kode QR secara manual di bawah.`
          : 'Izin kamera ditolak. Masukkan kode QR secara manual di bawah.',
      );
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  const handleQuickStatus = async (order: LaundryOrder, status: OrderStatus) => {
    try {
      await runWithVerifiedTokenRetry(() =>
        updateDoc(doc(db, 'orders', order.id), {
          status,
          updatedAt: serverTimestamp(),
        }),
      );
      setMatchedOrder({ ...order, status });
      setNotice(`Status ${order.txNumber} diperbarui menjadi "${statusLabel(status)}".`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${order.id}`);
    }
  };

  return (
    <div className="space-y-6 ff-animate-in">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#142033]">Pemindai QR Code</h1>
        <p className="text-sm text-[#5A6B82]">
          Pindai QR Code struk menggunakan kamera ponsel atau laptop, atau cari secara manual.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-[#142033]">Kamera & input manual</h2>
            {!scanning ? (
              <button
                type="button"
                onClick={startCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1] transition-colors"
              >
                <Camera className="w-4 h-4" />
                Nyalakan kamera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#D6455D] text-white text-xs font-semibold hover:bg-[#BC384E] transition-colors"
              >
                <CameraOff className="w-4 h-4" />
                Matikan kamera
              </button>
            )}
          </div>

          <div
            id="ff-qr-reader"
            className="w-full min-h-[240px] rounded-xl bg-[#F6F9FC] border border-dashed border-[#CBD7E6] overflow-hidden flex items-center justify-center text-xs text-[#5A6B82] text-center px-4"
          >
            {!scanning && 'Tekan "Nyalakan kamera" untuk mengaktifkan pemindai QR Code'}
          </div>

          {cameraError && (
            <div className="rounded-lg bg-[#FDF3E3] px-3 py-2 text-xs text-[#9A5D0A]">
              {cameraError}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              findByCode(manualCode);
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#5A6B82] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={manualCode}
                onChange={(e) => setManualCode(e.target.value)}
                placeholder="Ketik kode QR atau no. TX (cth. FF261001PST)"
                className="w-full pl-9 pr-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-lg bg-[#7C5CFA] text-white text-xs font-semibold hover:bg-[#6948E8] whitespace-nowrap"
            >
              Cari pesanan
            </button>
          </form>

          {orders.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <div className="text-[11px] text-[#5A6B82]">Contoh kode QR cepat:</div>
              <div className="flex flex-wrap gap-1.5">
                {orders.slice(0, 4).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => {
                      setManualCode(o.barcode);
                      findByCode(o.barcode);
                    }}
                    className="px-2.5 py-1 rounded-md bg-[#EEF5FC] text-[11px] font-mono text-[#2F80ED] hover:opacity-90"
                  >
                    {o.barcode}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-6 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
          <h2 className="font-display text-sm font-semibold text-[#142033]">Hasil pemindaian</h2>
          {notice && (
            <div className="flex items-center gap-2 rounded-lg bg-[#E7F7F1] px-3 py-2 text-xs text-[#16654D]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}
          {!matchedOrder ? (
            <div className="py-12 text-center space-y-1.5 text-sm text-[#5A6B82]">
              <p className="font-medium text-[#142033]">Menunggu QR Code</p>
              <p className="text-xs">
                {lastScanned ? `Terakhir dipindai: ${lastScanned}` : 'Pindai QR Code struk FlipFold untuk melihat isi barang, rak simpan, dan sisa tagihan.'}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E2EAF3]">
                <div>
                  <div className="font-display text-xl font-semibold text-[#142033]">{matchedOrder.customerName}</div>
                  <div className="text-xs text-[#5A6B82] font-mono">
                    {matchedOrder.txNumber} · {matchedOrder.outletName || matchedOrder.outletId}
                  </div>
                </div>
                <div className={`text-xs font-semibold ${statusColor(matchedOrder.status)}`}>
                  {statusLabel(matchedOrder.status)}
                </div>
              </div>

              <div className="flex justify-center py-3 bg-[#F6F9FC] rounded-xl border border-[#E2EAF3]">
                <QrCodeView value={matchedOrder.barcode} size={128} />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-[#5A6B82]">Isi barang:</span> <span className="text-[#142033] font-medium">{matchedOrder.itemContents || '—'}</span></div>
                <div><span className="text-[#5A6B82]">Jumlah:</span> <span className="text-[#142033] font-medium tabular-nums">{matchedOrder.itemQuantity || 1} pcs</span></div>
                <div><span className="text-[#5A6B82]">Rak simpan:</span> <span className="text-[#142033] font-medium">{matchedOrder.storageLocation || 'Belum ditentukan'}</span></div>
                <div><span className="text-[#5A6B82]">Catatan noda:</span> <span className="text-[#142033] font-medium">{matchedOrder.stainNotes || 'Tidak ada'}</span></div>
                <div><span className="text-[#5A6B82]">Total:</span> <span className="text-[#142033] font-semibold tabular-nums">{formatMoney(matchedOrder.totalAmount, sym)}</span></div>
                <div><span className="text-[#5A6B82]">Sisa bayar:</span> <span className={`font-semibold tabular-nums ${matchedOrder.remainingBalance > 0 ? 'text-[#C97A10]' : 'text-[#16A37A]'}`}>{formatMoney(matchedOrder.remainingBalance, sym)}</span></div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#E2EAF3]">
                <label className="block text-xs font-medium text-[#142033]">Ubah tahap cepat</label>
                <div className="flex flex-wrap gap-1.5">
                  {ORDER_STATUSES.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      disabled={matchedOrder.status === 'picked_up' && profile.role !== 'administrator' && profile.role !== 'manager'}
                      onClick={() => handleQuickStatus(matchedOrder, s.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium border transition-colors ${
                        matchedOrder.status === s.key
                          ? 'bg-[#2F80ED] border-[#2F80ED] text-white'
                          : 'bg-white border-[#E2EAF3] text-[#142033] hover:bg-[#EEF5FC]'
                      }`}
                    >
                      {s.short}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onOpenReceipt(matchedOrder)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]"
                >
                  <Printer className="w-4 h-4" />
                  Cetak struk
                </button>
                <a
                  href={buildWhatsAppLink(
                    matchedOrder.customerPhone,
                    `Halo ${matchedOrder.customerName}, pesanan FlipFold Laundry Anda ${matchedOrder.txNumber} saat ini berstatus ${statusLabel(matchedOrder.status)}. Sisa tagihan: ${formatMoney(matchedOrder.remainingBalance, sym)}.`,
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Kabari WhatsApp
                </a>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
