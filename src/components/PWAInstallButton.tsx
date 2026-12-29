import React, { useState } from 'react';
import { Download, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#7C5CFA] text-white font-medium hover:bg-[#6948E8] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-xs w-full'
        }`}
      >
        <Download className="w-3.5 h-3.5" />
        Pasang aplikasi Android
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-lg border border-[#E2EAF3] bg-white text-[#142033] font-medium hover:bg-[#EEF5FC] transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'px-3 py-2 text-xs' : 'px-3.5 py-2 text-xs w-full'
        }`}
      >
        <Smartphone className="w-3.5 h-3.5 text-[#7C5CFA]" />
        {isIOS ? 'Pasang di iOS' : 'Unduh aplikasi HP'}
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-sm rounded-2xl bg-white border border-[#E2EAF3] p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display font-semibold text-[#142033]">Pasang Aplikasi FlipFold</h3>
                <p className="text-xs text-[#5A6B82] mt-0.5">Tampilan layar penuh di Android, tablet, atau iOS</p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]"
                aria-label="Tutup panduan instalasi"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="text-sm text-[#142033] space-y-2 list-decimal list-inside">
                <li>Ketuk tombol <strong>Bagikan</strong> di Safari.</li>
                <li>Gulir lalu pilih <strong>Tambahkan ke Layar Utama</strong>.</li>
                <li>Ketuk <strong>Tambah</strong> untuk membuka FlipFold.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[#142033] space-y-2 list-decimal list-inside">
                <li>Buka FlipFold Laundry di Chrome atau Edge pada Android.</li>
                <li>Ketuk menu peramban (<strong>⋮</strong>) di pojok kanan atas.</li>
                <li>Pilih <strong>Instal aplikasi</strong> atau <strong>Tambahkan ke layar utama</strong>.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-lg bg-[#2F80ED] text-white text-sm font-medium hover:bg-[#256BD1] transition-colors"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;
  return (
    <div className="fixed bottom-20 md:bottom-5 left-4 z-50 flex items-center gap-2 rounded-lg bg-[#C97A10] px-3 py-2 text-xs font-medium text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5" />
      Mode luring — menampilkan data tersimpan
    </div>
  );
};
