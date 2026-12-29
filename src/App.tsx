import React, { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  BarChart3,
  Building2,
  ClipboardList,
  Coffee,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  PackageCheck,
  QrCode,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  ensureFreshVerifiedToken,
  handleFirestoreError,
  OperationType,
  testConnection,
} from './lib/firebase';
import { DEFAULT_SETTINGS, runOneTimeStarterSeed } from './lib/seedData';
import { loadLoginTheme, saveLoginTheme, type LoginTheme } from './lib/loginTheme';
import {
  loadSideBusinessIdentity,
  saveSideBusinessIdentity,
  type SideBusinessIdentity,
} from './lib/sideBusinessTheme';
import { applyAppTheme, loadAppTheme, saveAppTheme } from './lib/appTheme';
import type {
  ActivityLog,
  AppSettings,
  AppThemeId,
  AttendanceRecord,
  CatalogItem,
  LaundryOrder,
  NavSection,
  Outlet,
  SideOrder,
  SideProduct,
  UserProfile,
} from './types';
import { canAccessNav, formatDateKey, ROLE_LABELS } from './types';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AnimatedLogo, BrandLockup } from './components/BrandLogo';
import { AuthScreen } from './components/AuthScreen';
import { LoginTransition } from './components/LoginTransition';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ReceiptModal } from './components/ReceiptModal';
import { DashboardView } from './components/DashboardView';
import { LaundryPOSView } from './components/LaundryPOSView';
import { StatusBoardView } from './components/StatusBoardView';
import { BarcodeScannerView } from './components/BarcodeScannerView';
import { CustomerItemsView } from './components/CustomerItemsView';
import { SideBusinessPOSView } from './components/SideBusinessPOSView';
import { StaffAttendanceView } from './components/StaffAttendanceView';
import { OutletsView } from './components/OutletsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';

const NAV_ITEMS: { id: NavSection; label: string; short: string; icon: React.ReactNode }[] = [
  { id: 'dashboard', label: 'Dasbor', short: 'Beranda', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'laundry-pos', label: 'Kasir Laundry', short: 'Laundry', icon: <ShoppingBag className="w-4 h-4" /> },
  { id: 'side-pos', label: 'Usaha Sampingan', short: 'Menu', icon: <Coffee className="w-4 h-4" /> },
  { id: 'scanner', label: 'Pindai QR Code', short: 'Pindai', icon: <QrCode className="w-4 h-4" /> },
  { id: 'status', label: 'Status Proses', short: 'Status', icon: <PackageCheck className="w-4 h-4" /> },
  { id: 'customers', label: 'Data Barang', short: 'Barang', icon: <ClipboardList className="w-4 h-4" /> },
  { id: 'staff', label: 'Staf & Absensi', short: 'Staf', icon: <Users className="w-4 h-4" /> },
  { id: 'outlets', label: 'Outlet', short: 'Outlet', icon: <Building2 className="w-4 h-4" /> },
  { id: 'reports', label: 'Laporan', short: 'Laporan', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'settings', label: 'Pengaturan', short: 'Atur', icon: <Settings className="w-4 h-4" /> },
];

function FlipFoldApp() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedOutletId, setSelectedOutletId] = useState('all');

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [orders, setOrders] = useState<LaundryOrder[]>([]);
  const [sideProducts, setSideProducts] = useState<SideProduct[]>([]);
  const [sideOrders, setSideOrders] = useState<SideOrder[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);

  const [receiptOrder, setReceiptOrder] = useState<LaundryOrder | null>(null);
  const [receiptSideOrder, setReceiptSideOrder] = useState<SideOrder | null>(null);
  const [seeding, setSeeding] = useState(false);

  const [loginTheme, setLoginTheme] = useState<LoginTheme>(() => loadLoginTheme());
  const [sideIdentity, setSideIdentity] = useState<SideBusinessIdentity>(() =>
    loadSideBusinessIdentity(),
  );
  const [appTheme, setAppTheme] = useState<AppThemeId>(() => loadAppTheme());
  const [showTransition, setShowTransition] = useState(false);
  const [dashboardEntered, setDashboardEntered] = useState(false);

  useEffect(() => {
    applyAppTheme(appTheme);
  }, [appTheme]);

  const handleChangeTheme = (nextTheme: AppThemeId) => {
    setAppTheme(nextTheme);
    saveAppTheme(nextTheme);
  };

  const handleToggleQuickMode = () => {
    const next: AppThemeId = appTheme.startsWith('dark-') ? 'light-blue' : 'dark-slate';
    handleChangeTheme(next);
  };

  const handleUpdateLoginTheme = (next: LoginTheme) => {
    setLoginTheme(next);
    saveLoginTheme(next);
  };

  const handleUpdateSideIdentity = async (next: SideBusinessIdentity) => {
    const cleaned: SideBusinessIdentity = {
      businessName: next.businessName.trim().slice(0, 80) || 'FlipFold Kafe & Ritel',
      logoUrl: next.logoUrl || '',
    };
    setSideIdentity(cleaned);
    saveSideBusinessIdentity(cleaned);
    if (profile && (profile.role === 'administrator' || profile.role === 'manager')) {
      try {
        await updateDoc(doc(db, 'settings', 'global'), {
          sideBusinessName: cleaned.businessName,
          sideBusinessLogoUrl: cleaned.logoUrl,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        if (profile.role === 'administrator') {
          try {
            await setDoc(
              doc(db, 'settings', 'global'),
              {
                ...DEFAULT_SETTINGS,
                ...settings,
                sideBusinessName: cleaned.businessName,
                sideBusinessLogoUrl: cleaned.logoUrl,
                updatedAt: serverTimestamp(),
              },
              { merge: true },
            );
          } catch (setErr) {
            handleFirestoreError(setErr, OperationType.WRITE, 'settings/global');
          }
        } else {
          console.warn('Sinkronisasi identitas usaha sampingan dilewati:', err);
        }
      }
    }
  };

  // Startup connection validation
  useEffect(() => {
    void testConnection();
  }, []);

  const loadUserProfile = async (fbUser: User) => {
    setProfileError(null);
    let currentOp: OperationType = OperationType.GET;
    const isPermissionDenied = (err: unknown) => {
      const code = (err as { code?: string })?.code || '';
      const msg = err instanceof Error ? err.message : String(err);
      return code === 'permission-denied' || msg.includes('Missing or insufficient permissions');
    };
    try {
      await fbUser.getIdToken(false);
      let hasVerifiedClaim = false;
      if (fbUser.emailVerified) {
        hasVerifiedClaim = await ensureFreshVerifiedToken(fbUser);
      }
      setEmailVerifiedState(Boolean(fbUser.emailVerified));
      const userRef = doc(db, 'users', fbUser.uid);
      let snap;
      try {
        snap = await getDoc(userRef);
      } catch (getErr) {
        if (!isPermissionDenied(getErr)) throw getErr;
        await fbUser.getIdToken(true);
        if (fbUser.emailVerified) {
          hasVerifiedClaim = await ensureFreshVerifiedToken(fbUser);
        }
        snap = await getDoc(userRef);
      }

      const buildNewProfile = (verifiedClaim: boolean): UserProfile => {
        const isBootstrapAdmin =
          Boolean(fbUser.emailVerified) &&
          verifiedClaim &&
          (fbUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;
        const pendingCode = (localStorage.getItem('ff_pending_userid_code') || '').trim().slice(0, 40);
        if (pendingCode) localStorage.removeItem('ff_pending_userid_code');
        const safeEmail = (fbUser.email || '').trim().slice(0, 160);
        const fallbackName = (safeEmail.split('@')[0] || 'Anggota Tim').trim();
        return {
          uid: fbUser.uid,
          userIdCode: pendingCode || `FF-${fbUser.uid.slice(0, 5).toUpperCase()}`,
          email: safeEmail,
          displayName: (fbUser.displayName || fallbackName).trim().slice(0, 100) || 'Anggota Tim',
          phone: (fbUser.phoneNumber || '').trim().slice(0, 40),
          address: '',
          role: isBootstrapAdmin ? 'administrator' : 'cashier',
          outletId: 'outlet-main',
          employmentStatus: 'active',
          joinDate: formatDateKey(),
          photoUrl: (fbUser.photoURL || '').slice(0, 500),
        };
      };

      if (!snap.exists()) {
        currentOp = OperationType.CREATE;
        let newProfile = buildNewProfile(hasVerifiedClaim);
        try {
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (createErr) {
          if (!isPermissionDenied(createErr)) throw createErr;
          await fbUser.getIdToken(true);
          if (fbUser.emailVerified) {
            hasVerifiedClaim = await ensureFreshVerifiedToken(fbUser);
          }
          newProfile = {
            ...newProfile,
            role:
              Boolean(fbUser.emailVerified) &&
              hasVerifiedClaim &&
              (fbUser.email || '').toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL
                ? 'administrator'
                : 'cashier',
          };
          await setDoc(userRef, {
            ...newProfile,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        setProfile(newProfile);
      } else {
        setProfile(snap.data() as UserProfile);
      }
    } catch (err) {
      let message = 'Gagal memuat profil pengguna dari basis data.';
      try {
        handleFirestoreError(err, currentOp, `users/${fbUser.uid}`);
      } catch (wrappedErr) {
        if (wrappedErr instanceof Error) {
          try {
            const parsed = JSON.parse(wrappedErr.message);
            if (parsed?.error) {
              message = `Kesalahan ${String(parsed.operationType || currentOp).toUpperCase()} pada ${parsed.path || `users/${fbUser.uid}`}: ${parsed.error}`;
            }
          } catch {
            message = wrappedErr.message;
          }
        }
      }
      setProfileError(message);
    } finally {
      setAuthReady(true);
    }
  };

  // Auth listener & automatic profile bootstrap
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      setUser(fbUser);
      if (!fbUser) {
        setEmailVerifiedState(false);
        setProfile(null);
        setProfileError(null);
        setAuthReady(true);
        return;
      }
      await loadUserProfile(fbUser);
    });
    return unsub;
  }, []);

  // Live bounded Firestore listeners (only after auth + verification + profile ready)
  const uid = user?.uid;
  const emailVerified = emailVerifiedState;
  const role = profile?.role;
  const userOutlet = profile?.outletId;

  useEffect(() => {
    if (!authReady || !uid || !emailVerified || !role) return;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'settings', 'global'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as AppSettings;
            setSettings({ ...DEFAULT_SETTINGS, ...data });
            if (data.themeId) {
              setAppTheme(data.themeId);
              saveAppTheme(data.themeId);
            }
            if (
              data.customLogoUrl !== undefined ||
              data.loginBackgroundUrl !== undefined ||
              data.logoAnimation !== undefined
            ) {
              setLoginTheme((prev) => {
                const synced: LoginTheme = {
                  customLogoUrl: data.customLogoUrl ?? prev.customLogoUrl,
                  loginBackgroundUrl: data.loginBackgroundUrl || prev.loginBackgroundUrl,
                  logoAnimation: data.logoAnimation || prev.logoAnimation,
                };
                saveLoginTheme(synced);
                return synced;
              });
            }
            if (
              data.sideBusinessName !== undefined ||
              data.sideBusinessLogoUrl !== undefined
            ) {
              setSideIdentity((prev) => {
                const synced: SideBusinessIdentity = {
                  businessName:
                    typeof data.sideBusinessName === 'string' && data.sideBusinessName.trim()
                      ? data.sideBusinessName.trim()
                      : prev.businessName,
                  logoUrl:
                    data.sideBusinessLogoUrl !== undefined
                      ? data.sideBusinessLogoUrl
                      : prev.logoUrl,
                };
                saveSideBusinessIdentity(synced);
                return synced;
              });
            }
          }
        },
        (err) => handleFirestoreError(err, OperationType.GET, 'settings/global'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'outlets'), where('active', 'in', [true, false]), limit(50)),
        (snap) => setOutlets(snap.docs.map((d) => d.data() as Outlet)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'outlets'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(
          collection(db, 'catalog'),
          where('kind', 'in', ['package', 'monthly', 'addon', 'discount', 'surcharge']),
          limit(60),
        ),
        (snap) => {
          const items = snap.docs.map((d) => d.data() as CatalogItem);
          items.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
          setCatalog(items);
        },
        (err) => handleFirestoreError(err, OperationType.LIST, 'catalog'),
      ),
    );

    unsubs.push(
      onSnapshot(
        query(collection(db, 'sideProducts'), where('active', 'in', [true, false]), limit(80)),
        (snap) => setSideProducts(snap.docs.map((d) => d.data() as SideProduct)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'sideProducts'),
      ),
    );

    const isMgr = role === 'administrator' || role === 'manager';

    const ordersQuery = isMgr
      ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(120))
      : query(collection(db, 'orders'), where('outletId', '==', userOutlet || 'outlet-main'), limit(100));

    unsubs.push(
      onSnapshot(
        ordersQuery,
        (snap) => setOrders(snap.docs.map((d) => d.data() as LaundryOrder)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'orders'),
      ),
    );

    const sideOrdersQuery = isMgr
      ? query(collection(db, 'sideOrders'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'sideOrders'), where('outletId', '==', userOutlet || 'outlet-main'), limit(80));

    unsubs.push(
      onSnapshot(
        sideOrdersQuery,
        (snap) => setSideOrders(snap.docs.map((d) => d.data() as SideOrder)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'sideOrders'),
      ),
    );

    const attQuery = isMgr
      ? query(collection(db, 'attendance'), orderBy('createdAt', 'desc'), limit(100))
      : query(collection(db, 'attendance'), where('userId', '==', uid), limit(60));

    unsubs.push(
      onSnapshot(
        attQuery,
        (snap) => setAttendance(snap.docs.map((d) => d.data() as AttendanceRecord)),
        (err) => handleFirestoreError(err, OperationType.LIST, 'attendance'),
      ),
    );

    if (isMgr) {
      unsubs.push(
        onSnapshot(
          query(collection(db, 'users'), limit(100)),
          (snap) => setStaffList(snap.docs.map((d) => d.data() as UserProfile)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'users'),
        ),
      );
      unsubs.push(
        onSnapshot(
          query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(60)),
          (snap) => setActivityLogs(snap.docs.map((d) => d.data() as ActivityLog)),
          (err) => handleFirestoreError(err, OperationType.LIST, 'activityLogs'),
        ),
      );
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid, emailVerified, role, userOutlet]);

  const handleLoadStarter = async () => {
    if (!profile) return;
    setSeeding(true);
    try {
      await runOneTimeStarterSeed(profile.uid, profile.displayName);
    } finally {
      setSeeding(false);
    }
  };

  const handleRefreshVerification = async () => {
    if (!auth.currentUser) return;
    await auth.currentUser.reload();
    if (auth.currentUser.emailVerified) {
      await ensureFreshVerifiedToken(auth.currentUser);
    }
    setUser(auth.currentUser);
    setEmailVerifiedState(Boolean(auth.currentUser.emailVerified));
  };

  const handleSignOut = async () => {
    setDashboardEntered(false);
    await signOut(auth);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F9FC]">
        <div className="space-y-4 flex flex-col items-center text-center">
          <AnimatedLogo
            logoUrl={loginTheme.customLogoUrl}
            brandName={settings.appName}
            animation={loginTheme.logoAnimation}
            size={84}
          />
          <div>
            <div className="font-display text-lg font-bold text-[#142033]">{settings.appName}</div>
            <p className="text-xs text-[#5A6B82] mt-1">Memuat ruang kerja...</p>
          </div>
        </div>
      </div>
    );
  }

  if (user && !profile && profileError) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F6F9FC] p-6">
        <div className="w-full max-w-md bg-white border border-[#E2EAF3] rounded-2xl p-6 space-y-4">
          <h1 className="text-lg font-display font-semibold text-[#142033]">Tidak dapat memuat profil</h1>
          <p className="text-sm text-[#5A6B82] break-words">{profileError}</p>
          <div className="flex items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => {
                setAuthReady(false);
                void loadUserProfile(user);
              }}
              className="flex-1 py-2.5 px-4 rounded-lg bg-[#2F80ED] text-white text-sm font-medium hover:bg-[#256BD1] transition-colors"
            >
              Coba lagi
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="py-2.5 px-4 rounded-lg border border-[#E2EAF3] text-sm font-medium text-[#142033] hover:bg-[#EEF5FC] transition-colors"
            >
              Keluar
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user || !profile) {
    return (
      <AuthScreen
        brandName={settings.appName}
        tagline={settings.tagline}
        loginTheme={loginTheme}
        onUpdateLoginTheme={handleUpdateLoginTheme}
        onAuthSuccess={() => {
          setShowTransition(true);
          setDashboardEntered(true);
        }}
      />
    );
  }

  if (!emailVerifiedState) {
    return (
      <AuthScreen
        brandName={settings.appName}
        tagline={settings.tagline}
        loginTheme={loginTheme}
        onUpdateLoginTheme={handleUpdateLoginTheme}
        pendingVerificationEmail={user.email}
        onRefreshVerification={handleRefreshVerification}
        onSignOut={handleSignOut}
      />
    );
  }

  const allowedNavs = NAV_ITEMS.filter((n) => canAccessNav(profile.role, n.id));
  const mobileBottomNav = allowedNavs.filter((n) =>
    ['dashboard', 'laundry-pos', 'scanner', 'status'].includes(n.id),
  );
  const currentNav = canAccessNav(profile.role, activeNav) ? activeNav : 'dashboard';
  const isDark = appTheme.startsWith('dark-');

  return (
    <div className={`min-h-screen bg-[#F6F9FC] text-[#142033] flex ${dashboardEntered ? 'ff-dashboard-enter' : ''}`}>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 bg-white border-r border-[#E2EAF3] sticky top-0 h-screen">
        <div className="p-5 border-b border-[#E2EAF3]">
          <BrandLockup name={settings.appName} tagline={settings.tagline} logoUrl={loginTheme.customLogoUrl} />
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {allowedNavs.map((item) => {
            const active = currentNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E8F2FE] text-[#2F80ED]'
                    : 'text-[#5A6B82] hover:bg-[#F6F9FC] hover:text-[#142033]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2EAF3] space-y-3">
          <PWAInstallButton />
          <div className="flex items-center justify-between gap-2 pt-1">
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#142033] truncate">{profile.displayName}</div>
              <div className="text-[11px] text-[#7C5CFA] truncate">{ROLE_LABELS[profile.role]}</div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={handleToggleQuickMode}
                className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC] hover:text-[#142033] transition-colors"
                aria-label={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
                title={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
              >
                {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#FDECEE] hover:text-[#D6455D] transition-colors"
                aria-label="Keluar"
                title="Keluar"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
          <div className="text-[10px] text-[#8393A7] pt-0.5">
            IAMWORK · Make You Satisfied
          </div>
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/45" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative z-10 w-72 max-w-[82vw] bg-white h-full flex flex-col p-4 shadow-xl">
            <div className="flex items-center justify-between pb-4 border-b border-[#E2EAF3]">
              <BrandLockup name={settings.appName} tagline={settings.tagline} logoUrl={loginTheme.customLogoUrl} compact />
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]"
                aria-label="Tutup menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto py-3 space-y-1">
              {allowedNavs.map((item) => {
                const active = currentNav === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveNav(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-3 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#E8F2FE] text-[#2F80ED]'
                        : 'text-[#5A6B82] hover:bg-[#F6F9FC]'
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-[#E2EAF3] space-y-2.5">
              <PWAInstallButton />
              <button
                type="button"
                onClick={handleToggleQuickMode}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#142033]"
              >
                {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {isDark ? 'Mode Terang' : 'Mode Gelap'}
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#D6455D]"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact mobile/tablet top bar */}
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 bg-white/95 backdrop-blur-sm border-b border-[#E2EAF3] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 -ml-2 rounded-lg text-[#142033] hover:bg-[#EEF5FC]"
              aria-label="Buka menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display font-semibold text-base text-[#142033] truncate">
              {settings.appName}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleQuickMode}
              className="p-1.5 rounded-lg text-[#5A6B82] hover:bg-[#EEF5FC]"
              aria-label={isDark ? 'Aktifkan tema terang' : 'Aktifkan tema gelap'}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <span className="text-xs font-medium text-[#7C5CFA] whitespace-nowrap">
              {ROLE_LABELS[profile.role]}
            </span>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 pb-24 lg:pb-10 max-w-[1400px] w-full mx-auto">
          {currentNav === 'dashboard' && (
            <DashboardView
              profile={profile}
              settings={settings}
              outlets={outlets}
              orders={orders}
              sideOrders={sideOrders}
              attendance={attendance}
              selectedOutletId={selectedOutletId}
              onSelectOutlet={setSelectedOutletId}
              onNavigate={setActiveNav}
              onOpenReceipt={(o) => setReceiptOrder(o)}
              onLoadStarterData={handleLoadStarter}
              seeding={seeding}
            />
          )}

          {currentNav === 'laundry-pos' && (
            <LaundryPOSView
              profile={profile}
              settings={settings}
              outlets={outlets}
              catalog={catalog}
              onOrderCreated={(o) => setReceiptOrder(o)}
            />
          )}

          {currentNav === 'status' && (
            <StatusBoardView
              profile={profile}
              settings={settings}
              outlets={outlets}
              orders={orders}
              selectedOutletId={selectedOutletId}
              onSelectOutlet={setSelectedOutletId}
              onOpenReceipt={(o) => setReceiptOrder(o)}
            />
          )}

          {currentNav === 'scanner' && (
            <BarcodeScannerView
              profile={profile}
              settings={settings}
              orders={orders}
              onOpenReceipt={(o) => setReceiptOrder(o)}
            />
          )}

          {currentNav === 'customers' && (
            <CustomerItemsView
              profile={profile}
              settings={settings}
              outlets={outlets}
              orders={orders}
              selectedOutletId={selectedOutletId}
              onSelectOutlet={setSelectedOutletId}
              onOpenReceipt={(o) => setReceiptOrder(o)}
            />
          )}

          {currentNav === 'side-pos' && (
            <SideBusinessPOSView
              profile={profile}
              settings={settings}
              outlets={outlets}
              products={sideProducts}
              sideOrders={sideOrders}
              sideIdentity={sideIdentity}
              onUpdateSideIdentity={handleUpdateSideIdentity}
              onOrderCreated={(so) => setReceiptSideOrder(so)}
            />
          )}

          {currentNav === 'staff' && (
            <StaffAttendanceView
              profile={profile}
              outlets={outlets}
              staffList={staffList}
              attendance={attendance}
            />
          )}

          {currentNav === 'outlets' && (
            <OutletsView
              settings={settings}
              outlets={outlets}
              orders={orders}
              sideOrders={sideOrders}
            />
          )}

          {currentNav === 'reports' && (
            <ReportsView
              settings={settings}
              outlets={outlets}
              orders={orders}
              sideOrders={sideOrders}
              selectedOutletId={selectedOutletId}
              onSelectOutlet={setSelectedOutletId}
            />
          )}

          {currentNav === 'settings' && (
            <SettingsView
              settings={settings}
              loginTheme={loginTheme}
              onUpdateLoginTheme={handleUpdateLoginTheme}
              appTheme={appTheme}
              onChangeTheme={handleChangeTheme}
              catalog={catalog}
              outlets={outlets}
              orders={orders}
              sideProducts={sideProducts}
              sideOrders={sideOrders}
              attendance={attendance}
              activityLogs={activityLogs}
            />
          )}
        </main>

        {/* Mobile Bottom Tab Bar */}
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-16 pb-safe bg-white/95 backdrop-blur-sm border-t border-[#E2EAF3] grid grid-cols-4 items-center">
          {mobileBottomNav.map((item) => {
            const active = currentNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 h-full transition-colors ${
                  active ? 'text-[#2F80ED]' : 'text-[#5A6B82]'
                }`}
              >
                {item.icon}
                <span className="text-[10px] font-medium">{item.short}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Receipt Modal */}
      {(receiptOrder || receiptSideOrder) && (
        <ReceiptModal
          order={receiptOrder}
          sideOrder={receiptSideOrder}
          settings={settings}
          loginLogoUrl={loginTheme.customLogoUrl}
          sideIdentity={sideIdentity}
          onClose={() => {
            setReceiptOrder(null);
            setReceiptSideOrder(null);
          }}
        />
      )}

      <OfflineIndicator />

      {showTransition && (
        <LoginTransition
          brandName={settings.appName}
          tagline={settings.tagline}
          userName={profile.displayName}
          logoUrl={loginTheme.customLogoUrl}
          backgroundUrl={loginTheme.loginBackgroundUrl}
          animation={loginTheme.logoAnimation}
          onComplete={() => setShowTransition(false)}
        />
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <FlipFoldApp />
    </ErrorBoundary>
  );
}
