import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Star, Trash2 } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ErrorBanner, SkeletonRows, StatusBadge } from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import {
  AppointmentDetailDto,
  AvailableSlotDto,
  DoctorSlotsResponse,
  MedicationRoute,
  PatientClinicalSummaryDto,
} from '../types/api';
import { formatDateOnly, formatDateTime, specialtyLabel } from '../utils/format';

interface RxDraftItem {
  medicationName: string;
  dosage: string;
  frequency: string;
  route: MedicationRoute;
  durationDays: string;
  instructions: string;
}

const EMPTY_RX_ITEM: RxDraftItem = {
  medicationName: '',
  dosage: '',
  frequency: '',
  route: 'ORAL',
  durationDays: '7',
  instructions: '',
};

export function AppointmentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang, t } = useI18n();

  const [detail, setDetail] = useState<AppointmentDetailDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Patient cancel/reschedule/review states
  const [cancelReason, setCancelReason] = useState('');
  const [showCancelForm, setShowCancelForm] = useState(false);
  const [showReschedule, setShowReschedule] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<AvailableSlotDto[]>([]);
  const [selectedNewSlot, setSelectedNewSlot] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  // Doctor reject, summary, visit note, prescription states
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [patientSummary, setPatientSummary] = useState<PatientClinicalSummaryDto | null>(null);
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [diagnosis, setDiagnosis] = useState('');
  const [examination, setExamination] = useState('');
  const [assessment, setAssessment] = useState('');
  const [plan, setPlan] = useState('');
  const [vitalsBp, setVitalsBp] = useState('');
  const [vitalsHr, setVitalsHr] = useState('');
  const [vitalsTemp, setVitalsTemp] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');

  const [rxNotes, setRxNotes] = useState('');
  const [rxItems, setRxItems] = useState<RxDraftItem[]>([{ ...EMPTY_RX_ITEM }]);

  const loadDetail = async () => {
    if (!id) return;
    setLoading(true);
    setError(null);
    try {
      const d = await apiRequest<AppointmentDetailDto>(`/api/v1/appointments/${id}`);
      setDetail(d);
      if (d.visitNote) {
        setChiefComplaint(d.visitNote.chiefComplaint);
        setDiagnosis(d.visitNote.diagnosis ?? '');
        setExamination(d.visitNote.examination ?? '');
        setAssessment(d.visitNote.assessment);
        setPlan(d.visitNote.plan);
        setVitalsBp(d.visitNote.vitalsBp ?? '');
        setVitalsHr(d.visitNote.vitalsHeartRate != null ? String(d.visitNote.vitalsHeartRate) : '');
        setVitalsTemp(d.visitNote.vitalsTemperatureC != null ? String(d.visitNote.vitalsTemperatureC) : '');
        setFollowUpDate(d.visitNote.followUpDate ?? '');
      } else {
        setChiefComplaint(d.reason);
      }
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load appointment');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDetail();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    if (!showReschedule || !detail) return;
    const end = new Date(new Date(`${rescheduleDate}T00:00:00Z`).getTime() + 6 * 86400000).toISOString().slice(0, 10);
    apiRequest<DoctorSlotsResponse>(
      `/api/v1/doctors/${detail.doctorId}/slots?from=${rescheduleDate}&to=${end}`,
      { auth: false },
    )
      .then((res) => setSlots(res.slots))
      .catch(() => {});
  }, [showReschedule, rescheduleDate, detail]);

  const runAction = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await loadDetail();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  const loadClinicalSummary = async () => {
    if (!detail) return;
    setError(null);
    try {
      const summary = await apiRequest<PatientClinicalSummaryDto>(
        `/api/v1/patients/${detail.patientId}/clinical-summary`,
      );
      setPatientSummary(summary);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load clinical summary');
    }
  };

  const handleSaveVisitNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await runAction(() =>
      apiRequest(`/api/v1/appointments/${detail.id}/visit-note`, {
        method: 'PUT',
        body: {
          chiefComplaint,
          diagnosis: diagnosis || null,
          examination: examination || null,
          assessment,
          plan,
          vitalsBp: vitalsBp || null,
          vitalsHeartRate: vitalsHr ? Number(vitalsHr) : null,
          vitalsTemperatureC: vitalsTemp ? Number(vitalsTemp) : null,
          followUpDate: followUpDate || null,
        },
      }),
    );
  };

  const handleIssuePrescription = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    await runAction(async () => {
      await apiRequest(`/api/v1/appointments/${detail.id}/prescriptions`, {
        method: 'POST',
        body: {
          notes: rxNotes || null,
          items: rxItems.map((it) => ({
            medicationName: it.medicationName,
            dosage: it.dosage,
            frequency: it.frequency,
            route: it.route,
            durationDays: it.durationDays ? Number(it.durationDays) : null,
            instructions: it.instructions || null,
          })),
        },
      });
      setRxNotes('');
      setRxItems([{ ...EMPTY_RX_ITEM }]);
    });
  };

  if (loading) return <SkeletonRows count={4} />;
  if (!detail) return <ErrorBanner error={error} />;

  const isPatient = user?.role === 'PATIENT';
  const isDoctor = user?.role === 'DOCTOR';
  const isActive = detail.status === 'PENDING' || detail.status === 'CONFIRMED';

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => navigate(-1)}
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
      >
        <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
        <span>{t.common.back}</span>
      </button>

      <ErrorBanner error={error} />

      {/* Header Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold">{detail.reason}</h1>
              <StatusBadge value={detail.status} />
            </div>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {isDoctor ? detail.patientName : detail.doctorName} ·{' '}
              {specialtyLabel(detail.specialtyNameEn, detail.specialtyNameAr, lang)}
            </p>
            <p className="mt-1 text-xs text-slate-500 tabular-nums">
              {formatDateTime(detail.startAt, lang, detail.doctorTimeZone)} ({detail.doctorTimeZone})
            </p>
          </div>
          <div className="text-sm font-semibold tabular-nums">
            {detail.consultationFee} {t.common.egp}
          </div>
        </div>

        {detail.symptoms && (
          <div className="text-sm text-slate-700 dark:text-slate-300">
            <span className="font-semibold">{t.doctors.symptoms}: </span>
            {detail.symptoms}
          </div>
        )}
        {detail.rejectionReason && (
          <div className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-800 dark:bg-rose-950/50 dark:text-rose-200">
            {detail.rejectionReason}
          </div>
        )}
        {detail.cancellationReason && (
          <div className="rounded-lg bg-slate-100 px-3 py-2 text-sm text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            {detail.cancellationReason}
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex flex-wrap gap-2 pt-2">
          {isDoctor && detail.status === 'PENDING' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => apiRequest(`/api/v1/appointments/${detail.id}/confirm`, { method: 'POST' }))}
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                {t.doctor.acceptRequest}
              </button>
              <button
                type="button"
                onClick={() => setShowRejectForm(!showRejectForm)}
                className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
              >
                {t.doctor.declineRequest}
              </button>
            </>
          )}

          {isDoctor && detail.status === 'CONFIRMED' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => apiRequest(`/api/v1/appointments/${detail.id}/complete`, { method: 'POST' }))}
                className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                {t.doctor.markComplete}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => runAction(() => apiRequest(`/api/v1/appointments/${detail.id}/no-show`, { method: 'POST' }))}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
              >
                {t.doctor.markNoShow}
              </button>
            </>
          )}

          {isPatient && isActive && (
            <button
              type="button"
              onClick={() => setShowReschedule(!showReschedule)}
              className="rounded-lg border border-teal-700 px-4 py-2 text-sm font-medium text-teal-800 hover:bg-teal-50 dark:border-teal-500 dark:text-teal-300 dark:hover:bg-teal-950/40"
            >
              {t.patient.reschedule}
            </button>
          )}

          {isActive && (
            <button
              type="button"
              onClick={() => setShowCancelForm(!showCancelForm)}
              className="rounded-lg border border-rose-300 px-4 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
            >
              {t.patient.cancelAppt}
            </button>
          )}

          {isDoctor && (
            <button
              type="button"
              onClick={loadClinicalSummary}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {t.doctor.loadClinicalSummary}
            </button>
          )}
        </div>

        {/* Reject Form */}
        {showRejectForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest(`/api/v1/appointments/${detail.id}/reject`, {
                  method: 'POST',
                  body: { reason: rejectReason },
                });
                setShowRejectForm(false);
              });
            }}
            className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <input
              type="text"
              required
              minLength={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={t.doctor.declineReasonLabel}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button type="submit" disabled={busy} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white">
              {t.common.confirm}
            </button>
          </form>
        )}

        {/* Cancel Form */}
        {showCancelForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runAction(async () => {
                await apiRequest(`/api/v1/appointments/${detail.id}/cancel`, {
                  method: 'POST',
                  body: { reason: cancelReason || null },
                });
                setShowCancelForm(false);
              });
            }}
            className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-800"
          >
            <input
              type="text"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder={t.patient.cancelReasonPlaceholder}
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <button type="submit" disabled={busy} className="rounded-lg bg-rose-700 px-4 py-2 text-sm font-medium text-white">
              {t.patient.cancelAppt}
            </button>
          </form>
        )}

        {/* Reschedule Panel */}
        {showReschedule && (
          <div className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{t.patient.rescheduleTitle}</h3>
              <input
                type="date"
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="rounded-lg border border-slate-300 px-2.5 py-1 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {slots.map((s) => (
                <button
                  key={s.startAt}
                  type="button"
                  onClick={() => setSelectedNewSlot(s.startAt)}
                  className={`rounded-lg border px-3 py-1.5 text-xs tabular-nums ${
                    selectedNewSlot === s.startAt
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {s.localDate} · {s.localStartTime}
                </button>
              ))}
            </div>
            {selectedNewSlot && (
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  runAction(async () => {
                    await apiRequest(`/api/v1/appointments/${detail.id}/reschedule`, {
                      method: 'POST',
                      body: { newStartAt: selectedNewSlot },
                    });
                    setShowReschedule(false);
                  })
                }
                className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white"
              >
                {t.common.confirm}
              </button>
            )}
          </div>
        )}
      </section>

      {/* Patient Clinical Summary Drawer (Doctor only on demand) */}
      {patientSummary && (
        <section className="rounded-2xl border border-teal-200 bg-teal-50/40 p-6 space-y-4 dark:border-teal-900 dark:bg-teal-950/20">
          <h2 className="text-base font-semibold">{t.doctor.patientClinicalSummary}</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-sm">
            <div>
              <h3 className="font-semibold mb-1">{t.patient.recordedAllergies}</h3>
              {patientSummary.allergies.length === 0 ? (
                <p className="text-slate-500">{t.patient.noAllergies}</p>
              ) : (
                <ul className="space-y-1">
                  {patientSummary.allergies.map((a) => (
                    <li key={a.id}>{a.substance} ({a.severity}) {a.reaction ? `— ${a.reaction}` : ''}</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="font-semibold mb-1">{t.patient.recordedConditions}</h3>
              {patientSummary.conditions.length === 0 ? (
                <p className="text-slate-500">{t.patient.noConditions}</p>
              ) : (
                <ul className="space-y-1">
                  {patientSummary.conditions.map((c) => (
                    <li key={c.id}>{c.name} ({c.status})</li>
                  ))}
                </ul>
              )}
            </div>
            <div>
              <h3 className="font-semibold mb-1">{t.patient.medicationsTitle}</h3>
              {patientSummary.medications.length === 0 ? (
                <p className="text-slate-500">{t.patient.noMedications}</p>
              ) : (
                <ul className="space-y-1">
                  {patientSummary.medications.map((m) => (
                    <li key={m.id}>{m.name} {m.dosage} · {m.frequency}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Patient Review Submission (for COMPLETED without review) */}
      {isPatient && detail.status === 'COMPLETED' && !detail.review && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void runAction(() =>
              apiRequest(`/api/v1/appointments/${detail.id}/review`, {
                method: 'POST',
                body: { rating, comment: reviewComment || null },
              }),
            );
          }}
          className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900"
        >
          <h2 className="text-base font-semibold">{t.patient.leaveReview}</h2>
          <div className="flex items-center gap-2">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                className={`p-1 ${star <= rating ? 'text-amber-500' : 'text-slate-300 dark:text-slate-600'}`}
              >
                <Star className="h-6 w-6 fill-current" />
              </button>
            ))}
          </div>
          <textarea
            rows={2}
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder={t.patient.reviewComment}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
          <button type="submit" disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white">
            {t.patient.submitReview}
          </button>
        </form>
      )}

      {/* Existing Review Display */}
      {detail.review && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">{t.patient.rating}</h2>
            <span className="inline-flex items-center gap-1 text-sm font-bold text-amber-600 tabular-nums">
              <Star className="h-4 w-4 fill-current" />
              {detail.review.rating} / 5
            </span>
          </div>
          {detail.review.comment && <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{detail.review.comment}</p>}
        </section>
      )}

      {/* Doctor Visit Note Editor OR Read-Only Display */}
      {isDoctor && (detail.status === 'CONFIRMED' || detail.status === 'COMPLETED') ? (
        <form onSubmit={handleSaveVisitNote} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">{t.doctor.clinicalEncounter}</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-medium">{t.doctor.chiefComplaint} *</label>
              <input type="text" required value={chiefComplaint} onChange={(e) => setChiefComplaint(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.doctor.diagnosis}</label>
              <input type="text" value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.doctor.vitalsBp}</label>
              <input type="text" value={vitalsBp} onChange={(e) => setVitalsBp(e.target.value)} placeholder="120/80" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-xs font-medium">{t.doctor.vitalsHr}</label>
                <input type="number" value={vitalsHr} onChange={(e) => setVitalsHr(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">{t.doctor.vitalsTemp}</label>
                <input type="number" step="0.1" value={vitalsTemp} onChange={(e) => setVitalsTemp(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">{t.doctor.followUpDate}</label>
                <input type="date" value={followUpDate} onChange={(e) => setFollowUpDate(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
              </div>
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium">{t.doctor.examination}</label>
              <textarea rows={2} value={examination} onChange={(e) => setExamination(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.doctor.assessment} *</label>
              <textarea rows={2} required value={assessment} onChange={(e) => setAssessment(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">{t.doctor.plan} *</label>
              <textarea rows={2} required value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            </div>
          </div>
          <button type="submit" disabled={busy} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
            {t.doctor.saveVisitNote}
          </button>
        </form>
      ) : detail.visitNote ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-2 text-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">{t.doctor.clinicalEncounter}</h2>
          {detail.visitNote.diagnosis && <div><span className="font-semibold">{t.doctor.diagnosis}:</span> {detail.visitNote.diagnosis}</div>}
          <div><span className="font-semibold">{t.doctor.chiefComplaint}:</span> {detail.visitNote.chiefComplaint}</div>
          {detail.visitNote.examination && <div><span className="font-semibold">{t.doctor.examination}:</span> {detail.visitNote.examination}</div>}
          <div><span className="font-semibold">{t.doctor.assessment}:</span> {detail.visitNote.assessment}</div>
          <div><span className="font-semibold">{t.doctor.plan}:</span> {detail.visitNote.plan}</div>
        </section>
      ) : null}

      {/* Prescriptions List + Doctor Prescription Builder */}
      {(detail.prescriptions.length > 0 || (isDoctor && (detail.status === 'CONFIRMED' || detail.status === 'COMPLETED'))) && (
        <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-5 dark:border-slate-800 dark:bg-slate-900">
          <h2 className="text-base font-semibold">{t.patient.prescriptionsTitle}</h2>
          {detail.prescriptions.map((rx) => (
            <div key={rx.id} className="rounded-xl border border-slate-200 p-4 space-y-2 dark:border-slate-800">
              <div className="flex items-center justify-between">
                <span className="text-xs text-slate-500 tabular-nums">{formatDateTime(rx.issuedAt, lang)}</span>
                <div className="flex items-center gap-2">
                  <StatusBadge value={rx.status} />
                  {isDoctor && rx.status === 'ACTIVE' && (
                    <button
                      type="button"
                      onClick={() => runAction(() => apiRequest(`/api/v1/prescriptions/${rx.id}/cancel`, { method: 'POST' }))}
                      className="text-xs font-medium text-rose-700 hover:underline dark:text-rose-400"
                    >
                      {t.doctor.cancelPrescription}
                    </button>
                  )}
                </div>
              </div>
              {rx.notes && <p className="text-sm text-slate-600 dark:text-slate-300">{rx.notes}</p>}
              <ul className="space-y-1 text-sm">
                {rx.items.map((it) => (
                  <li key={it.id}>
                    <span className="font-semibold">{it.medicationName}</span> — {it.dosage}, {it.frequency}
                    {it.durationDays ? ` (${it.durationDays}d)` : ''}
                    {it.instructions ? ` · ${it.instructions}` : ''}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {isDoctor && (detail.status === 'CONFIRMED' || detail.status === 'COMPLETED') && (
            <form onSubmit={handleIssuePrescription} className="space-y-3 border-t border-slate-200 pt-4 dark:border-slate-800">
              <h3 className="text-sm font-semibold">{t.doctor.issuePrescription}</h3>
              <input
                type="text"
                value={rxNotes}
                onChange={(e) => setRxNotes(e.target.value)}
                placeholder={t.doctor.prescriptionNotes}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              />
              {rxItems.map((it, idx) => (
                <div key={idx} className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-6 dark:border-slate-800">
                  <input type="text" required placeholder={t.patient.medicationName} value={it.medicationName} onChange={(e) => setRxItems(rxItems.map((x, i) => (i === idx ? { ...x, medicationName: e.target.value } : x)))} className="rounded border border-slate-300 px-2.5 py-1.5 text-sm sm:col-span-2 dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" required placeholder={t.patient.dosage} value={it.dosage} onChange={(e) => setRxItems(rxItems.map((x, i) => (i === idx ? { ...x, dosage: e.target.value } : x)))} className="rounded border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="text" required placeholder={t.patient.frequency} value={it.frequency} onChange={(e) => setRxItems(rxItems.map((x, i) => (i === idx ? { ...x, frequency: e.target.value } : x)))} className="rounded border border-slate-300 px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950" />
                  <input type="number" min={1} placeholder={t.doctor.durationDays} value={it.durationDays} onChange={(e) => setRxItems(rxItems.map((x, i) => (i === idx ? { ...x, durationDays: e.target.value } : x)))} className="rounded border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
                  <div className="flex items-center gap-1">
                    <select value={it.route} onChange={(e) => setRxItems(rxItems.map((x, i) => (i === idx ? { ...x, route: e.target.value as MedicationRoute } : x)))} className="w-full rounded border border-slate-300 px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-950">
                      {(['ORAL', 'TOPICAL', 'INHALED', 'INJECTION', 'SUBLINGUAL', 'RECTAL', 'OPHTHALMIC', 'OTHER'] as const).map((r) => (
                        <option key={r} value={r}>{(t.statusLabels as Record<string, string>)[r]}</option>
                      ))}
                    </select>
                    {rxItems.length > 1 && (
                      <button type="button" onClick={() => setRxItems(rxItems.filter((_, i) => i !== idx))} className="p-1 text-rose-600">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex gap-2">
                <button type="button" onClick={() => setRxItems([...rxItems, { ...EMPTY_RX_ITEM }])} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium dark:border-slate-700">
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.doctor.addMedicationRow}</span>
                </button>
                <button type="submit" disabled={busy} className="rounded-lg bg-teal-700 px-4 py-1.5 text-sm font-medium text-white hover:bg-teal-800">
                  {t.doctor.issuePrescription}
                </button>
              </div>
            </form>
          )}
        </section>
      )}

      {/* Timeline */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-3 text-sm font-semibold">{t.common.status}</h2>
        <div className="space-y-2">
          {detail.history.map((h) => (
            <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <StatusBadge value={h.toStatus} />
                {h.reason && <span>— {h.reason}</span>}
                {h.newStartAt && <span className="tabular-nums">({formatDateOnly(h.newStartAt, lang)})</span>}
              </div>
              <span className="tabular-nums">{formatDateTime(h.changedAt, lang)}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
