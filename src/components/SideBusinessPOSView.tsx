import React, { useMemo, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Camera,
  Coffee,
  Edit3,
  Image as ImageIcon,
  MessageCircle,
  Minus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  ShoppingCart,
  Store,
  Trash2,
  Upload,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType, safeId } from '../lib/firebase';
import { buildWhatsAppLink, compressImageToDataUrl, formatSideReceiptText } from '../lib/exportUtils';
import {
  DEFAULT_SIDE_BUSINESS_IDENTITY,
  type SideBusinessIdentity,
} from '../lib/sideBusinessTheme';
import type {
  AppSettings,
  Outlet,
  SideOrder,
  SidePaymentMethod,
  SideProduct,
  UserProfile,
} from '../types';
import { formatDateTime, formatMoney, paymentMethodLabel, SIDE_PAYMENT_METHODS } from '../types';

interface SideBusinessPOSViewProps {
  profile: UserProfile;
  settings: AppSettings;
  outlets: Outlet[];
  products: SideProduct[];
  sideOrders: SideOrder[];
  sideIdentity: SideBusinessIdentity;
  onUpdateSideIdentity: (next: SideBusinessIdentity) => Promise<void>;
  onOrderCreated: (order: SideOrder) => void;
}

const CATEGORY_PRESETS = ['Kopi', 'Minuman', 'Makanan Ringan', 'Perawatan'];

export const SideBusinessPOSView: React.FC<SideBusinessPOSViewProps> = ({
  profile,
  settings,
  outlets,
  products,
  sideOrders,
  sideIdentity,
  onUpdateSideIdentity,
  onOrderCreated,
}) => {
  const sym = settings.currencySymbol || 'Rp';
  const [tab, setTab] = useState<'pos' | 'products' | 'sales'>('pos');
  const [category, setCategory] = useState('Semua');
  const [cart, setCart] = useState<{ product: SideProduct; qty: number }[]>([]);
  const [customerName, setCustomerName] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<SidePaymentMethod>('cash');
  const [outletId, setOutletId] = useState(
    outlets.find((o) => o.id === profile.outletId)?.id || outlets[0]?.id || profile.outletId || 'outlet-main',
  );
  const [busy, setBusy] = useState(false);
  const [lastSideOrder, setLastSideOrder] = useState<SideOrder | null>(null);

  // Formulir tambah / ubah menu kustom dengan foto & harga
  const [editingId, setEditingId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState('Kopi');
  const [pPrice, setPPrice] = useState('');
  const [pStock, setPStock] = useState('25');
  const [pDisc, setPDisc] = useState('0');
  const [pSku, setPSku] = useState('');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pUrlInput, setPUrlInput] = useState('');
  const [formErr, setFormErr] = useState<string | null>(null);
  const [formMsg, setFormMsg] = useState<string | null>(null);

  // Panel ubah nama & logo usaha sampingan
  const [identityOpen, setIdentityOpen] = useState(false);
  const [draftBizName, setDraftBizName] = useState(sideIdentity.businessName);
  const [draftBizLogo, setDraftBizLogo] = useState(sideIdentity.logoUrl);
  const [identityBusy, setIdentityBusy] = useState(false);
  const [identityMsg, setIdentityMsg] = useState<string | null>(null);
  const [identityErr, setIdentityErr] = useState<string | null>(null);

  const canManage = profile.role === 'administrator' || profile.role === 'manager';

  const openIdentityEditor = () => {
    setDraftBizName(sideIdentity.businessName);
    setDraftBizLogo(sideIdentity.logoUrl);
    setIdentityMsg(null);
    setIdentityErr(null);
    setIdentityOpen((prev) => !prev);
  };

  const handleSideLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIdentityErr(null);
    try {
      const compressed = await compressImageToDataUrl(file, 320, 0.8);
      if (compressed.length > 195000) {
        setIdentityErr('Ukuran logo terlalu besar. Pilih file gambar yang lebih ringan.');
        return;
      }
      setDraftBizLogo(compressed);
    } catch {
      setIdentityErr('Gagal memproses file logo. Gunakan format PNG, JPG, atau WEBP.');
    }
  };

  const handleSaveIdentity = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = draftBizName.trim().slice(0, 80);
    if (!cleanedName) {
      setIdentityErr('Nama usaha wajib diisi.');
      return;
    }
    if (draftBizLogo.length > 195000) {
      setIdentityErr('Ukuran logo melebihi batas. Unggah file gambar lebih kecil.');
      return;
    }
    setIdentityBusy(true);
    setIdentityErr(null);
    setIdentityMsg(null);
    try {
      await onUpdateSideIdentity({
        businessName: cleanedName,
        logoUrl: draftBizLogo,
      });
      setIdentityMsg(
        canManage
          ? 'Nama & logo usaha sampingan tersimpan dan disinkronkan.'
          : 'Nama & logo usaha tersimpan di perangkat ini.',
      );
      setTimeout(() => setIdentityMsg(null), 3500);
    } finally {
      setIdentityBusy(false);
    }
  };
  const categories = useMemo(
    () => ['Semua', ...Array.from(new Set(products.map((p) => p.category)))],
    [products],
  );
  const visibleProducts = products.filter(
    (p) => p.active && (category === 'Semua' || p.category === category),
  );

  const cartQtyOf = (productId: string) =>
    cart.find((i) => i.product.id === productId)?.qty || 0;

  const addToCart = (product: SideProduct) => {
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.product.id === product.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], qty: Math.min(product.stock, next[idx].qty + 1) };
        return next;
      }
      return [...prev, { product, qty: 1 }];
    });
  };

  const changeQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => (i.product.id === productId ? { ...i, qty: i.qty + delta } : i))
        .filter((i) => i.qty > 0),
    );
  };

  const totals = useMemo(() => {
    const subtotal = cart.reduce((sum, i) => sum + i.product.price * i.qty, 0);
    const discountAmount = cart.reduce(
      (sum, i) => sum + (i.product.price * i.qty * (i.product.discountPercent || 0)) / 100,
      0,
    );
    const totalAmount = Math.max(0, Math.round(subtotal - discountAmount));
    return {
      subtotal: Math.round(subtotal),
      discountAmount: Math.round(discountAmount),
      totalAmount,
      count: cart.reduce((s, i) => s + i.qty, 0),
    };
  }, [cart]);

  const handleCheckout = async () => {
    if (cart.length === 0) return;
    setBusy(true);
    const id = safeId('so');
    const num = Math.floor(1000 + Math.random() * 9000);
    const txNumber = `CF-${new Date().getFullYear()}-${num}`;
    const chosenOutlet = outlets.find((o) => o.id === outletId);
    const itemsSummary = cart.map((i) => `${i.qty}x ${i.product.name}`).join(', ');

    const payload: Omit<SideOrder, 'createdAt'> = {
      id,
      txNumber,
      outletId: chosenOutlet?.id || outletId || 'outlet-main',
      outletName: chosenOutlet?.name || 'Cabang Utama',
      cashierUid: profile.uid,
      cashierName: profile.displayName,
      customerName: customerName.trim() || 'Pelanggan Umum',
      itemsSummary,
      itemCount: totals.count,
      subtotal: totals.subtotal,
      discountAmount: totals.discountAmount,
      totalAmount: totals.totalAmount,
      paymentMethod,
    };

    try {
      await setDoc(doc(db, 'sideOrders', id), { ...payload, createdAt: serverTimestamp() });
      for (const item of cart) {
        const nextStock = Math.max(0, item.product.stock - item.qty);
        await updateDoc(doc(db, 'sideProducts', item.product.id), {
          stock: nextStock,
          updatedAt: serverTimestamp(),
        });
      }
      const createdSide: SideOrder = { ...payload, createdAt: null };
      setLastSideOrder(createdSide);
      setCart([]);
      setCustomerName('');
      onOrderCreated(createdSide);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `sideOrders/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setPName('');
    setPCategory('Kopi');
    setPPrice('');
    setPStock('25');
    setPDisc('0');
    setPSku('');
    setPImageUrl('');
    setPUrlInput('');
    setFormErr(null);
  };

  const startEditProduct = (p: SideProduct) => {
    setEditingId(p.id);
    setPName(p.name);
    setPCategory(p.category);
    setPPrice(String(p.price));
    setPStock(String(p.stock));
    setPDisc(String(p.discountPercent || 0));
    setPSku(p.sku || '');
    setPImageUrl(p.imageUrl || '');
    setPUrlInput(p.imageUrl && !p.imageUrl.startsWith('data:') ? p.imageUrl : '');
    setFormErr(null);
    setFormMsg(null);
    setTab('products');
  };

  const handleMenuPhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFormErr(null);
    try {
      const compressed = await compressImageToDataUrl(file, 480, 0.72);
      if (compressed.length > 190000) {
        setFormErr('Ukuran foto terlalu besar. Pilih foto yang lebih ringan.');
        return;
      }
      setPImageUrl(compressed);
      setPUrlInput('');
    } catch {
      setFormErr('Gagal memproses foto menu. Gunakan format JPG atau PNG.');
    }
  };

  const applyPhotoUrl = () => {
    const clean = pUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/|^\/|^data:image\//i.test(clean)) {
      setFormErr('Masukkan URL gambar valid yang diawali https:// atau /');
      return;
    }
    setFormErr(null);
    setPImageUrl(clean);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErr(null);
    setFormMsg(null);
    if (!pName.trim() || !pPrice) {
      setFormErr('Nama menu dan harga wajib diisi.');
      return;
    }
    if (pImageUrl.length > 195000) {
      setFormErr('Foto menu melebihi batas ukuran. Unggah gambar lebih kecil atau gunakan URL.');
      return;
    }

    const id = editingId || safeId('sp');
    try {
      await setDoc(doc(db, 'sideProducts', id), {
        id,
        name: pName.trim(),
        category: pCategory.trim() || 'Umum',
        price: Math.max(0, Math.round(parseFloat(pPrice) || 0)),
        cost: 0,
        stock: Math.max(0, parseInt(pStock, 10) || 0),
        discountPercent: Math.max(0, Math.min(100, parseFloat(pDisc) || 0)),
        sku: pSku.trim() || `MN-${Math.floor(100 + Math.random() * 900)}`,
        imageUrl: pImageUrl,
        active: true,
        updatedAt: serverTimestamp(),
      });
      setFormMsg(editingId ? 'Menu berhasil diperbarui.' : 'Menu baru berhasil ditambahkan.');
      resetForm();
      setTimeout(() => setFormMsg(null), 3000);
    } catch (err) {
      handleFirestoreError(err, editingId ? OperationType.UPDATE : OperationType.CREATE, `sideProducts/${id}`);
    }
  };

  const toggleProductActive = async (p: SideProduct) => {
    try {
      await updateDoc(doc(db, 'sideProducts', p.id), {
        active: !p.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sideProducts/${p.id}`);
    }
  };

  const totalSideRevenue = sideOrders.reduce((s, o) => s + o.totalAmount, 0);

  return (
    <div className="space-y-5 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#F1EDFF] border border-[#DDD4FF] flex items-center justify-center overflow-hidden shrink-0">
            {sideIdentity.logoUrl ? (
              <img
                src={sideIdentity.logoUrl}
                alt={sideIdentity.businessName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain bg-white p-1"
              />
            ) : (
              <Coffee className="w-6 h-6 text-[#7C5CFA]" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="font-display text-2xl font-semibold text-[#142033] truncate">
                {sideIdentity.businessName}
              </h1>
              <button
                type="button"
                onClick={openIdentityEditor}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F1EDFF] text-[#5B3DF5] text-[11px] font-semibold hover:opacity-90 whitespace-nowrap"
              >
                <Store className="w-3 h-3" />
                {identityOpen ? 'Tutup Edit Usaha' : 'Ubah Nama & Logo'}
              </button>
            </div>
            <p className="text-sm text-[#5A6B82]">
              Kasir bisnis sampingan terpisah dengan nama usaha, logo, menu bergambar & struk khusus.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFF6] self-start overflow-x-auto max-w-full shrink-0">
          {([
            ['pos', 'Kasir'],
            ['products', 'Kelola Menu & Foto'],
            ['sales', 'Riwayat Penjualan'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                tab === key ? 'bg-white text-[#142033] shadow-sm' : 'text-[#5A6B82]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {identityOpen && (
        <form
          onSubmit={handleSaveIdentity}
          className="bg-white border border-[#DDD4FF] rounded-2xl p-5 space-y-4 shadow-sm"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
                <Store className="w-4 h-4 text-[#7C5CFA]" />
                Identitas Usaha Sampingan & Struk
              </h2>
              <p className="text-xs text-[#5A6B82] mt-0.5">
                Nama dan logo di sini tampil khusus pada kasir dan desain struk bisnis sampingan (terpisah dari struk laundry).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIdentityOpen(false)}
              className="p-1.5 rounded-lg text-[#5A6B82] hover:bg-[#F6F9FC]"
              aria-label="Tutup panel"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {identityErr && (
            <div className="rounded-lg bg-[#FDECEE] px-3 py-2 text-xs text-[#9E2A3B]">{identityErr}</div>
          )}
          {identityMsg && (
            <div className="rounded-lg bg-[#E7F7F1] px-3 py-2 text-xs text-[#16654D]">{identityMsg}</div>
          )}

          <div className="grid sm:grid-cols-12 gap-4 items-center">
            <div className="sm:col-span-4 flex items-center gap-3.5">
              <div className="w-20 h-20 rounded-2xl border-2 border-dashed border-[#CBD7E6] bg-[#F6F9FC] flex items-center justify-center overflow-hidden shrink-0">
                {draftBizLogo ? (
                  <img
                    src={draftBizLogo}
                    alt="Pratinjau logo usaha"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain bg-white p-1"
                  />
                ) : (
                  <div className="text-center text-[#5A6B82]/70">
                    <Coffee className="w-6 h-6 mx-auto" />
                    <span className="text-[9px] block mt-0.5">Logo Default</span>
                  </div>
                )}
              </div>
              <div className="space-y-1.5 min-w-0">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F1EDFF] text-[#5B3DF5] text-xs font-semibold cursor-pointer hover:opacity-90 whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  Pilih File Logo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={handleSideLogoUpload}
                  />
                </label>
                {draftBizLogo && (
                  <button
                    type="button"
                    onClick={() => setDraftBizLogo('')}
                    className="flex items-center gap-1 text-[11px] text-[#D6455D] hover:underline"
                  >
                    <Trash2 className="w-3 h-3" /> Hapus logo
                  </button>
                )}
              </div>
            </div>

            <div className="sm:col-span-8 space-y-2.5">
              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1">
                  Nama Usaha Sampingan (bisa diubah manual)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  required
                  value={draftBizName}
                  onChange={(e) => setDraftBizName(e.target.value)}
                  placeholder="Contoh: Kopi Sudut FlipFold"
                  className="w-full px-3 py-2.5 rounded-lg border border-[#E2EAF3] text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#7C5CFA]/30"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDraftBizName(DEFAULT_SIDE_BUSINESS_IDENTITY.businessName);
                    setDraftBizLogo('');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2EAF3] text-xs text-[#5A6B82] hover:text-[#142033]"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reset default
                </button>
                <button
                  type="submit"
                  disabled={identityBusy}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7C5CFA] text-white text-xs font-semibold hover:bg-[#6948E8] disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {identityBusy ? 'Menyimpan...' : 'Simpan Identitas'}
                </button>
              </div>
              {!canManage && (
                <p className="text-[11px] text-[#5A6B82]">
                  Catatan: Perubahan tersimpan di perangkat ini. Akun Administrator/Manajer menyinkronkan ke semua outlet.
                </p>
              )}
            </div>
          </div>
        </form>
      )}

      {tab === 'pos' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-4">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors border ${
                      category === cat
                        ? 'bg-[#7C5CFA] border-[#7C5CFA] text-white'
                        : 'bg-white border-[#E2EAF3] text-[#142033] hover:bg-[#EEF5FC]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
              {canManage && (
                <button
                  type="button"
                  onClick={() => {
                    resetForm();
                    setTab('products');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#F1EDFF] text-[#7C5CFA] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah menu
                </button>
              )}
            </div>

            {visibleProducts.length === 0 ? (
              <div className="bg-white border border-[#E2EAF3] rounded-2xl p-10 text-center space-y-2 text-sm text-[#5A6B82]">
                <UtensilsCrossed className="w-7 h-7 mx-auto opacity-50" />
                <p>Belum ada produk tersedia pada kategori ini. Tambahkan menu baru di tab Kelola Menu & Foto.</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                {visibleProducts.map((p) => {
                  const discounted = p.price * (1 - (p.discountPercent || 0) / 100);
                  const qtyInCart = cartQtyOf(p.id);
                  return (
                    <button
                      key={p.id}
                      type="button"
                      disabled={p.stock <= 0}
                      onClick={() => addToCart(p)}
                      className={`group text-left bg-white border rounded-2xl overflow-hidden transition-all flex flex-col justify-between disabled:opacity-50 ${
                        qtyInCart > 0
                          ? 'border-[#7C5CFA] ring-2 ring-[#7C5CFA]/20'
                          : 'border-[#E2EAF3] hover:border-[#7C5CFA]/60'
                      }`}
                    >
                      {/* Foto Menu */}
                      <div className="relative aspect-[4/3] w-full bg-[#F6F9FC] overflow-hidden">
                        {p.imageUrl ? (
                          <img
                            src={p.imageUrl}
                            alt={p.name}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-[#5A6B82]/55 gap-1">
                            <Coffee className="w-8 h-8" />
                            <span className="text-[10px]">Tanpa foto</span>
                          </div>
                        )}
                        {qtyInCart > 0 && (
                          <span className="absolute top-2 right-2 min-w-[24px] h-6 px-1.5 rounded-full bg-[#7C5CFA] text-white text-xs font-bold flex items-center justify-center shadow-sm tabular-nums">
                            {qtyInCart}
                          </span>
                        )}
                        {(p.discountPercent || 0) > 0 && (
                          <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#16A37A] text-white text-[10px] font-semibold">
                            -{p.discountPercent}%
                          </span>
                        )}
                      </div>

                      <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                        <div>
                          <div className="text-[11px] text-[#7C5CFA] font-medium truncate">
                            {p.category} · {p.sku}
                          </div>
                          <div className="font-display text-sm font-semibold text-[#142033] mt-0.5 line-clamp-2">
                            {p.name}
                          </div>
                        </div>
                        <div className="flex items-baseline justify-between gap-2 tabular-nums">
                          <div className="min-w-0">
                            <span className="text-sm font-bold text-[#142033]">
                              {formatMoney(discounted, sym)}
                            </span>
                            {(p.discountPercent || 0) > 0 && (
                              <span className="block text-[10px] text-[#5A6B82] line-through">
                                {formatMoney(p.price, sym)}
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] text-[#5A6B82] shrink-0">Stok: {p.stock}</span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-4 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-4 lg:sticky lg:top-20">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
                <ShoppingCart className="w-4 h-4 text-[#7C5CFA]" />
                Keranjang pesanan
              </h2>
              <span className="text-xs text-[#5A6B82] tabular-nums">{totals.count} item</span>
            </div>

            {cart.length === 0 ? (
              <div className="py-10 text-center text-xs text-[#5A6B82]">
                Ketuk kartu menu di sebelah kiri untuk menambahkan pesanan.
              </div>
            ) : (
              <div className="divide-y divide-[#EEF2F7] max-h-[280px] overflow-y-auto">
                {cart.map((item) => (
                  <div key={item.product.id} className="py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {item.product.imageUrl ? (
                        <img
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 rounded-lg object-cover border border-[#E2EAF3] shrink-0"
                        />
                      ) : (
                        <div className="w-9 h-9 rounded-lg bg-[#F6F9FC] border border-[#E2EAF3] flex items-center justify-center shrink-0">
                          <Coffee className="w-4 h-4 text-[#5A6B82]" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#142033] truncate">{item.product.name}</div>
                        <div className="text-[11px] text-[#5A6B82] tabular-nums">
                          {formatMoney(item.product.price, sym)} / pcs
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button type="button" onClick={() => changeQty(item.product.id, -1)} className="w-7 h-7 rounded-lg bg-[#F6F9FC] flex items-center justify-center hover:bg-[#EEF5FC]">
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-5 text-center text-xs font-semibold tabular-nums">{item.qty}</span>
                      <button type="button" onClick={() => changeQty(item.product.id, 1)} className="w-7 h-7 rounded-lg bg-[#F6F9FC] flex items-center justify-center hover:bg-[#EEF5FC]">
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button type="button" onClick={() => changeQty(item.product.id, -item.qty)} className="p-1 text-[#D6455D] hover:bg-[#FDECEE] rounded-md">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="space-y-3 pt-2 border-t border-[#E2EAF3]">
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Nama pelanggan (opsional)"
                className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs"
              />
              {outlets.length > 0 && (
                <select
                  value={outletId}
                  onChange={(e) => setOutletId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
                >
                  {outlets.filter((o) => o.active).map((o) => (
                    <option key={o.id} value={o.id}>{o.name}</option>
                  ))}
                </select>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                {SIDE_PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm.key}
                    type="button"
                    onClick={() => setPaymentMethod(pm.key)}
                    className={`py-2 px-1 rounded-lg border text-[11px] font-medium whitespace-nowrap ${
                      paymentMethod === pm.key
                        ? 'bg-[#F1EDFF] border-[#7C5CFA] text-[#4C2EC4]'
                        : 'bg-white border-[#E2EAF3] text-[#142033]'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>

              <div className="space-y-1 text-xs tabular-nums">
                <div className="flex justify-between text-[#5A6B82]"><span>Subtotal</span><span>{formatMoney(totals.subtotal, sym)}</span></div>
                {totals.discountAmount > 0 && (
                  <div className="flex justify-between text-[#16A37A]"><span>Diskon</span><span>-{formatMoney(totals.discountAmount, sym)}</span></div>
                )}
                <div className="flex justify-between text-base font-bold text-[#142033] pt-1">
                  <span>Total</span>
                  <span>{formatMoney(totals.totalAmount, sym)}</span>
                </div>
              </div>

              <button
                type="button"
                disabled={cart.length === 0 || busy}
                onClick={handleCheckout}
                className="w-full py-3 rounded-xl bg-[#7C5CFA] text-white text-sm font-semibold hover:bg-[#6948E8] transition-colors disabled:opacity-50"
              >
                {busy ? 'Memproses...' : 'Selesaikan transaksi & struk'}
              </button>

              {(cart.length > 0 || lastSideOrder) && (
                <a
                  href={(() => {
                    if (cart.length > 0) {
                      const chosenOutlet = outlets.find((o) => o.id === outletId);
                      const draft: SideOrder = {
                        id: 'draft',
                        txNumber: `CF-${new Date().getFullYear()}-DRAFT`,
                        outletId: chosenOutlet?.id || outletId || 'outlet-main',
                        outletName: chosenOutlet?.name || 'Cabang Utama',
                        cashierUid: profile.uid,
                        cashierName: profile.displayName,
                        customerName: customerName.trim() || 'Pelanggan Umum',
                        itemsSummary: cart.map((i) => `${i.qty}x ${i.product.name}`).join(', '),
                        itemCount: totals.count,
                        subtotal: totals.subtotal,
                        discountAmount: totals.discountAmount,
                        totalAmount: totals.totalAmount,
                        paymentMethod,
                      };
                      return buildWhatsAppLink(
                        undefined,
                        formatSideReceiptText(draft, settings, sideIdentity.businessName),
                      );
                    }
                    return buildWhatsAppLink(
                      undefined,
                      formatSideReceiptText(lastSideOrder!, settings, sideIdentity.businessName),
                    );
                  })()}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  {cart.length > 0
                    ? 'Bagikan struk via WhatsApp'
                    : `Bagikan struk ${lastSideOrder?.txNumber} (WA)`}
                </a>
              )}
            </div>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          {canManage && (
            <form onSubmit={handleSaveProduct} className="lg:col-span-4 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold text-[#142033]">
                  {editingId ? 'Ubah menu produk' : 'Tambah menu baru'}
                </h2>
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="inline-flex items-center gap-1 text-xs text-[#5A6B82] hover:text-[#142033]"
                  >
                    <X className="w-3.5 h-3.5" /> Batal
                  </button>
                )}
              </div>

              {formErr && (
                <div className="rounded-lg bg-[#FDECEE] px-3 py-2 text-xs text-[#9E2A3B]">{formErr}</div>
              )}
              {formMsg && (
                <div className="rounded-lg bg-[#E7F7F1] px-3 py-2 text-xs text-[#16654D]">{formMsg}</div>
              )}

              {/* Pratinjau & Unggah Foto Menu */}
              <div className="space-y-2">
                <div className="relative aspect-[16/10] rounded-xl overflow-hidden bg-[#F6F9FC] border border-dashed border-[#CBD7E6] flex items-center justify-center">
                  {pImageUrl ? (
                    <>
                      <img src={pImageUrl} alt="Pratinjau menu" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => {
                          setPImageUrl('');
                          setPUrlInput('');
                        }}
                        className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/55 text-white hover:bg-black/75"
                        aria-label="Hapus foto menu"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="text-center text-xs text-[#5A6B82] space-y-1">
                      <ImageIcon className="w-6 h-6 mx-auto opacity-60" />
                      <div>Pratinjau foto menu</div>
                    </div>
                  )}
                </div>

                <label className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-[#CBD7E6] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer transition-colors">
                  <Camera className="w-3.5 h-3.5 text-[#7C5CFA]" />
                  Unggah foto menu
                  <input type="file" accept="image/*" className="hidden" onChange={handleMenuPhotoUpload} />
                </label>

                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={pUrlInput}
                    onChange={(e) => setPUrlInput(e.target.value)}
                    placeholder="Atau tempel URL foto..."
                    className="flex-1 min-w-0 px-3 py-1.5 rounded-lg border border-[#E2EAF3] text-xs"
                  />
                  <button
                    type="button"
                    onClick={applyPhotoUrl}
                    className="px-2.5 py-1.5 rounded-lg bg-[#EEF5FC] text-[#2F80ED] text-xs font-semibold hover:opacity-90 whitespace-nowrap"
                  >
                    Pakai
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1">Nama menu *</label>
                <input type="text" required value={pName} onChange={(e) => setPName(e.target.value)} placeholder="Contoh: Es Kopi Susu Gula Aren" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-[#142033]">Kategori</label>
                <div className="flex flex-wrap gap-1.5">
                  {CATEGORY_PRESETS.map((cp) => (
                    <button
                      key={cp}
                      type="button"
                      onClick={() => setPCategory(cp)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium border ${
                        pCategory === cp
                          ? 'bg-[#F1EDFF] border-[#7C5CFA] text-[#7C5CFA]'
                          : 'bg-white border-[#E2EAF3] text-[#5A6B82]'
                      }`}
                    >
                      {cp}
                    </button>
                  ))}
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <input type="text" value={pCategory} onChange={(e) => setPCategory(e.target.value)} placeholder="Kategori kustom" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                  <input type="text" value={pSku} onChange={(e) => setPSku(e.target.value)} placeholder="Kode SKU" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono" />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[11px] text-[#5A6B82] mb-1">Harga ({sym}) *</label>
                  <input type="number" min="0" step="500" required value={pPrice} onChange={(e) => setPPrice(e.target.value)} placeholder="20000" className="w-full px-2.5 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A6B82] mb-1">Stok</label>
                  <input type="number" min="0" value={pStock} onChange={(e) => setPStock(e.target.value)} placeholder="25" className="w-full px-2.5 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums" />
                </div>
                <div>
                  <label className="block text-[11px] text-[#5A6B82] mb-1">Diskon %</label>
                  <input type="number" min="0" max="100" value={pDisc} onChange={(e) => setPDisc(e.target.value)} placeholder="0" className="w-full px-2.5 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums" />
                </div>
              </div>

              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]">
                {editingId ? 'Simpan perubahan menu' : 'Simpan menu baru'}
              </button>
            </form>
          )}

          <div className={`${canManage ? 'lg:col-span-8' : 'lg:col-span-12'} bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden`}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Menu & Foto</th>
                    <th className="py-3 px-4 font-medium">Kategori</th>
                    <th className="py-3 px-4 font-medium text-right">Harga</th>
                    <th className="py-3 px-4 font-medium text-right">Diskon</th>
                    <th className="py-3 px-4 font-medium text-right">Stok</th>
                    {canManage && <th className="py-3 px-4 font-medium text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {products.map((p) => (
                    <tr key={p.id} className={!p.active ? 'opacity-60' : ''}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {p.imageUrl ? (
                            <img
                              src={p.imageUrl}
                              alt={p.name}
                              referrerPolicy="no-referrer"
                              className="w-11 h-11 rounded-xl object-cover border border-[#E2EAF3] shrink-0"
                            />
                          ) : (
                            <div className="w-11 h-11 rounded-xl bg-[#F6F9FC] border border-[#E2EAF3] flex items-center justify-center shrink-0">
                              <Coffee className="w-4 h-4 text-[#5A6B82]" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-medium text-[#142033] truncate">{p.name}</div>
                            <div className="font-mono text-[11px] text-[#5A6B82]">{p.sku}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#5A6B82]">{p.category}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium">{formatMoney(p.price, sym)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-xs text-[#16A37A]">{p.discountPercent || 0}%</td>
                      <td className="py-3 px-4 text-right tabular-nums font-medium">{p.stock}</td>
                      {canManage && (
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => startEditProduct(p)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E8F2FE] text-[#2F80ED] text-xs font-medium hover:opacity-90"
                            >
                              <Edit3 className="w-3 h-3" /> Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => toggleProductActive(p)}
                              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium ${
                                p.active ? 'bg-[#E7F7F1] text-[#16654D]' : 'bg-[#EEF2F7] text-[#5A6B82]'
                              }`}
                            >
                              {p.active ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'sales' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2EAF3] rounded-xl p-4 flex items-center justify-between">
            <span className="text-sm text-[#5A6B82]">Total pendapatan bisnis sampingan ({sideOrders.length} transaksi)</span>
            <span className="font-display text-2xl font-semibold text-[#7C5CFA] tabular-nums">{formatMoney(totalSideRevenue, sym)}</span>
          </div>
          <div className="bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                  <tr>
                    <th className="py-3 px-4 font-medium">No. TX / Cabang</th>
                    <th className="py-3 px-4 font-medium">Daftar Pesanan</th>
                    <th className="py-3 px-4 font-medium">Metode</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                    <th className="py-3 px-4 font-medium text-right">Struk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {sideOrders.map((so) => (
                    <tr key={so.id}>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono text-xs font-medium text-[#142033]">{so.txNumber}</div>
                        <div className="text-[11px] text-[#5A6B82]">{so.outletName || so.outletId} · {formatDateTime(so.createdAt)}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#142033]">{so.itemsSummary}</td>
                      <td className="py-3 px-4 text-xs text-[#5A6B82]">{paymentMethodLabel(so.paymentMethod)}</td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums">{formatMoney(so.totalAmount, sym)}</td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <a
                            href={buildWhatsAppLink(
                              undefined,
                              formatSideReceiptText(so, settings, sideIdentity.businessName),
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#E7F7F1] text-[#16654D] text-xs font-medium hover:opacity-90"
                            aria-label="Kirim struk WhatsApp"
                          >
                            <MessageCircle className="w-3.5 h-3.5" /> WA
                          </a>
                          <button type="button" onClick={() => onOrderCreated(so)} className="inline-flex items-center gap-1 text-xs font-medium text-[#7C5CFA] hover:underline">
                            <Printer className="w-3.5 h-3.5" /> Buka
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
