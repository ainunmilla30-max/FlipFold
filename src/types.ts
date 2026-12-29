import type { Timestamp } from 'firebase/firestore';

export type UserRole = 'administrator' | 'manager' | 'cashier' | 'staff';
export type EmploymentStatus = 'active' | 'inactive' | 'leave';
export type CatalogKind = 'package' | 'monthly' | 'addon' | 'discount' | 'surcharge';
export type PaymentType = 'full' | 'dp';
export type PaymentMethod = 'cash' | 'bank_transfer' | 'qris' | 'e_wallet';
export type SidePaymentMethod = 'cash' | 'bank_transfer' | 'qris';
export type PaymentStatus = 'paid' | 'partial' | 'unpaid';
export type OrderStatus =
  | 'received'
  | 'washing'
  | 'drying'
  | 'ironing'
  | 'packing'
  | 'ready'
  | 'picked_up';
export type AttendanceStatus = 'present' | 'late' | 'excused' | 'absent';
export type BrandPreset = 'flipfold' | 'iamwork';
export type LogoAnimationStyle = 'float' | 'ripple' | 'orbit' | 'flip' | 'breathe';
export type AppThemeId =
  | 'light-blue'
  | 'light-lavender'
  | 'light-mint'
  | 'dark-slate'
  | 'dark-indigo'
  | 'dark-forest';

export interface AppThemePreset {
  id: AppThemeId;
  label: string;
  mode: 'light' | 'dark';
  desc: string;
  swatches: [string, string, string];
}

export const APP_THEMES: AppThemePreset[] = [
  {
    id: 'light-blue',
    label: 'Biru Cerah',
    mode: 'light',
    desc: 'Terang, bersih, dan segar (bawaan)',
    swatches: ['#F6F9FC', '#2F80ED', '#7C5CFA'],
  },
  {
    id: 'light-lavender',
    label: 'Lavender Lembut',
    mode: 'light',
    desc: 'Nuansa ungu lembut yang elegan',
    swatches: ['#F7F5FD', '#7C5CFA', '#2F80ED'],
  },
  {
    id: 'light-mint',
    label: 'Hijau Segar',
    mode: 'light',
    desc: 'Sentuhan hijau tenang dan lapang',
    swatches: ['#F4FAF7', '#16A37A', '#2F80ED'],
  },
  {
    id: 'dark-slate',
    label: 'Gelap Elegan',
    mode: 'dark',
    desc: 'Mode gelap biru tua yang nyaman di mata',
    swatches: ['#0E1525', '#5A9CFF', '#9B84FF'],
  },
  {
    id: 'dark-indigo',
    label: 'Indigo Malam',
    mode: 'dark',
    desc: 'Gelap modern bernuansa ungu malam',
    swatches: ['#110E24', '#9B84FF', '#6EA8FF'],
  },
  {
    id: 'dark-forest',
    label: 'Hutan Gelap',
    mode: 'dark',
    desc: 'Gelap adem dengan aksen hijau zamrud',
    swatches: ['#0C1916', '#34C89E', '#69A4FF'],
  },
];

export interface UserProfile {
  uid: string;
  userIdCode?: string;
  email: string;
  displayName: string;
  phone?: string;
  address?: string;
  role: UserRole;
  outletId: string;
  employmentStatus: EmploymentStatus;
  joinDate?: string;
  photoUrl?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Outlet {
  id: string;
  name: string;
  code: string;
  address?: string;
  phone?: string;
  managerName?: string;
  openHours?: string;
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface CatalogItem {
  id: string;
  kind: CatalogKind;
  name: string;
  description?: string;
  unit: string;
  price: number;
  durationHours?: number;
  active: boolean;
  sortOrder?: number;
  updatedAt?: Timestamp | null;
}

export interface LaundryOrder {
  id: string;
  txNumber: string;
  barcode: string;
  outletId: string;
  outletName?: string;
  cashierUid: string;
  cashierName?: string;
  customerName: string;
  customerPhone?: string;
  weightKg: number;
  packageId?: string;
  packageName?: string;
  packagePrice?: number;
  monthlyPackageName?: string;
  addonsSummary?: string;
  addonsTotal?: number;
  discountAmount?: number;
  surchargeAmount?: number;
  subtotal?: number;
  totalAmount: number;
  paymentType: PaymentType;
  paidAmount: number;
  remainingBalance: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  estimatedCompletion?: string;
  requests?: string;
  notes?: string;
  itemContents?: string;
  itemQuantity?: number;
  stainNotes?: string;
  storageLocation?: string;
  hasPhoto?: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderPhoto {
  id?: string;
  orderId: string;
  dataUrl: string;
  caption?: string;
  uploadedBy: string;
  createdAt?: Timestamp | null;
}

export interface SideProduct {
  id: string;
  name: string;
  category: string;
  price: number;
  cost?: number;
  stock: number;
  discountPercent?: number;
  sku?: string;
  imageUrl?: string;
  active: boolean;
  updatedAt?: Timestamp | null;
}

export interface SideOrder {
  id: string;
  txNumber: string;
  outletId: string;
  outletName?: string;
  cashierUid: string;
  cashierName?: string;
  customerName?: string;
  itemsSummary: string;
  itemCount: number;
  subtotal?: number;
  discountAmount?: number;
  totalAmount: number;
  paymentMethod: SidePaymentMethod;
  createdAt?: Timestamp | null;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  staffName: string;
  role?: string;
  outletId: string;
  dateKey: string;
  clockInAt?: string;
  clockOutAt?: string;
  status: AttendanceStatus;
  notes?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface AppSettings {
  appName: string;
  tagline: string;
  brandPreset?: BrandPreset;
  currencySymbol: string;
  primaryColor?: string;
  accentColor?: string;
  qrisMerchantName?: string;
  qrisPayload?: string;
  whatsappNumber?: string;
  whatsappTemplate?: string;
  bluetoothPrinterName?: string;
  wifiPrinterHost?: string;
  wifiPrinterPort?: number;
  receiptHeader?: string;
  receiptFooter?: string;
  notifyOnStatusChange?: boolean;
  autoBackupEnabled?: boolean;
  customLogoUrl?: string;
  loginBackgroundUrl?: string;
  logoAnimation?: LogoAnimationStyle;
  themeId?: AppThemeId;
  sideBusinessName?: string;
  sideBusinessLogoUrl?: string;
  updatedAt?: Timestamp | null;
}

export const LOGIN_BG_PRESETS: { id: string; label: string; url: string }[] = [
  {
    id: 'linens',
    label: 'Linen Lembut',
    url: '/src/assets/images/login_studio_backdrop_1798542010140.jpg',
  },
  {
    id: 'studio',
    label: 'Studio Terang',
    url: '/src/assets/images/hero_laundry_studio_1798542009603.jpg',
  },
  {
    id: 'droplets',
    label: 'Cuci Segar',
    url: '/src/assets/images/promo_express_wash_1798542009540.jpg',
  },
  {
    id: 'bundle',
    label: 'Rak Rapi',
    url: '/src/assets/images/promo_monthly_bundle_1798542010363.jpg',
  },
  {
    id: 'cafe',
    label: 'Lounge Kafe',
    url: '/src/assets/images/promo_side_cafe_1798542012260.jpg',
  },
];

export const LOGO_ANIMATIONS: { id: LogoAnimationStyle; label: string; desc: string }[] = [
  { id: 'float', label: 'Gelembung Mengapung', desc: 'Gerak lembut dengan gelembung air naik' },
  { id: 'ripple', label: 'Riak Air', desc: 'Gelombang cucian menyebar melingkar' },
  { id: 'orbit', label: 'Orbit Gelembung', desc: 'Tetesan air berputar mengelilingi logo' },
  { id: 'flip', label: 'Lipat & Kilau', desc: 'Efek lipatan 3D halus yang dinamis' },
  { id: 'breathe', label: 'Napas Tenang', desc: 'Denyut skala halus dengan lingkaran cahaya' },
];

export interface ActivityLog {
  id: string;
  actorUid: string;
  actorName: string;
  actorRole?: string;
  outletId?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details?: string;
  createdAt?: Timestamp | null;
}

export const ORDER_STATUSES: { key: OrderStatus; label: string; short: string; color: string }[] = [
  { key: 'received', label: 'Pesanan diterima', short: 'Diterima', color: 'text-[#2F80ED]' },
  { key: 'washing', label: 'Sedang dicuci', short: 'Dicuci', color: 'text-[#2563EB]' },
  { key: 'drying', label: 'Sedang dikeringkan', short: 'Dikeringkan', color: 'text-[#7C5CFA]' },
  { key: 'ironing', label: 'Sedang disetrika', short: 'Disetrika', color: 'text-[#6D28D9]' },
  { key: 'packing', label: 'Sedang dikemas', short: 'Dikemas', color: 'text-[#C97A10]' },
  { key: 'ready', label: 'Siap diambil', short: 'Siap Ambil', color: 'text-[#16A37A]' },
  { key: 'picked_up', label: 'Sudah diambil', short: 'Diambil', color: 'text-[#5A6B82]' },
];

export const PAYMENT_METHODS: { key: PaymentMethod; label: string }[] = [
  { key: 'cash', label: 'Tunai' },
  { key: 'bank_transfer', label: 'Transfer Bank' },
  { key: 'qris', label: 'QRIS' },
  { key: 'e_wallet', label: 'E-Wallet' },
];

export const SIDE_PAYMENT_METHODS: { key: SidePaymentMethod; label: string }[] = [
  { key: 'cash', label: 'Tunai' },
  { key: 'bank_transfer', label: 'Transfer Bank' },
  { key: 'qris', label: 'QRIS' },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  administrator: 'Administrator',
  manager: 'Manajer',
  cashier: 'Kasir',
  staff: 'Staf',
};

export const CATALOG_KIND_LABELS: Record<CatalogKind, string> = {
  package: 'Paket Laundry',
  monthly: 'Paket Bulanan',
  addon: 'Layanan Tambahan',
  discount: 'Diskon',
  surcharge: 'Biaya Tambahan',
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  present: 'Hadir',
  late: 'Terlambat',
  excused: 'Izin',
  absent: 'Tidak Hadir',
};

export const EMPLOYMENT_STATUS_LABELS: Record<EmploymentStatus, string> = {
  active: 'Aktif',
  leave: 'Cuti',
  inactive: 'Nonaktif',
};

export function statusLabel(status: OrderStatus): string {
  return ORDER_STATUSES.find((s) => s.key === status)?.label ?? status;
}

export function statusColor(status: OrderStatus): string {
  return ORDER_STATUSES.find((s) => s.key === status)?.color ?? 'text-[#5A6B82]';
}

export function paymentMethodLabel(method: string): string {
  return PAYMENT_METHODS.find((m) => m.key === method)?.label ?? method;
}

export function formatMoney(amount: number, symbol = 'Rp'): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const cleanSym = (symbol || 'Rp').trim();
  const isRupiah = /^(rp|idr)$/i.test(cleanSym);
  if (isRupiah) {
    return `${cleanSym === 'IDR' ? 'Rp' : cleanSym} ${Math.round(safe).toLocaleString('id-ID')}`;
  }
  return `${cleanSym}${safe.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function formatDateTime(ts?: Timestamp | null): string {
  if (!ts) return 'Baru saja';
  try {
    const d = typeof ts.toDate === 'function' ? ts.toDate() : new Date();
    return d.toLocaleString('id-ID', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '—';
  }
}

export function formatDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function roleRank(role: UserRole): number {
  switch (role) {
    case 'administrator':
      return 4;
    case 'manager':
      return 3;
    case 'cashier':
      return 2;
    case 'staff':
    default:
      return 1;
  }
}

export function canAccessNav(role: UserRole, nav: NavSection): boolean {
  const rank = roleRank(role);
  if (nav === 'dashboard' || nav === 'status' || nav === 'scanner' || nav === 'staff') return true;
  if (nav === 'laundry-pos' || nav === 'side-pos' || nav === 'customers') return rank >= 2;
  if (nav === 'reports') return rank >= 3;
  if (nav === 'outlets' || nav === 'settings') return rank >= 4;
  return false;
}

export type NavSection =
  | 'dashboard'
  | 'laundry-pos'
  | 'side-pos'
  | 'scanner'
  | 'status'
  | 'customers'
  | 'staff'
  | 'outlets'
  | 'reports'
  | 'settings';
