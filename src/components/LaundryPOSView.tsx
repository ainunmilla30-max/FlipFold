import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Camera, CheckCircle2, MessageCircle, QrCode, Receipt, Trash2 } from 'lucide-react';
import { db, ensureFreshVerifiedToken, handleFirestoreError, OperationType, safeId } from '../lib/firebase';
import { buildWhatsAppLink, compressImageToDataUrl, formatLaundryReceiptText } from '../lib/exportUtils';
import type {
  AppSettings,
  CatalogItem,
  LaundryOrder,
  Outlet,
  PaymentMethod,
  PaymentType,
  UserProfile,
} from '../types';
import { formatMoney, PAYMENT_METHODS } from '../types';
import { BarcodeView } from './BarcodeView';

interface LaundryPOSViewProps {
  profile: UserProfile;
  settings: AppSettings;
  outlets: Outlet[];
  catalog: CatalogItem[];
  onOrderCreated: (order: LaundryOrder) => void;
}

export const LaundryPOSView: React.FC<LaundryPOSViewProps> = ({
  profile,
  settings,
  outlets,
  catalog,
  onOrderCreated,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const activeCatalog = catalog.filter((c) => c.active);
  const packages = activeCatalog.filter((c) => c.kind === 'package');
  const monthlyPlans = activeCatalog.filter((c) => c.kind === 'monthly');
  const addons = activeCatalog.filter((c) => c.kind === 'addon');
  const discounts = activeCatalog.filter((c) => c.kind === 'discount');
  const surcharges = activeCatalog.filter((c) => c.kind === 'surcharge');

  const defaultOutlet =
    outlets.find((o) => o.id === profile.outletId)?.id || outlets[0]?.id || profile.outletId || 'outlet-main';

  const [outletId, setOutletId] = useState(defaultOutlet);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [weightKg, setWeightKg] = useState('4.5');
  const [packageId, setPackageId] = useState(packages[0]?.id || '');
  const [monthlyId, setMonthlyId] = useState('');
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [selectedDiscountId, setSelectedDiscountId] = useState('');
  const [selectedSurchargeId, setSelectedSurchargeId] = useState('');
  const [requests, setRequests] = useState('');
  const [notes, setNotes] = useState('');
  const [itemContents, setItemContents] = useState('');
  const [itemQuantity, setItemQuantity] = useState('1');
  const [stainNotes, setStainNotes] = useState('');
  const [storageLocation, setStorageLocation] = useState('');
  const [estimatedCompletion, setEstimatedCompletion] = useState('');
  const [paymentType, setPaymentType] = useState<PaymentType>('full');
  const [dpAmount, setDpAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<LaundryOrder | null>(null);

  const [previewTx] = useState(() => {
    const num = Math.floor(1000 + Math.random() * 9000);
    return {
      txNumber: `FF-${new Date().getFullYear()}-${num}`,
      barcode: `FF${String(new Date().getFullYear()).slice(2)}${num}${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    };
  });

  const weight = Math.max(0, parseFloat(weightKg) || 0);
  const chosenPkg = packages.find((p) => p.id === (packageId || packages[0]?.id));
  const chosenMonthly = monthlyPlans.find((m) => m.id === monthlyId);
  const chosenAddons = addons.filter((a) => selectedAddons.includes(a.id));
  const chosenDiscount = discounts.find((d) => d.id === selectedDiscountId);
  const chosenSurcharge = surcharges.find((s) => s.id === selectedSurchargeId);

  const pricing = useMemo(() => {
    const pkgBase = chosenMonthly
      ? chosenMonthly.price
      : chosenPkg
        ? chosenPkg.unit === 'kg'
          ? chosenPkg.price * weight
          : chosenPkg.price
        : weight * 8000;
    const addonsTotal = chosenAddons.reduce((s, a) => s + a.price, 0);
    const subtotal = pkgBase + addonsTotal;
    const discountAmount = chosenDiscount
      ? chosenDiscount.unit === 'percent'
        ? (subtotal * chosenDiscount.price) / 100
        : chosenDiscount.price
      : 0;
    const surchargeAmount = chosenSurcharge ? chosenSurcharge.price : 0;
    const totalAmount = Math.max(0, Math.round(subtotal - discountAmount + surchargeAmount));
    const paidAmount =
      paymentType === 'full'
        ? totalAmount
        : Math.min(totalAmount, Math.max(0, Math.round(parseFloat(dpAmount) || 0)));
    const remainingBalance = Math.max(0, Math.round(totalAmount - paidAmount));
    const paymentStatus =
      remainingBalance <= 0 ? 'paid' : paidAmount > 0 ? 'partial' : 'unpaid';

    return {
      pkgBase: Math.round(pkgBase),
      addonsTotal: Math.round(addonsTotal),
      subtotal: Math.round(subtotal),
      discountAmount: Math.round(discountAmount),
      surchargeAmount: Math.round(surchargeAmount),
      totalAmount,
      paidAmount,
      remainingBalance,
      paymentStatus: paymentStatus as 'paid' | 'partial' | 'unpaid',
    };
  }, [chosenPkg, chosenMonthly, chosenAddons, chosenDiscount, chosenSurcharge, weight, paymentType, dpAmount]);

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageToDataUrl(file, 640, 0.65);
      if (compressed.length > 240000) {
        setError('Ukuran gambar terlalu besar setelah dikompres. Pilih foto lain.');
        return;
      }
      setPhotoDataUrl(compressed);
      setError(null);
    } catch {
      setError('Gagal memproses foto yang dipilih.');
    }
  };

  const defaultEstimate = () => {
    const hours = chosenPkg?.durationHours || 24;
    const d = new Date(Date.now() + hours * 3600 * 1000);
    return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);
    if (!customerName.trim()) {
      setError('Nama pelanggan wajib diisi.');
      return;
    }
    if (weight <= 0 && !chosenMonthly) {
      setError('Masukkan berat cucian (kg) yang valid.');
      return;
    }

    setSubmitting(true);
    const id = safeId('ord');
    const selectedOutlet = outlets.find((o) => o.id === outletId);
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const txNumber = `FF-${new Date().getFullYear()}-${randSuffix}`;
    const codeTag = (selectedOutlet?.code || 'FF').replace(/[^A-Z0-9]/gi, '').slice(0, 4).toUpperCase();
    const barcode = `FF${String(new Date().getFullYear()).slice(2)}${randSuffix}${codeTag}`;

    const orderPayload: Omit<LaundryOrder, 'createdAt' | 'updatedAt'> = {
      id,
      txNumber: txNumber.slice(0, 48),
      barcode: barcode.slice(0, 48),
      outletId: (selectedOutlet?.id || outletId || 'outlet-main').slice(0, 128),
      outletName: (selectedOutlet?.name || 'Cabang Utama').slice(0, 100),
      cashierUid: profile.uid,
      cashierName: (profile.displayName || 'Kasir').slice(0, 100),
      customerName: customerName.trim().slice(0, 120),
      customerPhone: customerPhone.trim().slice(0, 40),
      weightKg: Number.isFinite(weight) ? Math.max(0, weight) : 0,
      packageId: (chosenPkg?.id || '').slice(0, 128),
      packageName: (chosenPkg?.name || 'Cuci & Lipat').slice(0, 120),
      packagePrice: Math.max(0, pricing.pkgBase),
      monthlyPackageName: (chosenMonthly?.name || '').slice(0, 120),
      addonsSummary: chosenAddons.map((a) => a.name).join(', ').slice(0, 400),
      addonsTotal: Math.max(0, pricing.addonsTotal),
      discountAmount: Math.max(0, pricing.discountAmount),
      surchargeAmount: Math.max(0, pricing.surchargeAmount),
      subtotal: Math.max(0, pricing.subtotal),
      totalAmount: Math.max(0, pricing.totalAmount),
      paymentType,
      paidAmount: Math.max(0, pricing.paidAmount),
      remainingBalance: Math.max(0, pricing.remainingBalance),
      paymentMethod,
      paymentStatus: pricing.paymentStatus,
      status: 'received',
      estimatedCompletion: (estimatedCompletion.trim() || defaultEstimate()).slice(0, 64),
      requests: requests.trim().slice(0, 400),
      notes: notes.trim().slice(0, 400),
      itemContents: itemContents.trim().slice(0, 400),
      itemQuantity: Math.max(0, parseInt(itemQuantity, 10) || 1),
      stainNotes: stainNotes.trim().slice(0, 300),
      storageLocation: storageLocation.trim().slice(0, 80),
      hasPhoto: Boolean(photoDataUrl),
    };

    let stepPath = `orders/${id}`;
    try {
      await ensureFreshVerifiedToken();
      await setDoc(doc(db, 'orders', id), {
        ...orderPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (photoDataUrl) {
        const photoId = safeId('ph');
        stepPath = `orderPhotos/${photoId}`;
        await setDoc(doc(db, 'orderPhotos', photoId), {
          orderId: id,
          dataUrl: photoDataUrl,
          caption: `Foto awal — ${txNumber}`.slice(0, 140),
          uploadedBy: profile.uid,
          createdAt: serverTimestamp(),
        });
      }

      const logId = safeId('log');
      stepPath = `activityLogs/${logId}`;
      await setDoc(doc(db, 'activityLogs', logId), {
        id: logId,
        actorUid: profile.uid,
        actorName: (profile.displayName || 'Kasir').slice(0, 100),
        actorRole: profile.role,
        outletId: orderPayload.outletId,
        action: 'Membuat transaksi POS Laundry',
        targetType: 'order',
        targetId: id,
        details: `${txNumber} · ${orderPayload.customerName} · ${formatMoney(orderPayload.totalAmount, sym)}`.slice(0, 300),
        createdAt: serverTimestamp(),
      });

      const createdOrder: LaundryOrder = { ...orderPayload, createdAt: null, updatedAt: null };
      setLastCreatedOrder(createdOrder);
      setSuccessMsg(`Pesanan ${txNumber} berhasil dibuat! Struk & barcode siap dicetak atau dikirim via WhatsApp.`);
      onOrderCreated(createdOrder);

      setCustomerName('');
      setCustomerPhone('');
      setWeightKg('4.5');
      setSelectedAddons([]);
      setSelectedDiscountId('');
      setSelectedSurchargeId('');
      setMonthlyId('');
      setRequests('');
      setNotes('');
      setItemContents('');
      setItemQuantity('1');
      setStainNotes('');
      setStorageLocation('');
      setEstimatedCompletion('');
      setDpAmount('');
      setPhotoDataUrl(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, stepPath);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#142033]">POS Laundry</h1>
          <p className="text-sm text-[#5A6B82]">
            Buat pesanan laundry dengan hitung otomatis Rupiah (IDR), barcode unik, pelacakan DP, dan struk instan.
          </p>
        </div>
        <div className="text-xs text-[#5A6B82] font-mono">
          Kasir: {profile.displayName}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-[#FDECEE] border border-[#F5C6CD] px-4 py-3 text-sm text-[#9E2A3B]">
          {error}
        </div>
      )}
      {successMsg && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl bg-[#E7F7F1] border border-[#BFEBD9] px-4 py-3 text-sm text-[#16654D]">
          <div className="flex items-center gap-2 min-w-0">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
          {lastCreatedOrder && (
            <a
              href={buildWhatsAppLink(lastCreatedOrder.customerPhone, formatLaundryReceiptText(lastCreatedOrder, settings))}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765] transition-colors whitespace-nowrap shrink-0"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Kirim struk WA
            </a>
          )}
        </div>
      )}

      <form onSubmit={handleCreateOrder} className="grid lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-5">
          <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#142033]">Data pelanggan & cabang</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Cabang</label>
                <select
                  value={outletId}
                  onChange={(e) => setOutletId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                >
                  {outlets.length === 0 ? (
                    <option value={profile.outletId || 'outlet-main'}>Cabang Utama</option>
                  ) : (
                    outlets.filter((o) => o.active).map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Nama pelanggan *</label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Nama lengkap"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">No. Telepon / WhatsApp</label>
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="6281234567890"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-semibold text-[#142033]">Berat cucian & paket layanan</h2>
              <span className="text-xs text-[#5A6B82]">Harga dapat diubah di Pengaturan</span>
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Berat cucian (kg)</label>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm tabular-nums font-medium focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Paket laundry</label>
                <select
                  value={packageId}
                  onChange={(e) => {
                    setPackageId(e.target.value);
                    setMonthlyId('');
                  }}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                >
                  {packages.length === 0 ? (
                    <option value="">Cuci & Lipat Standar ({formatMoney(8000, sym)}/kg)</option>
                  ) : (
                    packages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} — {formatMoney(p.price, sym)}/{p.unit}
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Paket bulanan (opsional)</label>
                <select
                  value={monthlyId}
                  onChange={(e) => setMonthlyId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
                >
                  <option value="">Tidak ada (bayar per pesanan)</option>
                  {monthlyPlans.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} — {formatMoney(m.price, sym)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {addons.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-medium text-[#142033]">Layanan tambahan</div>
                <div className="grid sm:grid-cols-3 gap-2.5">
                  {addons.map((a) => {
                    const active = selectedAddons.includes(a.id);
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => toggleAddon(a.id)}
                        className={`text-left p-3 rounded-xl border transition-colors ${
                          active
                            ? 'bg-[#E8F2FE] border-[#2F80ED] text-[#142033]'
                            : 'bg-[#F6F9FC] border-[#E2EAF3] text-[#142033] hover:border-[#2F80ED]/40'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                          <span className="truncate">{a.name}</span>
                          <span className="tabular-nums text-[#2F80ED] shrink-0">+{formatMoney(a.price, sym)}</span>
                        </div>
                        {a.description && <div className="text-[11px] text-[#5A6B82] mt-0.5 truncate">{a.description}</div>}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="grid sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Diskon</label>
                <select
                  value={selectedDiscountId}
                  onChange={(e) => setSelectedDiscountId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] bg-white text-sm"
                >
                  <option value="">Tanpa diskon</option>
                  {discounts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.unit === 'percent' ? `${d.price}%` : formatMoney(d.price, sym)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Biaya tambahan</label>
                <select
                  value={selectedSurchargeId}
                  onChange={(e) => setSelectedSurchargeId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] bg-white text-sm"
                >
                  <option value="">Tanpa biaya tambahan</option>
                  {surcharges.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (+{formatMoney(s.price, sym)})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Estimasi selesai</label>
                <input
                  type="text"
                  value={estimatedCompletion}
                  onChange={(e) => setEstimatedCompletion(e.target.value)}
                  placeholder={defaultEstimate()}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm"
                />
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-sm font-semibold text-[#142033]">Pelacakan barang & catatan</h2>
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Isi pakaian / barang</label>
                <input
                  type="text"
                  value={itemContents}
                  onChange={(e) => setItemContents(e.target.value)}
                  placeholder="Contoh: 5 kemeja, 3 celana, 2 handuk"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Jumlah potong</label>
                <input
                  type="number"
                  min="1"
                  value={itemQuantity}
                  onChange={(e) => setItemQuantity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Catatan noda atau kerusakan</label>
                <input
                  type="text"
                  value={stainNotes}
                  onChange={(e) => setStainNotes(e.target.value)}
                  placeholder="Noda tinta di kerah, kancing longgar, dll."
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Lokasi rak penyimpanan</label>
                <input
                  type="text"
                  value={storageLocation}
                  onChange={(e) => setStorageLocation(e.target.value)}
                  placeholder="Rak A-02"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Permintaan pelanggan</label>
                <textarea
                  rows={2}
                  value={requests}
                  onChange={(e) => setRequests(e.target.value)}
                  placeholder="Tanpa pemutih, gantung kemeja putih..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm resize-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1.5">Catatan internal</label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Jadwal jemput, penanganan khusus..."
                  className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm resize-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[#E2EAF3] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer transition-colors">
                <Camera className="w-4 h-4 text-[#7C5CFA]" />
                Lampirkan foto barang (opsional)
                <input type="file" accept="image/*" className="hidden" onChange={handlePhotoUpload} />
              </label>
              {photoDataUrl && (
                <div className="flex items-center gap-2">
                  <img src={photoDataUrl} alt="Pratinjau barang" className="w-11 h-11 rounded-lg object-cover border border-[#E2EAF3]" />
                  <button
                    type="button"
                    onClick={() => setPhotoDataUrl(null)}
                    className="p-1.5 rounded-lg text-[#D6455D] hover:bg-[#FDECEE]"
                    aria-label="Hapus foto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
          <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#142033]">Ringkasan pembayaran</h2>
              <QrCode className="w-4 h-4 text-[#7C5CFA]" />
            </div>

            <div className="space-y-2 text-sm tabular-nums pb-3 border-b border-[#E2EAF3]">
              <div className="flex justify-between text-[#5A6B82]">
                <span>{chosenMonthly ? chosenMonthly.name : chosenPkg?.name || 'Paket'}</span>
                <span className="text-[#142033] font-medium">{formatMoney(pricing.pkgBase, sym)}</span>
              </div>
              {pricing.addonsTotal > 0 && (
                <div className="flex justify-between text-[#5A6B82]">
                  <span>Layanan tambahan ({chosenAddons.length})</span>
                  <span className="text-[#142033] font-medium">{formatMoney(pricing.addonsTotal, sym)}</span>
                </div>
              )}
              {pricing.discountAmount > 0 && (
                <div className="flex justify-between text-[#16A37A]">
                  <span>Diskon</span>
                  <span>-{formatMoney(pricing.discountAmount, sym)}</span>
                </div>
              )}
              {pricing.surchargeAmount > 0 && (
                <div className="flex justify-between text-[#5A6B82]">
                  <span>Biaya tambahan</span>
                  <span className="text-[#142033] font-medium">+{formatMoney(pricing.surchargeAmount, sym)}</span>
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between tabular-nums">
              <span className="text-sm font-semibold text-[#142033]">Total tagihan</span>
              <span className="font-display text-2xl font-bold text-[#2F80ED]">
                {formatMoney(pricing.totalAmount, sym)}
              </span>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#142033]">Opsi pembayaran</div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#F6F9FC]">
                <button
                  type="button"
                  onClick={() => setPaymentType('full')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    paymentType === 'full' ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
                  }`}
                >
                  Bayar lunas
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentType('dp')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors ${
                    paymentType === 'dp' ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
                  }`}
                >
                  Uang muka (DP)
                </button>
              </div>
              {paymentType === 'dp' && (
                <div className="pt-1">
                  <label className="block text-xs text-[#5A6B82] mb-1">Jumlah DP diterima ({sym})</label>
                  <input
                    type="number"
                    min="0"
                    step="1000"
                    max={pricing.totalAmount}
                    value={dpAmount}
                    onChange={(e) => setDpAmount(e.target.value)}
                    placeholder="20000"
                    className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums"
                  />
                </div>
              )}
              <div className="flex justify-between text-xs pt-1 tabular-nums">
                <span className="text-[#5A6B82]">Sisa tagihan</span>
                <span className={`font-semibold ${pricing.remainingBalance > 0 ? 'text-[#C97A10]' : 'text-[#16A37A]'}`}>
                  {formatMoney(pricing.remainingBalance, sym)}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-medium text-[#142033]">Metode pembayaran</div>
              <div className="grid grid-cols-2 gap-2">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => setPaymentMethod(pm.key)}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap ${
                      paymentMethod === pm.key
                        ? 'bg-[#F1EDFF] border-[#7C5CFA] text-[#4C2EC4]'
                        : 'bg-white border-[#E2EAF3] text-[#142033] hover:bg-[#F6F9FC]'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#F6F9FC] border border-[#E2EAF3] text-center space-y-1">
              <div className="text-[11px] text-[#5A6B82]">Pratinjau barcode (kode final dibuat saat disimpan)</div>
              <div className="flex justify-center">
                <BarcodeView value={previewTx.barcode} height={34} width={1.3} />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#2F80ED] text-white text-sm font-semibold hover:bg-[#256BD1] transition-colors disabled:opacity-60"
            >
              <Receipt className="w-4 h-4" />
              {submitting ? 'Menyimpan pesanan...' : 'Simpan pesanan & buka struk'}
            </button>

            <a
              href={(() => {
                const useSaved = lastCreatedOrder && !customerName.trim();
                if (useSaved && lastCreatedOrder) {
                  return buildWhatsAppLink(
                    lastCreatedOrder.customerPhone,
                    formatLaundryReceiptText(lastCreatedOrder, settings),
                  );
                }
                const selectedOutlet = outlets.find((o) => o.id === outletId);
                const draftOrder: LaundryOrder = {
                  id: 'draft',
                  txNumber: previewTx.txNumber,
                  barcode: previewTx.barcode,
                  outletId: selectedOutlet?.id || outletId || 'outlet-main',
                  outletName: selectedOutlet?.name || 'Cabang Utama',
                  cashierUid: profile.uid,
                  cashierName: profile.displayName,
                  customerName: customerName.trim() || 'Pelanggan',
                  customerPhone: customerPhone.trim(),
                  weightKg: weight,
                  packageId: chosenPkg?.id || '',
                  packageName: chosenPkg?.name || 'Cuci & Lipat',
                  packagePrice: pricing.pkgBase,
                  monthlyPackageName: chosenMonthly?.name || '',
                  addonsSummary: chosenAddons.map((a) => a.name).join(', '),
                  addonsTotal: pricing.addonsTotal,
                  discountAmount: pricing.discountAmount,
                  surchargeAmount: pricing.surchargeAmount,
                  subtotal: pricing.subtotal,
                  totalAmount: pricing.totalAmount,
                  paymentType,
                  paidAmount: pricing.paidAmount,
                  remainingBalance: pricing.remainingBalance,
                  paymentMethod,
                  paymentStatus: pricing.paymentStatus,
                  status: 'received',
                  estimatedCompletion: estimatedCompletion.trim() || defaultEstimate(),
                  notes: notes.trim(),
                  storageLocation: storageLocation.trim(),
                };
                return buildWhatsAppLink(
                  draftOrder.customerPhone,
                  formatLaundryReceiptText(draftOrder, settings),
                );
              })()}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#16A37A] text-white text-sm font-semibold hover:bg-[#128765] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {lastCreatedOrder && !customerName.trim()
                ? `Bagikan struk ${lastCreatedOrder.txNumber} (WhatsApp)`
                : 'Bagikan struk via WhatsApp'}
            </a>
          </div>
        </div>
      </form>
    </div>
  );
};
