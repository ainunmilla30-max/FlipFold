import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Printer, Search } from 'lucide-react';
import { db, handleFirestoreError, OperationType, runWithVerifiedTokenRetry } from '../lib/firebase';
import type { AppSettings, LaundryOrder, Outlet, UserProfile } from '../types';
import { formatDateTime, formatMoney, statusColor, statusLabel } from '../types';
import { QrCodeView } from './QrCodeView';

interface CustomerItemsViewProps {
  profile: UserProfile;
  settings: AppSettings;
  outlets: Outlet[];
  orders: LaundryOrder[];
  selectedOutletId: string;
  onSelectOutlet: (id: string) => void;
  onOpenReceipt: (order: LaundryOrder) => void;
}

export const CustomerItemsView: React.FC<CustomerItemsViewProps> = ({
  profile,
  settings,
  outlets,
  orders,
  selectedOutletId,
  onSelectOutlet,
  onOpenReceipt,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [search, setSearch] = useState('');
  const [pickupFilter, setPickupFilter] = useState<'all' | 'pending' | 'picked_up'>('all');
  const [editingOrder, setEditingOrder] = useState<LaundryOrder | null>(null);
  const [editRack, setEditRack] = useState('');
  const [editStains, setEditStains] = useState('');
  const [editContents, setEditContents] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (selectedOutletId !== 'all' && o.outletId !== selectedOutletId) return false;
      if (pickupFilter === 'pending' && o.status === 'picked_up') return false;
      if (pickupFilter === 'picked_up' && o.status !== 'picked_up') return false;
      if (!q) return true;
      return (
        o.customerName.toLowerCase().includes(q) ||
        (o.itemContents || '').toLowerCase().includes(q) ||
        (o.stainNotes || '').toLowerCase().includes(q) ||
        (o.storageLocation || '').toLowerCase().includes(q) ||
        o.barcode.toLowerCase().includes(q) ||
        o.txNumber.toLowerCase().includes(q)
      );
    });
  }, [orders, selectedOutletId, pickupFilter, search]);

  const startEdit = (o: LaundryOrder) => {
    setEditingOrder(o);
    setEditRack(o.storageLocation || '');
    setEditStains(o.stainNotes || '');
    setEditContents(o.itemContents || '');
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingOrder) return;
    try {
      await runWithVerifiedTokenRetry(() =>
        updateDoc(doc(db, 'orders', editingOrder.id), {
          storageLocation: editRack.trim().slice(0, 80),
          stainNotes: editStains.trim().slice(0, 300),
          itemContents: editContents.trim().slice(0, 400),
          updatedAt: serverTimestamp(),
        }),
      );
      setEditingOrder(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `orders/${editingOrder.id}`);
    }
  };

  return (
    <div className="space-y-5 ff-animate-in">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#142033]">Data Barang Pelanggan</h1>
        <p className="text-sm text-[#5A6B82]">
          Catatan isi tas, jumlah potong, keterangan noda, lokasi rak simpan, QR Code, dan status pengambilan.
        </p>
      </div>

      <div className="bg-white border border-[#E2EAF3] rounded-2xl p-4 grid sm:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6B82] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari pelanggan, isi barang, rak, kode QR..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2EAF3] text-xs"
          />
        </div>
        <select
          value={pickupFilter}
          onChange={(e) => setPickupFilter(e.target.value as 'all' | 'pending' | 'picked_up')}
          className="px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
        >
          <option value="all">Semua status pengambilan</option>
          <option value="pending">Belum diambil / dalam proses</option>
          <option value="picked_up">Sudah diambil</option>
        </select>
        {(profile.role === 'administrator' || profile.role === 'manager') && outlets.length > 0 && (
          <select
            value={selectedOutletId}
            onChange={(e) => onSelectOutlet(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
          >
            <option value="all">Semua cabang</option>
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>{o.name}</option>
            ))}
          </select>
        )}
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.length === 0 ? (
          <div className="md:col-span-2 xl:col-span-3 bg-white border border-[#E2EAF3] rounded-2xl p-10 text-center text-sm text-[#5A6B82]">
            Tidak ada data barang pelanggan yang sesuai pencarian.
          </div>
        ) : (
          filtered.map((o) => (
            <div key={o.id} className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4 flex flex-col justify-between">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[#142033]">{o.customerName}</h3>
                    <div className="text-xs text-[#5A6B82] font-mono">
                      {o.txNumber} · {o.outletName || o.outletId}
                    </div>
                  </div>
                  <span className={`text-xs font-semibold shrink-0 ${statusColor(o.status)}`}>
                    {statusLabel(o.status)}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs pt-2 border-t border-[#EEF2F7]">
                  <div>
                    <div className="text-[#5A6B82]">Isi barang</div>
                    <div className="text-[#142033] font-medium mt-0.5">{o.itemContents || 'Paket reguler'}</div>
                  </div>
                  <div>
                    <div className="text-[#5A6B82]">Jumlah</div>
                    <div className="text-[#142033] font-medium tabular-nums mt-0.5">{o.itemQuantity || 1} pcs · {o.weightKg} kg</div>
                  </div>
                  <div>
                    <div className="text-[#5A6B82]">Lokasi rak</div>
                    <div className="text-[#2F80ED] font-semibold mt-0.5">{o.storageLocation || 'Belum ditentukan'}</div>
                  </div>
                  <div>
                    <div className="text-[#5A6B82]">Noda / kerusakan</div>
                    <div className="text-[#142033] mt-0.5">{o.stainNotes || 'Tidak ada'}</div>
                  </div>
                </div>

                <div className="flex justify-center py-2.5 bg-[#F6F9FC] rounded-xl border border-[#E2EAF3]">
                  <QrCodeView value={o.barcode} size={88} />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#EEF2F7] text-xs">
                <div className="text-[#5A6B82] tabular-nums">
                  {formatMoney(o.totalAmount, sym)} · {formatDateTime(o.createdAt)}
                </div>
                <div className="flex items-center gap-1.5">
                  {o.status !== 'picked_up' && (
                    <button
                      type="button"
                      onClick={() => startEdit(o)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#E2EAF3] text-[#142033] font-medium hover:bg-[#EEF5FC]"
                    >
                      Ubah
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onOpenReceipt(o)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E8F2FE] text-[#2F80ED] font-medium hover:opacity-90"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Struk
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {editingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form onSubmit={saveEdit} className="w-full max-w-md bg-white border border-[#E2EAF3] rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#142033]">
              Perbarui detail barang · {editingOrder.txNumber}
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Isi barang</label>
              <input
                type="text"
                value={editContents}
                onChange={(e) => setEditContents(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Lokasi rak / simpan</label>
              <input
                type="text"
                value={editRack}
                onChange={(e) => setEditRack(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Catatan noda atau kerusakan</label>
              <input
                type="text"
                value={editStains}
                onChange={(e) => setEditStains(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-4 py-2 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#5A6B82]"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]"
              >
                Simpan perubahan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
