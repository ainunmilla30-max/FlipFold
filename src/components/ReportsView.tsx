import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { FileDown, FileSpreadsheet } from 'lucide-react';
import { exportReportExcel, exportReportPDF } from '../lib/exportUtils';
import type { AppSettings, LaundryOrder, Outlet, SideOrder } from '../types';
import { formatMoney, paymentMethodLabel } from '../types';

interface ReportsViewProps {
  settings: AppSettings;
  outlets: Outlet[];
  orders: LaundryOrder[];
  sideOrders: SideOrder[];
  selectedOutletId: string;
  onSelectOutlet: (id: string) => void;
}

const CHART_COLORS = ['#2F80ED', '#7C5CFA', '#16A37A', '#C97A10', '#D6455D'];

const PERIOD_LABELS: Record<'daily' | 'weekly' | 'monthly', string> = {
  daily: 'Harian',
  weekly: 'Mingguan',
  monthly: 'Bulanan',
};

export const ReportsView: React.FC<ReportsViewProps> = ({
  settings,
  outlets,
  orders,
  sideOrders,
  selectedOutletId,
  onSelectOutlet,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('monthly');

  const cutoffMs = useMemo(() => {
    const now = Date.now();
    if (period === 'daily') return now - 24 * 3600 * 1000;
    if (period === 'weekly') return now - 7 * 24 * 3600 * 1000;
    return now - 31 * 24 * 3600 * 1000;
  }, [period]);

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (selectedOutletId !== 'all' && o.outletId !== selectedOutletId) return false;
        const ts = o.createdAt && typeof o.createdAt.toMillis === 'function' ? o.createdAt.toMillis() : Date.now();
        return ts >= cutoffMs;
      }),
    [orders, selectedOutletId, cutoffMs],
  );

  const filteredSide = useMemo(
    () =>
      sideOrders.filter((s) => {
        if (selectedOutletId !== 'all' && s.outletId !== selectedOutletId) return false;
        const ts = s.createdAt && typeof s.createdAt.toMillis === 'function' ? s.createdAt.toMillis() : Date.now();
        return ts >= cutoffMs;
      }),
    [sideOrders, selectedOutletId, cutoffMs],
  );

  const kpis = useMemo(() => {
    const totalSales = filteredOrders.reduce((s, o) => s + o.totalAmount, 0);
    const totalCash =
      filteredOrders.filter((o) => o.paymentMethod === 'cash').reduce((s, o) => s + o.paidAmount, 0) +
      filteredSide.filter((o) => o.paymentMethod === 'cash').reduce((s, o) => s + o.totalAmount, 0);
    const fullPaidCount = filteredOrders.filter((o) => o.paymentType === 'full' && o.remainingBalance <= 0.01).length;
    const dpCount = filteredOrders.filter((o) => o.paymentType === 'dp' || o.remainingBalance > 0.01).length;
    const remainingBalance = filteredOrders.reduce((s, o) => s + o.remainingBalance, 0);
    const totalWeightKg = filteredOrders.reduce((s, o) => s + o.weightKg, 0);
    const sideSales = filteredSide.reduce((s, o) => s + o.totalAmount, 0);
    return { totalSales, totalCash, fullPaidCount, dpCount, remainingBalance, totalWeightKg, sideSales };
  }, [filteredOrders, filteredSide]);

  const outletData = useMemo(() => {
    const map = new Map<string, { name: string; laundry: number; side: number }>();
    for (const o of outlets) {
      map.set(o.id, { name: o.name.replace('FlipFold ', ''), laundry: 0, side: 0 });
    }
    for (const ord of filteredOrders) {
      const existing = map.get(ord.outletId) || { name: ord.outletName || ord.outletId, laundry: 0, side: 0 };
      existing.laundry = Math.round(existing.laundry + ord.totalAmount);
      map.set(ord.outletId, existing);
    }
    for (const so of filteredSide) {
      const existing = map.get(so.outletId) || { name: so.outletName || so.outletId, laundry: 0, side: 0 };
      existing.side = Math.round(existing.side + so.totalAmount);
      map.set(so.outletId, existing);
    }
    return Array.from(map.values());
  }, [outlets, filteredOrders, filteredSide]);

  const paymentData = useMemo(() => {
    const map = new Map<string, number>();
    for (const ord of filteredOrders) {
      const label = paymentMethodLabel(ord.paymentMethod);
      map.set(label, Math.round((map.get(label) || 0) + ord.paidAmount));
    }
    for (const so of filteredSide) {
      const label = paymentMethodLabel(so.paymentMethod);
      map.set(label, Math.round((map.get(label) || 0) + so.totalAmount));
    }
    return Array.from(map.entries()).map(([name, value]) => ({ name, value }));
  }, [filteredOrders, filteredSide]);

  const trendData = useMemo(() => {
    const byDate = new Map<string, { day: string; revenue: number; weight: number }>();
    const ordered = [...filteredOrders].reverse();
    for (const o of ordered) {
      const d = o.createdAt && typeof o.createdAt.toDate === 'function' ? o.createdAt.toDate() : new Date();
      const key = d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
      const prev = byDate.get(key) || { day: key, revenue: 0, weight: 0 };
      prev.revenue = Math.round(prev.revenue + o.totalAmount);
      prev.weight = Number((prev.weight + o.weightKg).toFixed(1));
      byDate.set(key, prev);
    }
    return Array.from(byDate.values());
  }, [filteredOrders]);

  const topPackages = useMemo(() => {
    const map = new Map<string, { name: string; count: number; total: number }>();
    for (const o of filteredOrders) {
      const name = o.monthlyPackageName || o.packageName || 'Cuci Reguler';
      const cur = map.get(name) || { name, count: 0, total: 0 };
      cur.count += 1;
      cur.total += o.totalAmount;
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total).slice(0, 6);
  }, [filteredOrders]);

  const topSideProducts = useMemo(() => {
    const map = new Map<string, { name: string; count: number }>();
    for (const so of filteredSide) {
      so.itemsSummary.split(',').forEach((chunk) => {
        const m = chunk.trim().match(/^(\d+)x\s+(.+)$/);
        const qty = m ? parseInt(m[1], 10) : 1;
        const name = m ? m[2] : chunk.trim();
        if (!name) return;
        const cur = map.get(name) || { name, count: 0 };
        cur.count += qty;
        map.set(name, cur);
      });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count).slice(0, 6);
  }, [filteredSide]);

  const staffPerf = useMemo(() => {
    const map = new Map<string, { name: string; orders: number; sales: number }>();
    for (const o of filteredOrders) {
      const name = o.cashierName || o.cashierUid.slice(0, 6);
      const cur = map.get(name) || { name, orders: 0, sales: 0 };
      cur.orders += 1;
      cur.sales += o.totalAmount;
      map.set(name, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.sales - a.sales);
  }, [filteredOrders]);

  const outletLabel =
    selectedOutletId === 'all'
      ? 'Semua Outlet'
      : outlets.find((o) => o.id === selectedOutletId)?.name || selectedOutletId;

  const exportPayload = {
    title: `${settings.appName} — Laporan Ringkasan`,
    rangeLabel: PERIOD_LABELS[period],
    outletLabel,
    currencySymbol: sym,
    ...kpis,
    orders: filteredOrders,
    sideOrders: filteredSide,
  };

  return (
    <div className="space-y-6 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#142033]">Laporan Administrator</h1>
          <p className="text-sm text-[#5A6B82]">
            Pantau omzet harian, mingguan, dan bulanan, arus kas, sisa DP, volume berat cucian, serta performa kasir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFF6]">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors ${
                  period === p ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
          {outlets.length > 0 && (
            <select
              value={selectedOutletId}
              onChange={(e) => onSelectOutlet(e.target.value)}
              className="px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
            >
              <option value="all">Semua outlet</option>
              {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </select>
          )}
          <button
            type="button"
            onClick={() => exportReportPDF(exportPayload)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1] whitespace-nowrap"
          >
            <FileDown className="w-3.5 h-3.5" /> Ekspor PDF
          </button>
          <button
            type="button"
            onClick={() => exportReportExcel(exportPayload)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765] whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" /> Ekspor Excel
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {[
          { label: 'Total omzet', value: formatMoney(kpis.totalSales, sym) },
          { label: 'Kas masuk', value: formatMoney(kpis.totalCash, sym) },
          { label: 'Transaksi lunas', value: String(kpis.fullPaidCount) },
          { label: 'Pesanan DP', value: String(kpis.dpCount) },
          { label: 'Sisa tagihan', value: formatMoney(kpis.remainingBalance, sym) },
          { label: 'Total berat', value: `${kpis.totalWeightKg.toFixed(1)} kg` },
          { label: 'Usaha sampingan', value: formatMoney(kpis.sideSales, sym) },
        ].map((k) => (
          <div key={k.label} className="bg-white border border-[#E2EAF3] rounded-xl p-4">
            <div className="text-[11px] text-[#5A6B82]">{k.label}</div>
            <div className="font-display text-base font-semibold text-[#142033] tabular-nums mt-1 truncate">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#142033]">Penjualan per outlet (Laundry vs Usaha Sampingan)</h2>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={outletData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EFF7" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5A6B82' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5A6B82' }} />
                <Tooltip formatter={(value) => formatMoney(Number(Array.isArray(value) ? value[0] : (value ?? 0)), sym)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="laundry" name="Laundry" fill="#2F80ED" radius={[6, 6, 0, 0]} />
                <Bar dataKey="side" name="Usaha Sampingan" fill="#7C5CFA" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#142033]">Penjualan per metode bayar</h2>
          <div className="h-[260px]">
            {paymentData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#5A6B82]">Belum ada data pembayaran.</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={paymentData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={88}
                    paddingAngle={3}
                  >
                    {paymentData.map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatMoney(Number(Array.isArray(value) ? value[0] : (value ?? 0)), sym)} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="lg:col-span-12 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h2 className="font-display text-sm font-semibold text-[#142033]">Tren pendapatan & berat cucian</h2>
          <div className="h-[240px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E8EFF7" />
                <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#5A6B82' }} />
                <YAxis tick={{ fontSize: 11, fill: '#5A6B82' }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line type="monotone" dataKey="revenue" name={`Pendapatan (${sym})`} stroke="#2F80ED" strokeWidth={2.5} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="weight" name="Berat (kg)" stroke="#16A37A" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-3 gap-5">
        <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#142033]">Paket terlaris</h3>
          {topPackages.length === 0 ? (
            <p className="text-xs text-[#5A6B82]">Belum ada penjualan paket.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F7] text-xs">
              {topPackages.map((p) => (
                <div key={p.name} className="py-2 flex items-center justify-between gap-2 tabular-nums">
                  <span className="font-medium text-[#142033] truncate">{p.name}</span>
                  <span className="text-[#5A6B82] shrink-0">{p.count} order · <strong className="text-[#142033]">{formatMoney(p.total, sym)}</strong></span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#142033]">Produk usaha sampingan terlaris</h3>
          {topSideProducts.length === 0 ? (
            <p className="text-xs text-[#5A6B82]">Belum ada penjualan kafe / ritel.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F7] text-xs">
              {topSideProducts.map((p) => (
                <div key={p.name} className="py-2 flex items-center justify-between gap-2 tabular-nums">
                  <span className="font-medium text-[#142033] truncate">{p.name}</span>
                  <span className="text-[#7C5CFA] font-semibold shrink-0">{p.count} terjual</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
          <h3 className="font-display text-sm font-semibold text-[#142033]">Performa kasir & staf</h3>
          {staffPerf.length === 0 ? (
            <p className="text-xs text-[#5A6B82]">Belum ada aktivitas kasir.</p>
          ) : (
            <div className="divide-y divide-[#EEF2F7] text-xs">
              {staffPerf.map((s) => (
                <div key={s.name} className="py-2 flex items-center justify-between gap-2 tabular-nums">
                  <span className="font-medium text-[#142033] truncate">{s.name}</span>
                  <span className="text-[#5A6B82] shrink-0">{s.orders} tx · <strong className="text-[#16A37A]">{formatMoney(s.sales, sym)}</strong></span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
