import React, { useMemo, useState } from 'react';
import { collection, doc, getDocs, limit, query, serverTimestamp, setDoc, updateDoc, where } from 'firebase/firestore';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Image as ImageIcon,
  MessageCircle,
  Package,
  PackageCheck,
  Printer,
  Search,
  Shirt,
  Waves,
  Wind,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, runWithVerifiedTokenRetry, safeId } from '../lib/firebase';
import { buildWhatsAppLink, compressImageToDataUrl } from '../lib/exportUtils';
import type {
  AppSettings,
  LaundryOrder,
  OrderPhoto,
  OrderStatus,
  Outlet,
  UserProfile,
} from '../types';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUSES,
  paymentMethodLabel,
  statusColor,
  statusLabel,
} from '../types';

interface StatusBoardViewProps {
  profile: UserProfile;
  settings: AppSettings;
  outlets: Outlet[];
  orders: LaundryOrder[];
  selectedOutletId: string;
  onSelectOutlet: (id: string) => void;
  onOpenReceipt: (order: LaundryOrder) => void;
}

export const StatusBoardView: React.FC<StatusBoardViewProps> = ({
  profile,
  settings,
  outlets,
  orders,
  selectedOutletId,
  onSelectOutlet,
  onOpenReceipt,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [viewMode, setViewMode] = useState<'board' | 'table'>('table');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [paymentFilter, setPaymentFilter] = useState<string>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [photoModalOrder, setPhotoModalOrder] = useState<LaundryOrder | null>(null);
  const [orderPhotos, setOrderPhotos] = useState<OrderPhoto[]>([]);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const outletOrders = useMemo(
    () => (selectedOutletId === 'all' ? orders : orders.filter((o) => o.outletId === selectedOutletId)),
    [orders, selectedOutletId],
  );

  const stageCounts = useMemo(() => {
    const map: Record<OrderStatus, number> = {
      received: 0,
      washing: 0,
      drying: 0,
      ironing: 0,
      packing: 0,
      ready: 0,
      picked_up: 0,
    };
    for (const o of outletOrders) {
      map[o.status] = (map[o.status] || 0) + 1;
    }
    return map;
  }, [outletOrders]);

  const totalOutletOrders = outletOrders.length;
  const activeCount = totalOutletOrders - stageCounts.picked_up;
  const completedPct = totalOutletOrders > 0 ? Math.round((stageCounts.picked_up / totalOutletOrders) * 100) : 0;

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return outletOrders.filter((o) => {
      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (paymentFilter !== 'all' && o.paymentStatus !== paymentFilter) return false;
      if (!q) return true;
      return (
        o.txNumber.toLowerCase().includes(q) ||
        o.barcode.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        (o.customerPhone || '').toLowerCase().includes(q) ||
        (o.storageLocation || '').toLowerCase().includes(q)
      );
    });
  }, [outletOrders, statusFilter, paymentFilter, searchTerm]);

  const STAGE_META: Record<OrderStatus, { icon: React.ReactNode; bg: string; bar: string; border: string }> = {
    received: { icon: <ClipboardList className="w-4 h-4" />, bg: 'bg-[#E8F2FE] text-[#2F80ED]', bar: 'bg-[#2F80ED]', border: 'border-[#2F80ED]' },
    washing: { icon: <Waves className="w-4 h-4" />, bg: 'bg-[#E0ECFF] text-[#2563EB]', bar: 'bg-[#2563EB]', border: 'border-[#2563EB]' },
    drying: { icon: <Wind className="w-4 h-4" />, bg: 'bg-[#F1EDFF] text-[#7C5CFA]', bar: 'bg-[#7C5CFA]', border: 'border-[#7C5CFA]' },
    ironing: { icon: <Shirt className="w-4 h-4" />, bg: 'bg-[#EDE9FE] text-[#6D28D9]', bar: 'bg-[#6D28D9]', border: 'border-[#6D28D9]' },
    packing: { icon: <Package className="w-4 h-4" />, bg: 'bg-[#FDF3E3] text-[#C97A10]', bar: 'bg-[#C97A10]', border: 'border-[#C97A10]' },
    ready: { icon: <PackageCheck className="w-4 h-4" />, bg: 'bg-[#E7F7F1] text-[#16A37A]', bar: 'bg-[#16A37A]', border: 'border-[#16A37A]' },
    picked_up: { icon: <CheckCircle2 className="w-4 h-4" />, bg: 'bg-[#EEF2F7] text-[#5A6B82]', bar: 'bg-[#5A6B82]', border: 'border-[#5A6B82]' },
  };

  const reportActionError = (err: unknown, op: OperationType, path: string) => {
    let msg = `Gagal memperbarui ${path}. Silakan coba lagi.`;
    try {
      handleFirestoreError(err, op, path);
    } catch (wrappedErr) {
      if (wrappedErr instanceof Error) {
        try {
          const parsed = JSON.parse(wrappedErr.message);
          if (parsed?.error) {
            msg = `Kesalahan ${String(parsed.operationType || op).toUpperCase()} pada ${parsed.path || path}: ${parsed.error}`;
          }
        } catch {
          msg = wrappedErr.message;
        }
      }
    }
    setActionError(msg);
  };

  const buildActivityLogPayload = (
    logId: string,
    order: LaundryOrder,
    action: string,
    details: string,
  ) => ({
    id: logId,
    actorUid: profile.uid,
    actorName: (profile.displayName || 'Staf').trim().slice(0, 100) || 'Staf',
    actorRole: (profile.role || 'staff').slice(0, 40),
    outletId: (order.outletId || 'outlet-main').slice(0, 128),
    action: action.slice(0, 120),
    targetType: 'order',
    targetId: order.id.slice(0, 128),
    details: details.slice(0, 300),
    createdAt: serverTimestamp(),
  });

  const updateOrderStatus = async (order: LaundryOrder, nextStatus: OrderStatus) => {
    if (order.status === 'picked_up' && profile.role !== 'administrator' && profile.role !== 'manager') return;
    setActionError(null);
    setUpdatingId(order.id);
    let stepOp = OperationType.UPDATE;
    let stepPath = `orders/${order.id}`;
    try {
      await runWithVerifiedTokenRetry(() =>
        updateDoc(doc(db, 'orders', order.id), {
          status: nextStatus,
          updatedAt: serverTimestamp(),
        }),
      );
      const logId = safeId('log');
      stepOp = OperationType.CREATE;
      stepPath = `activityLogs/${logId}`;
      try {
        await runWithVerifiedTokenRetry(() =>
          setDoc(
            doc(db, 'activityLogs', logId),
            buildActivityLogPayload(
              logId,
              order,
              `Status pesanan diubah ke ${statusLabel(nextStatus)}`,
              `${order.txNumber} (${order.customerName})`,
            ),
          ),
        );
      } catch (logErr) {
        console.warn('Catatan aktivitas gagal disimpan:', logErr);
      }
    } catch (err) {
      reportActionError(err, stepOp, stepPath);
    } finally {
      setUpdatingId(null);
    }
  };

  const settleBalance = async (order: LaundryOrder) => {
    if (profile.role === 'staff' || order.remainingBalance <= 0) return;
    setActionError(null);
    setUpdatingId(order.id);
    let stepOp = OperationType.UPDATE;
    let stepPath = `orders/${order.id}`;
    try {
      await runWithVerifiedTokenRetry(() =>
        updateDoc(doc(db, 'orders', order.id), {
          paidAmount: Math.max(0, order.totalAmount),
          remainingBalance: 0,
          paymentStatus: 'paid',
          paymentType: 'full',
          updatedAt: serverTimestamp(),
        }),
      );
      const logId = safeId('log');
      stepOp = OperationType.CREATE;
      stepPath = `activityLogs/${logId}`;
      try {
        await runWithVerifiedTokenRetry(() =>
          setDoc(
            doc(db, 'activityLogs', logId),
            buildActivityLogPayload(
              logId,
              order,
              'Melunasi sisa tagihan pesanan',
              `${order.txNumber} · Dibayar ${formatMoney(order.remainingBalance, sym)}`,
            ),
          ),
        );
      } catch (logErr) {
        console.warn('Catatan aktivitas pelunasan gagal disimpan:', logErr);
      }
    } catch (err) {
      reportActionError(err, stepOp, stepPath);
    } finally {
      setUpdatingId(null);
    }
  };

  const openPhotos = async (order: LaundryOrder) => {
    setActionError(null);
    setPhotoModalOrder(order);
    setLoadingPhotos(true);
    try {
      const q = query(collectionRef(), where('orderId', '==', order.id), limit(10));
      const snap = await runWithVerifiedTokenRetry(() => getDocs(q));
      setOrderPhotos(snap.docs.map((d) => ({ id: d.id, ...(d.data() as OrderPhoto) })));
    } catch (err) {
      reportActionError(err, OperationType.LIST, 'orderPhotos');
    } finally {
      setLoadingPhotos(false);
    }
  };

  const uploadStatusPhoto = async (order: LaundryOrder, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setActionError(null);
    let stepOp = OperationType.CREATE;
    let stepPath = 'orderPhotos';
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.65);
      const photoId = safeId('ph');
      stepPath = `orderPhotos/${photoId}`;
      await runWithVerifiedTokenRetry(() =>
        setDoc(doc(db, 'orderPhotos', photoId), {
          orderId: order.id,
          dataUrl,
          caption: `Foto proses: ${statusLabel(order.status)}`.slice(0, 140),
          uploadedBy: profile.uid,
          createdAt: serverTimestamp(),
        }),
      );
      stepOp = OperationType.UPDATE;
      stepPath = `orders/${order.id}`;
      await runWithVerifiedTokenRetry(() =>
        updateDoc(doc(db, 'orders', order.id), {
          hasPhoto: true,
          updatedAt: serverTimestamp(),
        }),
      );
      setOrderPhotos((prev) => [
        { id: photoId, orderId: order.id, dataUrl, caption: `Foto proses: ${statusLabel(order.status)}`, uploadedBy: profile.uid },
        ...prev,
      ]);
    } catch (err) {
      reportActionError(err, stepOp, stepPath);
    }
  };

  const buildStatusWhatsApp = (o: LaundryOrder) => {
    const tpl =
      settings.whatsappTemplate ||
      'Halo {customerName}, pesanan FlipFold Laundry Anda #{txNumber} saat ini berstatus *{status}*. Sisa tagihan: {balance}. Terima kasih!';
    const text = tpl
      .replace('{customerName}', o.customerName)
      .replace('{txNumber}', o.txNumber)
      .replace('{status}', statusLabel(o.status))
      .replace('{balance}', formatMoney(o.remainingBalance, sym));
    return buildWhatsAppLink(o.customerPhone, `${text}${o.storageLocation ? ` Rak: ${o.storageLocation}.` : ''}${o.hasPhoto ? ' (Bukti foto tersedia di catatan toko.)' : ''}`);
  };

  const nextStageOf = (s: OrderStatus): OrderStatus | null => {
    const idx = ORDER_STATUSES.findIndex((st) => st.key === s);
    return idx >= 0 && idx < ORDER_STATUSES.length - 1 ? ORDER_STATUSES[idx + 1].key : null;
  };

  return (
    <div className="space-y-5 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#142033]">Status Proses Laundry</h1>
          <p className="text-sm text-[#5A6B82]">
            Pantau 7 tahap pengerjaan dari Pesanan diterima hingga Sudah diambil, lampirkan foto, dan kirim info via WhatsApp.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFF6] self-start">
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              viewMode === 'table' ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
            }`}
          >
            Tampilan tabel
          </button>
          <button
            type="button"
            onClick={() => setViewMode('board')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
              viewMode === 'board' ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
            }`}
          >
            Papan tahap
          </button>
        </div>
      </div>

      {actionError && (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-[#FDECEE] border border-[#F5C6CD] px-4 py-3 text-xs text-[#9E2A3B]">
          <span className="break-words">{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-0.5 rounded hover:bg-black/5 shrink-0"
            aria-label="Tutup pesan kesalahan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Diagram Alur Proses Laundry */}
      <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-semibold text-[#142033]">
              Diagram Alur Proses Laundry
            </h2>
            <p className="text-xs text-[#5A6B82]">
              Klik salah satu tahap di bawah untuk memfilter daftar pesanan secara instan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
            <span className="text-[#5A6B82]">
              Dalam proses: <strong className="text-[#2F80ED]">{activeCount}</strong>
            </span>
            <span className="text-[#5A6B82]">
              Selesai diambil: <strong className="text-[#16A37A]">{completedPct}%</strong>
            </span>
            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-[#2F80ED] font-semibold hover:underline"
              >
                Tampilkan semua
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="flex items-stretch gap-2 min-w-[780px]">
            {ORDER_STATUSES.map((stage, idx) => {
              const count = stageCounts[stage.key];
              const pct = totalOutletOrders > 0 ? Math.round((count / totalOutletOrders) * 100) : 0;
              const isActive = statusFilter === stage.key;
              const meta = STAGE_META[stage.key];
              return (
                <React.Fragment key={stage.key}>
                  <button
                    type="button"
                    onClick={() => setStatusFilter(isActive ? 'all' : stage.key)}
                    className={`flex-1 min-w-[96px] text-left rounded-xl p-3 border-2 transition-all flex flex-col justify-between gap-2.5 ${
                      isActive
                        ? `${meta.border} bg-[#F6F9FC] shadow-sm`
                        : 'border-[#E2EAF3] bg-[#F6F9FC]/65 hover:border-[#2F80ED]/45 hover:bg-[#F6F9FC]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${meta.bg}`}>
                        {meta.icon}
                      </span>
                      <span className="text-[10px] font-mono text-[#5A6B82]">{idx + 1}/7</span>
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-xs font-semibold text-[#142033] leading-tight">
                        {stage.short}
                      </div>
                      <div className="flex items-baseline justify-between gap-1 tabular-nums">
                        <span className={`font-display text-lg font-bold ${stage.color}`}>{count}</span>
                        <span className="text-[10px] text-[#5A6B82]">{pct}%</span>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E2EAF3] overflow-hidden">
                      <div className={`h-full rounded-full ${meta.bar} transition-all duration-500`} style={{ width: `${pct}%` }} />
                    </div>
                  </button>
                  {idx < ORDER_STATUSES.length - 1 && (
                    <div className="flex items-center justify-center text-[#94A3B8] shrink-0">
                      <ArrowRight className="w-4 h-4" />
                    </div>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#E2EAF3] rounded-2xl p-4 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-[#5A6B82] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama, no. TX, kode QR, rak..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#E2EAF3] text-xs focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
        >
          <option value="all">Semua tahap proses</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s.key} value={s.key}>{s.label}</option>
          ))}
        </select>
        <select
          value={paymentFilter}
          onChange={(e) => setPaymentFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
        >
          <option value="all">Semua status bayar</option>
          <option value="paid">Lunas</option>
          <option value="partial">DP / Sebagian</option>
          <option value="unpaid">Belum bayar</option>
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

      {viewMode === 'board' ? (
        <div className="flex gap-4 overflow-x-auto pb-3">
          {ORDER_STATUSES.map((stage) => {
            const items = filtered.filter((o) => o.status === stage.key);
            const next = nextStageOf(stage.key);
            return (
              <div key={stage.key} className="min-w-[260px] max-w-[280px] flex-1 flex flex-col gap-3">
                <div className="flex items-center justify-between px-1 pb-2 border-b border-[#E2EAF3]">
                  <span className={`text-xs font-semibold ${stage.color}`}>{stage.label}</span>
                  <span className="text-xs text-[#5A6B82] tabular-nums">{items.length}</span>
                </div>
                <div className="space-y-2.5">
                  {items.length === 0 ? (
                    <div className="p-4 rounded-xl bg-[#EEF3F9]/60 text-xs text-[#5A6B82] text-center">
                      Tidak ada pesanan
                    </div>
                  ) : (
                    items.map((o) => (
                      <div key={o.id} className="bg-white border border-[#E2EAF3] rounded-xl p-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-[#142033] truncate">{o.customerName}</div>
                            <div className="font-mono text-[11px] text-[#5A6B82]">{o.txNumber}</div>
                          </div>
                          <span className="text-xs font-medium text-[#142033] tabular-nums shrink-0">{o.weightKg} kg</span>
                        </div>
                        <div className="text-xs text-[#5A6B82] space-y-0.5">
                          <div>{o.outletName || o.outletId} · {o.storageLocation || 'Tanpa rak'}</div>
                          <div className="tabular-nums">
                            {formatMoney(o.totalAmount, sym)} ·{' '}
                            <span className={o.remainingBalance > 0 ? 'text-[#C97A10] font-medium' : 'text-[#16A37A] font-medium'}>
                              {o.remainingBalance > 0 ? `Sisa ${formatMoney(o.remainingBalance, sym)}` : 'Lunas'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 pt-1 border-t border-[#EEF2F7]">
                          {next && (
                            <button
                              type="button"
                              disabled={updatingId === o.id}
                              onClick={() => updateOrderStatus(o, next)}
                              className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 px-2 rounded-lg bg-[#E8F2FE] text-[#2F80ED] text-[11px] font-semibold hover:bg-[#D4E6FC] transition-colors whitespace-nowrap"
                            >
                              {ORDER_STATUSES.find((s) => s.key === next)?.short}
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                          <button type="button" onClick={() => openPhotos(o)} className="p-1.5 rounded-lg text-[#7C5CFA] hover:bg-[#F1EDFF]" aria-label="Foto pesanan">
                            <ImageIcon className="w-3.5 h-3.5" />
                          </button>
                          <a
                            href={buildStatusWhatsApp(o)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 py-1.5 px-2 rounded-lg bg-[#E7F7F1] text-[#16654D] text-[11px] font-semibold hover:opacity-90 whitespace-nowrap"
                            aria-label="Kirim status via WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            WA
                          </a>
                          <button type="button" onClick={() => onOpenReceipt(o)} className="p-1.5 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]" aria-label="Cetak struk">
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Pesanan / QR Code</th>
                  <th className="py-3 px-4 font-medium">Pelanggan</th>
                  <th className="py-3 px-4 font-medium">Cabang / Rak</th>
                  <th className="py-3 px-4 font-medium text-right">Total / Bayar</th>
                  <th className="py-3 px-4 font-medium">Tahap</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-sm text-[#5A6B82]">
                      Tidak ada pesanan yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filtered.map((o) => {
                    const locked = o.status === 'picked_up' && profile.role !== 'administrator' && profile.role !== 'manager';
                    return (
                      <tr key={o.id} className="hover:bg-[#F9FBFE]">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono text-xs font-medium text-[#142033]">{o.txNumber}</div>
                          <div className="font-mono text-[11px] text-[#5A6B82]">{o.barcode}</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-medium text-[#142033]">{o.customerName}</div>
                          <div className="text-xs text-[#5A6B82]">{o.customerPhone || '—'} · {o.weightKg} kg</div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap text-xs text-[#5A6B82]">
                          <div className="text-[#142033]">{o.outletName || o.outletId}</div>
                          <div>{o.storageLocation || 'Belum ditentukan'} · {formatDateTime(o.createdAt)}</div>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap tabular-nums">
                          <div className="font-medium text-[#142033]">{formatMoney(o.totalAmount, sym)}</div>
                          <div className="text-xs text-[#5A6B82]">
                            {paymentMethodLabel(o.paymentMethod)} ·{' '}
                            {o.remainingBalance > 0 ? (
                              <span className="text-[#C97A10] font-medium">Sisa {formatMoney(o.remainingBalance, sym)}</span>
                            ) : (
                              <span className="text-[#16A37A]">Lunas</span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <select
                            disabled={locked || updatingId === o.id}
                            value={o.status}
                            onChange={(e) => updateOrderStatus(o, e.target.value as OrderStatus)}
                            className={`px-2.5 py-1.5 rounded-lg border border-[#E2EAF3] bg-white text-xs font-medium ${statusColor(o.status)}`}
                          >
                            {ORDER_STATUSES.map((s) => (
                              <option key={s.key} value={s.key}>{s.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {o.remainingBalance > 0 && profile.role !== 'staff' && (
                              <button
                                type="button"
                                onClick={() => settleBalance(o)}
                                className="px-2.5 py-1.5 rounded-lg bg-[#FDF3E3] text-[#9A5D0A] text-xs font-medium hover:opacity-90"
                              >
                                Lunasi
                              </button>
                            )}
                            <button type="button" onClick={() => openPhotos(o)} className="p-2 rounded-lg text-[#7C5CFA] hover:bg-[#F1EDFF]" aria-label="Foto">
                              <ImageIcon className="w-4 h-4" />
                            </button>
                            <a
                              href={buildStatusWhatsApp(o)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765] transition-colors whitespace-nowrap"
                              aria-label="Kirim status via WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WhatsApp
                            </a>
                            <button type="button" onClick={() => onOpenReceipt(o)} className="p-2 rounded-lg text-[#2F80ED] hover:bg-[#E8F2FE]" aria-label="Struk">
                              <Printer className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {photoModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <div className="w-full max-w-lg bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2EAF3]">
              <div>
                <h3 className="font-display font-semibold text-[#142033]">Foto Barang & Status</h3>
                <p className="text-xs text-[#5A6B82] font-mono">{photoModalOrder.txNumber} · {photoModalOrder.customerName}</p>
              </div>
              <button type="button" onClick={() => setPhotoModalOrder(null)} className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#7C5CFA] text-white text-xs font-medium cursor-pointer hover:bg-[#6948E8]">
                  <Camera className="w-4 h-4" />
                  Tambah foto status
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => uploadStatusPhoto(photoModalOrder, e)} />
                </label>
                <a
                  href={buildStatusWhatsApp(photoModalOrder)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#16A37A] text-white text-xs font-medium hover:bg-[#128765]"
                >
                  <MessageCircle className="w-4 h-4" />
                  Kirim info WA
                </a>
              </div>
              {loadingPhotos ? (
                <p className="text-xs text-[#5A6B82] text-center py-6">Memuat foto...</p>
              ) : orderPhotos.length === 0 ? (
                <p className="text-xs text-[#5A6B82] text-center py-8 bg-[#F6F9FC] rounded-xl">
                  Belum ada foto yang diunggah untuk pesanan ini.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {orderPhotos.map((ph, i) => (
                    <figure key={ph.id || i} className="rounded-xl overflow-hidden border border-[#E2EAF3] bg-[#F6F9FC]">
                      <img src={ph.dataUrl} alt={ph.caption || 'Foto pesanan'} className="w-full h-36 object-cover" />
                      {ph.caption && <figcaption className="p-2 text-[11px] text-[#5A6B82]">{ph.caption}</figcaption>}
                    </figure>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

function collectionRef() {
  return collection(db, 'orderPhotos');
}
