import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { apiRequest, shouldUseFirebaseBridge, tokenStorage } from '../api/client';
import { AuthProvider } from '../auth/AuthContext';
import { StatusBadge } from '../components/UiPrimitives';
import { getFirebaseEnvConfig, isFirebaseConfigured } from '../firebase/firebaseConfig';
import { computeAvailableSlots, isSlotBookableScheduleWise, zonedDateTimeToUtcMs } from '../firebase/slotEngine';
import { I18nProvider, useI18n } from '../i18n/I18nContext';
import { translations } from '../i18n/translations';
import { AdminAppointmentsPage, AdminDashboardPage, AdminDoctorsPage, AdminSpecialtiesPage } from '../pages/AdminPages';
import { ResetPasswordPage } from '../pages/AuthPages';
import { DoctorDashboardPage } from '../pages/DoctorPages';
import { DoctorsPublicPage } from '../pages/DoctorsPublicPage';
import { PatientDashboardPage } from '../pages/PatientPages';
import { ThemeProvider, useTheme } from '../theme/ThemeContext';

function ControlsProbe() {
  const { lang, dir, t, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  return (
    <div>
      <span data-testid="lang">{lang}</span>
      <span data-testid="dir">{dir}</span>
      <span data-testid="label">{t.nav.findDoctors}</span>
      <span data-testid="theme">{theme}</span>
      <button onClick={() => setLang('ar')}>Switch AR</button>
      <button onClick={() => setTheme('dark')}>Switch Dark</button>
      <button onClick={() => setTheme('light')}>Switch Light</button>
      <StatusBadge value="CONFIRMED" />
    </div>
  );
}

function collectKeyPaths(obj: Record<string, unknown>, prefix = ''): string[] {
  const keys: string[] = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...collectKeyPaths(v as Record<string, unknown>, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe('MediCare Web Core Infrastructure & Pages', () => {
  it('switches language, RTL direction, themes, and maintains EN/AR translation parity', () => {
    render(
      <ThemeProvider>
        <I18nProvider>
          <ControlsProbe />
        </I18nProvider>
      </ThemeProvider>,
    );

    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(screen.getByTestId('dir')).toHaveTextContent('ltr');
    expect(document.documentElement.dir).toBe('ltr');
    expect(screen.getByText('Confirmed')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Switch AR'));
    expect(screen.getByTestId('lang')).toHaveTextContent('ar');
    expect(screen.getByTestId('dir')).toHaveTextContent('rtl');
    expect(document.documentElement.dir).toBe('rtl');
    expect(screen.getByTestId('label')).toHaveTextContent('البحث عن الأطباء');
    expect(screen.getByText('مؤكد')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Switch Dark'));
    expect(document.documentElement.classList.contains('dark')).toBe(true);

    fireEvent.click(screen.getByText('Switch Light'));
    expect(document.documentElement.classList.contains('dark')).toBe(false);

    const enKeys = collectKeyPaths(translations.en as unknown as Record<string, unknown>);
    const arKeys = collectKeyPaths(translations.ar as unknown as Record<string, unknown>);
    expect(arKeys).toEqual(enKeys);
  });

  it('generates timezone-aware slots respecting schedules, time-off, slot locks, and lead time', () => {
    // 2026-12-20 is a Sunday (ISO dayOfWeek = 7)
    const nowMs = Date.UTC(2026, 11, 20, 6, 0, 0); // 08:00 Africa/Cairo (UTC+2)
    const lockedStartMs = zonedDateTimeToUtcMs('2026-12-20', '10:00', 'Africa/Cairo');
    const offStartMs = zonedDateTimeToUtcMs('2026-12-20', '11:00', 'Africa/Cairo');
    const offEndMs = zonedDateTimeToUtcMs('2026-12-20', '12:00', 'Africa/Cairo');

    const slots = computeAvailableSlots({
      timeZone: 'Africa/Cairo',
      slotDurationMinutes: 30,
      schedules: [{ dayOfWeek: 7, startTime: '08:30', endTime: '12:00' }],
      timeOffs: [
        {
          id: 'to1',
          startAt: new Date(offStartMs).toISOString(),
          endAt: new Date(offEndMs).toISOString(),
          reason: 'Clinic meeting',
          createdAt: new Date(nowMs).toISOString(),
        },
      ],
      doctorLocks: [
        {
          epochSec: Math.floor(lockedStartMs / 1000),
          startAt: new Date(lockedStartMs).toISOString(),
          endAt: new Date(lockedStartMs + 30 * 60_000).toISOString(),
        },
      ],
      fromDate: '2026-12-20',
      toDate: '2026-12-20',
      nowMs,
    });

    // 08:30 skipped (< 1h lead time from 08:00), 09:00 & 09:30 open, 10:00 locked, 10:30 open, 11:00 & 11:30 blocked by time-off
    expect(slots.map((s) => s.localStartTime)).toEqual(['09:00', '09:30', '10:30']);
    expect(
      isSlotBookableScheduleWise({
        timeZone: 'Africa/Cairo',
        slotDurationMinutes: 30,
        schedules: [{ dayOfWeek: 7, startTime: '08:30', endTime: '12:00' }],
        timeOffs: [],
        startAtIso: slots[0].startAt,
        nowMs,
      }),
    ).toBe(true);
    expect(
      isSlotBookableScheduleWise({
        timeZone: 'Africa/Cairo',
        slotDurationMinutes: 30,
        schedules: [{ dayOfWeek: 7, startTime: '08:30', endTime: '12:00' }],
        timeOffs: [],
        startAtIso: new Date(zonedDateTimeToUtcMs('2026-12-20', '09:15', 'Africa/Cairo')).toISOString(),
        nowMs,
      }),
    ).toBe(false);
  });

  it('refreshes access token once on 401 and retries original request in HTTP fallback mode', async () => {
    expect(typeof isFirebaseConfigured()).toBe('boolean');
    expect(shouldUseFirebaseBridge()).toBe(false);
    expect(typeof getFirebaseEnvConfig().apiKey).toBe('string');

    tokenStorage.setTokens('expired-access', 'valid-refresh');

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ status: 401, code: 'UNAUTHORIZED', detail: 'Expired' }), {
          status: 401,
          headers: { 'Content-Type': 'application/problem+json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            accessToken: 'new-access',
            refreshToken: 'new-refresh',
            expiresInSeconds: 900,
            user: { id: 'u1', email: 'a@b.com', role: 'PATIENT' },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      );

    vi.stubGlobal('fetch', fetchMock);

    const res = await apiRequest<{ ok: boolean }>('/api/v1/users/me');
    await waitFor(() => expect(res.ok).toBe(true));
    expect(tokenStorage.getAccessToken()).toBe('new-access');
    expect(tokenStorage.getRefreshToken()).toBe('new-refresh');
    expect(fetchMock).toHaveBeenCalledTimes(3);

    vi.unstubAllGlobals();
  });

  it('renders public doctors list and admin dashboard metrics from API responses', async () => {
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/v1/specialties')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 's1',
                nameEn: 'Cardiology',
                nameAr: 'أمراض القلب',
                descriptionEn: null,
                descriptionAr: null,
                active: true,
                createdAt: '2026-12-01T00:00:00Z',
              },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v1/doctors')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: 'd1',
                  fullName: 'Dr. Karim El-Sayed',
                  clinicName: 'Nile Heart Clinic',
                  clinicAddress: 'Cairo',
                  specialtyId: 's1',
                  specialtyNameEn: 'Cardiology',
                  specialtyNameAr: 'أمراض القلب',
                  yearsOfExperience: 14,
                  consultationFee: 650,
                  approvalStatus: 'APPROVED',
                  timeZone: 'Africa/Cairo',
                  slotDurationMinutes: 30,
                  hasPhoto: false,
                  averageRating: 4.9,
                  totalReviews: 12,
                },
              ],
              page: 0,
              size: 9,
              totalElements: 1,
              totalPages: 1,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v1/admin/dashboard')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              totalUsers: 18,
              totalPatients: 10,
              totalDoctors: 7,
              approvedDoctors: 6,
              pendingDoctors: 1,
              rejectedDoctors: 0,
              totalAppointments: 25,
              activeSpecialties: 8,
              appointmentsByStatus: { PENDING: 4, CONFIRMED: 8, COMPLETED: 13 },
              monthlyUserGrowth: [{ month: '2026-12', patients: 10, doctors: 7, admins: 1 }],
              dailyAppointmentActivity: [{ date: '2026-12-10', count: 5 }],
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <I18nProvider>
            <DoctorsPublicPage />
            <AdminDashboardPage />
          </I18nProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Dr. Karim El-Sayed')).toBeInTheDocument());
    expect(screen.getByText(/650 EGP/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('25')).toBeInTheDocument());
    expect(screen.getByText('2026-12')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it('renders patient dashboard with severe allergy warning and doctor workspace summary', async () => {
    tokenStorage.clear();
    const fetchMock = vi.fn((url: string) => {
      if (url.includes('/api/v1/appointments')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: 'a1',
                  patientId: 'p1',
                  patientName: 'Ahmed Samir',
                  doctorId: 'd1',
                  doctorName: 'Dr. Karim El-Sayed',
                  specialtyNameEn: 'Cardiology',
                  specialtyNameAr: 'أمراض القلب',
                  clinicName: 'Nile Heart Clinic',
                  doctorTimeZone: 'Africa/Cairo',
                  consultationFee: 650,
                  startAt: '2026-12-20T09:00:00Z',
                  endAt: '2026-12-20T09:30:00Z',
                  status: 'CONFIRMED',
                  reason: 'Annual cardiac check',
                  hasVisitNote: false,
                  hasReview: false,
                  createdAt: '2026-12-10T09:00:00Z',
                },
              ],
              page: 0,
              size: 5,
              totalElements: 1,
              totalPages: 1,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v1/patients/me/medications')) {
        return Promise.resolve(
          new Response(JSON.stringify([{ id: 'm1', name: 'Amlodipine', active: true }]), { status: 200 }),
        );
      }
      if (url.includes('/api/v1/patients/me/conditions')) {
        return Promise.resolve(
          new Response(JSON.stringify([{ id: 'c1', name: 'Hypertension', status: 'MANAGED' }]), { status: 200 }),
        );
      }
      if (url.includes('/api/v1/patients/me/allergies')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([{ id: 'al1', substance: 'Penicillin', severity: 'SEVERE' }]),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v1/doctors/me')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              id: 'd1',
              fullName: 'Dr. Karim El-Sayed',
              specialtyNameEn: 'Cardiology',
              specialtyNameAr: 'أمراض القلب',
              approvalStatus: 'APPROVED',
              averageRating: 4.9,
              totalReviews: 8,
            }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <I18nProvider>
            <AuthProvider>
              <PatientDashboardPage />
              <DoctorDashboardPage />
            </AuthProvider>
          </I18nProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText(/Penicillin/)).toBeInTheDocument());
    expect(screen.getByText('4.9')).toBeInTheDocument();

    vi.unstubAllGlobals();
  });

  it('catches admin action failures and renders them in ErrorBanner without unhandled rejections', async () => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('/api/v1/admin/doctors') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: 'd2',
                  email: 'pending@medicare.app',
                  fullName: 'Dr. Pending',
                  phone: null,
                  userStatus: 'ACTIVE',
                  specialtyId: 's1',
                  specialtyNameEn: 'Cardiology',
                  specialtyNameAr: 'أمراض القلب',
                  licenseNumber: 'EG-999',
                  bio: null,
                  yearsOfExperience: 5,
                  consultationFee: 400,
                  clinicName: null,
                  clinicAddress: null,
                  approvalStatus: 'PENDING',
                  rejectionReason: null,
                  approvedAt: null,
                  timeZone: 'Africa/Cairo',
                  slotDurationMinutes: 30,
                  hasPhoto: false,
                  averageRating: 0,
                  totalReviews: 0,
                  createdAt: '2026-12-10T00:00:00Z',
                },
              ],
              page: 0,
              size: 12,
              totalElements: 1,
              totalPages: 1,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/approve')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 403, code: 'FORBIDDEN', detail: 'Approval blocked by policy' }), {
            status: 403,
          }),
        );
      }
      if (url.includes('/api/v1/admin/specialties') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          new Response(
            JSON.stringify([
              {
                id: 's1',
                nameEn: 'Cardiology',
                nameAr: 'أمراض القلب',
                descriptionEn: null,
                descriptionAr: null,
                active: true,
                createdAt: '2026-12-01T00:00:00Z',
              },
            ]),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/api/v1/admin/specialties/') && init?.method === 'DELETE') {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 409, code: 'SPECIALTY_IN_USE', detail: 'Specialty is in use' }), {
            status: 409,
          }),
        );
      }
      if (url.includes('/api/v1/admin/appointments') && (!init?.method || init.method === 'GET')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              content: [
                {
                  id: 'a2',
                  patientId: 'p1',
                  patientName: 'Patient One',
                  doctorId: 'd1',
                  doctorName: 'Dr. One',
                  specialtyNameEn: 'Cardiology',
                  specialtyNameAr: 'أمراض القلب',
                  clinicName: null,
                  doctorTimeZone: 'Africa/Cairo',
                  consultationFee: 500,
                  startAt: '2026-12-22T10:00:00Z',
                  endAt: '2026-12-22T10:30:00Z',
                  status: 'PENDING',
                  reason: 'Checkup',
                  hasVisitNote: false,
                  hasReview: false,
                  createdAt: '2026-12-10T00:00:00Z',
                },
              ],
              page: 0,
              size: 15,
              totalElements: 1,
              totalPages: 1,
            }),
            { status: 200 },
          ),
        );
      }
      if (url.includes('/cancel')) {
        return Promise.resolve(
          new Response(JSON.stringify({ status: 500, code: 'INTERNAL_ERROR', detail: 'Cancel failed remotely' }), {
            status: 500,
          }),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <I18nProvider>
            <AdminDoctorsPage />
            <AdminSpecialtiesPage />
            <AdminAppointmentsPage />
          </I18nProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(screen.getByText('Dr. Pending')).toBeInTheDocument());
    fireEvent.click(screen.getByText('Approve'));
    await waitFor(() => expect(screen.getByText('Approval blocked by policy')).toBeInTheDocument());

    await waitFor(() => expect(screen.getByLabelText('Delete')).toBeInTheDocument());
    fireEvent.click(screen.getByLabelText('Delete'));
    await waitFor(() => expect(screen.getByText('Specialty is in use')).toBeInTheDocument());

    await waitFor(() => expect(screen.getByText('Patient One')).toBeInTheDocument());
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.getByText('Cancel failed remotely')).toBeInTheDocument());

    vi.unstubAllGlobals();
  });

  it('pre-fills Firebase oobCode on ResetPasswordPage', () => {
    render(
      <MemoryRouter initialEntries={['/reset-password?oobCode=FirebaseTestOob123']}>
        <ThemeProvider>
          <I18nProvider>
            <Routes>
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Routes>
          </I18nProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    expect(screen.getByDisplayValue('FirebaseTestOob123')).toBeInTheDocument();
  });

  it('clears search filters cleanly on DoctorsPublicPage reset without stale state', async () => {
    const requestedUrls: string[] = [];
    const fetchMock = vi.fn((url: string) => {
      requestedUrls.push(url);
      if (url.includes('/api/v1/specialties')) {
        return Promise.resolve(new Response('[]', { status: 200 }));
      }
      if (url.includes('/api/v1/doctors')) {
        return Promise.resolve(
          new Response(
            JSON.stringify({ content: [], page: 0, size: 9, totalElements: 0, totalPages: 0 }),
            { status: 200 },
          ),
        );
      }
      return Promise.resolve(new Response('{}', { status: 404 }));
    });
    vi.stubGlobal('fetch', fetchMock);

    render(
      <MemoryRouter>
        <ThemeProvider>
          <I18nProvider>
            <DoctorsPublicPage />
          </I18nProvider>
        </ThemeProvider>
      </MemoryRouter>,
    );

    await waitFor(() => expect(requestedUrls.some((u) => u.includes('/api/v1/doctors'))).toBe(true));

    fireEvent.change(screen.getByPlaceholderText(/Search doctor/i), { target: { value: 'Karim' } });
    fireEvent.change(screen.getByPlaceholderText(/Max Fee/i), { target: { value: '500' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search' }));

    await waitFor(() =>
      expect(requestedUrls.some((u) => u.includes('query=Karim') && u.includes('maxFee=500'))).toBe(true),
    );

    requestedUrls.length = 0;
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));

    await waitFor(() =>
      expect(
        requestedUrls.some(
          (u) => u.includes('/api/v1/doctors') && !u.includes('query=') && !u.includes('maxFee='),
        ),
      ).toBe(true),
    );

    vi.unstubAllGlobals();
  });
});
