import React, { useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Clock, LogIn, LogOut, UserPlus } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AttendanceRecord,
  AttendanceStatus,
  EmploymentStatus,
  Outlet,
  UserProfile,
  UserRole,
} from '../types';
import {
  ATTENDANCE_STATUS_LABELS,
  EMPLOYMENT_STATUS_LABELS,
  formatDateKey,
  ROLE_LABELS,
} from '../types';

interface StaffAttendanceViewProps {
  profile: UserProfile;
  outlets: Outlet[];
  staffList: UserProfile[];
  attendance: AttendanceRecord[];
}

export const StaffAttendanceView: React.FC<StaffAttendanceViewProps> = ({
  profile,
  outlets,
  staffList,
  attendance,
}) => {
  const canManage = profile.role === 'administrator' || profile.role === 'manager';
  const todayKey = formatDateKey();
  const myToday = attendance.find((a) => a.userId === profile.uid && a.dateKey === todayKey);

  const [editingStaff, setEditingStaff] = useState<UserProfile | null>(null);
  const [roleVal, setRoleVal] = useState<UserRole>('staff');
  const [outletVal, setOutletVal] = useState('');
  const [statusVal, setStatusVal] = useState<EmploymentStatus>('active');
  const [busy, setBusy] = useState(false);

  const handleClockIn = async () => {
    setBusy(true);
    const id = `att-${profile.uid.slice(0, 8)}-${todayKey}`;
    const now = new Date();
    const timeStr = now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() > 15);
    try {
      await setDoc(doc(db, 'attendance', id), {
        id,
        userId: profile.uid,
        staffName: profile.displayName,
        role: profile.role,
        outletId: profile.outletId || 'outlet-main',
        dateKey: todayKey,
        clockInAt: timeStr,
        clockOutAt: '',
        status: (isLate ? 'late' : 'present') as AttendanceStatus,
        notes: isLate ? 'Absen masuk setelah 09.15' : 'Datang tepat waktu',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `attendance/${id}`);
    } finally {
      setBusy(false);
    }
  };

  const handleClockOut = async () => {
    if (!myToday) return;
    setBusy(true);
    const timeStr = new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
    try {
      await updateDoc(doc(db, 'attendance', myToday.id), {
        clockOutAt: timeStr,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `attendance/${myToday.id}`);
    } finally {
      setBusy(false);
    }
  };

  const saveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStaff) return;
    try {
      await updateDoc(doc(db, 'users', editingStaff.uid), {
        role: roleVal,
        outletId: outletVal,
        employmentStatus: statusVal,
        updatedAt: serverTimestamp(),
      });
      setEditingStaff(null);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${editingStaff.uid}`);
    }
  };

  const presentCount = attendance.filter((a) => a.status === 'present').length;
  const lateCount = attendance.filter((a) => a.status === 'late').length;
  const excusedCount = attendance.filter((a) => a.status === 'excused').length;
  const absentCount = attendance.filter((a) => a.status === 'absent').length;

  return (
    <div className="space-y-6 ff-animate-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold text-[#142033]">Staf & Absensi</h1>
          <p className="text-sm text-[#5A6B82]">
            Catatan absen masuk/pulang harian, direktori karyawan, penempatan outlet, dan ringkasan kehadiran.
          </p>
        </div>

        <div className="flex items-center gap-2.5 bg-white border border-[#E2EAF3] rounded-xl px-4 py-2.5">
          <Clock className="w-4 h-4 text-[#2F80ED]" />
          <div className="text-xs">
            <div className="font-semibold text-[#142033]">{todayKey}</div>
            <div className="text-[#5A6B82]">
              {myToday
                ? `Masuk ${myToday.clockInAt}${myToday.clockOutAt ? ` · Pulang ${myToday.clockOutAt}` : ''}`
                : 'Belum absen masuk'}
            </div>
          </div>
          {!myToday ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleClockIn}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#16A37A] text-white text-xs font-semibold hover:bg-[#128765]"
            >
              <LogIn className="w-3.5 h-3.5" /> Absen masuk
            </button>
          ) : !myToday.clockOutAt ? (
            <button
              type="button"
              disabled={busy}
              onClick={handleClockOut}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C97A10] text-white text-xs font-semibold hover:bg-[#A9640A]"
            >
              <LogOut className="w-3.5 h-3.5" /> Absen pulang
            </button>
          ) : (
            <span className="text-xs font-medium text-[#16A37A]">Shift selesai</span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Hadir', value: presentCount, color: 'text-[#16A37A]' },
          { label: 'Terlambat', value: lateCount, color: 'text-[#C97A10]' },
          { label: 'Izin / Cuti', value: excusedCount, color: 'text-[#7C5CFA]' },
          { label: 'Tidak Hadir', value: absentCount, color: 'text-[#D6455D]' },
        ].map((s) => (
          <div key={s.label} className="bg-white border border-[#E2EAF3] rounded-xl p-4">
            <div className="text-xs text-[#5A6B82]">{s.label}</div>
            <div className={`font-display text-2xl font-semibold tabular-nums mt-1 ${s.color}`}>
              {s.value}
            </div>
          </div>
        ))}
      </div>

      <div className="bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E2EAF3]">
          <h2 className="font-display text-base font-semibold text-[#142033]">Catatan kehadiran</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
              <tr>
                <th className="py-3 px-4 font-medium">Karyawan</th>
                <th className="py-3 px-4 font-medium">Tanggal</th>
                <th className="py-3 px-4 font-medium">Jam masuk</th>
                <th className="py-3 px-4 font-medium">Jam pulang</th>
                <th className="py-3 px-4 font-medium">Status</th>
                <th className="py-3 px-4 font-medium">Catatan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F7]">
              {attendance.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-xs text-[#5A6B82]">
                    Belum ada catatan absensi. Klik "Absen masuk" di atas untuk mencatat shift Anda.
                  </td>
                </tr>
              ) : (
                attendance.map((a) => (
                  <tr key={a.id}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#142033]">{a.staffName}</div>
                      <div className="text-xs text-[#5A6B82]">
                        {a.role && a.role in ROLE_LABELS ? ROLE_LABELS[a.role as UserRole] : 'Staf'}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-xs font-mono text-[#5A6B82]">{a.dateKey}</td>
                    <td className="py-3 px-4 text-xs tabular-nums">{a.clockInAt || '—'}</td>
                    <td className="py-3 px-4 text-xs tabular-nums">{a.clockOutAt || '—'}</td>
                    <td className="py-3 px-4 text-xs font-medium text-[#142033]">
                      {ATTENDANCE_STATUS_LABELS[a.status] || a.status}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5A6B82]">{a.notes || '—'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {canManage && (
        <div className="bg-white border border-[#E2EAF3] rounded-2xl overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2EAF3]">
            <h2 className="font-display text-base font-semibold text-[#142033]">Profil karyawan</h2>
            <span className="inline-flex items-center gap-1 text-xs text-[#5A6B82]">
              <UserPlus className="w-3.5 h-3.5" /> Staf baru mendaftar lewat halaman Masuk
            </span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[#F6F9FC] text-left text-xs text-[#5A6B82] border-b border-[#E2EAF3]">
                <tr>
                  <th className="py-3 px-4 font-medium">Nama / Email</th>
                  <th className="py-3 px-4 font-medium">Telepon</th>
                  <th className="py-3 px-4 font-medium">Peran</th>
                  <th className="py-3 px-4 font-medium">Outlet</th>
                  <th className="py-3 px-4 font-medium">Tgl bergabung</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Kelola</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF2F7]">
                {staffList.map((st) => (
                  <tr key={st.uid}>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#142033]">{st.displayName}</div>
                      <div className="text-xs text-[#5A6B82]">{st.email}</div>
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5A6B82]">{st.phone || '—'}</td>
                    <td className="py-3 px-4 text-xs font-medium text-[#7C5CFA]">{ROLE_LABELS[st.role]}</td>
                    <td className="py-3 px-4 text-xs text-[#142033]">
                      {outlets.find((o) => o.id === st.outletId)?.name || st.outletId}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#5A6B82] tabular-nums">{st.joinDate || '—'}</td>
                    <td className="py-3 px-4 text-xs text-[#16A37A]">
                      {EMPLOYMENT_STATUS_LABELS[st.employmentStatus] || st.employmentStatus}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingStaff(st);
                          setRoleVal(st.role);
                          setOutletVal(st.outletId);
                          setStatusVal(st.employmentStatus);
                        }}
                        className="text-xs font-medium text-[#2F80ED] hover:underline"
                      >
                        Atur
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {editingStaff && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4">
          <form onSubmit={saveStaffEdit} className="w-full max-w-md bg-white border border-[#E2EAF3] rounded-2xl p-6 space-y-4 shadow-xl">
            <h3 className="font-display text-lg font-semibold text-[#142033]">
              Atur karyawan · {editingStaff.displayName}
            </h3>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Peran</label>
              <select value={roleVal} onChange={(e) => setRoleVal(e.target.value as UserRole)} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-sm">
                <option value="staff">Staf</option>
                <option value="cashier">Kasir</option>
                <option value="manager">Manajer</option>
                {profile.role === 'administrator' && <option value="administrator">Administrator</option>}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Penempatan outlet</label>
              <select value={outletVal} onChange={(e) => setOutletVal(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-sm">
                {outlets.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#142033] mb-1">Status kepegawaian</label>
              <select value={statusVal} onChange={(e) => setStatusVal(e.target.value as EmploymentStatus)} className="w-full px-3 py-2 rounded-lg border border-[#E2EAF3] bg-white text-sm">
                <option value="active">Aktif</option>
                <option value="leave">Cuti</option>
                <option value="inactive">Nonaktif</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setEditingStaff(null)} className="px-4 py-2 rounded-lg border border-[#E2EAF3] text-xs font-medium text-[#5A6B82]">
                Batal
              </button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-[#2F80ED] text-white text-xs font-semibold hover:bg-[#256BD1]">
                Simpan penempatan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
