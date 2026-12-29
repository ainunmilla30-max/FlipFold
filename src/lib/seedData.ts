import { doc, getDoc, serverTimestamp, setDoc, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import { formatDateKey } from '../types';

export const DEFAULT_SETTINGS = {
  appName: 'FlipFold Laundry',
  tagline: 'Clean. Folded. Delivered.',
  brandPreset: 'flipfold' as const,
  currencySymbol: 'Rp',
  primaryColor: '#2F80ED',
  accentColor: '#7C5CFA',
  qrisMerchantName: 'FlipFold Laundry Studio',
  qrisPayload: '00020101021126610014COM.FLIPFOLD.QRIS01189360091800000012345204599953033605802ID5916FlipFold Laundry6304',
  whatsappNumber: '6281234567890',
  whatsappTemplate: 'Halo {customerName}, pesanan FlipFold Laundry Anda #{txNumber} saat ini berstatus *{status}*. Sisa tagihan: {balance}. Terima kasih!',
  bluetoothPrinterName: 'FlipFold BT-80 Thermal',
  wifiPrinterHost: '192.168.1.50',
  wifiPrinterPort: 9100,
  receiptHeader: 'Perawatan Bersih · Tersedia Layanan Express',
  receiptFooter: 'Terima kasih telah memilih FlipFold Laundry! Clean. Folded. Delivered.',
  notifyOnStatusChange: true,
  autoBackupEnabled: true,
  themeId: 'light-blue' as const,
};

export async function runOneTimeStarterSeed(adminUid: string, adminName: string): Promise<boolean> {
  const sentinelRef = doc(db, 'meta', 'seed_state');
  try {
    const snap = await getDoc(sentinelRef);
    if (snap.exists() && snap.data()?.seeded === true) {
      return false;
    }

    const batch = writeBatch(db);
    const now = serverTimestamp();

    // 1. Pengaturan Global
    batch.set(doc(db, 'settings', 'global'), {
      ...DEFAULT_SETTINGS,
      updatedAt: now,
    });

    // 2. Outlet (3 cabang)
    const outlets = [
      { id: 'outlet-main', name: 'FlipFold Pusat', code: 'FF-PST', address: 'Jl. Melati Raya No. 128, Jakarta', phone: '0812-3456-8820', managerName: adminName, openHours: '07:00 – 21:00', active: true },
      { id: 'outlet-west', name: 'FlipFold Barat', code: 'FF-BRT', address: 'Jl. Anggrek Boulevard No. 44, Bandung', phone: '0813-9012-3312', managerName: 'Nadia Rahman', openHours: '08:00 – 21:00', active: true },
      { id: 'outlet-east', name: 'FlipFold Taman', code: 'FF-TMN', address: 'Jl. Cendana Terrace No. 91, Surabaya', phone: '0815-6700-5040', managerName: 'Raka Pratama', openHours: '07:30 – 20:30', active: true },
    ];
    for (const o of outlets) {
      batch.set(doc(db, 'outlets', o.id), { ...o, createdAt: now, updatedAt: now });
    }

    // 3. Katalog Layanan Laundry (IDR)
    const catalog = [
      { id: 'pkg-reg', kind: 'package', name: 'Cuci & Lipat Reguler', description: 'Cuci bersih lembut, kering, dan lipat rapi', unit: 'kg', price: 8000, durationHours: 24, active: true, sortOrder: 1 },
      { id: 'pkg-exp', kind: 'package', name: 'Express 6 Jam', description: 'Prioritas cuci cepat, setrika uap, dan kemas rapi', unit: 'kg', price: 15000, durationHours: 6, active: true, sortOrder: 2 },
      { id: 'pkg-iron', kind: 'package', name: 'Cuci, Setrika & Hanger', description: 'Setrika uap rapi untuk kemeja & pakaian kerja', unit: 'kg', price: 12000, durationHours: 24, active: true, sortOrder: 3 },
      { id: 'pkg-bed', kind: 'package', name: 'Bed Cover & Selimut', description: 'Pencucian mendalam higienis untuk sprei & bed cover', unit: 'item', price: 35000, durationHours: 36, active: true, sortOrder: 4 },
      { id: 'mon-solo', kind: 'monthly', name: 'Paket Bulanan Solo 20 kg', description: 'Berlaku 30 hari, gratis antar jemput 1x/minggu', unit: 'paket', price: 140000, durationHours: 24, active: true, sortOrder: 5 },
      { id: 'mon-fam', kind: 'monthly', name: 'Paket Bulanan Keluarga 50 kg', description: 'Paling hemat untuk keluarga & kebutuhan rutin', unit: 'paket', price: 320000, durationHours: 24, active: true, sortOrder: 6 },
      { id: 'add-stain', kind: 'addon', name: 'Penghilang Noda Enzim', description: 'Perawatan khusus kerah, lengan & noda minyak', unit: 'flat', price: 10000, durationHours: 0, active: true, sortOrder: 7 },
      { id: 'add-soft', kind: 'addon', name: 'Pelembut Aroma Lavender', description: 'Wangi botani lembut dan aman untuk kulit sensitif', unit: 'flat', price: 5000, durationHours: 0, active: true, sortOrder: 8 },
      { id: 'add-bag', kind: 'addon', name: 'Tas Laundry Katun', description: 'Tas laundry FlipFold yang dapat dipakai berulang', unit: 'flat', price: 15000, durationHours: 0, active: true, sortOrder: 9 },
      { id: 'disc-mem', kind: 'discount', name: 'Diskon Member 10%', description: 'Potongan harga pelanggan setia', unit: 'percent', price: 10, durationHours: 0, active: true, sortOrder: 10 },
      { id: 'sur-del', kind: 'surcharge', name: 'Antar Jemput Rumah', description: 'Biaya kurir antar jemput hari yang sama', unit: 'flat', price: 12000, durationHours: 0, active: true, sortOrder: 11 },
    ];
    for (const c of catalog) {
      batch.set(doc(db, 'catalog', c.id), { ...c, updatedAt: now });
    }

    // 4. Produk POS Bisnis Sampingan (Kopi, Minuman, Camilan, Perawatan)
    const sideProducts = [
      { id: 'sp-latte', name: 'Es Kopi Susu Vanila', category: 'Kopi', price: 22000, cost: 8000, stock: 42, discountPercent: 0, sku: 'KP-01', imageUrl: '/src/assets/images/promo_side_cafe_1798542012260.jpg', active: true },
      { id: 'sp-amer', name: 'Cold Brew Americano', category: 'Kopi', price: 18000, cost: 6000, stock: 55, discountPercent: 0, sku: 'KP-02', imageUrl: '/src/assets/images/promo_side_cafe_1798542012260.jpg', active: true },
      { id: 'sp-matcha', name: 'Oat Matcha Latte', category: 'Minuman', price: 26000, cost: 11000, stock: 28, discountPercent: 0, sku: 'MN-01', imageUrl: '', active: true },
      { id: 'sp-lemon', name: 'Teh Yuzu Soda Segar', category: 'Minuman', price: 19000, cost: 6500, stock: 34, discountPercent: 5, sku: 'MN-02', imageUrl: '', active: true },
      { id: 'sp-crois', name: 'Croissant Mentega Almond', category: 'Makanan Ringan', price: 24000, cost: 10000, stock: 16, discountPercent: 0, sku: 'MR-01', imageUrl: '', active: true },
      { id: 'sp-cookie', name: 'Kukis Oat Garam Laut', category: 'Makanan Ringan', price: 14000, cost: 4500, stock: 24, discountPercent: 0, sku: 'MR-02', imageUrl: '', active: true },
      { id: 'sp-sheet', name: 'Lembar Pewangi Pengering', category: 'Perawatan', price: 28000, cost: 13000, stock: 30, discountPercent: 0, sku: 'PR-01', imageUrl: '/src/assets/images/promo_express_wash_1798542009540.jpg', active: true },
    ];
    for (const p of sideProducts) {
      batch.set(doc(db, 'sideProducts', p.id), { ...p, updatedAt: now });
    }

    await batch.commit();

    // Batch kedua: contoh pesanan laundry & bisnis sampingan (IDR)
    const batch2 = writeBatch(db);
    const sampleOrders = [
      {
        id: 'ord-demo-1001',
        txNumber: 'FF-2026-1001',
        barcode: 'FF261001PST',
        outletId: 'outlet-main',
        outletName: 'FlipFold Pusat',
        cashierUid: adminUid,
        cashierName: adminName,
        customerName: 'Maya Lestari',
        customerPhone: '6281221094810',
        weightKg: 6.5,
        packageId: 'pkg-reg',
        packageName: 'Cuci & Lipat Reguler',
        packagePrice: 52000,
        monthlyPackageName: '',
        addonsSummary: 'Pelembut Aroma Lavender',
        addonsTotal: 5000,
        discountAmount: 0,
        surchargeAmount: 0,
        subtotal: 57000,
        totalAmount: 57000,
        paymentType: 'full',
        paidAmount: 57000,
        remainingBalance: 0,
        paymentMethod: 'qris',
        paymentStatus: 'paid',
        status: 'ready',
        estimatedCompletion: 'Hari ini, 17.30',
        requests: 'Lipat sweter mendatar',
        notes: 'Ada bahan linen halus',
        itemContents: '4 kemeja, 3 celana panjang, 2 handuk, 1 kardigan',
        itemQuantity: 10,
        stainNotes: 'Tidak ada',
        storageLocation: 'Rak A-04',
        hasPhoto: false,
      },
      {
        id: 'ord-demo-1002',
        txNumber: 'FF-2026-1002',
        barcode: 'FF261002PST',
        outletId: 'outlet-main',
        outletName: 'FlipFold Pusat',
        cashierUid: adminUid,
        cashierName: adminName,
        customerName: 'Danu Prakoso',
        customerPhone: '6281338910220',
        weightKg: 4.0,
        packageId: 'pkg-exp',
        packageName: 'Express 6 Jam',
        packagePrice: 60000,
        monthlyPackageName: '',
        addonsSummary: 'Penghilang Noda Enzim',
        addonsTotal: 10000,
        discountAmount: 7000,
        surchargeAmount: 12000,
        subtotal: 70000,
        totalAmount: 75000,
        paymentType: 'dp',
        paidAmount: 40000,
        remainingBalance: 35000,
        paymentMethod: 'cash',
        paymentStatus: 'partial',
        status: 'washing',
        estimatedCompletion: 'Hari ini, 18.00',
        requests: 'Gantung kemeja putih',
        notes: 'Pelunasan saat pengantaran',
        itemContents: '5 kemeja kerja, 2 kaos polo, 1 celana chino',
        itemQuantity: 8,
        stainNotes: 'Noda kopi di lengan putih',
        storageLocation: 'Mesin Cuci #2',
        hasPhoto: false,
      },
      {
        id: 'ord-demo-1003',
        txNumber: 'FF-2026-1003',
        barcode: 'FF261003BRT',
        outletId: 'outlet-west',
        outletName: 'FlipFold Barat',
        cashierUid: adminUid,
        cashierName: adminName,
        customerName: 'Putri Ayu',
        customerPhone: '6281664022910',
        weightKg: 9.0,
        packageId: 'pkg-iron',
        packageName: 'Cuci, Setrika & Hanger',
        packagePrice: 108000,
        monthlyPackageName: '',
        addonsSummary: 'Tas Laundry Katun',
        addonsTotal: 15000,
        discountAmount: 0,
        surchargeAmount: 0,
        subtotal: 123000,
        totalAmount: 123000,
        paymentType: 'full',
        paidAmount: 123000,
        remainingBalance: 0,
        paymentMethod: 'bank_transfer',
        paymentStatus: 'paid',
        status: 'ironing',
        estimatedCompletion: 'Besok, 11.00',
        requests: 'Setrika rapi bagian kerah',
        notes: 'Pelanggan mingguan tetap',
        itemContents: '8 kemeja kantor, 4 celana bahan, 3 syal',
        itemQuantity: 15,
        stainNotes: 'Bercak kecil di lengan biru',
        storageLocation: 'Meja Setrika 1',
        hasPhoto: false,
      },
      {
        id: 'ord-demo-1004',
        txNumber: 'FF-2026-1004',
        barcode: 'FF261004TMN',
        outletId: 'outlet-east',
        outletName: 'FlipFold Taman',
        cashierUid: adminUid,
        cashierName: adminName,
        customerName: 'Hana Kusuma',
        customerPhone: '6281779244150',
        weightKg: 5.5,
        packageId: 'pkg-reg',
        packageName: 'Cuci & Lipat Reguler',
        packagePrice: 44000,
        monthlyPackageName: '',
        addonsSummary: '',
        addonsTotal: 0,
        discountAmount: 0,
        surchargeAmount: 0,
        subtotal: 44000,
        totalAmount: 44000,
        paymentType: 'full',
        paidAmount: 44000,
        remainingBalance: 0,
        paymentMethod: 'e_wallet',
        paymentStatus: 'paid',
        status: 'picked_up',
        estimatedCompletion: 'Selesai',
        requests: 'Tanpa pelembut untuk handuk',
        notes: 'Sudah diambil sesuai struk',
        itemContents: '6 handuk, 4 kaos, 3 sarung bantal',
        itemQuantity: 13,
        stainNotes: 'Tidak ada',
        storageLocation: 'Rak Selesai',
        hasPhoto: false,
      },
      {
        id: 'ord-demo-1005',
        txNumber: 'FF-2026-1005',
        barcode: 'FF261005BRT',
        outletId: 'outlet-west',
        outletName: 'FlipFold Barat',
        cashierUid: adminUid,
        cashierName: adminName,
        customerName: 'Rendi Saputra',
        customerPhone: '6281992011880',
        weightKg: 7.0,
        packageId: 'pkg-reg',
        packageName: 'Cuci & Lipat Reguler',
        packagePrice: 56000,
        monthlyPackageName: '',
        addonsSummary: 'Pelembut Aroma Lavender',
        addonsTotal: 5000,
        discountAmount: 0,
        surchargeAmount: 0,
        subtotal: 61000,
        totalAmount: 61000,
        paymentType: 'dp',
        paidAmount: 25000,
        remainingBalance: 36000,
        paymentMethod: 'qris',
        paymentStatus: 'partial',
        status: 'packing',
        estimatedCompletion: 'Hari ini, 19.00',
        requests: 'Pisahkan warna gelap & putih',
        notes: 'Kabari via WA jika siap diambil',
        itemContents: '12 pakaian campuran, 2 jaket hoodie',
        itemQuantity: 14,
        stainNotes: 'Tidak ada',
        storageLocation: 'Meja Kemas 2',
        hasPhoto: false,
      },
    ];
    for (const ord of sampleOrders) {
      batch2.set(doc(db, 'orders', ord.id), { ...ord, createdAt: now, updatedAt: now });
    }

    const sideOrders = [
      { id: 'so-demo-1', txNumber: 'CF-2026-0101', outletId: 'outlet-main', outletName: 'FlipFold Pusat', cashierUid: adminUid, cashierName: adminName, customerName: 'Maya Lestari', itemsSummary: '2x Es Kopi Susu Vanila, 1x Croissant Mentega Almond', itemCount: 3, subtotal: 68000, discountAmount: 0, totalAmount: 68000, paymentMethod: 'qris' },
      { id: 'so-demo-2', txNumber: 'CF-2026-0102', outletId: 'outlet-west', outletName: 'FlipFold Barat', cashierUid: adminUid, cashierName: adminName, customerName: 'Pelanggan Umum', itemsSummary: '1x Oat Matcha Latte, 2x Kukis Oat Garam Laut', itemCount: 3, subtotal: 54000, discountAmount: 0, totalAmount: 54000, paymentMethod: 'cash' },
    ];
    for (const so of sideOrders) {
      batch2.set(doc(db, 'sideOrders', so.id), { ...so, createdAt: now });
    }

    const todayKey = formatDateKey();
    batch2.set(doc(db, 'attendance', `att-${adminUid.slice(0, 8)}-${todayKey}`), {
      id: `att-${adminUid.slice(0, 8)}-${todayKey}`,
      userId: adminUid,
      staffName: adminName,
      role: 'administrator',
      outletId: 'outlet-main',
      dateKey: todayKey,
      clockInAt: '08:02',
      clockOutAt: '',
      status: 'present',
      notes: 'Shift pembukaan pagi',
      createdAt: now,
      updatedAt: now,
    });

    batch2.set(sentinelRef, { seeded: true, seededBy: adminUid, updatedAt: now });
    await batch2.commit();

    await setDoc(doc(db, 'activityLogs', `log-seed-${Date.now().toString(36)}`), {
      id: `log-seed-${Date.now().toString(36)}`,
      actorUid: adminUid,
      actorName: adminName,
      actorRole: 'administrator',
      outletId: 'outlet-main',
      action: 'Memuat data awal multi-outlet',
      targetType: 'system',
      targetId: 'seed_state',
      details: 'Membuat 3 cabang, 11 layanan katalog, 7 menu kafe, dan 5 contoh pesanan (IDR).',
      createdAt: serverTimestamp(),
    });

    return true;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'meta/seed_state');
  }
}
