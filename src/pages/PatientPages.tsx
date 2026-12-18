import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Calendar,
  FileText,
  HeartPulse,
  Pill,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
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
  AllergySeverity,
  AppointmentSummaryDto,
  BloodType,
  ConditionStatus,
  Gender,
  MedicalConditionDto,
  MedicationRoute,
  PageResponse,
  PatientAllergyDto,
  PatientMedicationDto,
  PatientProfileDto,
  PrescriptionDto,
  VisitNoteDto,
} from '../types/api';
import { formatDateOnly, formatDateTime, specialtyLabel } from '../utils/format';

export function PatientDashboardPage() {
  const { user } = useAuth();
  const { lang, t } = useI18n();
  const [appointments, setAppointments] = useState<AppointmentSummaryDto[]>([]);
  const [meds, setMeds] = useState<PatientMedicationDto[]>([]);
  const [conditions, setConditions] = useState<MedicalConditionDto[]>([]);
  const [allergies, setAllergies] = useState<PatientAllergyDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<PageResponse<AppointmentSummaryDto>>('/api/v1/appointments?view=upcoming&size=5'),
      apiRequest<PatientMedicationDto[]>('/api/v1/patients/me/medications?active=true'),
      apiRequest<MedicalConditionDto[]>('/api/v1/patients/me/conditions'),
      apiRequest<PatientAllergyDto[]>('/api/v1/patients/me/allergies'),
    ])
      .then(([appts, m, c, a]) => {
        setAppointments(appts.content);
        setMeds(m);
        setConditions(c);
        setAllergies(a);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load dashboard'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">
            {t.patient.welcomeTitle}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">{user?.fullName}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to="/doctors"
            className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 dark:bg-teal-600"
          >
            <Calendar className="h-4 w-4" />
            <span>{t.patient.findNewDoctor}</span>
          </Link>
          <Link
            to="/patient/health"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <HeartPulse className="h-4 w-4" />
            <span>{t.patient.openHealthProfile}</span>
          </Link>
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.patient.upcomingVisits}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{appointments.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.patient.activeMeds}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{meds.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.patient.recordedConditions}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{conditions.length}</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t.patient.recordedAllergies}</div>
          <div className="mt-1 text-2xl font-bold tabular-nums">{allergies.length}</div>
        </div>
      </div>

      {allergies.some((a) => a.severity === 'SEVERE') && (
        <div className="flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-200">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <span className="font-semibold">{t.patient.recordedAllergies}: </span>
            {allergies.map((a) => `${a.substance} (${(t.statusLabels as Record<string, string>)[a.severity]})`).join(', ')}
          </div>
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-base font-semibold">{t.patient.upcomingVisits}</h2>
          <Link to="/patient/appointments" className="text-xs font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t.common.viewDetails}
          </Link>
        </div>
        {appointments.length === 0 ? (
          <EmptyState icon={Calendar} message={t.common.noResults} />
        ) : (
          <div className="space-y-3">
            {appointments.map((a) => (
              <Link
                key={a.id}
                to={`/patient/appointments/${a.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 p-4 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
              >
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{a.doctorName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {specialtyLabel(a.specialtyNameEn, a.specialtyNameAr, lang)} · {a.reason}
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">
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

export function PatientAppointmentsPage() {
  const { lang, t } = useI18n();
  const [view, setView] = useState<'upcoming' | 'past' | 'all'>('upcoming');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<AppointmentSummaryDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    apiRequest<PageResponse<AppointmentSummaryDto>>(`/api/v1/appointments?view=${view}&page=${page}&size=10`)
      .then(setData)
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load appointments'))
      .finally(() => setLoading(false));
  }, [view, page]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.nav.appointments}</h1>
        <div className="flex rounded-lg border border-slate-200 bg-white p-1 dark:border-slate-800 dark:bg-slate-900">
          {(['upcoming', 'past', 'all'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => {
                setView(tab);
                setPage(0);
              }}
              className={`rounded-md px-3 py-1.5 text-xs font-medium ${
                view === tab
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              {tab === 'upcoming' ? t.patient.upcomingTab : tab === 'past' ? t.patient.pastTab : t.patient.allTab}
            </button>
          ))}
        </div>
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
                to={`/patient/appointments/${a.id}`}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:hover:bg-slate-800/60"
              >
                <div className="space-y-1">
                  <div className="font-semibold text-slate-900 dark:text-white">{a.doctorName}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {specialtyLabel(a.specialtyNameEn, a.specialtyNameAr, lang)}
                    {a.clinicName ? ` · ${a.clinicName}` : ''}
                  </div>
                  <div className="text-xs text-slate-600 dark:text-slate-300">{a.reason}</div>
                </div>
                <div className="flex flex-col items-end gap-2">
                  <StatusBadge value={a.status} />
                  <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {formatDateTime(a.startAt, lang, a.doctorTimeZone)}
                  </span>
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

export function PatientHealthProfilePage() {
  const { refreshUser } = useAuth();
  const { lang, t } = useI18n();
  const [profile, setProfile] = useState<PatientProfileDto | null>(null);
  const [conditions, setConditions] = useState<MedicalConditionDto[]>([]);
  const [allergies, setAllergies] = useState<PatientAllergyDto[]>([]);
  const [medications, setMedications] = useState<PatientMedicationDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Condition form
  const [condName, setCondName] = useState('');
  const [condStatus, setCondStatus] = useState<ConditionStatus>('CHRONIC');
  const [condDate, setCondDate] = useState('');
  const [condNotes, setCondNotes] = useState('');

  // Allergy form
  const [allergySubstance, setAllergySubstance] = useState('');
  const [allergyReaction, setAllergyReaction] = useState('');
  const [allergySeverity, setAllergySeverity] = useState<AllergySeverity>('MODERATE');

  // Medication form
  const [medName, setMedName] = useState('');
  const [medDosage, setMedDosage] = useState('');
  const [medFreq, setMedFreq] = useState('');
  const [medRoute, setMedRoute] = useState<MedicationRoute>('ORAL');
  const [medNotes, setMedNotes] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [p, c, a, m] = await Promise.all([
        apiRequest<PatientProfileDto>('/api/v1/patients/me'),
        apiRequest<MedicalConditionDto[]>('/api/v1/patients/me/conditions'),
        apiRequest<PatientAllergyDto[]>('/api/v1/patients/me/allergies'),
        apiRequest<PatientMedicationDto[]>('/api/v1/patients/me/medications'),
      ]);
      setProfile(p);
      setConditions(c);
      setAllergies(a);
      setMedications(m);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load health profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSavingProfile(true);
    setError(null);
    try {
      const updated = await apiRequest<PatientProfileDto>('/api/v1/patients/me', {
        method: 'PUT',
        body: {
          fullName: profile.fullName,
          phone: profile.phone,
          preferredLanguage: profile.preferredLanguage,
          dateOfBirth: profile.dateOfBirth || null,
          gender: profile.gender || null,
          bloodType: profile.bloodType || null,
          heightCm: profile.heightCm ? Number(profile.heightCm) : null,
          weightKg: profile.weightKg ? Number(profile.weightKg) : null,
          address: profile.address || null,
          emergencyContactName: profile.emergencyContactName || null,
          emergencyContactPhone: profile.emergencyContactPhone || null,
        },
      });
      setProfile(updated);
      await refreshUser();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to save profile');
    } finally {
      setSavingProfile(false);
    }
  };

  const addCondition = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiRequest<MedicalConditionDto>('/api/v1/patients/me/conditions', {
        method: 'POST',
        body: {
          name: condName,
          status: condStatus,
          diagnosedOn: condDate || null,
          notes: condNotes || null,
        },
      });
      setConditions([created, ...conditions]);
      setCondName('');
      setCondDate('');
      setCondNotes('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add condition');
    }
  };

  const deleteCondition = async (id: string) => {
    setError(null);
    try {
      await apiRequest<void>(`/api/v1/patients/me/conditions/${id}`, { method: 'DELETE' });
      setConditions(conditions.filter((c) => c.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete condition');
    }
  };

  const addAllergy = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiRequest<PatientAllergyDto>('/api/v1/patients/me/allergies', {
        method: 'POST',
        body: {
          substance: allergySubstance,
          reaction: allergyReaction || null,
          severity: allergySeverity,
        },
      });
      setAllergies([created, ...allergies]);
      setAllergySubstance('');
      setAllergyReaction('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add allergy');
    }
  };

  const deleteAllergy = async (id: string) => {
    setError(null);
    try {
      await apiRequest<void>(`/api/v1/patients/me/allergies/${id}`, { method: 'DELETE' });
      setAllergies(allergies.filter((a) => a.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete allergy');
    }
  };

  const addMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const created = await apiRequest<PatientMedicationDto>('/api/v1/patients/me/medications', {
        method: 'POST',
        body: {
          name: medName,
          dosage: medDosage,
          frequency: medFreq,
          route: medRoute,
          notes: medNotes || null,
          active: true,
        },
      });
      setMedications([created, ...medications]);
      setMedName('');
      setMedDosage('');
      setMedFreq('');
      setMedNotes('');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to add medication');
    }
  };

  const toggleMedicationActive = async (m: PatientMedicationDto) => {
    setError(null);
    try {
      const updated = await apiRequest<PatientMedicationDto>(`/api/v1/patients/me/medications/${m.id}`, {
        method: 'PUT',
        body: {
          name: m.name,
          dosage: m.dosage,
          frequency: m.frequency,
          route: m.route,
          startDate: m.startDate,
          endDate: m.endDate,
          notes: m.notes,
          active: !m.active,
        },
      });
      setMedications(medications.map((item) => (item.id === m.id ? updated : item)));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to update medication');
    }
  };

  const deleteMedication = async (id: string) => {
    setError(null);
    try {
      await apiRequest<void>(`/api/v1/patients/me/medications/${id}`, { method: 'DELETE' });
      setMedications(medications.filter((m) => m.id !== id));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to delete medication');
    }
  };

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t.nav.healthProfile}</h1>
      <ErrorBanner error={error} />

      {/* Demographics */}
      {profile && (
        <form onSubmit={handleSaveProfile} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">{t.patient.demographicsTitle}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium">{t.auth.fullName}</label>
              <input type="text" required value={profile.fullName} onChange={(e) => setProfile({ ...profile, fullName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.auth.phone}</label>
              <input type="text" value={profile.phone ?? ''} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.auth.dateOfBirth}</label>
              <input type="date" value={profile.dateOfBirth ?? ''} onChange={(e) => setProfile({ ...profile, dateOfBirth: e.target.value || null })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.auth.gender}</label>
              <select value={profile.gender ?? ''} onChange={(e) => setProfile({ ...profile, gender: (e.target.value || null) as Gender | null })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">—</option>
                {(['MALE', 'FEMALE', 'OTHER', 'PREFER_NOT_TO_SAY'] as const).map((g) => (
                  <option key={g} value={g}>{(t.statusLabels as Record<string, string>)[g]}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.auth.bloodType}</label>
              <select value={profile.bloodType ?? ''} onChange={(e) => setProfile({ ...profile, bloodType: (e.target.value || null) as BloodType | null })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
                <option value="">—</option>
                {['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG', 'UNKNOWN'].map((bt) => (
                  <option key={bt} value={bt}>{bt.replace('_POS', '+').replace('_NEG', '-')}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium">{t.patient.heightCm}</label>
                <input type="number" step="0.1" value={profile.heightCm ?? ''} onChange={(e) => setProfile({ ...profile, heightCm: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">{t.patient.weightKg}</label>
                <input type="number" step="0.1" value={profile.weightKg ?? ''} onChange={(e) => setProfile({ ...profile, weightKg: e.target.value ? Number(e.target.value) : null })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.patient.address}</label>
              <input type="text" value={profile.address ?? ''} onChange={(e) => setProfile({ ...profile, address: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.patient.emergencyName}</label>
              <input type="text" value={profile.emergencyContactName ?? ''} onChange={(e) => setProfile({ ...profile, emergencyContactName: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.patient.emergencyPhone}</label>
              <input type="text" value={profile.emergencyContactPhone ?? ''} onChange={(e) => setProfile({ ...profile, emergencyContactPhone: e.target.value })} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
          </div>
          <button type="submit" disabled={savingProfile} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50">
            {savingProfile ? t.common.saving : t.common.save}
          </button>
        </form>
      )}

      {/* Chronic Conditions */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.patient.conditionsTitle}</h2>
        <form onSubmit={addCondition} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input type="text" required value={condName} onChange={(e) => setCondName(e.target.value)} placeholder={t.patient.conditionName} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
          <select value={condStatus} onChange={(e) => setCondStatus(e.target.value as ConditionStatus)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
            {(['ACTIVE', 'CHRONIC', 'MANAGED', 'RESOLVED'] as const).map((s) => (
              <option key={s} value={s}>{(t.statusLabels as Record<string, string>)[s]}</option>
            ))}
          </select>
          <input type="date" value={condDate} onChange={(e) => setCondDate(e.target.value)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800">
            <Plus className="h-4 w-4" />
            <span>{t.common.add}</span>
          </button>
        </form>
        {conditions.length === 0 ? (
          <p className="text-sm text-slate-500">{t.patient.noConditions}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {conditions.map((c) => (
              <div key={c.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{c.name}</span>
                    <StatusBadge value={c.status} />
                  </div>
                  {c.diagnosedOn && (
                    <div className="text-xs text-slate-500 tabular-nums">{formatDateOnly(c.diagnosedOn, lang)}</div>
                  )}
                </div>
                <button type="button" onClick={() => deleteCondition(c.id)} className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" aria-label={t.common.delete}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Allergies */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.patient.allergiesTitle}</h2>
        <form onSubmit={addAllergy} className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <input type="text" required value={allergySubstance} onChange={(e) => setAllergySubstance(e.target.value)} placeholder={t.patient.substance} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
          <input type="text" value={allergyReaction} onChange={(e) => setAllergyReaction(e.target.value)} placeholder={t.patient.reaction} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <select value={allergySeverity} onChange={(e) => setAllergySeverity(e.target.value as AllergySeverity)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
            {(['MILD', 'MODERATE', 'SEVERE'] as const).map((s) => (
              <option key={s} value={s}>{(t.statusLabels as Record<string, string>)[s]}</option>
            ))}
          </select>
          <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800">
            <Plus className="h-4 w-4" />
            <span>{t.common.add}</span>
          </button>
        </form>
        {allergies.length === 0 ? (
          <p className="text-sm text-slate-500">{t.patient.noAllergies}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {allergies.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{a.substance}</span>
                    <StatusBadge value={a.severity} />
                  </div>
                  {a.reaction && <div className="text-xs text-slate-500">{a.reaction}</div>}
                </div>
                <button type="button" onClick={() => deleteAllergy(a.id)} className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" aria-label={t.common.delete}>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Medications */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.patient.medicationsTitle}</h2>
        <form onSubmit={addMedication} className="grid grid-cols-1 gap-3 sm:grid-cols-6">
          <input type="text" required value={medName} onChange={(e) => setMedName(e.target.value)} placeholder={t.patient.medicationName} className="rounded-lg border border-slate-300 px-3 py-2 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
          <input type="text" required value={medDosage} onChange={(e) => setMedDosage(e.target.value)} placeholder={t.patient.dosage} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <input type="text" required value={medFreq} onChange={(e) => setMedFreq(e.target.value)} placeholder={t.patient.frequency} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          <select value={medRoute} onChange={(e) => setMedRoute(e.target.value as MedicationRoute)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
            {(['ORAL', 'TOPICAL', 'INHALED', 'INJECTION', 'SUBLINGUAL', 'RECTAL', 'OPHTHALMIC', 'OTHER'] as const).map((r) => (
              <option key={r} value={r}>{(t.statusLabels as Record<string, string>)[r]}</option>
            ))}
          </select>
          <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800">
            <Plus className="h-4 w-4" />
            <span>{t.common.add}</span>
          </button>
        </form>
        {medications.length === 0 ? (
          <p className="text-sm text-slate-500">{t.patient.noMedications}</p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {medications.map((m) => (
              <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{m.name}</span>
                    <span className="text-xs text-slate-500">{m.dosage} · {m.frequency}</span>
                    <StatusBadge value={m.active ? 'ACTIVE' : 'INACTIVE'} />
                  </div>
                  {m.notes && <div className="text-xs text-slate-500">{m.notes}</div>}
                </div>
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => toggleMedicationActive(m)} className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium dark:border-slate-700">
                    {m.active ? t.admin.deactivate : t.admin.activate}
                  </button>
                  <button type="button" onClick={() => deleteMedication(m.id)} className="rounded p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40" aria-label={t.common.delete}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

export function PatientClinicalRecordsPage() {
  const { lang, t } = useI18n();
  const [notes, setNotes] = useState<VisitNoteDto[]>([]);
  const [prescriptions, setPrescriptions] = useState<PrescriptionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<VisitNoteDto[]>('/api/v1/patients/me/visit-notes'),
      apiRequest<PrescriptionDto[]>('/api/v1/patients/me/prescriptions'),
    ])
      .then(([n, p]) => {
        setNotes(n);
        setPrescriptions(p);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load clinical records'))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <SkeletonRows count={4} />;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{t.nav.records}</h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-print inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <Printer className="h-4 w-4" />
          <span>{t.common.print}</span>
        </button>
      </div>

      <ErrorBanner error={error} />

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <FileText className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <span>{t.patient.visitNotesTitle}</span>
        </h2>
        {notes.length === 0 ? (
          <EmptyState icon={FileText} message={t.patient.noVisitNotes} />
        ) : (
          notes.map((n) => (
            <div key={n.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-2 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold text-slate-900 dark:text-white">{n.doctorName}</div>
                  <div className="text-xs text-teal-700 dark:text-teal-400">
                    {specialtyLabel(n.specialtyNameEn, n.specialtyNameAr, lang)}
                  </div>
                </div>
                <span className="text-xs text-slate-500 tabular-nums">
                  {formatDateTime(n.appointmentStartAt || n.createdAt, lang)}
                </span>
              </div>
              {n.diagnosis && (
                <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm dark:bg-slate-800">
                  <span className="font-semibold">{t.doctor.diagnosis}: </span>
                  {n.diagnosis}
                </div>
              )}
              <div className="grid grid-cols-1 gap-3 pt-1 text-sm sm:grid-cols-2">
                <div><span className="font-semibold">{t.doctor.chiefComplaint}:</span> {n.chiefComplaint}</div>
                <div><span className="font-semibold">{t.doctor.assessment}:</span> {n.assessment}</div>
                <div className="sm:col-span-2"><span className="font-semibold">{t.doctor.plan}:</span> {n.plan}</div>
              </div>
            </div>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Pill className="h-5 w-5 text-teal-700 dark:text-teal-400" />
          <span>{t.patient.prescriptionsTitle}</span>
        </h2>
        {prescriptions.length === 0 ? (
          <EmptyState icon={Pill} message={t.patient.noPrescriptions} />
        ) : (
          prescriptions.map((rx) => (
            <div key={rx.id} className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-semibold">{rx.doctorName}</div>
                  <div className="text-xs text-slate-500 tabular-nums">{formatDateTime(rx.issuedAt, lang)}</div>
                </div>
                <StatusBadge value={rx.status} />
              </div>
              {rx.notes && <p className="text-sm text-slate-600 dark:text-slate-300">{rx.notes}</p>}
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                {rx.items.map((item) => (
                  <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                    <div>
                      <span className="font-semibold">{item.medicationName}</span> — {item.dosage} ({item.frequency})
                      {item.instructions && <div className="text-xs text-slate-500">{item.instructions}</div>}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">
                      {(t.statusLabels as Record<string, string>)[item.route] ?? item.route}
                      {item.durationDays ? ` · ${item.durationDays}d` : ''}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </section>
    </div>
  );
}
