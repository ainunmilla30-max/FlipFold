import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Building2, MapPin, Phone, Plus } from 'lucide-react';
import { db, handleFirestoreError, OperationType, safeId } from '../lib/firebase';
import type { AppSettings, LaundryOrder, Outlet, SideOrder } from '../types';
import { formatMoney } from '../types';

interface OutletsViewProps {
  settings: AppSettings;
  outlets: Outlet[];
  orders: LaundryOrder[];
  sideOrders: SideOrder[];
}

export const OutletsView: React.FC<OutletsViewProps> = ({
  settings,
  outlets,
  orders,
  sideOrders,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [address, setAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [managerName, setManagerName] = useState('');
  const [openHours, setOpenHours] = useState('08.00 – 21.00');
  const [editing, setEditing] = useState<Outlet | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !code.trim()) return;
    try {
      if (editing) {
        await updateDoc(doc(db, 'outlets', editing.id), {
          name: name.trim(),
          code: code.trim().toUpperCase(),
          address: address.trim(),
          phone: phone.trim(),
          managerName: managerName.trim(),
          openHours: openHours.trim(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const id = safeId('outlet');
        await setDoc(doc(db, 'outlets', id), {
          id,
          name: name.trim(),
          code: code.trim().toUpperCase(),
          address: address.trim(),
          phone: phone.trim(),
          managerName: managerName.trim(),
          openHours: openHours.trim(),
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setEditing(null);
      setName('');
      setCode('');
      setAddress('');
      setPhone('');
      setManagerName('');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'outlets');
    }
  };

  const toggleActive = async (o: Outlet) => {
    try {
      await updateDoc(doc(db, 'outlets', o.id), {
        active: !o.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `outlets/${o.id}`);
    }
  };

  return (
    <div className="space-y-6 ff-animate-in">
      <div>
        <h1 className="font-display text-2xl font-semibold text-[#142033]">Manajemen Multi-Outlet</h1>
        <p className="text-sm text-[#5A6B82]">
          Tambah, ubah, nonaktifkan cabang, dan bandingkan performa penjualan terpusat di setiap outlet.
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6 items-start">
        <form onSubmit={handleSave} className="lg:col-span-4 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#2F80ED]" />
            {editing ? `Ubah ${editing.name}` : 'Tambah outlet baru'}
          </h2>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="Nama outlet" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="Kode (FF-UTR)" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono uppercase" />
            <input type="text" value={openHours} onChange={(e) => setOpenHours(e.target.value)} placeholder="08.00 – 21.00" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
          </div>
          <input type="text" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Alamat lengkap" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
          <div className="grid grid-cols-2 gap-2">
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Nomor telepon" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
            <input type="text" value={managerName} onChange={(e) => setManagerName(e.target.value)} placeholder="Nama manajer" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
          </div>
          <div className="flex gap-2 pt-1">
            <button type="submit" className="flex-1 py-2.5 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]">
              {editing ? 'Simpan perubahan' : 'Buat outlet'}
            </button>
            {editing && (
              <button
                type="button"
                onClick={() => {
                  setEditing(null);
                  setName('');
                  setCode('');
                  setAddress('');
                  setPhone('');
                  setManagerName('');
                }}
                className="px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#5A6B82]"
              >
                Batal
              </button>
            )}
          </div>
        </form>

        <div className="lg:col-span-8 grid sm:grid-cols-2 gap-4">
          {outlets.length === 0 ? (
            <div className="sm:col-span-2 bg-white border border-[#E2EAF3] rounded-2xl p-10 text-center text-sm text-[#5A6B82]">
              Belum ada outlet terdaftar. Tambahkan cabang pertama Anda di sebelah kiri.
            </div>
          ) : (
            outlets.map((o) => {
              const oOrders = orders.filter((x) => x.outletId === o.id);
              const oSide = sideOrders.filter((x) => x.outletId === o.id);
              const rev = oOrders.reduce((s, x) => s + x.totalAmount, 0) + oSide.reduce((s, x) => s + x.totalAmount, 0);
              const kg = oOrders.reduce((s, x) => s + x.weightKg, 0);
              return (
                <div key={o.id} className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5">
                      <div className="w-9 h-9 rounded-lg bg-[#E8F2FE] text-[#2F80ED] flex items-center justify-center shrink-0">
                        <Building2 className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="font-display text-base font-semibold text-[#142033]">{o.name}</h3>
                        <div className="text-xs font-mono text-[#5A6B82]">{o.code} · {o.active ? 'Aktif' : 'Nonaktif'}</div>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-1 text-xs text-[#5A6B82]">
                    {o.address && <div className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 shrink-0" /> {o.address}</div>}
                    {o.phone && <div className="flex items-center gap-1.5"><Phone className="w-3.5 h-3.5 shrink-0" /> {o.phone}</div>}
                    <div>Jam buka: {o.openHours || '—'} · Manajer: {o.managerName || '—'}</div>
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EEF2F7] tabular-nums">
                    <div>
                      <div className="text-[11px] text-[#5A6B82]">Penjualan</div>
                      <div className="text-sm font-semibold text-[#142033] truncate">{formatMoney(rev, sym)}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#5A6B82]">Pesanan</div>
                      <div className="text-sm font-semibold text-[#142033]">{oOrders.length}</div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[#5A6B82]">Berat</div>
                      <div className="text-sm font-semibold text-[#142033]">{kg.toFixed(1)} kg</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(o);
                        setName(o.name);
                        setCode(o.code);
                        setAddress(o.address || '');
                        setPhone(o.phone || '');
                        setManagerName(o.managerName || '');
                        setOpenHours(o.openHours || '');
                      }}
                      className="flex-1 py-2 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC]"
                    >
                      Ubah detail
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(o)}
                      className={`px-3 py-2 rounded-lg text-xs font-medium ${
                        o.active ? 'bg-[#FDECEE] text-[#9E2A3B]' : 'bg-[#E7F7F1] text-[#16654D]'
                      }`}
                    >
                      {o.active ? 'Nonaktifkan' : 'Aktifkan'}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
