import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, Clock, MapPin, Star } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { AuthenticatedAvatar, ErrorBanner, SkeletonRows } from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import {
  AppointmentDetailDto,
  AvailableSlotDto,
  DoctorReviewsResponse,
  DoctorSlotsResponse,
  PublicDoctorDetailDto,
} from '../types/api';
import { formatDateOnly, specialtyLabel } from '../utils/format';

export function DoctorPublicDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang, t, formatMessage } = useI18n();

  const [doctor, setDoctor] = useState<PublicDoctorDetailDto | null>(null);
  const [slotsResp, setSlotsResp] = useState<DoctorSlotsResponse | null>(null);
  const [reviewsResp, setReviewsResp] = useState<DoctorReviewsResponse | null>(null);
  const [fromDate, setFromDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedSlot, setSelectedSlot] = useState<AvailableSlotDto | null>(null);
  const [reason, setReason] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [symptomsStartedOn, setSymptomsStartedOn] = useState('');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successId, setSuccessId] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    Promise.all([
      apiRequest<PublicDoctorDetailDto>(`/api/v1/doctors/${id}`, { auth: false }),
      apiRequest<DoctorReviewsResponse>(`/api/v1/doctors/${id}/reviews?size=10`, { auth: false }),
    ])
      .then(([doc, rev]) => {
        setDoctor(doc);
        setReviewsResp(rev);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Doctor not found'))
      .finally(() => setLoading(false));
  }, [id]);

  const loadSlots = async (startDateStr: string) => {
    if (!id) return;
    const start = new Date(`${startDateStr}T00:00:00Z`);
    const end = new Date(start.getTime() + 6 * 86400000).toISOString().slice(0, 10);
    try {
      const resp = await apiRequest<DoctorSlotsResponse>(
        `/api/v1/doctors/${id}/slots?from=${startDateStr}&to=${end}`,
        { auth: false },
      );
      setSlotsResp(resp);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load slots');
    }
  };

  useEffect(() => {
    if (id) void loadSlots(fromDate);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, fromDate]);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!doctor || !selectedSlot) return;
    setBooking(true);
    setError(null);
    try {
      const created = await apiRequest<AppointmentDetailDto>('/api/v1/appointments', {
        method: 'POST',
        body: {
          doctorId: doctor.id,
          startAt: selectedSlot.startAt,
          reason,
          symptoms: symptoms || null,
          symptomsStartedOn: symptomsStartedOn || null,
          notes: notes || null,
        },
      });
      setSuccessId(created.id);
      setSelectedSlot(null);
      setReason('');
      setSymptoms('');
      setSymptomsStartedOn('');
      setNotes('');
      await loadSlots(fromDate);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Booking failed');
    } finally {
      setBooking(false);
    }
  };

  if (loading) return <SkeletonRows count={4} />;
  if (!doctor) return <ErrorBanner error={error} />;

  const slotsByDate = (slotsResp?.slots ?? []).reduce<Record<string, AvailableSlotDto[]>>((acc, s) => {
    (acc[s.localDate] ||= []).push(s);
    return acc;
  }, {});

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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            <AuthenticatedAvatar
              userId={doctor.id}
              hasPhoto={doctor.hasPhoto}
              publicDoctor
              name={doctor.fullName}
              sizeClass="h-16 w-16"
            />
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{doctor.fullName}</h1>
              <p className="text-sm font-semibold text-teal-700 dark:text-teal-400">
                {specialtyLabel(doctor.specialtyNameEn, doctor.specialtyNameAr, lang)}
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-3 text-sm text-slate-600 dark:text-slate-400 tabular-nums">
                <span className="inline-flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                  <Star className="h-4 w-4 fill-current" />
                  {doctor.averageRating.toFixed(1)}
                </span>
                <span>({formatMessage(t.doctors.reviewsCount, { count: doctor.totalReviews })})</span>
                <span>·</span>
                <span>{formatMessage(t.common.yearsExp, { years: doctor.yearsOfExperience })}</span>
                <span>·</span>
                <span>
                  {doctor.slotDurationMinutes} {t.common.minutes}
                </span>
              </div>
              {doctor.clinicName && (
                <div className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  <span>
                    {doctor.clinicName}
                    {doctor.clinicAddress ? ` — ${doctor.clinicAddress}` : ''}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-3 text-end dark:border-teal-900 dark:bg-teal-950/40">
            <div className="text-xs text-teal-800 dark:text-teal-300">{t.auth.consultationFee}</div>
            <div className="text-2xl font-bold text-teal-900 dark:text-teal-100 tabular-nums">
              {doctor.consultationFee} {t.common.egp}
            </div>
          </div>
        </div>

        {doctor.bio && (
          <p className="mt-5 max-w-3xl text-sm leading-relaxed text-slate-700 dark:text-slate-300">
            {doctor.bio}
          </p>
        )}

        {doctor.schedules.length > 0 && (
          <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
            <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
              <Clock className="h-4 w-4 text-teal-700 dark:text-teal-400" />
              <span>{t.doctors.weeklySchedule}</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              {doctor.schedules.map((s, idx) => (
                <span
                  key={idx}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {(t.doctors.days as Record<number, string>)[s.dayOfWeek]}: {s.startTime} – {s.endTime}
                </span>
              ))}
            </div>
          </div>
        )}
      </section>

      <ErrorBanner error={error} />

      {successId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="h-5 w-5" />
            <span>{t.doctors.bookingSuccess}</span>
          </div>
          <Link
            to={`/patient/appointments/${successId}`}
            className="font-semibold underline underline-offset-4"
          >
            {t.common.viewDetails}
          </Link>
        </div>
      )}

      {/* Available Slots & Booking */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900 dark:text-white">
              <Calendar className="h-5 w-5 text-teal-700 dark:text-teal-400" />
              <span>{t.doctors.availableSlots}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t.doctors.selectDayHint} ({doctor.timeZone})
            </p>
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => {
              setFromDate(e.target.value);
              setSelectedSlot(null);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
          />
        </div>

        {Object.keys(slotsByDate).length === 0 ? (
          <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">{t.doctors.noSlotsForRange}</p>
        ) : (
          <div className="mt-5 space-y-4">
            {Object.entries(slotsByDate).map(([dateStr, daySlots]) => (
              <div key={dateStr}>
                <h3 className="mb-2 text-sm font-semibold text-slate-800 dark:text-slate-200 tabular-nums">
                  {formatDateOnly(dateStr, lang)} ({dateStr})
                </h3>
                <div className="flex flex-wrap gap-2">
                  {daySlots.map((slot) => {
                    const isSelected = selectedSlot?.startAt === slot.startAt;
                    return (
                      <button
                        key={slot.startAt}
                        type="button"
                        onClick={() => setSelectedSlot(slot)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold tabular-nums transition-colors ${
                          isSelected
                            ? 'border-teal-700 bg-teal-700 text-white dark:border-teal-500 dark:bg-teal-600'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-teal-600 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:border-teal-500'
                        }`}
                      >
                        {slot.localStartTime} – {slot.localEndTime}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}

        {selectedSlot && (
          <div className="mt-6 border-t border-slate-200 pt-6 dark:border-slate-800">
            {!user ? (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 p-4 dark:bg-slate-800/60">
                <span className="text-sm text-slate-700 dark:text-slate-300">{t.doctors.signInToBook}</span>
                <Link
                  to="/login"
                  className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
                >
                  {t.nav.signIn}
                </Link>
              </div>
            ) : user.role !== 'PATIENT' ? (
              <p className="text-sm text-amber-700 dark:text-amber-300">{t.doctors.onlyPatientsCanBook}</p>
            ) : (
              <form onSubmit={handleBook} className="space-y-4">
                <div className="rounded-lg bg-teal-50 px-4 py-2.5 text-sm font-medium text-teal-900 tabular-nums dark:bg-teal-950/50 dark:text-teal-200">
                  {selectedSlot.localDate} · {selectedSlot.localStartTime} – {selectedSlot.localEndTime}
                </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t.doctors.bookingReason} *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={200}
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      {t.doctors.symptomsStartedOn}
                    </label>
                    <input
                      type="date"
                      value={symptomsStartedOn}
                      onChange={(e) => setSymptomsStartedOn(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.doctors.symptoms}
                  </label>
                  <textarea
                    rows={2}
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    {t.doctors.additionalNotes}
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
                  />
                </div>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={booking}
                    className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800 disabled:opacity-50"
                  >
                    {booking ? t.common.saving : t.doctors.confirmBooking}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(null)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 dark:border-slate-700 dark:text-slate-300"
                  >
                    {t.common.cancel}
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </section>

      {/* Patient Reviews */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-lg font-semibold text-slate-900 dark:text-white">
          {t.nav.reviews} ({reviewsResp?.totalReviews ?? 0})
        </h2>
        {!reviewsResp || reviewsResp.reviews.content.length === 0 ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.doctors.noReviewsYet}</p>
        ) : (
          <div className="space-y-4">
            {reviewsResp.reviews.content.map((rev) => (
              <div key={rev.id} className="border-b border-slate-100 pb-4 last:border-0 last:pb-0 dark:border-slate-800">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {rev.patientDisplayName}
                  </span>
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 dark:text-amber-400 tabular-nums">
                    <Star className="h-3.5 w-3.5 fill-current" />
                    {rev.rating} / 5
                  </span>
                </div>
                {rev.comment && (
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{rev.comment}</p>
                )}
                <div className="mt-1 text-xs text-slate-400 tabular-nums">
                  {formatDateOnly(rev.createdAt, lang)}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
