import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { AppShell } from './components/AppShell';
import { SkeletonRows } from './components/UiPrimitives';
import { I18nProvider } from './i18n/I18nContext';
import {
  AdminAppointmentsPage,
  AdminAuditLogsPage,
  AdminDashboardPage,
  AdminDoctorsPage,
  AdminSpecialtiesPage,
  AdminUsersPage,
} from './pages/AdminPages';
import { AppointmentDetailPage } from './pages/AppointmentDetailPage';
import {
  ForgotPasswordPage,
  LoginPage,
  RegisterDoctorPage,
  RegisterPatientPage,
  ResetPasswordPage,
} from './pages/AuthPages';
import {
  DoctorAppointmentsPage,
  DoctorDashboardPage,
  DoctorProfilePage,
  DoctorSchedulePage,
} from './pages/DoctorPages';
import { DoctorPublicDetailPage } from './pages/DoctorPublicDetailPage';
import { DoctorsPublicPage } from './pages/DoctorsPublicPage';
import {
  PatientAppointmentsPage,
  PatientClinicalRecordsPage,
  PatientDashboardPage,
  PatientHealthProfilePage,
} from './pages/PatientPages';
import { NotificationsPage, SettingsPage } from './pages/SharedPages';
import { ThemeProvider } from './theme/ThemeContext';
import { Role } from './types/api';

function ProtectedRoute({
  roles,
  children,
}: {
  roles?: Role[];
  children: React.ReactElement;
}) {
  const { user, loading } = useAuth();
  if (loading) return <SkeletonRows count={3} />;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) {
    const target =
      user.role === 'ADMIN'
        ? '/admin/dashboard'
        : user.role === 'DOCTOR'
          ? '/doctor/dashboard'
          : '/patient/dashboard';
    return <Navigate to={target} replace />;
  }
  return children;
}

export function AppRoutes() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<DoctorsPublicPage />} />
        <Route path="/doctors" element={<DoctorsPublicPage />} />
        <Route path="/doctors/:id" element={<DoctorPublicDetailPage />} />

        <Route path="/login" element={<LoginPage />} />
        <Route path="/register/patient" element={<RegisterPatientPage />} />
        <Route path="/register/doctor" element={<RegisterDoctorPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Patient */}
        <Route
          path="/patient/dashboard"
          element={<ProtectedRoute roles={['PATIENT']}><PatientDashboardPage /></ProtectedRoute>}
        />
        <Route
          path="/patient/appointments"
          element={<ProtectedRoute roles={['PATIENT']}><PatientAppointmentsPage /></ProtectedRoute>}
        />
        <Route
          path="/patient/appointments/:id"
          element={<ProtectedRoute roles={['PATIENT']}><AppointmentDetailPage /></ProtectedRoute>}
        />
        <Route
          path="/patient/health"
          element={<ProtectedRoute roles={['PATIENT']}><PatientHealthProfilePage /></ProtectedRoute>}
        />
        <Route
          path="/patient/records"
          element={<ProtectedRoute roles={['PATIENT']}><PatientClinicalRecordsPage /></ProtectedRoute>}
        />

        {/* Doctor */}
        <Route
          path="/doctor/dashboard"
          element={<ProtectedRoute roles={['DOCTOR']}><DoctorDashboardPage /></ProtectedRoute>}
        />
        <Route
          path="/doctor/appointments"
          element={<ProtectedRoute roles={['DOCTOR']}><DoctorAppointmentsPage /></ProtectedRoute>}
        />
        <Route
          path="/doctor/appointments/:id"
          element={<ProtectedRoute roles={['DOCTOR']}><AppointmentDetailPage /></ProtectedRoute>}
        />
        <Route
          path="/doctor/schedule"
          element={<ProtectedRoute roles={['DOCTOR']}><DoctorSchedulePage /></ProtectedRoute>}
        />
        <Route
          path="/doctor/profile"
          element={<ProtectedRoute roles={['DOCTOR']}><DoctorProfilePage /></ProtectedRoute>}
        />

        {/* Admin */}
        <Route
          path="/admin/dashboard"
          element={<ProtectedRoute roles={['ADMIN']}><AdminDashboardPage /></ProtectedRoute>}
        />
        <Route
          path="/admin/doctors"
          element={<ProtectedRoute roles={['ADMIN']}><AdminDoctorsPage /></ProtectedRoute>}
        />
        <Route
          path="/admin/users"
          element={<ProtectedRoute roles={['ADMIN']}><AdminUsersPage /></ProtectedRoute>}
        />
        <Route
          path="/admin/specialties"
          element={<ProtectedRoute roles={['ADMIN']}><AdminSpecialtiesPage /></ProtectedRoute>}
        />
        <Route
          path="/admin/appointments"
          element={<ProtectedRoute roles={['ADMIN']}><AdminAppointmentsPage /></ProtectedRoute>}
        />
        <Route
          path="/admin/audit-logs"
          element={<ProtectedRoute roles={['ADMIN']}><AdminAuditLogsPage /></ProtectedRoute>}
        />

        {/* Shared */}
        <Route
          path="/notifications"
          element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>}
        />
        <Route
          path="/settings"
          element={<ProtectedRoute><SettingsPage /></ProtectedRoute>}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <I18nProvider>
        <AuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </AuthProvider>
      </I18nProvider>
    </ThemeProvider>
  );
}
