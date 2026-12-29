import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  KeyRound,
  Mail,
  Palette,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { compressImageToDataUrl } from '../lib/exportUtils';
import type { LoginTheme } from '../lib/loginTheme';
import { DEFAULT_LOGIN_THEME } from '../lib/loginTheme';
import type { LogoAnimationStyle } from '../types';
import { LOGIN_BG_PRESETS, LOGO_ANIMATIONS } from '../types';
import { AnimatedLogo, BrandLockup } from './BrandLogo';
import { PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  brandName: string;
  tagline: string;
  loginTheme: LoginTheme;
  onUpdateLoginTheme: (next: LoginTheme) => void;
  pendingVerificationEmail?: string | null;
  onRefreshVerification?: () => Promise<void>;
  onSignOut?: () => Promise<void>;
  onAuthSuccess?: () => void;
}

type AuthMode = 'login' | 'register' | 'forgot';

export const AuthScreen: React.FC<AuthScreenProps> = ({
  brandName,
  tagline,
  loginTheme,
  onUpdateLoginTheme,
  pendingVerificationEmail,
  onRefreshVerification,
  onSignOut,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<AuthMode>('login');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [userIdCode, setUserIdCode] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Panel kustomisasi tampilan login langsung
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [logoUrlInput, setLogoUrlInput] = useState(
    loginTheme.customLogoUrl.startsWith('data:') ? '' : loginTheme.customLogoUrl,
  );
  const [bgUrlInput, setBgUrlInput] = useState(
    loginTheme.loginBackgroundUrl.startsWith('data:') ? '' : loginTheme.loginBackgroundUrl,
  );
  const [customError, setCustomError] = useState<string | null>(null);

  const normalizeEmail = (input: string) => {
    const trimmed = input.trim();
    if (!trimmed.includes('@')) {
      return `${trimmed.toLowerCase()}@flipfold.app`;
    }
    return trimmed;
  };

  const formatAuthError = (err: unknown): string => {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes('auth/operation-not-allowed')) {
      return 'Login Email/Kata Sandi belum diaktifkan di Firebase Console (Authentication → Sign-in method). Silakan gunakan Masuk dengan Google di bawah, atau aktifkan Email/Password di Firebase Console.';
    }
    if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
      return 'ID Pengguna, email, atau kata sandi tidak valid.';
    }
    if (msg.includes('auth/user-not-found')) {
      return 'Akun dengan ID Pengguna atau email tersebut tidak ditemukan.';
    }
    if (msg.includes('auth/email-already-in-use')) {
      return 'Akun dengan email ini sudah terdaftar.';
    }
    if (msg.includes('auth/weak-password')) {
      return 'Kata sandi minimal harus 6 karakter.';
    }
    if (msg.includes('auth/popup-closed-by-user')) {
      return 'Jendela masuk Google ditutup sebelum selesai.';
    }
    return msg.replace('Firebase: ', '');
  };

  const handleGoogle = async () => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      onAuthSuccess?.();
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const email = normalizeEmail(identifier);
      if (mode === 'login') {
        if (!identifier.trim() || !password) {
          setError('Masukkan ID Pengguna atau email dan kata sandi Anda.');
          return;
        }
        await signInWithEmailAndPassword(auth, email, password);
        onAuthSuccess?.();
      } else if (mode === 'register') {
        if (!displayName.trim() || !identifier.trim() || password.length < 6) {
          setError('Masukkan nama lengkap, email valid, dan kata sandi (minimal 6 karakter).');
          return;
        }
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        await updateProfile(cred.user, { displayName: displayName.trim() });
        if (userIdCode.trim()) {
          localStorage.setItem('ff_pending_userid_code', userIdCode.trim());
        }
        await sendEmailVerification(cred.user);
        setNotice('Akun berhasil dibuat! Silakan cek kotak masuk email untuk verifikasi.');
      } else {
        if (!identifier.trim()) {
          setError('Masukkan alamat email Anda untuk mereset kata sandi.');
          return;
        }
        await sendPasswordResetEmail(auth, email);
        setNotice(`Tautan reset kata sandi telah dikirim ke ${email}. Cek kotak masuk atau folder spam.`);
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    if (!auth.currentUser) return;
    setError(null);
    setLoading(true);
    try {
      await sendEmailVerification(auth.currentUser);
      setNotice('Email verifikasi dikirim ulang. Buka tautan lalu klik Segarkan status.');
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 320, 0.82);
      onUpdateLoginTheme({ ...loginTheme, customLogoUrl: dataUrl });
      setLogoUrlInput('');
    } catch {
      setCustomError('Gagal membaca gambar logo. Gunakan file PNG atau JPG.');
    }
  };

  const handleBgUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCustomError(null);
    try {
      const dataUrl = await compressImageToDataUrl(file, 1280, 0.72);
      onUpdateLoginTheme({ ...loginTheme, loginBackgroundUrl: dataUrl });
      setBgUrlInput('');
    } catch {
      setCustomError('Gagal membaca gambar latar. Gunakan file JPG atau PNG.');
    }
  };

  const applyLogoUrl = () => {
    const clean = logoUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/|^\/|^data:image\//i.test(clean)) {
      setCustomError('Masukkan URL gambar valid yang diawali https:// atau /');
      return;
    }
    setCustomError(null);
    onUpdateLoginTheme({ ...loginTheme, customLogoUrl: clean });
  };

  const applyBgUrl = () => {
    const clean = bgUrlInput.trim();
    if (!clean) return;
    if (!/^https?:\/\/|^\/|^data:image\//i.test(clean)) {
      setCustomError('Masukkan URL gambar valid yang diawali https:// atau /');
      return;
    }
    setCustomError(null);
    onUpdateLoginTheme({ ...loginTheme, loginBackgroundUrl: clean });
  };

  const resetTheme = () => {
    setCustomError(null);
    setLogoUrlInput('');
    setBgUrlInput('');
    onUpdateLoginTheme(DEFAULT_LOGIN_THEME);
  };

  const activeBg = loginTheme.loginBackgroundUrl || DEFAULT_LOGIN_THEME.loginBackgroundUrl;

  return (
    <div className="min-h-screen bg-[#F6F9FC] grid lg:grid-cols-12 items-stretch relative overflow-hidden">
      {/* Panggung logo animasi & latar belakang kustom di sisi kiri */}
      <div className="hidden lg:flex lg:col-span-6 relative overflow-hidden bg-[#162742]">
        <img
          key={activeBg}
          src={activeBg}
          alt="Latar belakang login FlipFold Laundry"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover transition-opacity duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-[#0F2342]/70 via-[#19355E]/45 to-[#4C2EC4]/65" />

        <div
          aria-hidden="true"
          className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#2F80ED]/25 blur-3xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#7C5CFA]/30 blur-3xl pointer-events-none"
        />

        <div className="relative z-10 flex flex-col justify-between w-full p-10">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium tracking-wide text-[#D5F6EB]">
              Sistem Operasional Multi-Outlet · Web & Android
            </span>
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 backdrop-blur-md border border-white/25 text-xs font-medium text-white hover:bg-white/25 transition-colors whitespace-nowrap"
            >
              <Palette className="w-3.5 h-3.5" />
              Sesuaikan tampilan
            </button>
          </div>

          <div className="flex flex-col items-center text-center my-auto py-6 space-y-5">
            <AnimatedLogo
              logoUrl={loginTheme.customLogoUrl}
              brandName={brandName}
              animation={loginTheme.logoAnimation}
              size={112}
              darkSurface
            />
            <div className="space-y-2 max-w-md text-white">
              <h1 className="font-display text-4xl font-semibold leading-tight text-balance">
                {brandName}
              </h1>
              <p className="text-sm text-[#D5F6EB] font-medium tracking-wide">
                {tagline}
              </p>
              <p className="text-sm text-white/85 leading-relaxed pt-1">
                Semua cucian, lipatan, struk, dan cabang terpadu dalam satu ruang kerja nyaman untuk administrator, manajer, kasir, dan staf.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-center gap-5 text-xs text-white/80">
            <span>Basis data terpusat</span>
            <span aria-hidden="true">·</span>
            <span>Siap QR Code & kamera</span>
            <span aria-hidden="true">·</span>
            <span>Struk termal & WhatsApp</span>
          </div>
        </div>
      </div>

      {/* Panel formulir kanan */}
      <div className="lg:col-span-6 relative flex flex-col justify-between p-6 sm:p-10 lg:p-14">
        <div className="lg:hidden absolute top-0 left-0 right-0 h-52 overflow-hidden pointer-events-none">
          <img
            src={activeBg}
            alt=""
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-20"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent to-[#F6F9FC]" />
        </div>

        <div className="relative z-10 flex items-center justify-between gap-3">
          <BrandLockup name={brandName} tagline={tagline} logoUrl={loginTheme.customLogoUrl} />
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCustomizerOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-[#E2EAF3] bg-white text-xs font-medium text-[#142033] hover:bg-[#EEF5FC]"
              aria-label="Sesuaikan logo dan latar login"
            >
              <Palette className="w-3.5 h-3.5 text-[#7C5CFA]" />
            </button>
            <PWAInstallButton compact />
          </div>
        </div>

        <div className="relative z-10 w-full max-w-md mx-auto py-6 sm:py-8 ff-animate-in">
          <div className="lg:hidden flex justify-center mb-4">
            <AnimatedLogo
              logoUrl={loginTheme.customLogoUrl}
              brandName={brandName}
              animation={loginTheme.logoAnimation}
              size={68}
            />
          </div>

          {pendingVerificationEmail ? (
            <div className="bg-white border border-[#E2EAF3] rounded-2xl p-6 sm:p-8 space-y-5">
              <div className="w-11 h-11 rounded-xl bg-[#E8F2FE] flex items-center justify-center text-[#2F80ED]">
                <Mail className="w-5 h-5" />
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-2xl font-semibold text-[#142033]">Verifikasi email Anda</h2>
                <p className="text-sm text-[#5A6B82]">
                  Kami telah mengirim tautan verifikasi ke <strong className="text-[#142033]">{pendingVerificationEmail}</strong>. Konfirmasi untuk membuka akses penuh ke cabang dan transaksi.
                </p>
              </div>
              {error && (
                <div className="flex items-start gap-2 rounded-lg bg-[#FDECEE] p-3 text-xs text-[#9E2A3B]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {notice && (
                <div className="flex items-start gap-2 rounded-lg bg-[#E7F7F1] p-3 text-xs text-[#16654D]">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{notice}</span>
                </div>
              )}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={onRefreshVerification}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#2F80ED] text-white text-sm font-medium hover:bg-[#256BD1] transition-colors"
                >
                  <RefreshCw className="w-4 h-4" />
                  Saya sudah verifikasi — lanjutkan
                </button>
                <button
                  type="button"
                  onClick={handleResendVerification}
                  disabled={loading}
                  className="w-full py-2.5 px-4 rounded-lg border border-[#E2EAF3] text-sm font-medium text-[#142033] hover:bg-[#EEF5FC] transition-colors"
                >
                  Kirim ulang email verifikasi
                </button>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="w-full py-2 text-xs font-medium text-[#5A6B82] hover:text-[#142033]"
                >
                  Keluar dan gunakan akun lain
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-1.5">
                <h2 className="font-display text-3xl font-semibold tracking-tight text-[#142033]">
                  {mode === 'login' ? 'Masuk ke ruang kerja' : mode === 'register' ? 'Buat akun staf' : 'Atur ulang kata sandi'}
                </h2>
                <p className="text-sm text-[#5A6B82]">
                  {mode === 'login'
                    ? 'Gunakan akun Google atau ID Pengguna / email Anda.'
                    : mode === 'register'
                      ? 'Daftarkan akun dan verifikasi email untuk bergabung ke cabang.'
                      : 'Kami akan mengirimkan tautan aman untuk mengatur ulang kata sandi.'}
                </p>
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full flex items-center justify-center gap-3 py-3 px-4 rounded-xl bg-white border border-[#E2EAF3] text-sm font-medium text-[#142033] hover:bg-[#EEF5FC] transition-colors disabled:opacity-60"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z" />
                  <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1C6.23 6.86 8.88 4.75 12 4.75z" />
                </svg>
                Lanjutkan dengan Google
              </button>

              <div className="relative flex items-center">
                <div className="flex-1 border-t border-[#E2EAF3]" />
                <span className="px-3 text-xs text-[#5A6B82]">atau gunakan ID Pengguna / email</span>
                <div className="flex-1 border-t border-[#E2EAF3]" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-[#142033] mb-1.5">Nama lengkap</label>
                      <input
                        type="text"
                        required
                        value={displayName}
                        onChange={(e) => setDisplayName(e.target.value)}
                        placeholder="Budi Santoso"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2EAF3] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30 focus:border-[#2F80ED]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-[#142033] mb-1.5">ID Pengguna (opsional)</label>
                      <input
                        type="text"
                        value={userIdCode}
                        onChange={(e) => setUserIdCode(e.target.value)}
                        placeholder="FF-024"
                        className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2EAF3] text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30 focus:border-[#2F80ED]"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#142033] mb-1.5">
                    {mode === 'forgot' ? 'Email akun' : 'ID Pengguna atau email'}
                  </label>
                  <input
                    type={mode === 'forgot' ? 'email' : 'text'}
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={mode === 'login' ? 'anda@email.com atau FF-024' : 'anda@email.com'}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#E2EAF3] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30 focus:border-[#2F80ED]"
                  />
                </div>

                {mode !== 'forgot' && (
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-medium text-[#142033]">Kata sandi</label>
                      {mode === 'login' && (
                        <button
                          type="button"
                          onClick={() => {
                            setMode('forgot');
                            setError(null);
                            setNotice(null);
                          }}
                          className="text-xs font-medium text-[#2F80ED] hover:underline"
                        >
                          Lupa kata sandi?
                        </button>
                      )}
                    </div>
                    <div className="relative">
                      <input
                        type={showPw ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Masukkan kata sandi"
                        className="w-full pl-3.5 pr-10 py-2.5 rounded-lg bg-white border border-[#E2EAF3] text-sm focus:outline-none focus:ring-2 focus:ring-[#2F80ED]/30 focus:border-[#2F80ED]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw((s) => !s)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#5A6B82] hover:text-[#142033]"
                        aria-label="Tampilkan atau sembunyikan kata sandi"
                      >
                        {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex items-start gap-2 rounded-lg bg-[#FDECEE] p-3 text-xs text-[#9E2A3B]">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                {notice && (
                  <div className="flex items-start gap-2 rounded-lg bg-[#E7F7F1] p-3 text-xs text-[#16654D]">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{notice}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#2F80ED] text-white text-sm font-semibold hover:bg-[#256BD1] transition-colors disabled:opacity-60"
                >
                  {mode === 'forgot' ? <KeyRound className="w-4 h-4" /> : null}
                  {mode === 'login' ? 'Masuk' : mode === 'register' ? 'Buat akun' : 'Kirim tautan reset'}
                  {mode !== 'forgot' && <ArrowRight className="w-4 h-4" />}
                </button>
              </form>

              <div className="flex items-center justify-between text-xs text-[#5A6B82]">
                <div>
                  {mode === 'login' ? (
                    <>
                      Anggota tim baru?{' '}
                      <button
                        type="button"
                        onClick={() => {
                          setMode('register');
                          setError(null);
                          setNotice(null);
                        }}
                        className="font-semibold text-[#7C5CFA] hover:underline"
                      >
                        Daftar akun
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setMode('login');
                        setError(null);
                        setNotice(null);
                      }}
                      className="font-semibold text-[#2F80ED] hover:underline"
                    >
                      Kembali ke halaman masuk
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCustomizerOpen(true)}
                  className="hidden lg:inline-flex items-center gap-1 font-medium text-[#5A6B82] hover:text-[#7C5CFA] transition-colors"
                >
                  <Palette className="w-3.5 h-3.5" />
                  Sesuaikan
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A6B82]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16A37A]" />
            Hak akses berbasis peran · Administrator, Manajer, Kasir, Staf
          </span>
          <span>Didukung oleh IAMWORK · Make You Satisfied</span>
        </div>
      </div>

      {/* Panel Kustomisasi Tampilan Login */}
      {customizerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[2px]">
          <div className="w-full max-w-sm bg-white h-full border-l border-[#E2EAF3] shadow-2xl flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2EAF3]">
              <div>
                <h3 className="font-display font-semibold text-[#142033]">Sesuaikan halaman login</h3>
                <p className="text-xs text-[#5A6B82]">Perbarui logo, animasi, dan latar belakang secara langsung</p>
              </div>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]"
                aria-label="Tutup panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6">
              <div className="relative rounded-2xl overflow-hidden h-44 flex items-center justify-center bg-[#162742]">
                <img
                  src={activeBg}
                  alt="Pratinjau latar belakang"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-br from-[#0F2342]/65 to-[#4C2EC4]/65" />
                <div className="relative z-10">
                  <AnimatedLogo
                    logoUrl={loginTheme.customLogoUrl}
                    brandName={brandName}
                    animation={loginTheme.logoAnimation}
                    size={72}
                    darkSurface
                  />
                </div>
              </div>

              {customError && (
                <div className="rounded-lg bg-[#FDECEE] px-3 py-2 text-xs text-[#9E2A3B]">
                  {customError}
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#142033] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[#7C5CFA]" />
                    Gambar logo
                  </span>
                  {loginTheme.customLogoUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoUrlInput('');
                        onUpdateLoginTheme({ ...loginTheme, customLogoUrl: '' });
                      }}
                      className="text-[11px] font-medium text-[#2F80ED] hover:underline"
                    >
                      Gunakan logo bawaan
                    </button>
                  )}
                </div>
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-[#CBD7E6] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#2F80ED]" />
                  Unggah logo kustom
                  <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={logoUrlInput}
                    onChange={(e) => setLogoUrlInput(e.target.value)}
                    placeholder="Atau tempel URL gambar logo..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs"
                  />
                  <button
                    type="button"
                    onClick={applyLogoUrl}
                    className="px-3 py-2 rounded-lg bg-[#EEF5FC] text-[#2F80ED] text-xs font-semibold hover:bg-[#DCEBFC] whitespace-nowrap"
                  >
                    Terapkan
                  </button>
                </div>
              </div>

              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-[#142033]">Animasi logo tertaut</span>
                <div className="grid grid-cols-1 gap-1.5">
                  {LOGO_ANIMATIONS.map((anim) => {
                    const active = loginTheme.logoAnimation === anim.id;
                    return (
                      <button
                        key={anim.id}
                        type="button"
                        onClick={() => onUpdateLoginTheme({ ...loginTheme, logoAnimation: anim.id as LogoAnimationStyle })}
                        className={`text-left px-3 py-2.5 rounded-xl border transition-colors ${
                          active
                            ? 'bg-[#F1EDFF] border-[#7C5CFA] text-[#142033]'
                            : 'bg-white border-[#E2EAF3] text-[#142033] hover:bg-[#F6F9FC]'
                        }`}
                      >
                        <div className="text-xs font-semibold">{anim.label}</div>
                        <div className="text-[11px] text-[#5A6B82]">{anim.desc}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <span className="text-xs font-semibold text-[#142033] inline-flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#2F80ED]" />
                  Latar belakang login
                </span>
                <div className="grid grid-cols-3 gap-2">
                  {LOGIN_BG_PRESETS.map((preset) => {
                    const selected = activeBg === preset.url;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setBgUrlInput('');
                          onUpdateLoginTheme({ ...loginTheme, loginBackgroundUrl: preset.url });
                        }}
                        className={`group relative h-16 rounded-lg overflow-hidden border-2 transition-colors ${
                          selected ? 'border-[#2F80ED]' : 'border-transparent hover:border-[#CBD7E6]'
                        }`}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <span className="absolute inset-x-0 bottom-0 bg-black/55 text-white text-[9px] font-medium py-0.5 truncate px-1">
                          {preset.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <label className="flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border border-dashed border-[#CBD7E6] bg-[#F6F9FC] text-xs font-medium text-[#142033] hover:bg-[#EEF5FC] cursor-pointer transition-colors">
                  <Upload className="w-4 h-4 text-[#7C5CFA]" />
                  Unggah foto latar belakang
                  <input type="file" accept="image/*" className="hidden" onChange={handleBgUpload} />
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={bgUrlInput}
                    onChange={(e) => setBgUrlInput(e.target.value)}
                    placeholder="Atau tempel URL latar belakang..."
                    className="flex-1 min-w-0 px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs"
                  />
                  <button
                    type="button"
                    onClick={applyBgUrl}
                    className="px-3 py-2 rounded-lg bg-[#EEF5FC] text-[#2F80ED] text-xs font-semibold hover:bg-[#DCEBFC] whitespace-nowrap"
                  >
                    Terapkan
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 border-t border-[#E2EAF3] flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={resetTheme}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#5A6B82] hover:text-[#142033]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset bawaan
              </button>
              <button
                type="button"
                onClick={() => setCustomizerOpen(false)}
                className="px-5 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
