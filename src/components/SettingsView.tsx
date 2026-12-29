import React, { useState } from 'react';
import { updatePassword } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import {
  Check,
  CheckCircle2,
  Database,
  KeyRound,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Upload,
} from 'lucide-react';
import { auth, db, handleFirestoreError, OperationType, safeId } from '../lib/firebase';
import { compressImageToDataUrl, downloadJSONBackup } from '../lib/exportUtils';
import type { LoginTheme } from '../lib/loginTheme';
import { DEFAULT_LOGIN_THEME } from '../lib/loginTheme';
import { AnimatedLogo } from './BrandLogo';
import type {
  ActivityLog,
  AppSettings,
  AppThemeId,
  AttendanceRecord,
  CatalogItem,
  CatalogKind,
  LaundryOrder,
  LogoAnimationStyle,
  Outlet,
  SideOrder,
  SideProduct,
} from '../types';
import {
  APP_THEMES,
  CATALOG_KIND_LABELS,
  formatDateTime,
  formatMoney,
  LOGIN_BG_PRESETS,
  LOGO_ANIMATIONS,
} from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  loginTheme: LoginTheme;
  onUpdateLoginTheme: (next: LoginTheme) => void;
  appTheme: AppThemeId;
  onChangeTheme: (id: AppThemeId) => void;
  catalog: CatalogItem[];
  outlets: Outlet[];
  orders: LaundryOrder[];
  sideProducts: SideProduct[];
  sideOrders: SideOrder[];
  attendance: AttendanceRecord[];
  activityLogs: ActivityLog[];
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  loginTheme,
  onUpdateLoginTheme,
  appTheme,
  onChangeTheme,
  catalog,
  outlets,
  orders,
  sideProducts,
  sideOrders,
  attendance,
  activityLogs,
}) => {
  const [tab, setTab] = useState<'brand' | 'catalog' | 'integrations' | 'security'>('brand');
  const [form, setForm] = useState<AppSettings>({ ...settings });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  // Catalog form
  const [cKind, setCKind] = useState<CatalogKind>('package');
  const [cName, setCName] = useState('');
  const [cDesc, setCDesc] = useState('');
  const [cUnit, setCUnit] = useState('kg');
  const [cPrice, setCPrice] = useState('');
  const [cDuration, setCDuration] = useState('24');

  // Password change
  const [newPassword, setNewPassword] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  const flash = (msg: string) => {
    setSavedMsg(msg);
    setErrMsg(null);
    setTimeout(() => setSavedMsg(null), 3500);
  };

  const lightThemes = APP_THEMES.filter((t) => t.mode === 'light');
  const darkThemes = APP_THEMES.filter((t) => t.mode === 'dark');

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const logoVal = form.customLogoUrl ?? loginTheme.customLogoUrl ?? '';
    const bgVal = form.loginBackgroundUrl ?? loginTheme.loginBackgroundUrl ?? DEFAULT_LOGIN_THEME.loginBackgroundUrl;
    const animVal: LogoAnimationStyle = form.logoAnimation || loginTheme.logoAnimation || 'float';
    if (logoVal.length > 195000) {
      setErrMsg('Ukuran logo kustom terlalu besar. Gunakan gambar yang lebih kecil atau tautan URL.');
      return;
    }
    if (bgVal.length > 245000) {
      setErrMsg('Ukuran foto latar terlalu besar. Gunakan gambar yang lebih kecil atau tautan URL.');
      return;
    }
    try {
      await setDoc(doc(db, 'settings', 'global'), {
        appName: form.appName.trim() || 'FlipFold Laundry',
        tagline: form.tagline.trim(),
        brandPreset: form.brandPreset || 'flipfold',
        currencySymbol: form.currencySymbol.trim() || 'Rp',
        primaryColor: form.primaryColor || '#2F80ED',
        accentColor: form.accentColor || '#7C5CFA',
        qrisMerchantName: form.qrisMerchantName || '',
        qrisPayload: form.qrisPayload || '',
        whatsappNumber: form.whatsappNumber || '',
        whatsappTemplate: form.whatsappTemplate || '',
        bluetoothPrinterName: form.bluetoothPrinterName || '',
        wifiPrinterHost: form.wifiPrinterHost || '',
        wifiPrinterPort: Number(form.wifiPrinterPort) || 9100,
        receiptHeader: form.receiptHeader || '',
        receiptFooter: form.receiptFooter || '',
        notifyOnStatusChange: Boolean(form.notifyOnStatusChange),
        autoBackupEnabled: Boolean(form.autoBackupEnabled),
        customLogoUrl: logoVal,
        loginBackgroundUrl: bgVal,
        logoAnimation: animVal,
        themeId: appTheme,
        sideBusinessName: (form.sideBusinessName ?? settings.sideBusinessName ?? '').slice(0, 80),
        sideBusinessLogoUrl: form.sideBusinessLogoUrl ?? settings.sideBusinessLogoUrl ?? '',
        updatedAt: serverTimestamp(),
      });
      onUpdateLoginTheme({
        customLogoUrl: logoVal,
        loginBackgroundUrl: bgVal,
        logoAnimation: animVal,
      });
      flash('Pengaturan, tema, dan tampilan masuk berhasil disimpan ke semua outlet.');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/global');
    }
  };

  const handleSettingsLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.78);
      setForm((f) => ({ ...f, customLogoUrl: dataUrl }));
      onUpdateLoginTheme({ ...loginTheme, customLogoUrl: dataUrl });
      flash('Pratinjau logo diperbarui — klik Simpan pengaturan untuk menyinkronkan ke semua outlet.');
    } catch {
      setErrMsg('Gagal memproses berkas logo.');
    }
  };

  const handleSettingsBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 1024, 0.65);
      setForm((f) => ({ ...f, loginBackgroundUrl: dataUrl }));
      onUpdateLoginTheme({ ...loginTheme, loginBackgroundUrl: dataUrl });
      flash('Pratinjau latar diperbarui — klik Simpan pengaturan untuk menyinkronkan ke semua outlet.');
    } catch {
      setErrMsg('Gagal memproses gambar latar.');
    }
  };

  const handleAddCatalog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim() || !cPrice) return;
    const id = safeId('cat');
    try {
      await setDoc(doc(db, 'catalog', id), {
        id,
        kind: cKind,
        name: cName.trim(),
        description: cDesc.trim(),
        unit: cUnit.trim() || 'flat',
        price: Math.max(0, Math.round(parseFloat(cPrice) || 0)),
        durationHours: Math.max(0, parseFloat(cDuration) || 0),
        active: true,
        sortOrder: catalog.length + 1,
        updatedAt: serverTimestamp(),
      });
      setCName('');
      setCDesc('');
      setCPrice('');
      flash('Layanan baru berhasil ditambahkan ke katalog.');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `catalog/${id}`);
    }
  };

  const toggleCatalog = async (item: CatalogItem) => {
    try {
      await setDoc(doc(db, 'catalog', item.id), {
        ...item,
        active: !item.active,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `catalog/${item.id}`);
    }
  };

  const handleBackup = () => {
    downloadJSONBackup({
      exportedAt: new Date().toISOString(),
      app: settings.appName,
      outlets,
      catalog,
      orders,
      sideProducts,
      sideOrders,
      attendance,
    });
    flash('Cadangan database JSON lengkap berhasil diunduh.');
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrMsg(null);
    if (!auth.currentUser) return;
    if (newPassword.length < 6 || newPassword !== confirmPw) {
      setErrMsg('Kata sandi harus sama dan minimal 6 karakter.');
      return;
    }
    try {
      await updatePassword(auth.currentUser, newPassword);
      setNewPassword('');
      setConfirmPw('');
      flash('Kata sandi berhasil diperbarui.');
    } catch (err) {
      setErrMsg(
        err instanceof Error
          ? err.message.includes('requires-recent-login')
            ? 'Untuk keamanan, silakan keluar dan masuk kembali sebelum mengganti kata sandi.'
            : err.message
          : 'Gagal memperbarui kata sandi.',
      );
    }
  };

  const renderThemeGrid = (items: typeof APP_THEMES) => (
    <div className="grid sm:grid-cols-3 gap-3">
      {items.map((preset) => {
        const active = appTheme === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => {
              onChangeTheme(preset.id);
              setForm((f) => ({ ...f, themeId: preset.id }));
              flash(`Tema "${preset.label}" langsung diterapkan. Klik Simpan pengaturan untuk menyimpan ke semua outlet.`);
            }}
            className={`relative text-left p-3.5 rounded-xl border-2 transition-all ${
              active
                ? 'border-[#2F80ED] bg-[#E8F2FE]/60'
                : 'border-[#E2EAF3] bg-[#F6F9FC] hover:border-[#2F80ED]/50'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-1.5">
                {preset.swatches.map((hex, i) => (
                  <span
                    key={i}
                    className="w-5 h-5 rounded-full border border-black/15"
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              {active && (
                <span className="w-5 h-5 rounded-full bg-[#2F80ED] text-white flex items-center justify-center shrink-0">
                  <Check className="w-3 h-3" />
                </span>
              )}
            </div>
            <div className="text-xs font-semibold text-[#142033]">{preset.label}</div>
            <div className="text-[11px] text-[#5A6B82] mt-0.5 leading-snug">{preset.desc}</div>
          </button>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-5 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#142033]">Pengaturan & Integrasi</h1>
          <p className="text-sm text-[#5A6B82]">
            Atur tema terang/gelap, identitas merek, daftar harga & paket, printer Bluetooth/Wi-Fi, QRIS, WhatsApp, cadangan data, dan log aktivitas.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#E9EFF6] overflow-x-auto max-w-full">
          {([
            ['brand', 'Tema & merek'],
            ['catalog', 'Harga & paket'],
            ['integrations', 'Printer / QRIS / WA'],
            ['security', 'Cadangan & log'],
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

      {savedMsg && (
        <div className="flex items-center gap-2 rounded-xl bg-[#E7F7F1] border border-[#BFEBD9] px-4 py-3 text-xs font-medium text-[#16654D]">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedMsg}</span>
        </div>
      )}
      {errMsg && (
        <div className="rounded-xl bg-[#FDECEE] border border-[#F5C6CD] px-4 py-3 text-xs font-medium text-[#9E2A3B]">
          {errMsg}
        </div>
      )}

      {(tab === 'brand' || tab === 'integrations') && (
        <form onSubmit={handleSaveSettings} className="bg-white border border-[#E2EAF3] rounded-2xl p-6 space-y-6 max-w-3xl">
          {tab === 'brand' ? (
            <>
              {/* Theme Selector: Light & Dark */}
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-base font-semibold text-[#142033]">
                    Pilihan Tema Aplikasi (Terang & Gelap)
                  </h2>
                  <p className="text-xs text-[#5A6B82] mt-0.5">
                    Pilih suasana warna yang paling nyaman untuk layar kasir Anda. Perubahan langsung terlihat secara instan.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#142033]">
                    <Sun className="w-3.5 h-3.5 text-[#C97A10]" /> Tema Terang
                  </div>
                  {renderThemeGrid(lightThemes)}
                </div>

                <div className="space-y-2">
                  <div className="inline-flex items-center gap-1.5 text-xs font-medium text-[#142033]">
                    <Moon className="w-3.5 h-3.5 text-[#7C5CFA]" /> Tema Gelap
                  </div>
                  {renderThemeGrid(darkThemes)}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E2EAF3] space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-medium text-[#142033]">Preset merek cepat</div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, brandPreset: 'flipfold', appName: 'FlipFold Laundry', tagline: 'Clean. Folded. Delivered.' }))}
                      className={`px-3.5 py-2 rounded-lg border text-xs font-medium ${form.brandPreset !== 'iamwork' ? 'bg-[#E8F2FE] border-[#2F80ED] text-[#2F80ED]' : 'border-[#E2EAF3] text-[#142033]'}`}
                    >
                      FlipFold Laundry — Clean. Folded. Delivered.
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm((f) => ({ ...f, brandPreset: 'iamwork', appName: 'IAMWORK', tagline: 'Make You Satisfied' }))}
                      className={`px-3.5 py-2 rounded-lg border text-xs font-medium ${form.brandPreset === 'iamwork' ? 'bg-[#F1EDFF] border-[#7C5CFA] text-[#7C5CFA]' : 'border-[#E2EAF3] text-[#142033]'}`}
                    >
                      IAMWORK — Make You Satisfied
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Nama aplikasi</label>
                    <input type="text" value={form.appName} onChange={(e) => setForm({ ...form, appName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Slogan</label>
                    <input type="text" value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Simbol mata uang</label>
                    <input type="text" value={form.currencySymbol} onChange={(e) => setForm({ ...form, currencySymbol: e.target.value })} placeholder="Rp" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Header struk</label>
                    <input type="text" value={form.receiptHeader || ''} onChange={(e) => setForm({ ...form, receiptHeader: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Footer struk</label>
                    <input type="text" value={form.receiptFooter || ''} onChange={(e) => setForm({ ...form, receiptFooter: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Warna utama</label>
                    <input type="color" value={form.primaryColor || '#2F80ED'} onChange={(e) => setForm({ ...form, primaryColor: e.target.value })} className="w-full h-10 rounded-lg border border-[#E2EAF3] p-1 cursor-pointer" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#142033] mb-1">Warna aksen</label>
                    <input type="color" value={form.accentColor || '#7C5CFA'} onChange={(e) => setForm({ ...form, accentColor: e.target.value })} className="w-full h-10 rounded-lg border border-[#E2EAF3] p-1 cursor-pointer" />
                  </div>
                </div>
              </div>

              {/* Login Page Logo, Animation & Background */}
              <div className="pt-4 border-t border-[#E2EAF3] space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#142033]">Logo, animasi & latar halaman masuk</h3>
                    <p className="text-xs text-[#5A6B82]">Animasi otomatis terhubung dan berputar ulang setiap kali Anda mengganti logo.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setForm((f) => ({
                        ...f,
                        customLogoUrl: '',
                        loginBackgroundUrl: DEFAULT_LOGIN_THEME.loginBackgroundUrl,
                        logoAnimation: 'float',
                      }));
                      onUpdateLoginTheme(DEFAULT_LOGIN_THEME);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#E2EAF3] text-[11px] font-medium text-[#5A6B82] hover:text-[#142033] whitespace-nowrap"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset
                  </button>
                </div>

                <div className="relative rounded-2xl overflow-hidden h-44 flex items-center justify-center bg-[#162742]">
                  <img
                    src={form.loginBackgroundUrl || loginTheme.loginBackgroundUrl || DEFAULT_LOGIN_THEME.loginBackgroundUrl}
                    alt="Pratinjau tampilan masuk"
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-br from-[#0F2342]/65 to-[#4C2EC4]/65" />
                  <div className="relative z-10">
                    <AnimatedLogo
                      logoUrl={form.customLogoUrl ?? loginTheme.customLogoUrl}
                      brandName={form.appName}
                      animation={form.logoAnimation || loginTheme.logoAnimation || 'float'}
                      size={74}
                      darkSurface
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-[#142033]">Logo kustom</label>
                    <label className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-[#CBD7E6] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#2F80ED]" />
                      Unggah gambar logo
                      <input type="file" accept="image/*" className="hidden" onChange={handleSettingsLogoUpload} />
                    </label>
                    <input
                      type="text"
                      value={(form.customLogoUrl ?? '').startsWith('data:') ? '' : form.customLogoUrl ?? ''}
                      onChange={(e) => {
                        setForm({ ...form, customLogoUrl: e.target.value });
                        onUpdateLoginTheme({ ...loginTheme, customLogoUrl: e.target.value });
                      }}
                      placeholder="Atau tempel URL gambar logo"
                      className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-medium text-[#142033]">Animasi logo terkait</label>
                    <select
                      value={form.logoAnimation || loginTheme.logoAnimation || 'float'}
                      onChange={(e) => {
                        const val = e.target.value as LogoAnimationStyle;
                        setForm({ ...form, logoAnimation: val });
                        onUpdateLoginTheme({ ...loginTheme, logoAnimation: val });
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs"
                    >
                      {LOGO_ANIMATIONS.map((a) => (
                        <option key={a.id} value={a.id}>{a.label} — {a.desc}</option>
                      ))}
                    </select>
                    <label className="flex items-center justify-center gap-2 py-2 px-3 rounded-lg border border-dashed border-[#CBD7E6] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer">
                      <Upload className="w-3.5 h-3.5 text-[#7C5CFA]" />
                      Unggah foto latar belakang
                      <input type="file" accept="image/*" className="hidden" onChange={handleSettingsBgUpload} />
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {LOGIN_BG_PRESETS.map((preset) => {
                    const activeBg = form.loginBackgroundUrl || loginTheme.loginBackgroundUrl;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setForm({ ...form, loginBackgroundUrl: preset.url });
                          onUpdateLoginTheme({ ...loginTheme, loginBackgroundUrl: preset.url });
                        }}
                        className={`relative h-14 rounded-lg overflow-hidden border-2 ${
                          activeBg === preset.url ? 'border-[#2F80ED]' : 'border-transparent'
                        }`}
                      >
                        <img src={preset.url} alt={preset.label} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[9px] py-0.5 truncate px-1">{preset.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1">Printer termal Bluetooth</label>
                  <input type="text" value={form.bluetoothPrinterName || ''} onChange={(e) => setForm({ ...form, bluetoothPrinterName: e.target.value })} placeholder="FlipFold BT-80" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1">Host / IP printer Wi-Fi</label>
                  <input type="text" value={form.wifiPrinterHost || ''} onChange={(e) => setForm({ ...form, wifiPrinterHost: e.target.value })} placeholder="192.168.1.50" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1">Port</label>
                  <input type="number" value={form.wifiPrinterPort || 9100} onChange={(e) => setForm({ ...form, wifiPrinterPort: parseInt(e.target.value, 10) || 9100 })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono" />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1">Nama merchant QRIS</label>
                  <input type="text" value={form.qrisMerchantName || ''} onChange={(e) => setForm({ ...form, qrisMerchantName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1">Nomor WhatsApp Bisnis</label>
                  <input type="text" value={form.whatsappNumber || ''} onChange={(e) => setForm({ ...form, whatsappNumber: e.target.value })} placeholder="6281234567890" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm font-mono" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1">Payload QRIS</label>
                <input type="text" value={form.qrisPayload || ''} onChange={(e) => setForm({ ...form, qrisPayload: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs font-mono" />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#142033] mb-1">Templat pesan status WhatsApp</label>
                <textarea rows={3} value={form.whatsappTemplate || ''} onChange={(e) => setForm({ ...form, whatsappTemplate: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs" />
                <p className="text-[11px] text-[#5A6B82] mt-1">Variabel: {'{customerName}'}, {'{txNumber}'}, {'{status}'}, {'{balance}'}</p>
              </div>
            </>
          )}

          <button type="submit" className="px-5 py-2.5 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]">
            Simpan pengaturan
          </button>
        </form>
      )}

      {tab === 'catalog' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <form onSubmit={handleAddCatalog} className="lg:col-span-4 bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
            <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
              <Plus className="w-4 h-4 text-[#2F80ED]" />
              Tambah harga / layanan
            </h2>
            <select value={cKind} onChange={(e) => setCKind(e.target.value as CatalogKind)} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-sm">
              <option value="package">{CATALOG_KIND_LABELS.package}</option>
              <option value="monthly">{CATALOG_KIND_LABELS.monthly}</option>
              <option value="addon">{CATALOG_KIND_LABELS.addon}</option>
              <option value="discount">{CATALOG_KIND_LABELS.discount}</option>
              <option value="surcharge">{CATALOG_KIND_LABELS.surcharge}</option>
            </select>
            <input type="text" required value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Nama layanan" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
            <input type="text" value={cDesc} onChange={(e) => setCDesc(e.target.value)} placeholder="Deskripsi singkat" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
            <div className="grid grid-cols-3 gap-2">
              <input type="number" step="500" required value={cPrice} onChange={(e) => setCPrice(e.target.value)} placeholder="Harga (Rp)" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums" />
              <select value={cUnit} onChange={(e) => setCUnit(e.target.value)} className="w-full px-2 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs">
                <option value="kg">per kg</option>
                <option value="flat">tetap</option>
                <option value="item">per item</option>
                <option value="plan">paket</option>
                <option value="percent">%</option>
              </select>
              <input type="number" value={cDuration} onChange={(e) => setCDuration(e.target.value)} placeholder="Jam" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm tabular-nums" />
            </div>
            <button type="submit" className="w-full py-2.5 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]">
              Tambahkan ke katalog
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                  <tr>
                    <th className="py-3 px-4 font-medium">Layanan</th>
                    <th className="py-3 px-4 font-medium">Kategori</th>
                    <th className="py-3 px-4 font-medium text-right">Harga</th>
                    <th className="py-3 px-4 font-medium text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F7]">
                  {catalog.map((c) => (
                    <tr key={c.id}>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#142033]">{c.name}</div>
                        <div className="text-xs text-[#5A6B82]">{c.description || '—'}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#7C5CFA]">{CATALOG_KIND_LABELS[c.kind] || c.kind}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-xs font-semibold">
                        {c.unit === 'percent' ? `${c.price}%` : `${formatMoney(c.price, settings.currencySymbol)}/${c.unit}`}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => toggleCatalog(c)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium ${
                            c.active ? 'bg-[#E7F7F1] text-[#16654D]' : 'bg-[#EEF2F7] text-[#5A6B82]'
                          }`}
                        >
                          {c.active ? 'Aktif' : 'Nonaktif'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'security' && (
        <div className="grid lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
                <Database className="w-4 h-4 text-[#16A37A]" />
                Cadangan database
              </h2>
              <p className="text-xs text-[#5A6B82]">
                Unduh salinan JSON lengkap berisi outlet, katalog harga, pesanan laundry, penjualan usaha sampingan, dan absensi.
              </p>
              <button
                type="button"
                onClick={handleBackup}
                className="w-full py-2.5 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765]"
              >
                Unduh cadangan JSON lengkap
              </button>
            </div>

            <form onSubmit={handleChangePassword} className="bg-white border border-[#E2EAF3] rounded-2xl p-5 space-y-3">
              <h2 className="font-display text-base font-semibold text-[#142033] inline-flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#7C5CFA]" />
                Ganti kata sandi
              </h2>
              <input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="Kata sandi baru (min. 6 karakter)" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
              <input type="password" value={confirmPw} onChange={(e) => setConfirmPw(e.target.value)} placeholder="Konfirmasi kata sandi baru" className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] text-sm" />
              <button type="submit" className="w-full py-2.5 rounded-lg bg-[#7C5CFA] text-white text-xs font-semibold hover:bg-[#6948E8]">
                Perbarui kata sandi
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E2EAF3] flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-[#142033]">Log aktivitas pengguna</h2>
              <span className="text-xs text-[#5A6B82] tabular-nums">{activityLogs.length} kejadian</span>
            </div>
            <div className="divide-y divide-[#EEF2F7] max-h-[420px] overflow-y-auto">
              {activityLogs.length === 0 ? (
                <div className="p-8 text-center text-xs text-[#5A6B82]">Belum ada aktivitas operasional yang tercatat.</div>
              ) : (
                activityLogs.map((log) => (
                  <div key={log.id} className="px-5 py-3 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#142033]">{log.action}</span>
                      <span className="text-[11px] text-[#5A6B82] shrink-0">{formatDateTime(log.createdAt)}</span>
                    </div>
                    <div className="text-[#5A6B82]">
                      {log.actorName} ({log.actorRole || 'staf'}) {log.details ? `· ${log.details}` : ''}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
