import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Calendar, Clock, Plus, Star, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  EmptyState,
  ErrorBanner,
  Pagination,
  SkeletonRows,
  StatusBadge,
} from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import {
  AppointmentStatus,
  AppointmentSummaryDto,
  DoctorScheduleDto,
  DoctorReviewsResponse,
  DoctorTimeOffDto,
  MyDoctorProfileDto,
  PageResponse,
} from '../types/api';
import { formatDateOnly, formatDateTime, specialtyLabel } from '../utils/format';

function DoctorApprovalBanner({ profile }: { profile: MyDoctorProfileDto | null }) {
  const { t } = useI18n();
  if (!profile || profile.approvalStatus === 'APPROVED') return null;

  return (
    <div
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${
        profile.approvalStatus === 'PENDING'
          ? 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
          : 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
      }`}
    >
      <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
      <div>
        <div className="font-semibold">
          {profile.approvalStatus === 'PENDING'
            ? t.doctor.pendingBannerTitle
            : t.doctor.rejectedBannerTitle}
        </div>
        <p className="mt-0.5">
          {profile.approvalStatus === 'PENDING'
            ? t.doctor.pendingBannerBody
            : profile.rejectionReason || ''}
        </p>
      </div>
    </div>
  );
}

export function DoctorDashboardPage() {
  const { lang, t } = useI18n();
  const [profile, setProfile] = useState<MyDoctorProfileDto | null>(null);
  const [upcoming, setUpcoming] = useState<AppointmentSummaryDto[]>([]);
  const [pending, setPending] = useState<AppointmentSummaryDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<MyDoctorProfileDto>('/api/v1/doctors/me'),
      apiRequest<PageResponse<AppointmentSummaryDto>>('/api/v1/appointments?view=upcoming&size=10'),
      apiRequest<PageResponse<AppointmentSummaryDto>>('/api/v1/appointments?status=PENDING&size=10'),
    ])
      .then(([p, u, pend]) => {
        setProfile(p);
        setUpcoming(u.content);
        setPending(pend.content);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t.doctor.workspaceTitle}</h1>
        {profile && (
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {profile.fullName} · {specialtyLabel(profile.specialtyNameEn, profile.specialtyNameAr, lang)}
          </p>
        )}
      </div>

      <ErrorBanner error={error} />
      <DoctorApprovalBanner profile={profile} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500">{t.doctor.todayAppointments}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{upcoming.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500">{t.doctor.pendingRequests}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{pending.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500">{t.doctor.averageRating}</div>
          <div className="mt-1 flex items-center gap-1.5 text-2xl font-bold tabular-nums">
            <Star className="h-5 w-5 fill-amber-500 text-amber-500" />
            <span>{profile ? profile.averageRating.toFixed(1) : '0.0'}</span>
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.doctor.todayAppointments}</h2>
          <Link to="/doctor/appointments" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t.common.viewDetails}
          </Link>
        </div>
        {upcoming.length === 0 ? (
          <EmptyState icon={Calendar} message={t.common.noResults} />
        ) : (
          <div className="space-y-3">
            {upcoming.map((a) => (
              <Link
                key={a.id}
                to={`/doctor/appointments/${a.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="font-semibold">{a.patientName}</div>
                  <div className="text-xs text-slate-500">{a.reason}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-600 tabular-nums dark:text-slate-300">
                    {formatDateTime(a.startAt, lang, a.doctorTimeZone)}
                  </span>
                  <StatusBadge value={a.status} />
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function DoctorAppointmentsPage() {
  const { lang, t } = useI18n();
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AppointmentSummaryDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ view: 'all', page: String(page), size: '12' });
    if (statusFilter) params.set('status', statusFilter);
    apiRequest<PageResponse<AppointmentSummaryDto>>(`/api/v1/appointments?${params.toString()}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load appointments'))
      .finally(() => setLoading(false));
  }, [statusFilter, page]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.nav.appointments}</h1>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as AppointmentStatus | '');
            setPage(0);
          }}
          className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
        >
          <option value="">{t.common.allStatuses}</option>
          {(['PENDING', 'CONFIRMED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'NO_SHOW'] as const).map((s) => (
            <option key={s} value={s}>{(t.statusLabels as Record<string, string>)[s]}</option>
          ))}
        </select>
      </div>

      <ErrorBanner error={error} />

      {loading ? (
        <SkeletonRows count={4} />
      ) : !data || data.content.length === 0 ? (
        <EmptyState icon={Calendar} message={t.common.noResults} />
      ) : (
        <>
          <div className="space-y-3">
            {data.content.map((a) => (
              <Link
                key={a.id}
                to={`/doctor/appointments/${a.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60"
              >
                <div>
                  <div className="font-semibold">{a.patientName}</div>
                  <div className="text-xs text-slate-500">{a.reason}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatDateTime(a.startAt, lang, a.doctorTimeZone)}
                  </span>
                  <StatusBadge value={a.status} />
                </div>
              </Link>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export function DoctorSchedulePage() {
  const { lang, t } = useI18n();
  const [profile, setProfile] = useState<MyDoctorProfileDto | null>(null);
  const [schedules, setSchedules] = useState<DoctorScheduleDto[]>([]);
  const [timeOffs, setTimeOffs] = useState<DoctorTimeOffDto[]>([]);
  const [offStart, setOffStart] = useState('');
  const [offEnd, setOffEnd] = useState('');
  const [offReason, setOffReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<MyDoctorProfileDto>('/api/v1/doctors/me'),
      apiRequest<DoctorScheduleDto[]>('/api/v1/doctors/me/schedules'),
      apiRequest<DoctorTimeOffDto[]>('/api/v1/doctors/me/time-off'),
    ])
      .then(([p, s, to]) => {
        setProfile(p);
        setSchedules(s);
        setTimeOffs(to);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load schedule'))
      .finally(() => setLoading(false));
  }, []);

  const addBlock = () => {
    setSchedules([...schedules, { dayOfWeek: 1, startTime: '09:00', endTime: '17:00' }]);
  };

  const saveSchedules = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await apiRequest<DoctorScheduleDto[]>('/api/v1/doctors/me/schedules', {
        method: 'PUT',
        body: {
          schedules: schedules.map((s) => ({
            dayOfWeek: Number(s.dayOfWeek),
            startTime: s.startTime,
            endTime: s.endTime,
          })),
        },
      });
      setSchedules(updated);
      setSavedMsg(t.common.save);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save schedule');
    } finally {
      setSaving(false);
    }
  };

  const addTimeOff = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiRequest<DoctorTimeOffDto>('/api/v1/doctors/me/time-off', {
        method: 'POST',
        body: {
          startAt: new Date(offStart).toISOString(),
          endAt: new Date(offEnd).toISOString(),
          reason: offReason || null,
        },
      });
      setTimeOffs([...timeOffs, created]);
      setOffStart('');
      setOffEnd('');
      setOffReason('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to create time off');
    }
  };

  const deleteTimeOff = async (id: string) => {
    setError(null);
    try {
      await apiRequest<void>(`/api/v1/doctors/me/time-off/${id}`, { method: 'DELETE' });
      setTimeOffs(timeOffs.filter((item) => item.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete time off');
    }
  };

  if (loading) return <SkeletonRows count={4} />;
  const approved = profile?.approvalStatus === 'APPROVED';

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t.nav.schedule}</h1>
      <ErrorBanner error={error} />
      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {savedMsg}
        </div>
      )}
      <DoctorApprovalBanner profile={profile} />

      <form onSubmit={saveSchedules} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-base font-semibold">
            <Clock className="h-4 w-4 text-teal-700" />
            <span>{t.doctor.scheduleTitle}</span>
          </h2>
          <button
            type="button"
            disabled={!approved}
            onClick={addBlock}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium disabled:opacity-40 dark:border-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.doctor.addBlock}</span>
          </button>
        </div>

        <div className="space-y-2">
          {schedules.map((s, idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-4 items-center">
              <select
                value={s.dayOfWeek}
                disabled={!approved}
                onChange={(e) =>
                  setSchedules(schedules.map((x, i) => (i === idx ? { ...x, dayOfWeek: Number(e.target.value) } : x)))
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>{(t.doctors.days as Record<number, string>)[d]}</option>
                ))}
              </select>
              <input
                type="time"
                required
                disabled={!approved}
                value={s.startTime.slice(0, 5)}
                onChange={(e) =>
                  setSchedules(schedules.map((x, i) => (i === idx ? { ...x, startTime: e.target.value } : x)))
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
              <input
                type="time"
                required
                disabled={!approved}
                value={s.endTime.slice(0, 5)}
                onChange={(e) =>
                  setSchedules(schedules.map((x, i) => (i === idx ? { ...x, endTime: e.target.value } : x)))
                }
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
              <button
                type="button"
                disabled={!approved}
                onClick={() => setSchedules(schedules.filter((_, i) => i !== idx))}
                className="inline-flex items-center justify-center rounded-lg border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-40 dark:border-rose-900 dark:text-rose-300"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>

        <button
          type="submit"
          disabled={!approved || saving}
          className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-40"
        >
          {saving ? t.common.saving : t.doctor.saveSchedule}
        </button>
      </form>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.doctor.timeOffTitle}</h2>
        <form onSubmit={addTimeOff} className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input type="datetime-local" required disabled={!approved} value={offStart} onChange={(e) => setOffStart(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          <input type="datetime-local" required disabled={!approved} value={offEnd} onChange={(e) => setOffEnd(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          <input type="text" disabled={!approved} value={offReason} onChange={(e) => setOffReason(e.target.value)} placeholder={t.common.reason} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <button type="submit" disabled={!approved} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40 dark:bg-teal-600">
            {t.doctor.addTimeOff}
          </button>
        </form>
        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {timeOffs.map((to) => (
            <div key={to.id} className="flex items-center justify-between py-3 text-sm">
              <div>
                <div className="font-medium tabular-nums">
                  {formatDateTime(to.startAt, lang)} — {formatDateTime(to.endAt, lang)}
                </div>
                {to.reason && <div className="text-xs text-slate-500">{to.reason}</div>}
              </div>
              <button type="button" disabled={!approved} onClick={() => deleteTimeOff(to.id)} className="p-1.5 text-rose-600 disabled:opacity-40">
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

export function DoctorProfilePage() {
  const { refreshUser } = useAuth();
  const { lang, t } = useI18n();
  const [profile, setProfile] = useState<MyDoctorProfileDto | null>(null);
  const [reviewsResp, setReviewsResp] = useState<DoctorReviewsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<MyDoctorProfileDto>('/api/v1/doctors/me')
      .then((p) => {
        setProfile(p);
        if (p.approvalStatus === 'APPROVED') {
          apiRequest<DoctorReviewsResponse>(`/api/v1/doctors/${p.id}/reviews?size=10`, { auth: false })
            .then(setReviewsResp)
            .catch(() => {});
        }
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const updated = await apiRequest<MyDoctorProfileDto>('/api/v1/doctors/me', {
        method: 'PUT',
        body: {
          fullName: profile.fullName,
          phone: profile.phone,
          preferredLanguage: profile.preferredLanguage,
          bio: profile.bio,
          yearsOfExperience: Number(profile.yearsOfExperience),
          consultationFee: Number(profile.consultationFee),
          clinicName: profile.clinicName,
          clinicAddress: profile.clinicAddress,
          timeZone: profile.timeZone,
          slotDurationMinutes: Number(profile.slotDurationMinutes),
        },
      });
      setProfile(updated);
      await refreshUser();
      setSavedMsg(t.common.save);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <SkeletonRows count={3} />;
  if (!profile) return <ErrorBanner error={error} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t.nav.doctorProfile}</h1>
      <ErrorBanner error={error} />
      {savedMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {savedMsg}
        </div>
      )}
      <DoctorApprovalBanner profile={profile} />

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.fullName}</label>
            <input type="text" required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.phone}</label>
            <input type="text" value={profile.phone ?? ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.consultationFee}</label>
            <input type="number" step="0.01" required value={profile.consultationFee} onChange={(e) => setProfile({ ...profile, consultationFee: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.doctor.slotDuration}</label>
            <input type="number" min={10} max={120} required value={profile.slotDurationMinutes} onChange={(e) => setProfile({ ...profile, slotDurationMinutes: Number(e.target.value) })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.clinicName}</label>
            <input type="text" value={profile.clinicName ?? ''} onChange={(e) => setProfile({ ...profile, clinicName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.timeZone}</label>
            <input type="text" required value={profile.timeZone} onChange={(e) => setProfile({ ...profile, timeZone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.clinicAddress}</label>
            <input type="text" value={profile.clinicAddress ?? ''} onChange={(e) => setProfile({ ...profile, clinicAddress: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.bio}</label>
            <textarea rows={3} value={profile.bio ?? ''} onChange={(e) => setProfile({ ...profile, bio: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
        </div>
        <button type="submit" disabled={saving} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          {saving ? t.common.saving : t.common.save}
        </button>
      </form>

      {reviewsResp && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold">{t.nav.reviews} ({reviewsResp.totalReviews})</h2>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-600 tabular-nums">
              <Star className="h-4 w-4 fill-current" />
              {reviewsResp.averageRating.toFixed(1)}
            </span>
          </div>
          {reviewsResp.reviews.content.length === 0 ? (
            <p className="text-sm text-slate-500">{t.doctors.noReviewsYet}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reviewsResp.reviews.content.map((rev) => (
                <div key={rev.id} className="py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold">{rev.patientDisplayName}</span>
                    <span className="tabular-nums text-amber-600">{rev.rating} / 5</span>
                  </div>
                  {rev.comment && <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>}
                  <div className="mt-1 text-xs text-slate-400 tabular-nums">{formatDateOnly(rev.createdAt, lang)}</div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
