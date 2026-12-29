import React, { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import {
  ArrowRight,
  BarChart3,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  PackageCheck,
  QrCode,
  ShoppingBag,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AppSettings,
  AttendanceRecord,
  LaundryOrder,
  NavSection,
  Outlet,
  SideOrder,
  UserProfile,
} from '../types';
import {
  canAccessNav,
  formatDateKey,
  formatMoney,
  ORDER_STATUSES,
  paymentMethodLabel,
  statusColor,
  statusLabel,
} from '../types';

interface DashboardViewProps {
  profile: UserProfile;
  settings: AppSettings;
  outlets: Outlet[];
  orders: LaundryOrder[];
  sideOrders: SideOrder[];
  attendance: AttendanceRecord[];
  selectedOutletId: string;
  onSelectOutlet: (id: string) => void;
  onNavigate: (nav: NavSection) => void;
  onOpenReceipt: (order: LaundryOrder) => void;
  onLoadStarterData?: () => Promise<void>;
  seeding?: boolean;
}

const SLIDES = [
  {
    src: '/src/assets/images/hero_laundry_studio_1798542009603.jpg',
    eyebrow: 'Operasional Terpusat',
    title: 'Perawatan rapi di setiap cabang',
    subtitle: 'Pantau mesin cuci, rak lipatan, barcode, dan sisa pembayaran secara langsung.',
    cta: 'Buka POS Laundry',
    target: 'laundry-pos' as NavSection,
  },
  {
    src: '/src/assets/images/promo_express_wash_1798542009540.jpg',
    eyebrow: 'Layanan Express 6 Jam',
    title: 'Cuci, setrika uap & lipat hari yang sama',
    subtitle: 'Harga layanan cepat dan estimasi selesai otomatis saat transaksi.',
    cta: 'Lihat Status Proses',
    target: 'status' as NavSection,
  },
  {
    src: '/src/assets/images/promo_monthly_bundle_1798542010363.jpg',
    eyebrow: 'Paket Langganan Bulanan',
    title: 'Paket hemat untuk rumah & kantor',
    subtitle: 'Pilihan 20 kg dan 50 kg yang mudah diubah lewat menu Pengaturan Admin.',
    cta: 'Data Barang Pelanggan',
    target: 'customers' as NavSection,
  },
  {
    src: '/src/assets/images/promo_side_cafe_1798542012260.jpg',
    eyebrow: 'Bisnis Sampingan & Kafe',
    title: 'Penjualan kopi, camilan & perawatan',
    subtitle: 'Menu bergambar, stok terpisah, pembayaran QRIS, dan laporan tersendiri.',
    cta: 'Buka POS Bisnis Sampingan',
    target: 'side-pos' as NavSection,
  },
];

export const DashboardView: React.FC<DashboardViewProps> = ({
  profile,
  settings,
  outlets,
  orders,
  sideOrders,
  attendance,
  selectedOutletId,
  onSelectOutlet,
  onNavigate,
  onOpenReceipt,
  onLoadStarterData,
  seeding,
}) => {
  const [slideIdx, setSlideIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const t = setInterval(() => setSlideIdx((i) => (i + 1) % SLIDES.length), 5500);
    return () => clearInterval(t);
  }, [paused]);

  const sym = settings.currencySymbol || 'Rp';
  const filteredOrders =
    selectedOutletId === 'all' ? orders : orders.filter((o) => o.outletId === selectedOutletId);
  const filteredSide =
    selectedOutletId === 'all' ? sideOrders : sideOrders.filter((s) => s.outletId === selectedOutletId);
  const todayKey = formatDateKey();
  const todayAttendance = attendance.filter(
    (a) => a.dateKey === todayKey && (selectedOutletId === 'all' || a.outletId === selectedOutletId),
  );

  const totalRevenue =
    filteredOrders.reduce((acc, o) => acc + (o.paidAmount || 0), 0) +
    filteredSide.reduce((acc, s) => acc + (s.totalAmount || 0), 0);
  const activeOrderCount = filteredOrders.filter((o) => o.status !== 'picked_up').length;
  const readyCount = filteredOrders.filter((o) => o.status === 'ready').length;
  const unpaidCount = filteredOrders.filter((o) => o.remainingBalance > 0.01).length;
  const paidLaundryAmount = filteredOrders.reduce((acc, o) => acc + (o.paidAmount || 0), 0);
  const sideRevenue = filteredSide.reduce((acc, s) => acc + (s.totalAmount || 0), 0);
  const unpaidAmount = filteredOrders.reduce((acc, o) => acc + (o.remainingBalance || 0), 0);
  const totalLaundryBilled = paidLaundryAmount + unpaidAmount;
  const paidPercent = totalLaundryBilled > 0 ? Math.round((paidLaundryAmount / totalLaundryBilled) * 100) : 0;
  const customerCount = new Set(
    filteredOrders.map((o) => `${o.customerName.trim().toLowerCase()}|${o.customerPhone || ''}`),
  ).size;
  const presentStaff = todayAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;

  const paymentDonutData = useMemo(() => {
    const items = [
      { name: 'Sudah dibayar', value: Math.round(paidLaundryAmount), color: '#16A37A' },
      { name: 'Belum dibayar', value: Math.round(unpaidAmount), color: '#F59E0B' },
    ];
    return items.filter((d) => d.value > 0);
  }, [paidLaundryAmount, unpaidAmount]);

  const dailyStats = useMemo(() => {
    const toDateKey = (ts: LaundryOrder['createdAt'] | SideOrder['createdAt']) => {
      if (!ts || typeof ts.toDate !== 'function') return todayKey;
      try {
        return formatDateKey(ts.toDate());
      } catch {
        return todayKey;
      }
    };
    const revenueByDay = new Map<string, number>();
    let todayRevenue = 0;
    let todayOrders = 0;
    let todayWeightKg = 0;

    for (const o of filteredOrders) {
      const dk = toDateKey(o.createdAt);
      const rev = o.paidAmount || 0;
      revenueByDay.set(dk, (revenueByDay.get(dk) || 0) + rev);
      if (dk === todayKey) {
        todayRevenue += rev;
        todayOrders += 1;
        todayWeightKg += o.weightKg || 0;
      }
    }
    for (const s of filteredSide) {
      const dk = toDateKey(s.createdAt);
      const rev = s.totalAmount || 0;
      revenueByDay.set(dk, (revenueByDay.get(dk) || 0) + rev);
      if (dk === todayKey) {
        todayRevenue += rev;
      }
    }

    const activeDays = Math.max(1, revenueByDay.size);
    const avgDaily = totalRevenue / activeDays;
    const estimate = Math.round(Math.max(todayRevenue, avgDaily));
    const progressPct = estimate > 0 ? Math.min(100, Math.round((todayRevenue / estimate) * 100)) : 0;

    return {
      todayRevenue: Math.round(todayRevenue),
      todayOrders,
      todayWeightKg: Number(todayWeightKg.toFixed(1)),
      avgDaily: Math.round(avgDaily),
      activeDays,
      estimate,
      progressPct,
      monthlyProjection: estimate * 30,
    };
  }, [filteredOrders, filteredSide, todayKey, totalRevenue]);

  const slide = SLIDES[slideIdx];
  const canJump = (nav: NavSection) => canAccessNav(profile.role, nav);

  const allShortcuts: { label: string; desc: string; nav: NavSection; icon: React.ReactNode; accent: string }[] = [
    { label: 'POS Laundry', desc: 'Transaksi cuci & lipat baru', nav: 'laundry-pos', icon: <ShoppingBag className="w-4 h-4" />, accent: 'bg-[#E8F2FE] text-[#2F80ED]' },
    { label: 'POS Bisnis Sampingan', desc: 'Kopi, minuman & camilan', nav: 'side-pos', icon: <Coffee className="w-4 h-4" />, accent: 'bg-[#F1EDFF] text-[#7C5CFA]' },
    { label: 'Pemindai Barcode', desc: 'Pindai struk pesanan', nav: 'scanner', icon: <QrCode className="w-4 h-4" />, accent: 'bg-[#E7F7F1] text-[#16A37A]' },
    { label: 'Pesanan Aktif', desc: `${activeOrderCount} dalam antrean`, nav: 'status', icon: <Clock className="w-4 h-4" />, accent: 'bg-[#E8F2FE] text-[#2F80ED]' },
    { label: 'Status Proses', desc: '7 tahap pengerjaan', nav: 'status', icon: <PackageCheck className="w-4 h-4" />, accent: 'bg-[#FDF3E3] text-[#C97A10]' },
    { label: 'Data Pelanggan', desc: 'Isi barang, noda & rak', nav: 'customers', icon: <Users className="w-4 h-4" />, accent: 'bg-[#F1EDFF] text-[#7C5CFA]' },
    { label: 'Staf & Absensi', desc: 'Absen masuk/pulang & profil', nav: 'staff', icon: <Wallet className="w-4 h-4" />, accent: 'bg-[#E7F7F1] text-[#16A37A]' },
    { label: 'Laporan & Ekspor', desc: 'Grafik, PDF & Excel', nav: 'reports', icon: <BarChart3 className="w-4 h-4" />, accent: 'bg-[#E8F2FE] text-[#2F80ED]' },
  ];
  const shortcuts = allShortcuts.filter((s) => canJump(s.nav));

  const recentOrders = filteredOrders.slice(0, 6);

  return (
    <div className="space-y-6 ff-animate-in">
      {/* Banner Latar Belakang Utama "Welcome to FlipFold Laundry" */}
      <div className="relative rounded-2xl overflow-hidden border border-[#E2EAF3] bg-[#EEF5FC] shadow-sm">
        <div className="relative aspect-[16/9] sm:aspect-[21/7] lg:aspect-[24/7] min-h-[190px] max-h-[300px] w-full">
          <img
            src="/src/assets/images/dashboard_welcome_banner_1798543792075.jpg"
            alt="Welcome to FlipFold Laundry"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-left"
          />
          <div className="sr-only">
            <h1>Welcome to FlipFold Laundry</h1>
          </div>
          {/* Panel aksi halus di bagian bawah tanpa menutupi teks Welcome */}
          <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5 bg-gradient-to-t from-[#0D1A2D]/60 via-[#0D1A2D]/20 to-transparent flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <p className="text-xs sm:text-sm text-white drop-shadow-sm font-medium">
              {settings.tagline || 'Clean. Folded. Delivered.'} · Masuk sebagai {profile.displayName}
            </p>
            <div className="flex items-center gap-2 flex-wrap">
              {outlets.length > 0 && (profile.role === 'administrator' || profile.role === 'manager') && (
                <select
                  value={selectedOutletId}
                  onChange={(e) => onSelectOutlet(e.target.value)}
                  aria-label="Filter berdasarkan cabang"
                  className="px-3 py-2 rounded-lg bg-white/95 text-[#142033] border border-white/60 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/40 shadow-sm"
                >
                  <option value="all">Semua cabang ({outlets.length})</option>
                  {outlets.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.name}
                    </option>
                  ))}
                </select>
              )}
              {canJump('laundry-pos') && (
                <button
                  type="button"
                  onClick={() => onNavigate('laundry-pos')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1] transition-colors whitespace-nowrap shadow-sm"
                >
                  Pesanan laundry baru
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Grafik Donut Dibayar vs Belum Dibayar & Estimasi Harian (tepat di bawah banner Welcome) */}
      <div className="grid lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-7 bg-white border border-[#E2EAF3] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold text-[#142033]">
                Status Pembayaran (Dibayar vs Belum Dibayar)
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Perbandingan total tagihan laundry yang sudah diterima dan sisa pembayaran DP/belum lunas.
              </p>
            </div>
            <span className="text-xs font-semibold text-[#16A37A] tabular-nums">
              {paidPercent}% terkumpul
            </span>
          </div>

          <div className="grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-5 relative h-[196px]">
              {paymentDonutData.length === 0 ? (
                <div className="rounded-full border-[14px] border-[#EEF2F7] w-[156px] h-[156px] mx-auto my-4 flex flex-col items-center justify-center text-center px-3">
                  <span className="text-xs font-semibold text-[#142033]">0%</span>
                  <span className="text-[11px] text-[#5A6B82]">Belum ada tagihan</span>
                </div>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={paymentDonutData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={56}
                        outerRadius={84}
                        paddingAngle={paymentDonutData.length > 1 ? 3 : 0}
                        stroke="none"
                      >
                        {paymentDonutData.map((entry, idx) => (
                          <Cell key={idx} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value) => formatMoney(Number(Array.isArray(value) ? value[0] : (value ?? 0)), sym)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-display text-2xl font-bold text-[#142033] tabular-nums leading-none">
                      {paidPercent}%
                    </span>
                    <span className="text-[11px] text-[#5A6B82] mt-1">Dibayar</span>
                  </div>
                </>
              )}
            </div>

            <div className="sm:col-span-7 space-y-2.5 tabular-nums">
              <div className="rounded-xl bg-[#E7F7F1]/70 border border-[#BFEBD9]/60 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-3 h-3 rounded-full bg-[#16A37A] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#142033]">Sudah dibayar</div>
                    <div className="text-[11px] text-[#5A6B82]">
                      {filteredOrders.length - unpaidCount} transaksi lunas
                    </div>
                  </div>
                </div>
                <div className="text-sm font-bold text-[#16A37A] shrink-0">
                  {formatMoney(paidLaundryAmount, sym)}
                </div>
              </div>

              <div className="rounded-xl bg-[#FDF3E3]/80 border border-[#F5D8A8]/70 p-3.5 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-3 h-3 rounded-full bg-[#F59E0B] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#142033]">Belum dibayar / Sisa DP</div>
                    <div className="text-[11px] text-[#5A6B82]">
                      {unpaidCount} transaksi menunggu pelunasan
                    </div>
                  </div>
                </div>
                <div className="text-sm font-bold text-[#C97A10] shrink-0">
                  {formatMoney(unpaidAmount, sym)}
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-[#5A6B82] px-1 pt-0.5">
                <span>Total tagihan laundry: <strong className="text-[#142033]">{formatMoney(totalLaundryBilled, sym)}</strong></span>
                {sideRevenue > 0 && (
                  <span>Sampingan: <strong className="text-[#7C5CFA]">{formatMoney(sideRevenue, sym)}</strong></span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E2EAF3] rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#142033]">Estimasi Harian</h2>
              <p className="text-xs text-[#5A6B82]">
                Proyeksi omzet harian berdasarkan {dailyStats.activeDays} hari transaksi tercatat.
              </p>
            </div>
            <div className="w-9 h-9 rounded-xl bg-[#E8F2FE] text-[#2F80ED] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </div>
          </div>

          <div className="space-y-3 tabular-nums">
            <div>
              <div className="text-[11px] text-[#5A6B82]">Target / estimasi harian</div>
              <div className="font-display text-2xl sm:text-3xl font-bold text-[#2F80ED] mt-0.5">
                {formatMoney(dailyStats.estimate, sym)}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-[#5A6B82]">Capaian hari ini</span>
                <span className="font-semibold text-[#142033]">
                  {formatMoney(dailyStats.todayRevenue, sym)} ({dailyStats.progressPct}%)
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#E9EFF6] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#2F80ED] to-[#16A37A] transition-all duration-500"
                  style={{ width: `${dailyStats.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#EEF2F7] tabular-nums">
            <div className="rounded-lg bg-[#F6F9FC] p-2.5">
              <div className="text-[10px] text-[#5A6B82]">Order hari ini</div>
              <div className="text-sm font-bold text-[#142033] mt-0.5">{dailyStats.todayOrders}</div>
            </div>
            <div className="rounded-lg bg-[#F6F9FC] p-2.5">
              <div className="text-[10px] text-[#5A6B82]">Berat hari ini</div>
              <div className="text-sm font-bold text-[#142033] mt-0.5">{dailyStats.todayWeightKg} kg</div>
            </div>
            <div className="rounded-lg bg-[#F6F9FC] p-2.5">
              <div className="text-[10px] text-[#5A6B82]">Proyeksi 30 hari</div>
              <div className="text-xs font-bold text-[#7C5CFA] mt-1 truncate" title={formatMoney(dailyStats.monthlyProjection, sym)}>
                {formatMoney(dailyStats.monthlyProjection, sym)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Panduan muat data awal untuk ruang kerja kosong */}
      {outlets.length === 0 && profile.role === 'administrator' && onLoadStarterData && (
        <div className="bg-white border border-[#D4E6FC] rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#E8F2FE] flex items-center justify-center text-[#2F80ED] shrink-0">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-semibold text-[#142033]">Siapkan ruang kerja multi-outlet Anda</h2>
              <p className="text-xs text-[#5A6B82] mt-0.5">
                Muat contoh cabang, paket laundry, paket bulanan, menu kafe bergambar, dan contoh pesanan dalam Rupiah (IDR). Anda dapat mengubah atau menghapusnya kapan saja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onLoadStarterData}
            disabled={seeding}
            className="px-4 py-2.5 rounded-lg bg-[#7C5CFA] text-white text-xs font-semibold hover:bg-[#6948E8] transition-colors whitespace-nowrap disabled:opacity-60"
          >
            {seeding ? 'Memuat data...' : 'Muat data contoh'}
          </button>
        </div>
      )}

      {/* Slider Foto Operasional & Promo */}
      <div
        className="relative rounded-2xl overflow-hidden bg-[#142033] aspect-[16/9] sm:aspect-[21/7] lg:aspect-[24/7]"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
      >
        <img
          src={slide.src}
          alt={slide.title}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover transition-opacity duration-300"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0D1A2D]/85 via-[#0D1A2D]/35 to-transparent" />
        <div className="absolute inset-0 p-5 sm:p-8 flex flex-col justify-end text-white max-w-xl space-y-2">
          <div className="text-xs font-medium text-[#D5F6EB]">{slide.eyebrow}</div>
          <h2 className="font-display text-xl sm:text-3xl font-semibold leading-tight text-balance">
            {slide.title}
          </h2>
          <p className="hidden sm:block text-sm text-white/85">{slide.subtitle}</p>
          {canJump(slide.target) && (
            <div className="pt-1.5">
              <button
                type="button"
                onClick={() => onNavigate(slide.target)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-white text-[#142033] text-xs font-semibold hover:bg-[#EEF5FC] transition-colors"
              >
                {slide.cta}
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
        <div className="absolute bottom-4 right-4 flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i - 1 + SLIDES.length) % SLIDES.length)}
            className="w-8 h-8 rounded-lg bg-black/35 text-white hover:bg-black/55 flex items-center justify-center transition-colors"
            aria-label="Slide sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % SLIDES.length)}
            className="w-8 h-8 rounded-lg bg-black/35 text-white hover:bg-black/55 flex items-center justify-center transition-colors"
            aria-label="Slide berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
        <div className="hidden sm:flex absolute top-4 right-4 items-center gap-1.5">
          {SLIDES.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setSlideIdx(idx)}
              className={`h-1.5 rounded-full transition-all ${idx === slideIdx ? 'w-6 bg-white' : 'w-2 bg-white/45'}`}
              aria-label={`Slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>

      {/* Ringkasan KPI */}
      <div className="grid grid-cols-2 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total pendapatan', value: formatMoney(totalRevenue, sym), sub: 'Laundry + bisnis sampingan' },
          { label: 'Pesanan aktif', value: String(activeOrderCount), sub: 'Sedang diproses' },
          { label: 'Siap diambil', value: String(readyCount), sub: 'Menunggu pelanggan' },
          { label: 'Belum lunas / DP', value: String(unpaidCount), sub: `Sisa ${formatMoney(unpaidAmount, sym)}` },
          { label: 'Pelanggan', value: String(customerCount), sub: 'Total pelanggan unik' },
          { label: 'Staf hadir', value: String(presentStaff), sub: `Tanggal ${todayKey}` },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="bg-white border border-[#E2EAF3] rounded-xl p-4 flex flex-col justify-between gap-2"
          >
            <div className="text-xs text-[#5A6B82]">{kpi.label}</div>
            <div className="font-display text-lg sm:text-xl font-semibold text-[#142033] tabular-nums truncate">
              {kpi.value}
            </div>
            <div className="text-[11px] text-[#5A6B82] truncate">{kpi.sub}</div>
          </div>
        ))}
      </div>

      {/* Pintasan Cepat */}
      <div className="space-y-3">
        <h2 className="font-display text-base font-semibold text-[#142033]">Pintasan cepat</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {shortcuts.map((sc) => (
            <button
              key={sc.label}
              type="button"
              onClick={() => onNavigate(sc.nav)}
              className="group text-left bg-white border border-[#E2EAF3] rounded-xl p-4 hover:border-[#2F80ED]/50 transition-colors flex flex-col gap-3 min-h-[104px]"
            >
              <div className={`w-9 h-9 rounded-lg flex items-center justify-center ${sc.accent}`}>
                {sc.icon}
              </div>
              <div className="space-y-0.5">
                <div className="text-sm font-semibold text-[#142033] group-hover:text-[#2F80ED] transition-colors">
                  {sc.label}
                </div>
                <div className="text-xs text-[#5A6B82]">{sc.desc}</div>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Ringkasan Tahapan Proses */}
      <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-display text-base font-semibold text-[#142033]">Ringkasan tahapan proses</h2>
          <button
            type="button"
            onClick={() => onNavigate('status')}
            className="text-xs font-medium text-[#2F80ED] hover:underline whitespace-nowrap"
          >
            Kelola status
          </button>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {ORDER_STATUSES.map((st) => {
            const count = filteredOrders.filter((o) => o.status === st.key).length;
            return (
              <button
                key={st.key}
                type="button"
                onClick={() => onNavigate('status')}
                className="text-left p-3 rounded-xl bg-[#F6F9FC] hover:bg-[#EEF5FC] transition-colors"
              >
                <div className={`text-xs font-medium ${st.color}`}>{st.short}</div>
                <div className="font-display text-xl font-semibold text-[#142033] tabular-nums mt-1">
                  {count}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Pesanan Terbaru */}
      <div className="bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2EAF3]">
          <h2 className="font-display text-base font-semibold text-[#142033]">Pesanan terbaru</h2>
          <button
            type="button"
            onClick={() => onNavigate('status')}
            className="text-xs font-medium text-[#2F80ED] hover:underline whitespace-nowrap"
          >
            Lihat semua
          </button>
        </div>

        {recentOrders.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <p className="text-sm font-medium text-[#142033]">Belum ada transaksi yang tercatat</p>
            <p className="text-xs text-[#5A6B82]">
              Buat transaksi laundry pertama di POS Laundry atau muat data contoh di atas.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                <tr>
                  <th className="py-3 px-5 font-medium">No. TX / Cabang</th>
                  <th className="py-3 px-4 font-medium">Pelanggan</th>
                  <th className="py-3 px-4 font-medium">Layanan</th>
                  <th className="py-3 px-4 font-medium text-right">Berat</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Sisa</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-5 font-medium text-right">Struk</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-[#F9FBFE] transition-colors">
                    <td className="py-3 px-5 whitespace-nowrap">
                      <div className="font-mono text-xs font-medium text-[#142033]">{o.txNumber}</div>
                      <div className="text-xs text-[#5A6B82]">{o.outletName || o.outletId}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#142033]">{o.customerName}</div>
                      <div className="text-xs text-[#5A6B82]">{o.customerPhone || 'Tanpa telepon'}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-xs text-[#5A6B82]">
                      {o.packageName || o.monthlyPackageName || 'Reguler'} · {paymentMethodLabel(o.paymentMethod)}
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums text-xs text-[#142033] whitespace-nowrap">
                      {o.weightKg.toFixed(1)} kg
                    </td>
                    <td className="py-3 px-4 text-right tabular-nums font-medium text-[#142033] whitespace-nowrap">
                      {formatMoney(o.totalAmount, sym)}
                    </td>
                    <td className={`py-3 px-4 text-right tabular-nums text-xs font-medium whitespace-nowrap ${o.remainingBalance > 0 ? 'text-[#C97A10]' : 'text-[#16A37A]'}`}>
                      {o.remainingBalance > 0 ? formatMoney(o.remainingBalance, sym) : 'Lunas'}
                    </td>
                    <td className={`py-3 px-4 text-xs font-medium whitespace-nowrap ${statusColor(o.status)}`}>
                      {statusLabel(o.status)}
                    </td>
                    <td className="py-3 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenReceipt(o)}
                        className="text-xs font-medium text-[#2F80ED] hover:underline"
                      >
                        Buka
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
