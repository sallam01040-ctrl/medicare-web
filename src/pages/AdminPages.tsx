import React, { useEffect, useState } from 'react';
import { Pencil, Trash2, UserPlus } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import {
  ErrorBanner,
  Pagination,
  SkeletonRows,
  StatusBadge,
} from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import {
  AdminDoctorDto,
  AppointmentStatus,
  AppointmentSummaryDto,
  ApprovalStatus,
  AuditLogDto,
  DashboardResponse,
  PageResponse,
  Role,
  SpecialtyDto,
  UserDto,
  UserStatus,
} from '../types/api';
import { formatDateTime, specialtyLabel } from '../utils/format';

export function AdminDashboardPage() {
  const { t } = useI18n();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<DashboardResponse>('/api/v1/admin/dashboard')
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonRows count={4} />;
  if (!data) return <ErrorBanner error={error} />;

  const kpis = [
    { label: t.admin.totalUsers, val: data.totalUsers },
    { label: t.admin.totalPatients, val: data.totalPatients },
    { label: t.admin.approvedDoctors, val: data.approvedDoctors },
    { label: t.admin.pendingApprovals, val: data.pendingDoctors },
    { label: t.admin.totalAppointments, val: data.totalAppointments },
    { label: t.admin.activeSpecialties, val: data.activeSpecialties },
  ];

  const maxDaily = Math.max(1, ...data.dailyAppointmentActivity.map((d) => d.count));

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t.admin.title}</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{k.label}</div>
            <div className="mt-1.5 text-2xl font-bold tabular-nums">{k.val}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Appointments by Status */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-semibold">{t.admin.appointmentsByStatus}</h2>
          <div className="space-y-3">
            {Object.entries(data.appointmentsByStatus).map(([status, count]) => {
              const pct = data.totalAppointments > 0 ? Math.round((count / data.totalAppointments) * 100) : 0;
              return (
                <div key={status}>
                  <div className="mb-1 flex items-center justify-between text-xs">
                    <StatusBadge value={status} />
                    <span className="font-semibold tabular-nums">
                      {count} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div className="h-full rounded-full bg-teal-600" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Monthly User Growth */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-semibold">{t.admin.monthlyGrowth}</h2>
          {data.monthlyUserGrowth.length === 0 ? (
            <p className="text-sm text-slate-500">{t.common.noResults}</p>
          ) : (
            <div className="space-y-2.5 text-xs">
              {data.monthlyUserGrowth.map((m) => (
                <div key={m.month} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800">
                  <span className="font-semibold tabular-nums">{m.month}</span>
                  <div className="flex gap-3 tabular-nums text-slate-600 dark:text-slate-300">
                    <span>{t.statusLabels.PATIENT}: {m.patients}</span>
                    <span>{t.statusLabels.DOCTOR}: {m.doctors}</span>
                    <span>{t.statusLabels.ADMIN}: {m.admins}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Daily Activity SVG Bar Chart */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-4 text-base font-semibold">{t.admin.dailyActivity}</h2>
          {data.dailyAppointmentActivity.length === 0 ? (
            <p className="text-sm text-slate-500">{t.common.noResults}</p>
          ) : (
            <div dir="ltr">
              <svg viewBox="0 0 420 180" className="h-44 w-full">
                {data.dailyAppointmentActivity.slice(-10).map((point, idx, arr) => {
                  const barWidth = Math.max(18, Math.floor(380 / arr.length) - 8);
                  const gap = Math.floor(380 / arr.length);
                  const x = 20 + idx * gap;
                  const h = Math.max(6, Math.round((point.count / maxDaily) * 120));
                  const y = 140 - h;
                  return (
                    <g key={point.date}>
                      <rect x={x} y={y} width={barWidth} height={h} rx={4} className="fill-teal-600 dark:fill-teal-500" />
                      <text x={x + barWidth / 2} y={y - 4} textAnchor="middle" className="fill-slate-600 dark:fill-slate-300 text-[10px]">
                        {point.count}
                      </text>
                      <text x={x + barWidth / 2} y={160} textAnchor="middle" className="fill-slate-400 text-[9px]">
                        {point.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AdminDoctorsPage() {
  const { lang, t } = useI18n();
  const [approvalStatus, setApprovalStatus] = useState<ApprovalStatus | ''>('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AdminDoctorDto> | null>(null);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(targetPage), size: '12' });
    if (approvalStatus) params.set('approvalStatus', approvalStatus);
    if (query.trim()) params.set('query', query.trim());
    try {
      const res = await apiRequest<PageResponse<AdminDoctorDto>>(`/api/v1/admin/doctors?${params.toString()}`);
      setData(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load doctors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [approvalStatus, page]);

  const approve = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/doctors/${id}/approve`, { method: 'POST' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to approve doctor');
    }
  };

  const reject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectId) return;
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/doctors/${rejectId}/reject`, {
        method: 'POST',
        body: { reason: rejectReason },
      });
      setRejectId(null);
      setRejectReason('');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to reject doctor');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.nav.doctorsAdmin}</h1>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (page !== 0) setPage(0);
            else void load(0);
          }}
          className="flex flex-wrap gap-2"
        >
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.common.search}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          />
          <select
            value={approvalStatus}
            onChange={(e) => {
              setApprovalStatus(e.target.value as ApprovalStatus | '');
              setPage(0);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
          >
            <option value="">{t.common.allStatuses}</option>
            <option value="PENDING">{t.statusLabels.PENDING}</option>
            <option value="APPROVED">{t.statusLabels.APPROVED}</option>
            <option value="REJECTED">{t.statusLabels.REJECTED}</option>
          </select>
          <button type="submit" className="rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white">
            {t.common.filter}
          </button>
        </form>
      </div>

      <ErrorBanner error={error} />

      {rejectId && (
        <form onSubmit={reject} className="flex flex-wrap gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900 dark:bg-rose-950/40">
          <input
            type="text"
            required
            minLength={3}
            value={rejectReason}
            onChange={(e) => setRejectReason(e.target.value)}
            placeholder={t.admin.rejectReason}
            className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button type="submit" className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white">{t.common.confirm}</button>
          <button type="button" onClick={() => setRejectId(null)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">{t.common.cancel}</button>
        </form>
      )}

      {loading ? (
        <SkeletonRows count={4} />
      ) : data && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-start">{t.auth.fullName}</th>
                  <th className="px-4 py-3 text-start">{t.auth.specialty}</th>
                  <th className="px-4 py-3 text-start">{t.auth.licenseNumber}</th>
                  <th className="px-4 py-3 text-start">{t.common.status}</th>
                  <th className="px-4 py-3 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.content.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{d.fullName}</div>
                      <div className="text-xs text-slate-500">{d.email}</div>
                    </td>
                    <td className="px-4 py-3">{specialtyLabel(d.specialtyNameEn, d.specialtyNameAr, lang)}</td>
                    <td className="px-4 py-3 tabular-nums">{d.licenseNumber}</td>
                    <td className="px-4 py-3"><StatusBadge value={d.approvalStatus} /></td>
                    <td className="px-4 py-3 text-end">
                      <div className="inline-flex gap-2">
                        {d.approvalStatus !== 'APPROVED' && (
                          <button type="button" onClick={() => approve(d.id)} className="rounded bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white">
                            {t.admin.approve}
                          </button>
                        )}
                        {d.approvalStatus !== 'REJECTED' && (
                          <button type="button" onClick={() => setRejectId(d.id)} className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:text-rose-300">
                            {t.admin.reject}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminUsersPage() {
  const { t } = useI18n();
  const [roleFilter, setRoleFilter] = useState<Role | ''>('');
  const [statusFilter, setStatusFilter] = useState<UserStatus | ''>('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<UserDto> | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [adminEmail, setAdminEmail] = useState('');
  const [adminPass, setAdminPass] = useState('');
  const [adminName, setAdminName] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(targetPage), size: '15' });
    if (query.trim()) params.set('query', query.trim());
    if (roleFilter) params.set('role', roleFilter);
    if (statusFilter) params.set('status', statusFilter);
    try {
      setData(await apiRequest<PageResponse<UserDto>>(`/api/v1/admin/users?${params.toString()}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roleFilter, statusFilter, page]);

  const toggleStatus = async (u: UserDto) => {
    setError(null);
    try {
      const action = u.status === 'ACTIVE' ? 'deactivate' : 'activate';
      await apiRequest(`/api/v1/admin/users/${u.id}/${action}`, { method: 'POST' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Action failed');
    }
  };

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/v1/admin/users/admins', {
        method: 'POST',
        body: { email: adminEmail, password: adminPass, fullName: adminName, preferredLanguage: 'en' },
      });
      setShowCreate(false);
      setAdminEmail('');
      setAdminPass('');
      setAdminName('');
      await load(0);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Create admin failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.nav.users}</h1>
        <button
          type="button"
          onClick={() => setShowCreate(!showCreate)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white"
        >
          <UserPlus className="h-4 w-4" />
          <span>{t.admin.createAdmin}</span>
        </button>
      </div>

      <ErrorBanner error={error} />

      {showCreate && (
        <form onSubmit={createAdmin} className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-slate-900">
          <input type="text" required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder={t.auth.fullName} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder={t.auth.email} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <input type="password" required minLength={8} value={adminPass} onChange={(e) => setAdminPass(e.target.value)} placeholder={t.auth.password} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">{t.common.create}</button>
        </form>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (page !== 0) setPage(0);
          else void load(0);
        }}
        className="flex flex-wrap gap-2"
      >
        <input type="text" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t.common.search} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
        <select value={roleFilter} onChange={(e) => { setRoleFilter(e.target.value as Role | ''); setPage(0); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          <option value="">{t.common.allRoles}</option>
          <option value="PATIENT">{t.statusLabels.PATIENT}</option>
          <option value="DOCTOR">{t.statusLabels.DOCTOR}</option>
          <option value="ADMIN">{t.statusLabels.ADMIN}</option>
        </select>
        <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value as UserStatus | ''); setPage(0); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          <option value="">{t.common.allStatuses}</option>
          <option value="ACTIVE">{t.statusLabels.ACTIVE}</option>
          <option value="INACTIVE">{t.statusLabels.INACTIVE}</option>
        </select>
        <button type="submit" className="rounded-lg bg-slate-900 px-3 py-2 text-sm font-medium text-white dark:bg-teal-600">{t.common.filter}</button>
      </form>

      {loading ? <SkeletonRows count={4} /> : data && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-start">{t.auth.fullName}</th>
                  <th className="px-4 py-3 text-start">{t.common.allRoles}</th>
                  <th className="px-4 py-3 text-start">{t.common.status}</th>
                  <th className="px-4 py-3 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.content.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">
                      <div className="font-semibold">{u.fullName}</div>
                      <div className="text-xs text-slate-500">{u.email}</div>
                    </td>
                    <td className="px-4 py-3">{(t.statusLabels as Record<string, string>)[u.role]}</td>
                    <td className="px-4 py-3"><StatusBadge value={u.status} /></td>
                    <td className="px-4 py-3 text-end">
                      <button
                        type="button"
                        onClick={() => toggleStatus(u)}
                        className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                      >
                        {u.status === 'ACTIVE' ? t.admin.deactivate : t.admin.activate}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminSpecialtiesPage() {
  const { t } = useI18n();
  const [list, setList] = useState<SpecialtyDto[]>([]);
  const [nameEn, setNameEn] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [descEn, setDescEn] = useState('');
  const [descAr, setDescAr] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNameEn, setEditNameEn] = useState('');
  const [editNameAr, setEditNameAr] = useState('');
  const [editDescEn, setEditDescEn] = useState('');
  const [editDescAr, setEditDescAr] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setList(await apiRequest<SpecialtyDto[]>('/api/v1/admin/specialties'));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load specialties');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiRequest('/api/v1/admin/specialties', {
        method: 'POST',
        body: { nameEn, nameAr, descriptionEn: descEn || null, descriptionAr: descAr || null, active: true },
      });
      setNameEn('');
      setNameAr('');
      setDescEn('');
      setDescAr('');
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Create failed');
    }
  };

  const startEdit = (s: SpecialtyDto) => {
    setEditingId(s.id);
    setEditNameEn(s.nameEn);
    setEditNameAr(s.nameAr);
    setEditDescEn(s.descriptionEn ?? '');
    setEditDescAr(s.descriptionAr ?? '');
  };

  const saveEdit = async (s: SpecialtyDto) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/specialties/${s.id}`, {
        method: 'PUT',
        body: {
          nameEn: editNameEn,
          nameAr: editNameAr,
          descriptionEn: editDescEn || null,
          descriptionAr: editDescAr || null,
          active: s.active,
        },
      });
      setEditingId(null);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Update failed');
    }
  };

  const toggleActive = async (s: SpecialtyDto) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/specialties/${s.id}`, {
        method: 'PUT',
        body: {
          nameEn: s.nameEn,
          nameAr: s.nameAr,
          descriptionEn: s.descriptionEn,
          descriptionAr: s.descriptionAr,
          active: !s.active,
        },
      });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Update failed');
    }
  };

  const remove = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/specialties/${id}`, { method: 'DELETE' });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Delete failed');
    }
  };

  return (
    <div className="space-y-5">
      <h1 className="text-2xl font-bold">{t.nav.specialties}</h1>
      <ErrorBanner error={error} />

      <form onSubmit={create} className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-5 sm:grid-cols-5 dark:border-slate-800 dark:bg-slate-900">
        <input type="text" required value={nameEn} onChange={(e) => setNameEn(e.target.value)} placeholder={t.admin.nameEn} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
        <input type="text" required value={nameAr} onChange={(e) => setNameAr(e.target.value)} placeholder={t.admin.nameAr} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
        <input type="text" value={descEn} onChange={(e) => setDescEn(e.target.value)} placeholder={t.admin.descEn} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
        <input type="text" value={descAr} onChange={(e) => setDescAr(e.target.value)} placeholder={t.admin.descAr} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
        <button type="submit" className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">{t.admin.newSpecialty}</button>
      </form>

      {loading ? <SkeletonRows count={3} /> : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
          {list.map((s) => (
            <div key={s.id} className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 font-semibold">
                    <span>{s.nameEn}</span>
                    <span className="text-slate-400">/</span>
                    <span>{s.nameAr}</span>
                    <StatusBadge value={s.active ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => (editingId === s.id ? setEditingId(null) : startEdit(s))}
                    className="inline-flex items-center gap-1 rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700"
                    aria-label={t.common.edit}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>{t.common.edit}</span>
                  </button>
                  <button type="button" onClick={() => toggleActive(s)} className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700">
                    {s.active ? t.admin.deactivate : t.admin.activate}
                  </button>
                  <button type="button" onClick={() => remove(s.id)} className="p-1.5 text-rose-600" aria-label={t.common.delete}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
              {editingId === s.id && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void saveEdit(s);
                  }}
                  className="grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-5 dark:border-slate-800"
                >
                  <input type="text" required value={editNameEn} onChange={(e) => setEditNameEn(e.target.value)} placeholder={t.admin.nameEn} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" required value={editNameAr} onChange={(e) => setEditNameAr(e.target.value)} placeholder={t.admin.nameAr} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" value={editDescEn} onChange={(e) => setEditDescEn(e.target.value)} placeholder={t.admin.descEn} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" value={editDescAr} onChange={(e) => setEditDescAr(e.target.value)} placeholder={t.admin.descAr} className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <div className="flex gap-2">
                    <button type="submit" className="flex-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white">{t.common.save}</button>
                    <button type="button" onClick={() => setEditingId(null)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs dark:border-slate-700">{t.common.cancel}</button>
                  </div>
                </form>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function AdminAppointmentsPage() {
  const { lang, t } = useI18n();
  const [statusFilter, setStatusFilter] = useState<AppointmentStatus | ''>('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AppointmentSummaryDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage = page) => {
    setLoading(true);
    setError(null);
    const params = new URLSearchParams({ page: String(targetPage), size: '15' });
    if (statusFilter) params.set('status', statusFilter);
    try {
      setData(await apiRequest<PageResponse<AppointmentSummaryDto>>(`/api/v1/admin/appointments?${params.toString()}`));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load appointments');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, page]);

  const cancelAppt = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/admin/appointments/${id}/cancel`, {
        method: 'POST',
        body: { reason: 'Cancelled by administrator' },
      });
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to cancel appointment');
    }
  };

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
      {loading ? <SkeletonRows count={4} /> : data && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-start text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-start">{t.statusLabels.PATIENT}</th>
                  <th className="px-4 py-3 text-start">{t.statusLabels.DOCTOR}</th>
                  <th className="px-4 py-3 text-start">{t.common.date}</th>
                  <th className="px-4 py-3 text-start">{t.common.status}</th>
                  <th className="px-4 py-3 text-end">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.content.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-3 font-medium">{a.patientName}</td>
                    <td className="px-4 py-3">
                      <div>{a.doctorName}</div>
                      <div className="text-xs text-slate-500">{specialtyLabel(a.specialtyNameEn, a.specialtyNameAr, lang)}</div>
                    </td>
                    <td className="px-4 py-3 text-xs tabular-nums">{formatDateTime(a.startAt, lang, a.doctorTimeZone)}</td>
                    <td className="px-4 py-3"><StatusBadge value={a.status} /></td>
                    <td className="px-4 py-3 text-end">
                      {(a.status === 'PENDING' || a.status === 'CONFIRMED') && (
                        <button type="button" onClick={() => cancelAppt(a.id)} className="rounded border border-rose-300 px-2.5 py-1 text-xs font-medium text-rose-700 dark:border-rose-800 dark:text-rose-300">
                          {t.common.cancel}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { lang, t } = useI18n();
  const [action, setAction] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AuditLogDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page), size: '25' });
    if (action) params.set('action', action);
    apiRequest<PageResponse<AuditLogDto>>(`/api/v1/admin/audit-logs?${params.toString()}`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load audit logs'))
      .finally(() => setLoading(false));
  }, [action, page]);

  const actions = [
    'USER_REGISTERED', 'LOGIN_FAILED', 'ACCOUNT_LOCKED', 'PASSWORD_CHANGED',
    'PASSWORD_RESET_REQUESTED', 'PASSWORD_RESET_COMPLETED', 'REFRESH_TOKEN_REUSE_DETECTED',
    'DOCTOR_APPROVED', 'DOCTOR_REJECTED', 'MEDICAL_RECORD_ACCESSED', 'PRESCRIPTION_CREATED',
    'APPOINTMENT_STATUS_CHANGED', 'USER_ACTIVATED', 'USER_DEACTIVATED',
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.nav.auditLogs}</h1>
        <select value={action} onChange={(e) => { setAction(e.target.value); setPage(0); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900">
          <option value="">{t.common.all}</option>
          {actions.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <ErrorBanner error={error} />
      {loading ? <SkeletonRows count={4} /> : data && (
        <>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
            <table className="w-full text-start text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-4 py-3 text-start">{t.admin.timestamp}</th>
                  <th className="px-4 py-3 text-start">{t.admin.auditAction}</th>
                  <th className="px-4 py-3 text-start">{t.admin.actor}</th>
                  <th className="px-4 py-3 text-start">{t.admin.entity}</th>
                  <th className="px-4 py-3 text-start">{t.admin.ipAddress}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.content.map((log) => (
                  <tr key={log.id}>
                    <td className="px-4 py-2.5 tabular-nums">{formatDateTime(log.createdAt, lang)}</td>
                    <td className="px-4 py-2.5 font-mono font-semibold">{log.action}</td>
                    <td className="px-4 py-2.5">{log.actorRole ?? 'SYSTEM'}</td>
                    <td className="px-4 py-2.5">{log.entityType ?? '—'}</td>
                    <td className="px-4 py-2.5 tabular-nums">{log.ipAddress ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
