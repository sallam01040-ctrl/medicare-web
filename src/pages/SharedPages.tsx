import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, Upload } from 'lucide-react';
import { apiRequest, ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import {
  AuthenticatedAvatar,
  EmptyState,
  ErrorBanner,
  Pagination,
  SkeletonRows,
} from '../components/UiPrimitives';
import { useI18n } from '../i18n/I18nContext';
import { useTheme } from '../theme/ThemeContext';
import { NotificationDto, PageResponse, UserDto } from '../types/api';
import { formatDateTime } from '../utils/format';

export function NotificationsPage() {
  const { user, refreshUnreadCount } = useAuth();
  const { lang, t } = useI18n();
  const [page, setPage] = useState(0);
  const [data, setData] = useState<PageResponse<NotificationDto> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async (targetPage: number) => {
    setLoading(true);
    try {
      const res = await apiRequest<PageResponse<NotificationDto>>(
        `/api/v1/notifications?page=${targetPage}&size=15`,
      );
      setData(res);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(page);
  }, [page]);

  const markRead = async (id: string) => {
    setError(null);
    try {
      await apiRequest(`/api/v1/notifications/${id}/read`, { method: 'POST' });
      await load(page);
      await refreshUnreadCount();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to mark notification as read');
    }
  };

  const markAllRead = async () => {
    setError(null);
    try {
      await apiRequest('/api/v1/notifications/read-all', { method: 'POST' });
      await load(page);
      await refreshUnreadCount();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Failed to mark notifications as read');
    }
  };

  const appointmentBasePath =
    user?.role === 'DOCTOR' ? '/doctor/appointments' : '/patient/appointments';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold">{t.notifications.title}</h1>
        <button
          type="button"
          onClick={markAllRead}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:hover:bg-slate-800"
        >
          <CheckCheck className="h-4 w-4 text-teal-700 dark:text-teal-400" />
          <span>{t.notifications.markAllRead}</span>
        </button>
      </div>

      <ErrorBanner error={error} />

      {loading ? (
        <SkeletonRows count={4} />
      ) : !data || data.content.length === 0 ? (
        <EmptyState icon={Bell} message={t.notifications.empty} />
      ) : (
        <>
          <div className="space-y-3">
            {data.content.map((n) => (
              <div
                key={n.id}
                className={`rounded-xl border p-4 ${
                  n.read
                    ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    : 'border-teal-200 bg-teal-50/50 dark:border-teal-900 dark:bg-teal-950/30'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white">{n.title}</div>
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{n.body}</p>
                    <div className="mt-2 text-xs text-slate-400 tabular-nums">
                      {formatDateTime(n.createdAt, lang)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {n.appointmentId && user?.role !== 'ADMIN' && (
                      <Link
                        to={`${appointmentBasePath}/${n.appointmentId}`}
                        className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium hover:bg-slate-50 dark:border-slate-700"
                      >
                        {t.notifications.openAppointment}
                      </Link>
                    )}
                    {!n.read && (
                      <button
                        type="button"
                        onClick={() => markRead(n.id)}
                        className="rounded-lg bg-teal-700 px-3 py-1 text-xs font-medium text-white"
                      >
                        {t.notifications.markRead}
                      </button>
                    )}
                  </div>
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

export function SettingsPage() {
  const { user, refreshUser } = useAuth();
  const { lang, t, setLang } = useI18n();
  const { theme, setTheme } = useTheme();

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [preferredLanguage, setPreferredLanguage] = useState<'en' | 'ar'>(
    user?.preferredLanguage ?? lang,
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [photoRefreshKey, setPhotoRefreshKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone ?? '');
      setPreferredLanguage(user.preferredLanguage);
    }
  }, [user]);

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      const updated = await apiRequest<UserDto>('/api/v1/users/me', {
        method: 'PUT',
        body: { fullName, phone: phone || null, preferredLanguage },
      });
      setLang(updated.preferredLanguage);
      await refreshUser();
      setStatusMessage(t.common.save);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setStatusMessage(null);
    try {
      await apiRequest<void>('/api/v1/users/me/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setCurrentPassword('');
      setNewPassword('');
      setStatusMessage(t.settings.passwordUpdated);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Password change failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    try {
      await apiRequest<UserDto>('/api/v1/users/me/photo', {
        method: 'POST',
        body: fd,
        isFormData: true,
      });
      setPhotoRefreshKey((k) => k + 1);
      await refreshUser();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Upload failed');
    }
  };

  const handleDeletePhoto = async () => {
    setError(null);
    try {
      await apiRequest<UserDto>('/api/v1/users/me/photo', { method: 'DELETE' });
      setPhotoRefreshKey((k) => k + 1);
      await refreshUser();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Delete failed');
    }
  };

  if (!user) return null;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">{t.settings.title}</h1>
      <ErrorBanner error={error} />
      {statusMessage && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/50 dark:text-emerald-200">
          {statusMessage}
        </div>
      )}

      {/* Photo */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="mb-4 text-base font-semibold">{t.settings.profilePhoto}</h2>
        <div className="flex flex-wrap items-center gap-4">
          <AuthenticatedAvatar
            userId={user.id}
            hasPhoto={user.hasPhoto}
            name={user.fullName}
            sizeClass="h-16 w-16"
            refreshKey={photoRefreshKey}
          />
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-teal-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-teal-800">
                <Upload className="h-3.5 w-3.5" />
                <span>{t.settings.uploadPhoto}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadPhoto}
                  className="hidden"
                />
              </label>
              {user.hasPhoto && (
                <button
                  type="button"
                  onClick={handleDeletePhoto}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t.settings.removePhoto}</span>
                </button>
              )}
            </div>
            <p className="text-xs text-slate-500">{t.settings.photoHint}</p>
          </div>
        </div>
      </section>

      {/* Personal Details */}
      <form onSubmit={handleSaveAccount} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.settings.personalInfo}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.fullName}</label>
            <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.phone}</label>
            <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.auth.preferredLanguage}</label>
            <select value={preferredLanguage} onChange={(e) => setPreferredLanguage(e.target.value as 'en' | 'ar')} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option value="en">{t.lang.en}</option>
              <option value="ar">{t.lang.ar}</option>
            </select>
          </div>
        </div>
        <button type="submit" disabled={saving} className="rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800">
          {t.common.save}
        </button>
      </form>

      {/* Appearance & Language */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.settings.preferencesTitle}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">{t.lang.label}</label>
            <div className="flex gap-2">
              {(['en', 'ar'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => setLang(l)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium ${
                    lang === l
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t.lang[l]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.theme.label}</label>
            <div className="flex gap-2">
              {(['system', 'light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setTheme(mode)}
                  className={`flex-1 rounded-lg border py-2 text-sm font-medium ${
                    theme === mode
                      ? 'border-teal-700 bg-teal-700 text-white'
                      : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {t.theme[mode]}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Password */}
      <form onSubmit={handleChangePassword} className="rounded-2xl border border-slate-200 bg-white p-6 space-y-4 dark:border-slate-800 dark:bg-slate-900">
        <h2 className="text-base font-semibold">{t.settings.securityTitle}</h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium">{t.settings.currentPassword}</label>
            <input type="password" required value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">{t.settings.newPassword}</label>
            <input type="password" required minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950" />
          </div>
        </div>
        <button type="submit" disabled={saving} className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-teal-600">
          {t.settings.updatePassword}
        </button>
      </form>
    </div>
  );
}
