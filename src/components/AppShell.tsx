import React, { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Activity,
  Bell,
  Calendar,
  ClipboardList,
  Clock,
  FileText,
  Globe,
  HeartPulse,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Moon,
  Settings,
  ShieldCheck,
  Stethoscope,
  Sun,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../auth/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { ThemePreference, useTheme } from '../theme/ThemeContext';
import { AuthenticatedAvatar } from './UiPrimitives';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, unreadCount, photoVersion, logout } = useAuth();
  const { lang, t, setLang } = useI18n();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: NavItem[] = (() => {
    if (!user) {
      return [
        { to: '/', label: t.nav.findDoctors, icon: Stethoscope },
        { to: '/login', label: t.nav.signIn, icon: LogIn },
        { to: '/register/patient', label: t.nav.registerPatient, icon: UserPlus },
        { to: '/register/doctor', label: t.nav.registerDoctor, icon: UserCheck },
      ];
    }
    if (user.role === 'PATIENT') {
      return [
        { to: '/patient/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { to: '/doctors', label: t.nav.findDoctors, icon: Stethoscope },
        { to: '/patient/appointments', label: t.nav.appointments, icon: Calendar },
        { to: '/patient/health', label: t.nav.healthProfile, icon: HeartPulse },
        { to: '/patient/records', label: t.nav.records, icon: FileText },
        { to: '/notifications', label: t.nav.notifications, icon: Bell },
        { to: '/settings', label: t.nav.settings, icon: Settings },
      ];
    }
    if (user.role === 'DOCTOR') {
      return [
        { to: '/doctor/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { to: '/doctor/appointments', label: t.nav.appointments, icon: Calendar },
        { to: '/doctor/schedule', label: t.nav.schedule, icon: Clock },
        { to: '/doctor/profile', label: t.nav.doctorProfile, icon: Stethoscope },
        { to: '/notifications', label: t.nav.notifications, icon: Bell },
        { to: '/settings', label: t.nav.settings, icon: Settings },
      ];
    }
    return [
      { to: '/admin/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
      { to: '/admin/doctors', label: t.nav.doctorsAdmin, icon: Stethoscope },
      { to: '/admin/users', label: t.nav.users, icon: Users },
      { to: '/admin/specialties', label: t.nav.specialties, icon: ClipboardList },
      { to: '/admin/appointments', label: t.nav.appointments, icon: Calendar },
      { to: '/admin/audit-logs', label: t.nav.auditLogs, icon: ShieldCheck },
      { to: '/notifications', label: t.nav.notifications, icon: Bell },
      { to: '/settings', label: t.nav.settings, icon: Settings },
    ];
  })();

  const handleSignOut = async () => {
    await logout();
    navigate('/login');
  };

  const cycleTheme = () => {
    const order: ThemePreference[] = ['system', 'light', 'dark'];
    const idx = order.indexOf(theme);
    setTheme(order[(idx + 1) % order.length]);
  };

  const ThemeIcon = theme === 'dark' ? Moon : theme === 'light' ? Sun : Monitor;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        <Link
          to={
            !user
              ? '/'
              : user.role === 'ADMIN'
                ? '/admin/dashboard'
                : user.role === 'DOCTOR'
                  ? '/doctor/dashboard'
                  : '/patient/dashboard'
          }
          onClick={() => setMobileOpen(false)}
          className="mb-6 flex items-center gap-2.5 px-2 py-1"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white dark:bg-teal-600">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <div className="text-base font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {t.brandName}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400">{t.brandTagline}</div>
          </div>
        </Link>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) =>
                  `flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-teal-50 text-teal-800 dark:bg-teal-950/60 dark:text-teal-200'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white'
                  }`
                }
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </span>
                {item.to === '/notifications' && unreadCount > 0 && (
                  <span className="rounded-full bg-teal-700 px-1.5 py-0.5 text-[11px] font-semibold text-white tabular-nums dark:bg-teal-600">
                    {unreadCount}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      {user && (
        <div className="border-t border-slate-200 pt-4 dark:border-slate-800">
          <div className="mb-3 flex items-center gap-2.5 px-2">
            <AuthenticatedAvatar userId={user.id} hasPhoto={user.hasPhoto} name={user.fullName} sizeClass="h-9 w-9" refreshKey={photoVersion} />
            <div className="min-w-0">
              <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{user.fullName}</div>
              <div className="truncate text-xs text-slate-500 dark:text-slate-400">
                {(t.statusLabels as Record<string, string>)[user.role] ?? user.role}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/40"
          >
            <LogOut className="h-4 w-4" />
            <span>{t.nav.signOut}</span>
          </button>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside className="hidden w-64 shrink-0 border-e border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:block no-print">
          <div className="sticky top-0 h-screen overflow-y-auto">{sidebarContent}</div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden no-print">
            <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileOpen(false)} />
            <aside className="relative z-10 w-72 bg-white shadow-xl dark:bg-slate-900">
              <button
                type="button"
                aria-label={t.common.close}
                onClick={() => setMobileOpen(false)}
                className="absolute top-4 end-4 rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
              {sidebarContent}
            </aside>
          </div>
        )}

        <div className="flex min-w-0 flex-1 flex-col">
          {/* Top Bar */}
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white/95 px-4 backdrop-blur dark:border-slate-800 dark:bg-slate-900/95 sm:px-6 no-print">
            <div className="flex items-center gap-3">
              <button
                type="button"
                aria-label="Menu"
                onClick={() => setMobileOpen(true)}
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 lg:hidden"
              >
                <Menu className="h-5 w-5" />
              </button>
              <span className="text-sm font-semibold text-slate-700 dark:text-slate-200 lg:hidden">
                {t.brandName}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLang(lang === 'en' ? 'ar' : 'en')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title={t.lang.label}
              >
                <Globe className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span>{lang === 'en' ? 'العربية' : 'English'}</span>
              </button>

              <button
                type="button"
                onClick={cycleTheme}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                title={t.theme.label}
              >
                <ThemeIcon className="h-3.5 w-3.5 text-teal-700 dark:text-teal-400" />
                <span className="hidden sm:inline">{t.theme[theme]}</span>
              </button>

              {user && (
                <Link
                  to="/notifications"
                  className="relative rounded-lg border border-slate-200 bg-white p-1.5 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                  aria-label={t.nav.notifications}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -end-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-teal-700 px-1 text-[10px] font-bold text-white tabular-nums">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              )}
            </div>
          </header>

          <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">{children}</main>
        </div>
      </div>
    </div>
  );
}
