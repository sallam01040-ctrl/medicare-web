import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin, Search, Star, Stethoscope } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import {
  AuthenticatedAvatar,
  EmptyState,
  ErrorBanner,
  Pagination,
  SkeletonRows,
} from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import { DoctorSummaryDto, PageResponse, SpecialtyDto } from '../types/api';
import { specialtyLabel } from '../utils/format';

export function DoctorsPublicPage() {
  const { lang, t, formatMessage } = useI18n();
  const [specialties, setSpecialties] = useState<SpecialtyDto[]>([]);
  const [query, setQuery] = useState('');
  const [specialtyId, setSpecialtyId] = useState('');
  const [availableDate, setAvailableDate] = useState('');
  const [maxFee, setMaxFee] = useState('');
  const [minRating, setMinRating] = useState('');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<DoctorSummaryDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<SpecialtyDto[]>('/api/v1/specialties', { auth: false })
      .then(setSpecialties)
      .catch(() => {});
  }, []);

  const loadDoctors = async (
    targetPage: number,
    overrides?: {
      query?: string;
      specialtyId?: string;
      availableDate?: string;
      maxFee?: string;
      minRating?: string;
    },
  ) => {
    const q = overrides?.query !== undefined ? overrides.query : query;
    const sp = overrides?.specialtyId !== undefined ? overrides.specialtyId : specialtyId;
    const avail = overrides?.availableDate !== undefined ? overrides.availableDate : availableDate;
    const fee = overrides?.maxFee !== undefined ? overrides.maxFee : maxFee;
    const rating = overrides?.minRating !== undefined ? overrides.minRating : minRating;
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (q.trim()) params.set('query', q.trim());
      if (sp) params.set('specialtyId', sp);
      if (avail) params.set('availableDate', avail);
      if (fee) params.set('maxFee', fee);
      if (rating) params.set('minRating', rating);
      params.set('page', String(targetPage));
      params.set('size', '9');
      const res = await apiRequest<PageResponse<DoctorSummaryDto>>(
        `/api/v1/doctors?${params.toString()}`,
        { auth: false },
      );
      setData(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load doctors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDoctors(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, specialtyId, availableDate, minRating]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (page !== 0) setPage(0);
    else void loadDoctors(0);
  };

  const handleReset = () => {
    setQuery('');
    setSpecialtyId('');
    setAvailableDate('');
    setMaxFee('');
    setMinRating('');
    setPage(0);
    void loadDoctors(0, {
      query: '',
      specialtyId: '',
      availableDate: '',
      maxFee: '',
      minRating: '',
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {t.doctors.heroTitle}
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
          {t.doctors.heroSubtitle}
        </p>

        <form onSubmit={handleSubmit} className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute top-2.5 start-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t.doctors.searchPlaceholder}
              className="w-full rounded-lg border border-slate-300 bg-white py-2 ps-9 pe-3 text-sm focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 dark:border-slate-700 dark:bg-slate-950"
            />
          </div>

          <select
            value={specialtyId}
            onChange={(e) => {
              setSpecialtyId(e.target.value);
              setPage(0);
            }}
            aria-label={t.auth.specialty}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          >
            <option value="">{t.doctors.allSpecialties}</option>
            {specialties.map((s) => (
              <option key={s.id} value={s.id}>
                {specialtyLabel(s.nameEn, s.nameAr, lang)}
              </option>
            ))}
          </select>

          <input
            type="date"
            value={availableDate}
            onChange={(e) => {
              setAvailableDate(e.target.value);
              setPage(0);
            }}
            aria-label={t.doctors.availableDate}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />

          <input
            type="number"
            min={0}
            value={maxFee}
            onChange={(e) => setMaxFee(e.target.value)}
            placeholder={t.doctors.maxFee}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
          />

          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 rounded-lg bg-teal-700 px-3 py-2 text-sm font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
            >
              {t.common.search}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {t.common.reset}
            </button>
          </div>
        </form>
      </section>

      <ErrorBanner error={error} />

      {loading ? (
        <SkeletonRows count={4} />
      ) : !data || data.content.length === 0 ? (
        <EmptyState icon={Stethoscope} message={t.common.noResults} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {data.content.map((doc) => (
              <div
                key={doc.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition-shadow hover:shadow-md dark:border-slate-800 dark:bg-slate-900"
              >
                <div>
                  <div className="flex items-start gap-3">
                    <AuthenticatedAvatar
                      userId={doc.id}
                      hasPhoto={doc.hasPhoto}
                      publicDoctor
                      name={doc.fullName}
                      sizeClass="h-12 w-12"
                    />
                    <div className="min-w-0 flex-1">
                      <h2 className="truncate text-base font-semibold text-slate-900 dark:text-white">
                        {doc.fullName}
                      </h2>
                      <p className="text-sm font-medium text-teal-700 dark:text-teal-400">
                        {specialtyLabel(doc.specialtyNameEn, doc.specialtyNameAr, lang)}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        <span className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 font-semibold">
                          <Star className="h-3.5 w-3.5 fill-current" />
                          {doc.averageRating.toFixed(1)}
                        </span>
                        <span>({formatMessage(t.doctors.reviewsCount, { count: doc.totalReviews })})</span>
                        <span>·</span>
                        <span>{formatMessage(t.common.yearsExp, { years: doc.yearsOfExperience })}</span>
                      </div>
                    </div>
                  </div>

                  {doc.clinicName && (
                    <div className="mt-4 flex items-start gap-2 text-xs text-slate-600 dark:text-slate-400">
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                      <span>
                        {doc.clinicName}
                        {doc.clinicAddress ? ` — ${doc.clinicAddress}` : ''}
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div>
                    <div className="text-base font-bold text-slate-900 dark:text-white tabular-nums">
                      {doc.consultationFee} {t.common.egp}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {doc.slotDurationMinutes} {t.common.minutes}
                    </div>
                  </div>
                  <Link
                    to={`/doctors/${doc.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500"
                  >
                    <Calendar className="h-4 w-4" />
                    <span>{t.doctors.bookVisit}</span>
                  </Link>
                </div>
              </div>
            ))}
          </div>
          <Pagination page={data.page} totalPages={data.totalPages} onChange={setPage} />
        </>
      )}
    </div>
  );
}
