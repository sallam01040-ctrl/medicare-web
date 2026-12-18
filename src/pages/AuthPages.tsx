import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { ErrorBanner } from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import { AuthResponse, BloodType, Gender, SpecialtyDto } from '../types/api';
import { specialtyLabel } from '../utils/format';

function homeRouteForRole(role: string): string {
  if (role === 'ADMIN') return '/admin/dashboard';
  if (role === 'DOCTOR') return '/doctor/dashboard';
  return '/patient/dashboard';
}

export function LoginPage() {
  const { setAuthSession } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiRequest<AuthResponse>('/api/v1/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
      });
      setAuthSession(resp);
      navigate(homeRouteForRole(resp.user.role));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t.auth.signInTitle}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.auth.signInSubtitle}</p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <ErrorBanner error={error} />
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t.auth.email}
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              {t.auth.password}
            </label>
            <Link to="/forgot-password" className="text-xs font-medium text-teal-700 hover:underline dark:text-teal-400">
              {t.auth.forgotPasswordLink}
            </Link>
          </div>
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50 dark:bg-teal-600"
        >
          {submitting ? t.common.loading : t.nav.signIn}
        </button>
      </form>

      <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
        <div>
          {t.auth.noAccount}{' '}
          <Link to="/register/patient" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t.auth.createPatientAccount}
          </Link>
        </div>
        <div>
          {t.auth.areYouDoctor}{' '}
          <Link to="/register/doctor" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
            {t.auth.applyDoctorAccount}
          </Link>
        </div>
      </div>
    </div>
  );
}

export function RegisterPatientPage() {
  const { setAuthSession } = useAuth();
  const { lang, t } = useI18n();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState<Gender | ''>('');
  const [bloodType, setBloodType] = useState<BloodType | ''>('');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ar'>(lang);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiRequest<AuthResponse>('/api/v1/auth/register/patient', {
        method: 'POST',
        body: {
          fullName,
          email,
          password,
          phone: phone || null,
          preferredLanguage,
          dateOfBirth: dateOfBirth || null,
          gender: gender || null,
          bloodType: bloodType || null,
        },
        auth: false,
      });
      setAuthSession(resp);
      navigate('/patient/dashboard');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t.auth.patientRegisterTitle}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.auth.patientRegisterSubtitle}</p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <ErrorBanner error={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.fullName} *</label>
            <input
              type="text"
              required
              minLength={2}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.email} *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.phone}</label>
            <input
              type="text"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.password} *</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            />
            <p className="mt-1 text-xs text-slate-500">{t.auth.passwordHint}</p>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.dateOfBirth}</label>
            <input
              type="date"
              value={dateOfBirth}
              onChange={(e) => setDateOfBirth(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.gender}</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender | '')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">—</option>
              <option value="MALE">{t.statusLabels.MALE}</option>
              <option value="FEMALE">{t.statusLabels.FEMALE}</option>
              <option value="OTHER">{t.statusLabels.OTHER}</option>
              <option value="PREFER_NOT_TO_SAY">{t.statusLabels.PREFER_NOT_TO_SAY}</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.bloodType}</label>
            <select
              value={bloodType}
              onChange={(e) => setBloodType(e.target.value as BloodType | '')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="">—</option>
              {['A_POS', 'A_NEG', 'B_POS', 'B_NEG', 'AB_POS', 'AB_NEG', 'O_POS', 'O_NEG', 'UNKNOWN'].map((bt) => (
                <option key={bt} value={bt}>
                  {bt.replace('_POS', '+').replace('_NEG', '-')}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.preferredLanguage}</label>
            <select
              value={preferredLanguage}
              onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ar')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="en">{t.lang.en}</option>
              <option value="ar">{t.lang.ar}</option>
            </select>
          </div>
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
        >
          {submitting ? t.common.saving : t.nav.registerPatient}
        </button>
      </form>
    </div>
  );
}

export function RegisterDoctorPage() {
  const { setAuthSession } = useAuth();
  const { lang, t } = useI18n();
  const navigate = useNavigate();
  const [specialties, setSpecialties] = useState<SpecialtyDto[]>([]);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phone, setPhone] = useState('');
  const [specialtyId, setSpecialtyId] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState(3);
  const [consultationFee, setConsultationFee] = useState('500');
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [bio, setBio] = useState('');
  const [timeZone, setTimeZone] = useState('Africa/Cairo');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ar'>(lang);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<SpecialtyDto[]>('/api/v1/specialties', { auth: false })
      .then((list) => {
        setSpecialties(list);
        if (list.length > 0) setSpecialtyId(list[0].id);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : 'Failed to load specialties'));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiRequest<AuthResponse>('/api/v1/auth/register/doctor', {
        method: 'POST',
        body: {
          fullName,
          email,
          password,
          phone: phone || null,
          preferredLanguage,
          specialtyId,
          licenseNumber,
          bio: bio || null,
          yearsOfExperience: Number(yearsOfExperience),
          consultationFee: Number(consultationFee),
          clinicName: clinicName || null,
          clinicAddress: clinicAddress || null,
          timeZone,
        },
        auth: false,
      });
      setAuthSession(resp);
      navigate('/doctor/dashboard');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Registration failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold text-slate-900 dark:text-white">{t.auth.doctorRegisterTitle}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.auth.doctorRegisterSubtitle}</p>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <ErrorBanner error={error} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.fullName} *</label>
            <input type="text" required minLength={2} value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.email} *</label>
            <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.password} *</label>
            <input type="password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.phone}</label>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.specialty} *</label>
            <select required value={specialtyId} onChange={(e) => setSpecialtyId(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              {specialties.map((s) => (
                <option key={s.id} value={s.id}>{specialtyLabel(s.nameEn, s.nameAr, lang)}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.licenseNumber} *</label>
            <input type="text" required minLength={3} value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.yearsOfExperience} *</label>
            <input type="number" min={0} max={80} required value={yearsOfExperience} onChange={(e) => setYearsOfExperience(Number(e.target.value))} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.consultationFee} *</label>
            <input type="number" min={0} step="0.01" required value={consultationFee} onChange={(e) => setConsultationFee(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.clinicName}</label>
            <input type="text" value={clinicName} onChange={(e) => setClinicName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.timeZone}</label>
            <input type="text" value={timeZone} onChange={(e) => setTimeZone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.clinicAddress}</label>
            <input type="text" value={clinicAddress} onChange={(e) => setClinicAddress(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium">{t.auth.bio}</label>
            <textarea rows={2} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.preferredLanguage}</label>
            <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ar')} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="en">{t.lang.en}</option>
              <option value="ar">{t.lang.ar}</option>
            </select>
          </div>
        </div>
        <button type="submit" disabled={submitting} className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
          {submitting ? t.common.saving : t.nav.registerDoctor}
        </button>
      </form>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const resp = await apiRequest<{ message: string }>('/api/v1/auth/forgot-password', {
        method: 'POST',
        body: { email },
        auth: false,
      });
      setSentMessage(resp.message || t.auth.forgotSentHint);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Request failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold">{t.auth.forgotTitle}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.auth.forgotSubtitle}</p>
      <form onSubmit={handleSubmit} className="mt-5 space-y-4">
        <ErrorBanner error={error} />
        {sentMessage && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            {sentMessage}
          </div>
        )}
        <div>
          <label className="mb-1 block text-xs font-medium">{t.auth.email}</label>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
        </div>
        <button type="submit" disabled={submitting} className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
          {t.auth.sendResetCode}
        </button>
      </form>
      <div className="mt-4 text-xs text-slate-600 dark:text-slate-400">
        {t.auth.haveCode}{' '}
        <Link to="/reset-password" className="font-semibold text-teal-700 hover:underline dark:text-teal-400">
          {t.auth.enterResetPage}
        </Link>
      </div>
    </div>
  );
}

export function ResetPasswordPage() {
  const { t } = useI18n();
  const [params] = useSearchParams();
  const [code, setCode] = useState(params.get('oobCode') ?? params.get('code') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest<void>('/api/v1/auth/reset-password', {
        method: 'POST',
        body: { code, newPassword },
        auth: false,
      });
      setDone(true);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Reset failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-xl font-bold">{t.auth.resetTitle}</h1>
      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t.auth.resetSubtitle}</p>
      {done ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
            {t.auth.resetSuccess}
          </div>
          <Link to="/login" className="block w-full rounded-lg bg-teal-700 py-2.5 text-center text-sm font-semibold text-white">
            {t.nav.signIn}
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <ErrorBanner error={error} />
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.resetCode}</label>
            <input type="text" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="oobCode / XXXX-XXXX-XXXX" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.newPassword}</label>
            <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
            <p className="mt-1 text-xs text-slate-500">{t.auth.passwordHint}</p>
          </div>
          <button type="submit" disabled={submitting} className="w-full rounded-lg bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-50">
            {t.auth.confirmReset}
          </button>
        </form>
      )}
    </div>
  );
}
