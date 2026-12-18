import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updatePassword,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  DocumentData,
  getDoc,
  getDocs,
  query,
  runTransaction,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { ApiError } from '../api/errors';
import {
  AdminDoctorDto,
  AllergySeverity,
  AppointmentDetailDto,
  AppointmentStatus,
  AppointmentSummaryDto,
  ApprovalStatus,
  AuditLogDto,
  AuthResponse,
  BloodType,
  CancelledBy,
  ConditionStatus,
  DailyActivityPoint,
  DashboardResponse,
  DoctorReviewsResponse,
  DoctorScheduleDto,
  DoctorSlotsResponse,
  DoctorSummaryDto,
  DoctorTimeOffDto,
  Gender,
  MedicalConditionDto,
  MedicationRoute,
  MonthlyGrowthPoint,
  MyDoctorProfileDto,
  NotificationDto,
  PageResponse,
  PatientAllergyDto,
  PatientClinicalSummaryDto,
  PatientMedicationDto,
  PatientProfileDto,
  PrescriptionDto,
  PrescriptionItemDto,
  PrescriptionStatus,
  PublicDoctorDetailDto,
  ReviewDto,
  Role,
  SpecialtyDto,
  StatusHistoryDto,
  UserDto,
  UserStatus,
  VisitNoteDto,
} from '../types/api';
import {
  getFirebaseAuth,
  getFirebaseDb,
  getSecondaryFirebaseAuth,
} from './firebaseConfig';
import {
  CANCELLATION_CUTOFF_MS,
  computeAvailableSlots,
  isSlotBookableScheduleWise,
  SlotLockInterval,
  validateTimeZone,
} from './slotEngine';

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function toIso(val: unknown, fallback = ''): string {
  if (!val) return fallback;
  if (typeof val === 'string') return val;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return String(val);
}

function toNullableStr(val: unknown): string | null {
  if (val == null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}

function getActiveLang(): 'en' | 'ar' {
  if (typeof localStorage === 'undefined') return 'en';
  return localStorage.getItem('medicare.lang') === 'ar' ? 'ar' : 'en';
}

function paginate<T>(items: T[], page: number, size: number): PageResponse<T> {
  const safePage = Math.max(0, Math.floor(page || 0));
  const safeSize = Math.min(Math.max(1, Math.floor(size || 10)), 100);
  const totalElements = items.length;
  const totalPages = totalElements === 0 ? 0 : Math.ceil(totalElements / safeSize);
  const from = Math.min(safePage * safeSize, totalElements);
  const to = Math.min(from + safeSize, totalElements);
  return {
    content: items.slice(from, to),
    page: safePage,
    size: safeSize,
    totalElements,
    totalPages,
  };
}

function validatePasswordOrThrow(password: string) {
  if (!password || password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: 'Password must be at least 8 characters and include both letters and digits.',
      errors: [{ field: 'password', message: 'Minimum 8 characters including letters and digits' }],
    });
  }
}

function mapFirebaseAuthError(err: unknown, fallbackMessage: string): ApiError {
  if (err instanceof ApiError) return err;
  const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code: unknown }).code) : '';
  const msg = err instanceof Error ? err.message : fallbackMessage;
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return new ApiError({ status: 401, code: 'INVALID_CREDENTIALS', detail: 'Invalid email or password.' });
    case 'auth/email-already-in-use':
      return new ApiError({ status: 409, code: 'EMAIL_EXISTS', detail: 'An account with this email already exists.' });
    case 'auth/weak-password':
      return new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Password is too weak (minimum 8 characters with letters and digits).' });
    case 'auth/invalid-email':
      return new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Please enter a valid email address.' });
    case 'auth/too-many-requests':
      return new ApiError({ status: 429, code: 'RATE_LIMITED', detail: 'Too many attempts. Please wait a moment and try again.' });
    case 'auth/expired-action-code':
    case 'auth/invalid-action-code':
      return new ApiError({ status: 400, code: 'INVALID_RESET_CODE', detail: 'This password reset link or code is invalid or expired.' });
    case 'auth/requires-recent-login':
      return new ApiError({ status: 401, code: 'REAUTH_REQUIRED', detail: 'Please sign in again before changing your password.' });
    case 'permission-denied':
      return new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'You do not have permission to perform this action.' });
    default:
      return new ApiError({ status: 400, code: code || 'FIREBASE_ERROR', detail: msg || fallbackMessage });
  }
}

function docToUserDto(uid: string, d: DocumentData): UserDto {
  return {
    id: uid,
    email: String(d.email ?? ''),
    role: (d.role ?? 'PATIENT') as Role,
    status: (d.status ?? 'ACTIVE') as UserStatus,
    fullName: String(d.fullName ?? ''),
    phone: toNullableStr(d.phone),
    preferredLanguage: d.preferredLanguage === 'ar' ? 'ar' : 'en',
    hasPhoto: Boolean(d.hasPhoto),
    doctorApprovalStatus: (d.doctorApprovalStatus ?? null) as ApprovalStatus | null,
    doctorRejectionReason: toNullableStr(d.doctorRejectionReason),
    createdAt: toIso(d.createdAt, nowIso()),
  };
}

function formatPatientDisplayName(fullName: string | null | undefined): string {
  const trimmed = (fullName ?? '').trim();
  if (!trimmed) return 'Patient';
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0)}.`;
}

function formatNotificationTime(params: Record<string, unknown>): string {
  const raw = params.startAt;
  if (!raw) return '';
  try {
    const dt = new Date(String(raw));
    const tz = typeof params.timeZone === 'string' && params.timeZone ? params.timeZone : 'Africa/Cairo';
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .format(dt)
      .replace(',', '');
  } catch {
    return String(raw);
  }
}

function buildBilingualNotificationText(type: string, params: Record<string, unknown>) {
  const formattedTime = formatNotificationTime(params);
  const doctorName = String(params.doctorName ?? '');
  const patientName = String(params.patientName ?? '');
  const actorName = String(params.actorName ?? '');
  const reason = String(params.reason ?? '');

  switch (type) {
    case 'APPOINTMENT_REQUESTED':
      return {
        titleEn: 'New Appointment Request',
        bodyEn: `${patientName} requested an appointment for ${formattedTime}.`,
        titleAr: 'طلب موعد جديد',
        bodyAr: `طلب ${patientName} حجز موعد في ${formattedTime}.`,
      };
    case 'APPOINTMENT_CONFIRMED':
      return {
        titleEn: 'Appointment Confirmed',
        bodyEn: `Your appointment with ${doctorName} on ${formattedTime} is confirmed.`,
        titleAr: 'تم تأكيد الموعد',
        bodyAr: `تم تأكيد موعدك مع ${doctorName} في ${formattedTime}.`,
      };
    case 'APPOINTMENT_REJECTED':
      return {
        titleEn: 'Appointment Declined',
        bodyEn: `${doctorName} declined your request: ${reason}`,
        titleAr: 'تم رفض طلب الموعد',
        bodyAr: `اعتذر ${doctorName} عن الموعد: ${reason}`,
      };
    case 'APPOINTMENT_CANCELLED':
      return {
        titleEn: 'Appointment Cancelled',
        bodyEn: `Appointment for ${formattedTime} was cancelled by ${actorName}.${reason ? ` Reason: ${reason}` : ''}`,
        titleAr: 'تم إلغاء الموعد',
        bodyAr: `تم إلغاء الموعد المحدد في ${formattedTime} بواسطة ${actorName}.${reason ? ` السبب: ${reason}` : ''}`,
      };
    case 'APPOINTMENT_RESCHEDULED':
      return {
        titleEn: 'Appointment Rescheduled',
        bodyEn: `${patientName} rescheduled their appointment to ${formattedTime}.`,
        titleAr: 'تمت إعادة جدولة الموعد',
        bodyAr: `أعاد ${patientName} جدولة الموعد إلى ${formattedTime}.`,
      };
    case 'PRESCRIPTION_ISSUED':
      return {
        titleEn: 'New Prescription Issued',
        bodyEn: `${doctorName} issued a new prescription for your visit.`,
        titleAr: 'تم إصدار وصفة طبية جديدة',
        bodyAr: `أصدر ${doctorName} وصفة طبية جديدة لزيارتك.`,
      };
    case 'DOCTOR_APPROVED':
      return {
        titleEn: 'Doctor Account Approved',
        bodyEn: 'Your physician account is approved. You can now configure your schedule and accept appointments.',
        titleAr: 'تم اعتماد حساب الطبيب',
        bodyAr: 'تم اعتماد حسابك كطبيب. يمكنك الآن إعداد جدول العمل واستقبال المواعيد.',
      };
    case 'DOCTOR_REJECTED':
      return {
        titleEn: 'Doctor Application Declined',
        bodyEn: `Your physician application was declined: ${reason}`,
        titleAr: 'تم رفض طلب الانضمام كطبيب',
        bodyAr: `تم رفض طلب تسجيلك كطبيب: ${reason}`,
      };
    default:
      return {
        titleEn: type,
        bodyEn: '',
        titleAr: type,
        bodyAr: '',
      };
  }
}

async function createNotification(
  userId: string,
  type: string,
  appointmentId: string | null,
  params: Record<string, unknown>,
) {
  const db = getFirebaseDb();
  const id = generateId();
  const text = buildBilingualNotificationText(type, params);
  await setDoc(doc(db, 'notifications', id), {
    id,
    userId,
    type,
    appointmentId,
    params,
    title: text.titleEn,
    body: text.bodyEn,
    titleEn: text.titleEn,
    bodyEn: text.bodyEn,
    titleAr: text.titleAr,
    bodyAr: text.bodyAr,
    read: false,
    readAt: null,
    createdAt: nowIso(),
  });
}

async function recordAuditLog(
  actorId: string | null,
  actorRole: string | null,
  action: string,
  entityType: string | null,
  entityId: string | null,
  detailsObj?: Record<string, unknown>,
) {
  try {
    const db = getFirebaseDb();
    const id = generateId();
    await setDoc(doc(db, 'audit_logs', id), {
      id,
      actorId,
      actorRole,
      action,
      entityType,
      entityId,
      details: detailsObj ? JSON.stringify(detailsObj) : null,
      ipAddress: null,
      createdAt: nowIso(),
    });
  } catch {
    // Non-critical audit logging should never break primary user flows
  }
}

async function requireAuthenticatedUser(): Promise<{ uid: string; user: UserDto }> {
  const auth = getFirebaseAuth();
  const current = auth.currentUser;
  if (!current) {
    throw new ApiError({ status: 401, code: 'UNAUTHORIZED', detail: 'Authentication required.' });
  }
  const db = getFirebaseDb();
  const snap = await getDoc(doc(db, 'users', current.uid));
  if (!snap.exists()) {
    throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'User profile not found.' });
  }
  const user = docToUserDto(current.uid, snap.data());
  if (user.status !== 'ACTIVE') {
    throw new ApiError({ status: 403, code: 'USER_INACTIVE', detail: 'Your account has been deactivated.' });
  }
  return { uid: current.uid, user };
}

function requireRole(user: UserDto, ...roles: Role[]) {
  if (!roles.includes(user.role)) {
    throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'You are not authorized for this action.' });
  }
}

function normalizeSchedules(raw: unknown): DoctorScheduleDto[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => ({
      id: item?.id ? String(item.id) : undefined,
      dayOfWeek: Number(item?.dayOfWeek ?? 1),
      startTime: String(item?.startTime ?? '09:00').slice(0, 5),
      endTime: String(item?.endTime ?? '17:00').slice(0, 5),
    }))
    .sort((a, b) => a.dayOfWeek - b.dayOfWeek || a.startTime.localeCompare(b.startTime));
}

function docToDoctorSummary(id: string, d: DocumentData): DoctorSummaryDto {
  return {
    id,
    fullName: String(d.fullName ?? ''),
    clinicName: toNullableStr(d.clinicName),
    clinicAddress: toNullableStr(d.clinicAddress),
    specialtyId: String(d.specialtyId ?? ''),
    specialtyNameEn: String(d.specialtyNameEn ?? ''),
    specialtyNameAr: String(d.specialtyNameAr ?? ''),
    yearsOfExperience: Number(d.yearsOfExperience ?? 0),
    consultationFee: Number(d.consultationFee ?? 0),
    approvalStatus: (d.approvalStatus ?? 'PENDING') as ApprovalStatus,
    timeZone: String(d.timeZone ?? 'Africa/Cairo'),
    slotDurationMinutes: Number(d.slotDurationMinutes ?? 30),
    hasPhoto: Boolean(d.hasPhoto),
    averageRating: Number(d.averageRating ?? 0),
    totalReviews: Number(d.totalReviews ?? 0),
  };
}

function docToAppointmentSummary(id: string, d: DocumentData): AppointmentSummaryDto {
  return {
    id,
    patientId: String(d.patientId ?? ''),
    patientName: String(d.patientName ?? ''),
    doctorId: String(d.doctorId ?? ''),
    doctorName: String(d.doctorName ?? ''),
    specialtyNameEn: String(d.specialtyNameEn ?? ''),
    specialtyNameAr: String(d.specialtyNameAr ?? ''),
    clinicName: toNullableStr(d.clinicName),
    doctorTimeZone: String(d.doctorTimeZone ?? 'Africa/Cairo'),
    consultationFee: d.consultationFee != null ? Number(d.consultationFee) : null,
    startAt: toIso(d.startAt),
    endAt: toIso(d.endAt),
    status: (d.status ?? 'PENDING') as AppointmentStatus,
    reason: String(d.reason ?? ''),
    hasVisitNote: Boolean(d.hasVisitNote),
    hasReview: Boolean(d.hasReview),
    createdAt: toIso(d.createdAt),
  };
}

async function fetchDoctorTimeOffs(doctorId: string): Promise<DoctorTimeOffDto[]> {
  const db = getFirebaseDb();
  const snap = await getDocs(query(collection(db, 'doctor_time_off'), where('doctorId', '==', doctorId)));
  return snap.docs
    .map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        startAt: toIso(d.startAt),
        endAt: toIso(d.endAt),
        reason: toNullableStr(d.reason),
        createdAt: toIso(d.createdAt),
      };
    })
    .sort((a, b) => a.startAt.localeCompare(b.startAt));
}

async function fetchDoctorSlotLocks(doctorId: string, fallbackDurationMinutes = 30): Promise<SlotLockInterval[]> {
  const db = getFirebaseDb();
  const snap = await getDocs(
    query(collection(db, 'slot_locks'), where('kind', '==', 'DOCTOR'), where('doctorId', '==', doctorId)),
  );
  return snap.docs.map((docSnap) => {
    const d = docSnap.data();
    const startAt = toIso(d.startAt);
    let endAt = d.endAt ? toIso(d.endAt) : '';
    if (!endAt && startAt) {
      const ms = Date.parse(startAt);
      if (Number.isFinite(ms)) {
        endAt = new Date(ms + fallbackDurationMinutes * 60_000).toISOString();
      }
    }
    return {
      epochSec: typeof d.epochSec === 'number' ? d.epochSec : undefined,
      startAt,
      endAt,
    };
  });
}

async function resizeImageToJpegDataUrl(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: 'Only JPEG, PNG, or WebP images are supported.',
    });
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new ApiError({
      status: 400,
      code: 'VALIDATION_ERROR',
      detail: 'Image file size must be 5 MB or less.',
    });
  }

  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxDim = 160;
        const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new ApiError({ status: 400, code: 'IMAGE_ERROR', detail: 'Canvas image processing is unavailable.' }));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        let dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        if (dataUrl.length > 140_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.55);
        }
        resolve(dataUrl);
      } catch (e) {
        reject(e);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new ApiError({ status: 400, code: 'IMAGE_ERROR', detail: 'Unable to decode selected image file.' }));
    };
    img.src = objectUrl;
  });
}

async function buildAppointmentDetailDto(
  apptId: string,
  d: DocumentData,
  viewer?: { uid: string; role: Role },
): Promise<AppointmentDetailDto> {
  const db = getFirebaseDb();
  const rxQuery =
    viewer?.role === 'ADMIN'
      ? query(collection(db, 'prescriptions'), where('appointmentId', '==', apptId))
      : viewer?.uid === String(d.doctorId ?? '')
        ? query(collection(db, 'prescriptions'), where('doctorId', '==', String(d.doctorId ?? '')))
        : query(collection(db, 'prescriptions'), where('patientId', '==', String(d.patientId ?? '')));

  const [noteSnap, rxSnap, reviewSnap] = await Promise.all([
    getDoc(doc(db, 'visit_notes', apptId)),
    getDocs(rxQuery),
    getDoc(doc(db, 'reviews', apptId)),
  ]);

  const rawHistory = Array.isArray(d.history) ? d.history : [];
  const history: StatusHistoryDto[] = rawHistory
    .map((h: DocumentData, idx: number) => ({
      id: String(h.id ?? `${apptId}-h-${idx}`),
      fromStatus: h.fromStatus ?? null,
      toStatus: String(h.toStatus ?? d.status ?? 'PENDING'),
      changedBy: toNullableStr(h.changedBy),
      reason: toNullableStr(h.reason),
      oldStartAt: h.oldStartAt ? toIso(h.oldStartAt) : null,
      newStartAt: h.newStartAt ? toIso(h.newStartAt) : null,
      changedAt: toIso(h.changedAt),
    }))
    .sort((a, b) => a.changedAt.localeCompare(b.changedAt));

  const visitNote = noteSnap.exists()
    ? (() => {
        const n = noteSnap.data();
        return {
          id: noteSnap.id,
          chiefComplaint: String(n.chiefComplaint ?? ''),
          diagnosis: toNullableStr(n.diagnosis),
          examination: toNullableStr(n.examination),
          assessment: String(n.assessment ?? ''),
          plan: String(n.plan ?? ''),
          vitalsBp: toNullableStr(n.vitalsBp),
          vitalsHeartRate: n.vitalsHeartRate != null ? Number(n.vitalsHeartRate) : null,
          vitalsTemperatureC: n.vitalsTemperatureC != null ? Number(n.vitalsTemperatureC) : null,
          followUpDate: toNullableStr(n.followUpDate),
          createdAt: toIso(n.createdAt),
          updatedAt: toIso(n.updatedAt),
        };
      })()
    : null;

  const prescriptions = rxSnap.docs
    .filter((rxDoc) => rxDoc.data().appointmentId === apptId)
    .map((rxDoc) => {
      const r = rxDoc.data();
      const items: PrescriptionItemDto[] = Array.isArray(r.items)
        ? [...r.items]
            .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
            .map((it: DocumentData, idx: number) => ({
              id: String(it.id ?? `${rxDoc.id}-i-${idx}`),
              medicationName: String(it.medicationName ?? ''),
              dosage: String(it.dosage ?? ''),
              frequency: String(it.frequency ?? ''),
              route: (it.route ?? 'ORAL') as MedicationRoute,
              durationDays: it.durationDays != null ? Number(it.durationDays) : null,
              instructions: toNullableStr(it.instructions),
              position: it.position != null ? Number(it.position) : idx,
            }))
        : [];
      return {
        id: rxDoc.id,
        status: (r.status ?? 'ACTIVE') as PrescriptionStatus,
        notes: toNullableStr(r.notes),
        issuedAt: toIso(r.issuedAt),
        items,
      };
    })
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));

  const review = reviewSnap.exists()
    ? (() => {
        const rv = reviewSnap.data();
        return {
          id: reviewSnap.id,
          rating: Number(rv.rating ?? 5),
          comment: toNullableStr(rv.comment),
          createdAt: toIso(rv.createdAt),
        };
      })()
    : null;

  return {
    id: apptId,
    patientId: String(d.patientId ?? ''),
    patientName: String(d.patientName ?? ''),
    patientEmail: String(d.patientEmail ?? ''),
    patientPhone: toNullableStr(d.patientPhone),
    doctorId: String(d.doctorId ?? ''),
    doctorName: String(d.doctorName ?? ''),
    specialtyNameEn: String(d.specialtyNameEn ?? ''),
    specialtyNameAr: String(d.specialtyNameAr ?? ''),
    clinicName: toNullableStr(d.clinicName),
    clinicAddress: toNullableStr(d.clinicAddress),
    doctorTimeZone: String(d.doctorTimeZone ?? 'Africa/Cairo'),
    consultationFee: Number(d.consultationFee ?? 0),
    startAt: toIso(d.startAt),
    endAt: toIso(d.endAt),
    status: (d.status ?? 'PENDING') as AppointmentStatus,
    reason: String(d.reason ?? ''),
    symptoms: toNullableStr(d.symptoms),
    symptomsStartedOn: toNullableStr(d.symptomsStartedOn),
    notes: toNullableStr(d.notes),
    rejectionReason: toNullableStr(d.rejectionReason),
    cancellationReason: toNullableStr(d.cancellationReason),
    cancelledBy: (d.cancelledBy ?? null) as CancelledBy | null,
    createdAt: toIso(d.createdAt),
    updatedAt: toIso(d.updatedAt),
    history,
    visitNote,
    prescriptions,
    review,
  };
}

export async function fetchFirebasePhotoDataUrl(path: string): Promise<string | null> {
  try {
    const cleanPath = path.split('?')[0];
    const match = cleanPath.match(/^\/api\/v1\/(?:users|doctors)\/([^/]+)\/photo$/);
    if (!match) return null;
    const uid = decodeURIComponent(match[1]);
    const db = getFirebaseDb();
    const snap = await getDoc(doc(db, 'user_photos', uid));
    if (!snap.exists()) return null;
    const dataUrl = snap.data().dataUrl;
    return typeof dataUrl === 'string' && dataUrl.startsWith('data:image/') ? dataUrl : null;
  } catch {
    return null;
  }
}

export async function firebaseApiRequest<T>(
  rawPath: string,
  options: {
    method?: string;
    body?: unknown;
    auth?: boolean;
    isFormData?: boolean;
  } = {},
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase();
  const [pathname, queryStr = ''] = rawPath.split('?');
  const params = new URLSearchParams(queryStr);
  const body = (options.body ?? {}) as Record<string, unknown>;

  try {
    const auth = getFirebaseAuth();
    const db = getFirebaseDb();

    // ==================== AUTH ====================
    if (pathname === '/api/v1/auth/login' && method === 'POST') {
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const cred = await signInWithEmailAndPassword(auth, email, password);
      const userSnap = await getDoc(doc(db, 'users', cred.user.uid));
      if (!userSnap.exists()) {
        await signOut(auth);
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'User profile not found.' });
      }
      const userDto = docToUserDto(cred.user.uid, userSnap.data());
      if (userDto.status !== 'ACTIVE') {
        await signOut(auth);
        throw new ApiError({
          status: 403,
          code: 'USER_INACTIVE',
          detail: 'This account has been deactivated. Contact an administrator.',
        });
      }
      const accessToken = await cred.user.getIdToken();
      return {
        accessToken,
        refreshToken: cred.user.refreshToken,
        expiresInSeconds: 3600,
        user: userDto,
      } as AuthResponse as T;
    }

    if (pathname === '/api/v1/auth/register/patient' && method === 'POST') {
      const fullName = String(body.fullName ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      if (fullName.length < 2) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Full name must be at least 2 characters.' });
      }
      validatePasswordOrThrow(password);

      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = cred.user.uid;
      const now = nowIso();
      const phone = toNullableStr(body.phone);
      const preferredLanguage = body.preferredLanguage === 'ar' ? 'ar' : 'en';

      const userDoc = {
        id: uid,
        email,
        role: 'PATIENT',
        status: 'ACTIVE',
        fullName,
        phone,
        preferredLanguage,
        hasPhoto: false,
        doctorApprovalStatus: null,
        doctorRejectionReason: null,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'users', uid), userDoc);
      await setDoc(doc(db, 'patients', uid), {
        userId: uid,
        id: uid,
        email,
        fullName,
        phone,
        preferredLanguage,
        hasPhoto: false,
        dateOfBirth: toNullableStr(body.dateOfBirth),
        gender: toNullableStr(body.gender),
        bloodType: toNullableStr(body.bloodType),
        heightCm: null,
        weightKg: null,
        address: null,
        emergencyContactName: null,
        emergencyContactPhone: null,
        createdAt: now,
        updatedAt: now,
      });
      await recordAuditLog(uid, 'PATIENT', 'USER_REGISTERED', 'user', uid, { role: 'PATIENT' });

      return {
        accessToken: await cred.user.getIdToken(),
        refreshToken: cred.user.refreshToken,
        expiresInSeconds: 3600,
        user: docToUserDto(uid, userDoc),
      } as AuthResponse as T;
    }

    if (pathname === '/api/v1/auth/register/doctor' && method === 'POST') {
      const fullName = String(body.fullName ?? '').trim();
      const email = String(body.email ?? '').trim().toLowerCase();
      const password = String(body.password ?? '');
      const specialtyId = String(body.specialtyId ?? '').trim();
      const licenseNumber = String(body.licenseNumber ?? '').trim();
      if (fullName.length < 2 || licenseNumber.length < 3) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Please provide a valid name and medical license number.' });
      }
      validatePasswordOrThrow(password);

      const specSnap = await getDoc(doc(db, 'specialties', specialtyId));
      if (!specSnap.exists() || specSnap.data().active === false) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Selected medical specialty is not available.' });
      }
      const spec = specSnap.data();
      const timeZone = validateTimeZone(String(body.timeZone ?? 'Africa/Cairo'));

      const cred = await createUserWithEmailAndPassword(auth, email, password);
      const uid = cred.user.uid;
      const now = nowIso();
      const phone = toNullableStr(body.phone);
      const preferredLanguage = body.preferredLanguage === 'ar' ? 'ar' : 'en';

      const userDoc = {
        id: uid,
        email,
        role: 'DOCTOR',
        status: 'ACTIVE',
        fullName,
        phone,
        preferredLanguage,
        hasPhoto: false,
        doctorApprovalStatus: 'PENDING',
        doctorRejectionReason: null,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'users', uid), userDoc);
      await setDoc(doc(db, 'doctors', uid), {
        id: uid,
        userId: uid,
        email,
        fullName,
        phone,
        preferredLanguage,
        userStatus: 'ACTIVE',
        specialtyId,
        specialtyNameEn: String(spec.nameEn ?? ''),
        specialtyNameAr: String(spec.nameAr ?? ''),
        licenseNumber,
        bio: toNullableStr(body.bio),
        yearsOfExperience: Number(body.yearsOfExperience ?? 0),
        consultationFee: Number(body.consultationFee ?? 0),
        clinicName: toNullableStr(body.clinicName),
        clinicAddress: toNullableStr(body.clinicAddress),
        approvalStatus: 'PENDING',
        rejectionReason: null,
        approvedAt: null,
        timeZone,
        slotDurationMinutes: 30,
        hasPhoto: false,
        averageRating: 0,
        totalReviews: 0,
        schedules: [],
        createdAt: now,
        updatedAt: now,
      });
      await recordAuditLog(uid, 'DOCTOR', 'USER_REGISTERED', 'user', uid, { role: 'DOCTOR' });

      return {
        accessToken: await cred.user.getIdToken(),
        refreshToken: cred.user.refreshToken,
        expiresInSeconds: 3600,
        user: docToUserDto(uid, userDoc),
      } as AuthResponse as T;
    }

    if (pathname === '/api/v1/auth/logout' && method === 'POST') {
      await signOut(auth);
      return undefined as T;
    }

    if (pathname === '/api/v1/auth/forgot-password' && method === 'POST') {
      const email = String(body.email ?? '').trim().toLowerCase();
      try {
        await sendPasswordResetEmail(auth, email);
      } catch (e) {
        const code = typeof e === 'object' && e !== null && 'code' in e ? String((e as { code: unknown }).code) : '';
        if (code !== 'auth/user-not-found') {
          throw e;
        }
      }
      return {
        message: 'If an active account matches that email, a password reset link has been sent.',
      } as T;
    }

    if (pathname === '/api/v1/auth/reset-password' && method === 'POST') {
      const code = String(body.code ?? '').trim();
      const newPassword = String(body.newPassword ?? '');
      validatePasswordOrThrow(newPassword);
      await confirmPasswordReset(auth, code, newPassword);
      return undefined as T;
    }

    // ==================== PUBLIC SPECIALTIES & DOCTORS ====================
    if (pathname === '/api/v1/specialties' && method === 'GET') {
      const snap = await getDocs(query(collection(db, 'specialties'), where('active', '==', true)));
      const list: SpecialtyDto[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            nameEn: String(x.nameEn ?? ''),
            nameAr: String(x.nameAr ?? ''),
            descriptionEn: toNullableStr(x.descriptionEn),
            descriptionAr: toNullableStr(x.descriptionAr),
            active: Boolean(x.active),
            createdAt: toIso(x.createdAt),
          };
        })
        .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
      return list as T;
    }

    if (pathname === '/api/v1/doctors' && method === 'GET') {
      const queryText = (params.get('query') ?? '').trim().toLowerCase();
      const specialtyId = (params.get('specialtyId') ?? '').trim();
      const availableDate = (params.get('availableDate') ?? '').trim();
      const maxFeeStr = params.get('maxFee');
      const minRatingStr = params.get('minRating');
      const maxFee = maxFeeStr ? Number(maxFeeStr) : null;
      const minRating = minRatingStr ? Number(minRatingStr) : null;
      const page = Number(params.get('page') ?? '0');
      const size = Number(params.get('size') ?? '9');

      const snap = await getDocs(query(collection(db, 'doctors'), where('approvalStatus', '==', 'APPROVED')));
      let docs = snap.docs.filter((d) => d.data().userStatus !== 'INACTIVE');

      if (specialtyId) {
        docs = docs.filter((d) => d.data().specialtyId === specialtyId);
      }
      if (queryText) {
        docs = docs.filter((d) => {
          const x = d.data();
          return [x.fullName, x.specialtyNameEn, x.specialtyNameAr, x.clinicName, x.clinicAddress]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(queryText));
        });
      }
      if (maxFee != null && Number.isFinite(maxFee)) {
        docs = docs.filter((d) => Number(d.data().consultationFee ?? 0) <= maxFee);
      }
      if (minRating != null && Number.isFinite(minRating)) {
        docs = docs.filter((d) => Number(d.data().averageRating ?? 0) >= minRating);
      }

      if (availableDate) {
        const filteredDocs: typeof docs = [];
        for (const docSnap of docs) {
          const d = docSnap.data();
          const schedules = normalizeSchedules(d.schedules);
          const [timeOffs, locks] = await Promise.all([
            fetchDoctorTimeOffs(docSnap.id),
            fetchDoctorSlotLocks(docSnap.id, Number(d.slotDurationMinutes ?? 30)),
          ]);
          const slots = computeAvailableSlots({
            timeZone: String(d.timeZone ?? 'Africa/Cairo'),
            slotDurationMinutes: Number(d.slotDurationMinutes ?? 30),
            schedules,
            timeOffs,
            doctorLocks: locks,
            fromDate: availableDate,
            toDate: availableDate,
          });
          if (slots.length > 0) {
            filteredDocs.push(docSnap);
          }
        }
        docs = filteredDocs;
      }

      const summaries = docs
        .map((docSnap) => docToDoctorSummary(docSnap.id, docSnap.data()))
        .sort((a, b) => b.averageRating - a.averageRating || a.fullName.localeCompare(b.fullName));

      return paginate(summaries, page, size) as T;
    }

    const publicDocSlotsMatch = pathname.match(/^\/api\/v1\/doctors\/([^/]+)\/slots$/);
    if (publicDocSlotsMatch && method === 'GET') {
      const doctorId = decodeURIComponent(publicDocSlotsMatch[1]);
      const docSnap = await getDoc(doc(db, 'doctors', doctorId));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED' || docSnap.data().userStatus === 'INACTIVE') {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Doctor not found.' });
      }
      const d = docSnap.data();
      const timeZone = String(d.timeZone ?? 'Africa/Cairo');
      const slotDurationMinutes = Number(d.slotDurationMinutes ?? 30);
      const schedules = normalizeSchedules(d.schedules);
      const [timeOffs, locks] = await Promise.all([
        fetchDoctorTimeOffs(doctorId),
        fetchDoctorSlotLocks(doctorId, slotDurationMinutes),
      ]);
      const slots = computeAvailableSlots({
        timeZone,
        slotDurationMinutes,
        schedules,
        timeOffs,
        doctorLocks: locks,
        fromDate: params.get('from'),
        toDate: params.get('to'),
      });
      return {
        doctorId,
        timeZone,
        slotDurationMinutes,
        slots,
      } as DoctorSlotsResponse as T;
    }

    const publicDocReviewsMatch = pathname.match(/^\/api\/v1\/doctors\/([^/]+)\/reviews$/);
    if (publicDocReviewsMatch && method === 'GET') {
      const doctorId = decodeURIComponent(publicDocReviewsMatch[1]);
      const docSnap = await getDoc(doc(db, 'doctors', doctorId));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED' || docSnap.data().userStatus === 'INACTIVE') {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Doctor not found.' });
      }
      const page = Number(params.get('page') ?? '0');
      const size = Number(params.get('size') ?? '10');
      const revSnap = await getDocs(query(collection(db, 'reviews'), where('doctorId', '==', doctorId)));
      const reviews: ReviewDto[] = revSnap.docs
        .map((r) => {
          const x = r.data();
          return {
            id: r.id,
            appointmentId: String(x.appointmentId ?? r.id),
            doctorId,
            patientDisplayName: String(x.patientDisplayName ?? 'Patient'),
            rating: Number(x.rating ?? 5),
            comment: toNullableStr(x.comment),
            createdAt: toIso(x.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

      const d = docSnap.data();
      return {
        averageRating: Number(d.averageRating ?? 0),
        totalReviews: Number(d.totalReviews ?? reviews.length),
        reviews: paginate(reviews, page, size),
      } as DoctorReviewsResponse as T;
    }

    const publicDocMatch = pathname.match(/^\/api\/v1\/doctors\/([^/]+)$/);
    if (publicDocMatch && method === 'GET' && publicDocMatch[1] !== 'me') {
      const doctorId = decodeURIComponent(publicDocMatch[1]);
      const docSnap = await getDoc(doc(db, 'doctors', doctorId));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED' || docSnap.data().userStatus === 'INACTIVE') {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Doctor not found.' });
      }
      const d = docSnap.data();
      return {
        id: doctorId,
        fullName: String(d.fullName ?? ''),
        bio: toNullableStr(d.bio),
        clinicName: toNullableStr(d.clinicName),
        clinicAddress: toNullableStr(d.clinicAddress),
        specialtyId: String(d.specialtyId ?? ''),
        specialtyNameEn: String(d.specialtyNameEn ?? ''),
        specialtyNameAr: String(d.specialtyNameAr ?? ''),
        yearsOfExperience: Number(d.yearsOfExperience ?? 0),
        consultationFee: Number(d.consultationFee ?? 0),
        timeZone: String(d.timeZone ?? 'Africa/Cairo'),
        slotDurationMinutes: Number(d.slotDurationMinutes ?? 30),
        hasPhoto: Boolean(d.hasPhoto),
        averageRating: Number(d.averageRating ?? 0),
        totalReviews: Number(d.totalReviews ?? 0),
        schedules: normalizeSchedules(d.schedules),
      } as PublicDoctorDetailDto as T;
    }

    // ==================== AUTHENTICATED USER ====================
    const { uid, user } = await requireAuthenticatedUser();

    if (pathname === '/api/v1/users/me' && method === 'GET') {
      return user as T;
    }

    if (pathname === '/api/v1/users/me' && method === 'PUT') {
      const fullName = String(body.fullName ?? user.fullName).trim();
      if (fullName.length < 2) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Full name must be at least 2 characters.' });
      }
      const phone = toNullableStr(body.phone);
      const preferredLanguage = body.preferredLanguage === 'ar' ? 'ar' : 'en';
      const now = nowIso();

      await updateDoc(doc(db, 'users', uid), {
        fullName,
        phone,
        preferredLanguage,
        updatedAt: now,
      });

      if (user.role === 'DOCTOR') {
        await updateDoc(doc(db, 'doctors', uid), {
          fullName,
          phone,
          preferredLanguage,
          updatedAt: now,
        });
      } else if (user.role === 'PATIENT') {
        await setDoc(
          doc(db, 'patients', uid),
          { fullName, phone, preferredLanguage, updatedAt: now },
          { merge: true },
        );
      }

      const updatedSnap = await getDoc(doc(db, 'users', uid));
      return docToUserDto(uid, updatedSnap.data()!) as T;
    }

    if (pathname === '/api/v1/users/me/change-password' && method === 'POST') {
      const currentPassword = String(body.currentPassword ?? '');
      const newPassword = String(body.newPassword ?? '');
      validatePasswordOrThrow(newPassword);

      const fbUser = auth.currentUser!;
      const credential = EmailAuthProvider.credential(fbUser.email || user.email, currentPassword);
      await reauthenticateWithCredential(fbUser, credential);
      await updatePassword(fbUser, newPassword);
      await recordAuditLog(uid, user.role, 'PASSWORD_CHANGED', 'user', uid);
      return undefined as T;
    }

    if (pathname === '/api/v1/users/me/photo' && method === 'POST') {
      const fd = options.body as FormData;
      const file = fd instanceof FormData ? fd.get('file') : null;
      if (!(file instanceof File)) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Please select an image file.' });
      }
      const dataUrl = await resizeImageToJpegDataUrl(file);
      const now = nowIso();
      await setDoc(doc(db, 'user_photos', uid), {
        uid,
        dataUrl,
        contentType: 'image/jpeg',
        isPublicDoctor: user.role === 'DOCTOR' && user.doctorApprovalStatus === 'APPROVED',
        updatedAt: now,
      });
      await updateDoc(doc(db, 'users', uid), { hasPhoto: true, updatedAt: now });
      if (user.role === 'DOCTOR') {
        await updateDoc(doc(db, 'doctors', uid), { hasPhoto: true, updatedAt: now });
      } else if (user.role === 'PATIENT') {
        await setDoc(doc(db, 'patients', uid), { hasPhoto: true, updatedAt: now }, { merge: true });
      }
      const updatedSnap = await getDoc(doc(db, 'users', uid));
      return docToUserDto(uid, updatedSnap.data()!) as T;
    }

    if (pathname === '/api/v1/users/me/photo' && method === 'DELETE') {
      const now = nowIso();
      await deleteDoc(doc(db, 'user_photos', uid));
      await updateDoc(doc(db, 'users', uid), { hasPhoto: false, updatedAt: now });
      if (user.role === 'DOCTOR') {
        await updateDoc(doc(db, 'doctors', uid), { hasPhoto: false, updatedAt: now });
      } else if (user.role === 'PATIENT') {
        await setDoc(doc(db, 'patients', uid), { hasPhoto: false, updatedAt: now }, { merge: true });
      }
      const updatedSnap = await getDoc(doc(db, 'users', uid));
      return docToUserDto(uid, updatedSnap.data()!) as T;
    }

    // ==================== DOCTOR WORKSPACE ====================
    if (pathname === '/api/v1/doctors/me' && method === 'GET') {
      requireRole(user, 'DOCTOR');
      const docSnap = await getDoc(doc(db, 'doctors', uid));
      if (!docSnap.exists()) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Doctor profile not found.' });
      }
      const d = docSnap.data();
      return {
        id: uid,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        preferredLanguage: user.preferredLanguage,
        licenseNumber: String(d.licenseNumber ?? ''),
        bio: toNullableStr(d.bio),
        clinicName: toNullableStr(d.clinicName),
        clinicAddress: toNullableStr(d.clinicAddress),
        specialtyId: String(d.specialtyId ?? ''),
        specialtyNameEn: String(d.specialtyNameEn ?? ''),
        specialtyNameAr: String(d.specialtyNameAr ?? ''),
        yearsOfExperience: Number(d.yearsOfExperience ?? 0),
        consultationFee: Number(d.consultationFee ?? 0),
        approvalStatus: (d.approvalStatus ?? 'PENDING') as ApprovalStatus,
        rejectionReason: toNullableStr(d.rejectionReason),
        timeZone: String(d.timeZone ?? 'Africa/Cairo'),
        slotDurationMinutes: Number(d.slotDurationMinutes ?? 30),
        hasPhoto: user.hasPhoto,
        averageRating: Number(d.averageRating ?? 0),
        totalReviews: Number(d.totalReviews ?? 0),
        createdAt: toIso(d.createdAt, user.createdAt),
      } as MyDoctorProfileDto as T;
    }

    if (pathname === '/api/v1/doctors/me' && method === 'PUT') {
      requireRole(user, 'DOCTOR');
      const fullName = String(body.fullName ?? user.fullName).trim();
      const phone = toNullableStr(body.phone);
      const preferredLanguage = body.preferredLanguage === 'ar' ? 'ar' : user.preferredLanguage;
      const timeZone = validateTimeZone(String(body.timeZone ?? 'Africa/Cairo'));
      const slotDurationMinutes = Number(body.slotDurationMinutes ?? 30);
      if (slotDurationMinutes < 10 || slotDurationMinutes > 120) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Slot duration must be between 10 and 120 minutes.' });
      }
      const now = nowIso();
      await updateDoc(doc(db, 'users', uid), {
        fullName,
        phone,
        preferredLanguage,
        updatedAt: now,
      });
      await updateDoc(doc(db, 'doctors', uid), {
        fullName,
        phone,
        preferredLanguage,
        bio: toNullableStr(body.bio),
        yearsOfExperience: Number(body.yearsOfExperience ?? 0),
        consultationFee: Number(body.consultationFee ?? 0),
        clinicName: toNullableStr(body.clinicName),
        clinicAddress: toNullableStr(body.clinicAddress),
        timeZone,
        slotDurationMinutes,
        updatedAt: now,
      });
      return firebaseApiRequest<T>('/api/v1/doctors/me', { method: 'GET' });
    }

    if (pathname === '/api/v1/doctors/me/schedules' && method === 'GET') {
      requireRole(user, 'DOCTOR');
      const docSnap = await getDoc(doc(db, 'doctors', uid));
      if (!docSnap.exists()) return [] as unknown as T;
      return normalizeSchedules(docSnap.data().schedules) as T;
    }

    if (pathname === '/api/v1/doctors/me/schedules' && method === 'PUT') {
      requireRole(user, 'DOCTOR');
      const docSnap = await getDoc(doc(db, 'doctors', uid));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED') {
        throw new ApiError({ status: 403, code: 'DOCTOR_NOT_APPROVED', detail: 'Only approved doctors can update schedules.' });
      }
      const rawList = Array.isArray(body.schedules) ? body.schedules : [];
      const schedules: DoctorScheduleDto[] = rawList.map((s) => {
        const dayOfWeek = Number(s.dayOfWeek);
        const startTime = String(s.startTime ?? '').slice(0, 5);
        const endTime = String(s.endTime ?? '').slice(0, 5);
        if (dayOfWeek < 1 || dayOfWeek > 7 || !startTime || !endTime || startTime >= endTime) {
          throw new ApiError({
            status: 400,
            code: 'VALIDATION_ERROR',
            detail: 'Each schedule block must have a valid day and start time earlier than end time.',
          });
        }
        return { id: s.id ? String(s.id) : generateId(), dayOfWeek, startTime, endTime };
      });

      // Check overlapping blocks on same day
      for (let d = 1; d <= 7; d += 1) {
        const dayBlocks = schedules.filter((s) => s.dayOfWeek === d).sort((a, b) => a.startTime.localeCompare(b.startTime));
        for (let i = 1; i < dayBlocks.length; i += 1) {
          if (dayBlocks[i].startTime < dayBlocks[i - 1].endTime) {
            throw new ApiError({
              status: 400,
              code: 'VALIDATION_ERROR',
              detail: 'Working schedule blocks on the same day cannot overlap.',
            });
          }
        }
      }

      await updateDoc(doc(db, 'doctors', uid), {
        schedules,
        updatedAt: nowIso(),
      });
      return normalizeSchedules(schedules) as T;
    }

    if (pathname === '/api/v1/doctors/me/time-off' && method === 'GET') {
      requireRole(user, 'DOCTOR');
      return (await fetchDoctorTimeOffs(uid)) as T;
    }

    if (pathname === '/api/v1/doctors/me/time-off' && method === 'POST') {
      requireRole(user, 'DOCTOR');
      const docSnap = await getDoc(doc(db, 'doctors', uid));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED') {
        throw new ApiError({ status: 403, code: 'DOCTOR_NOT_APPROVED', detail: 'Only approved doctors can add time off.' });
      }
      const startAt = toIso(body.startAt);
      const endAt = toIso(body.endAt);
      if (!startAt || !endAt || Date.parse(startAt) >= Date.parse(endAt)) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Time-off end time must be after start time.' });
      }
      const id = generateId();
      const now = nowIso();
      const item = {
        id,
        doctorId: uid,
        startAt,
        endAt,
        reason: toNullableStr(body.reason),
        createdAt: now,
      };
      await setDoc(doc(db, 'doctor_time_off', id), item);
      return {
        id,
        startAt,
        endAt,
        reason: item.reason,
        createdAt: now,
      } as DoctorTimeOffDto as T;
    }

    const timeOffDelMatch = pathname.match(/^\/api\/v1\/doctors\/me\/time-off\/([^/]+)$/);
    if (timeOffDelMatch && method === 'DELETE') {
      requireRole(user, 'DOCTOR');
      const id = decodeURIComponent(timeOffDelMatch[1]);
      const snap = await getDoc(doc(db, 'doctor_time_off', id));
      if (!snap.exists() || snap.data().doctorId !== uid) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Time-off record not found.' });
      }
      await deleteDoc(doc(db, 'doctor_time_off', id));
      return undefined as T;
    }

    // ==================== PATIENT PROFILE & CLINICAL ====================
    if (pathname === '/api/v1/patients/me' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const pSnap = await getDoc(doc(db, 'patients', uid));
      const p = pSnap.exists() ? pSnap.data() : {};
      return {
        id: uid,
        email: user.email,
        fullName: user.fullName,
        phone: user.phone,
        preferredLanguage: user.preferredLanguage,
        hasPhoto: user.hasPhoto,
        dateOfBirth: toNullableStr(p.dateOfBirth),
        gender: (p.gender ?? null) as Gender | null,
        bloodType: (p.bloodType ?? null) as BloodType | null,
        heightCm: p.heightCm != null ? Number(p.heightCm) : null,
        weightKg: p.weightKg != null ? Number(p.weightKg) : null,
        address: toNullableStr(p.address),
        emergencyContactName: toNullableStr(p.emergencyContactName),
        emergencyContactPhone: toNullableStr(p.emergencyContactPhone),
        createdAt: toIso(p.createdAt, user.createdAt),
      } as PatientProfileDto as T;
    }

    if (pathname === '/api/v1/patients/me' && method === 'PUT') {
      requireRole(user, 'PATIENT');
      const fullName = String(body.fullName ?? user.fullName).trim();
      const phone = toNullableStr(body.phone);
      const preferredLanguage = body.preferredLanguage === 'ar' ? 'ar' : user.preferredLanguage;
      const now = nowIso();
      await updateDoc(doc(db, 'users', uid), { fullName, phone, preferredLanguage, updatedAt: now });
      await setDoc(
        doc(db, 'patients', uid),
        {
          userId: uid,
          id: uid,
          email: user.email,
          fullName,
          phone,
          preferredLanguage,
          hasPhoto: user.hasPhoto,
          dateOfBirth: toNullableStr(body.dateOfBirth),
          gender: toNullableStr(body.gender),
          bloodType: toNullableStr(body.bloodType),
          heightCm: body.heightCm != null ? Number(body.heightCm) : null,
          weightKg: body.weightKg != null ? Number(body.weightKg) : null,
          address: toNullableStr(body.address),
          emergencyContactName: toNullableStr(body.emergencyContactName),
          emergencyContactPhone: toNullableStr(body.emergencyContactPhone),
          updatedAt: now,
        },
        { merge: true },
      );
      return firebaseApiRequest<T>('/api/v1/patients/me', { method: 'GET' });
    }

    if (pathname === '/api/v1/patients/me/conditions' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const snap = await getDocs(collection(db, 'patients', uid, 'conditions'));
      const list: MedicalConditionDto[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name ?? ''),
            description: toNullableStr(x.description),
            diagnosedOn: toNullableStr(x.diagnosedOn),
            status: (x.status ?? 'ACTIVE') as ConditionStatus,
            notes: toNullableStr(x.notes),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return list as T;
    }

    if (pathname === '/api/v1/patients/me/conditions' && method === 'POST') {
      requireRole(user, 'PATIENT');
      const id = generateId();
      const now = nowIso();
      const item: MedicalConditionDto = {
        id,
        name: String(body.name ?? '').trim(),
        description: toNullableStr(body.description),
        diagnosedOn: toNullableStr(body.diagnosedOn),
        status: (body.status ?? 'CHRONIC') as ConditionStatus,
        notes: toNullableStr(body.notes),
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'patients', uid, 'conditions', id), { ...item, patientId: uid });
      return item as T;
    }

    const delConditionMatch = pathname.match(/^\/api\/v1\/patients\/me\/conditions\/([^/]+)$/);
    if (delConditionMatch && method === 'DELETE') {
      requireRole(user, 'PATIENT');
      await deleteDoc(doc(db, 'patients', uid, 'conditions', decodeURIComponent(delConditionMatch[1])));
      return undefined as T;
    }

    if (pathname === '/api/v1/patients/me/allergies' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const snap = await getDocs(collection(db, 'patients', uid, 'allergies'));
      const list: PatientAllergyDto[] = snap.docs
        .map((d) => {
          const x = d.data();
          return {
            id: d.id,
            substance: String(x.substance ?? ''),
            reaction: toNullableStr(x.reaction),
            severity: (x.severity ?? 'MODERATE') as AllergySeverity,
            notes: toNullableStr(x.notes),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return list as T;
    }

    if (pathname === '/api/v1/patients/me/allergies' && method === 'POST') {
      requireRole(user, 'PATIENT');
      const id = generateId();
      const now = nowIso();
      const item: PatientAllergyDto = {
        id,
        substance: String(body.substance ?? '').trim(),
        reaction: toNullableStr(body.reaction),
        severity: (body.severity ?? 'MODERATE') as AllergySeverity,
        notes: toNullableStr(body.notes),
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'patients', uid, 'allergies', id), { ...item, patientId: uid });
      return item as T;
    }

    const delAllergyMatch = pathname.match(/^\/api\/v1\/patients\/me\/allergies\/([^/]+)$/);
    if (delAllergyMatch && method === 'DELETE') {
      requireRole(user, 'PATIENT');
      await deleteDoc(doc(db, 'patients', uid, 'allergies', decodeURIComponent(delAllergyMatch[1])));
      return undefined as T;
    }

    if (pathname === '/api/v1/patients/me/medications' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const activeOnly = params.get('active') === 'true';
      const snap = await getDocs(collection(db, 'patients', uid, 'medications'));
      let list: PatientMedicationDto[] = snap.docs.map((d) => {
        const x = d.data();
        return {
          id: d.id,
          name: String(x.name ?? ''),
          dosage: String(x.dosage ?? ''),
          frequency: String(x.frequency ?? ''),
          route: (x.route ?? 'ORAL') as MedicationRoute,
          startDate: toNullableStr(x.startDate),
          endDate: toNullableStr(x.endDate),
          notes: toNullableStr(x.notes),
          active: x.active !== false,
          createdAt: toIso(x.createdAt),
          updatedAt: toIso(x.updatedAt),
        };
      });
      if (activeOnly) {
        list = list.filter((m) => m.active);
      }
      list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return list as T;
    }

    if (pathname === '/api/v1/patients/me/medications' && method === 'POST') {
      requireRole(user, 'PATIENT');
      const id = generateId();
      const now = nowIso();
      const item: PatientMedicationDto = {
        id,
        name: String(body.name ?? '').trim(),
        dosage: String(body.dosage ?? '').trim(),
        frequency: String(body.frequency ?? '').trim(),
        route: (body.route ?? 'ORAL') as MedicationRoute,
        startDate: toNullableStr(body.startDate),
        endDate: toNullableStr(body.endDate),
        notes: toNullableStr(body.notes),
        active: body.active !== false,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'patients', uid, 'medications', id), { ...item, patientId: uid });
      return item as T;
    }

    const medIdMatch = pathname.match(/^\/api\/v1\/patients\/me\/medications\/([^/]+)$/);
    if (medIdMatch && method === 'PUT') {
      requireRole(user, 'PATIENT');
      const medId = decodeURIComponent(medIdMatch[1]);
      const ref = doc(db, 'patients', uid, 'medications', medId);
      const existing = await getDoc(ref);
      if (!existing.exists()) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Medication not found.' });
      }
      const now = nowIso();
      const updated: PatientMedicationDto = {
        id: medId,
        name: String(body.name ?? existing.data().name ?? '').trim(),
        dosage: String(body.dosage ?? existing.data().dosage ?? '').trim(),
        frequency: String(body.frequency ?? existing.data().frequency ?? '').trim(),
        route: (body.route ?? existing.data().route ?? 'ORAL') as MedicationRoute,
        startDate: toNullableStr(body.startDate),
        endDate: toNullableStr(body.endDate),
        notes: toNullableStr(body.notes),
        active: Boolean(body.active),
        createdAt: toIso(existing.data().createdAt, now),
        updatedAt: now,
      };
      await setDoc(ref, { ...updated, patientId: uid });
      return updated as T;
    }

    if (medIdMatch && method === 'DELETE') {
      requireRole(user, 'PATIENT');
      await deleteDoc(doc(db, 'patients', uid, 'medications', decodeURIComponent(medIdMatch[1])));
      return undefined as T;
    }

    if (pathname === '/api/v1/patients/me/visit-notes' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const snap = await getDocs(query(collection(db, 'visit_notes'), where('patientId', '==', uid)));
      const notes: VisitNoteDto[] = snap.docs
        .map((d) => {
          const n = d.data();
          return {
            id: d.id,
            appointmentId: String(n.appointmentId ?? d.id),
            doctorId: String(n.doctorId ?? ''),
            doctorName: String(n.doctorName ?? ''),
            specialtyNameEn: String(n.specialtyNameEn ?? ''),
            specialtyNameAr: String(n.specialtyNameAr ?? ''),
            patientId: uid,
            patientName: String(n.patientName ?? user.fullName),
            appointmentStartAt: n.appointmentStartAt ? toIso(n.appointmentStartAt) : null,
            chiefComplaint: String(n.chiefComplaint ?? ''),
            diagnosis: toNullableStr(n.diagnosis),
            examination: toNullableStr(n.examination),
            assessment: String(n.assessment ?? ''),
            plan: String(n.plan ?? ''),
            vitalsBp: toNullableStr(n.vitalsBp),
            vitalsHeartRate: n.vitalsHeartRate != null ? Number(n.vitalsHeartRate) : null,
            vitalsTemperatureC: n.vitalsTemperatureC != null ? Number(n.vitalsTemperatureC) : null,
            followUpDate: toNullableStr(n.followUpDate),
            createdAt: toIso(n.createdAt),
            updatedAt: toIso(n.updatedAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return notes as T;
    }

    if (pathname === '/api/v1/patients/me/prescriptions' && method === 'GET') {
      requireRole(user, 'PATIENT');
      const snap = await getDocs(query(collection(db, 'prescriptions'), where('patientId', '==', uid)));
      const list: PrescriptionDto[] = snap.docs
        .map((d) => {
          const r = d.data();
          const items: PrescriptionItemDto[] = Array.isArray(r.items)
            ? [...r.items]
                .sort((a, b) => Number(a.position ?? 0) - Number(b.position ?? 0))
                .map((it: DocumentData, idx: number) => ({
                  id: String(it.id ?? `${d.id}-i-${idx}`),
                  medicationName: String(it.medicationName ?? ''),
                  dosage: String(it.dosage ?? ''),
                  frequency: String(it.frequency ?? ''),
                  route: (it.route ?? 'ORAL') as MedicationRoute,
                  durationDays: it.durationDays != null ? Number(it.durationDays) : null,
                  instructions: toNullableStr(it.instructions),
                  position: it.position != null ? Number(it.position) : idx,
                }))
            : [];
          return {
            id: d.id,
            appointmentId: String(r.appointmentId ?? ''),
            doctorId: String(r.doctorId ?? ''),
            doctorName: String(r.doctorName ?? ''),
            specialtyNameEn: String(r.specialtyNameEn ?? ''),
            specialtyNameAr: String(r.specialtyNameAr ?? ''),
            patientId: uid,
            patientName: String(r.patientName ?? user.fullName),
            notes: toNullableStr(r.notes),
            status: (r.status ?? 'ACTIVE') as PrescriptionStatus,
            issuedAt: toIso(r.issuedAt),
            updatedAt: toIso(r.updatedAt),
            items,
          };
        })
        .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
      return list as T;
    }

    const clinicalSummaryMatch = pathname.match(/^\/api\/v1\/patients\/([^/]+)\/clinical-summary$/);
    if (clinicalSummaryMatch && method === 'GET') {
      requireRole(user, 'DOCTOR', 'ADMIN');
      const patientId = decodeURIComponent(clinicalSummaryMatch[1]);
      if (user.role === 'DOCTOR') {
        const linkSnap = await getDoc(doc(db, 'doctor_patient_links', `${uid}_${patientId}`));
        if (!linkSnap.exists()) {
          throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'No active care relationship with this patient.' });
        }
      }
      const [pSnap, condSnap, allergySnap, medSnap] = await Promise.all([
        getDoc(doc(db, 'patients', patientId)),
        getDocs(collection(db, 'patients', patientId, 'conditions')),
        getDocs(collection(db, 'patients', patientId, 'allergies')),
        getDocs(collection(db, 'patients', patientId, 'medications')),
      ]);
      const p = pSnap.exists() ? pSnap.data() : {};
      await recordAuditLog(uid, user.role, 'MEDICAL_RECORD_ACCESSED', 'patient', patientId, { patientId });

      return {
        patient: {
          id: patientId,
          email: String(p.email ?? ''),
          fullName: String(p.fullName ?? ''),
          phone: toNullableStr(p.phone),
          preferredLanguage: p.preferredLanguage === 'ar' ? 'ar' : 'en',
          hasPhoto: Boolean(p.hasPhoto),
          dateOfBirth: toNullableStr(p.dateOfBirth),
          gender: (p.gender ?? null) as Gender | null,
          bloodType: (p.bloodType ?? null) as BloodType | null,
          heightCm: p.heightCm != null ? Number(p.heightCm) : null,
          weightKg: p.weightKg != null ? Number(p.weightKg) : null,
          address: toNullableStr(p.address),
          emergencyContactName: toNullableStr(p.emergencyContactName),
          emergencyContactPhone: toNullableStr(p.emergencyContactPhone),
          createdAt: toIso(p.createdAt),
        },
        conditions: condSnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name ?? ''),
            description: toNullableStr(x.description),
            diagnosedOn: toNullableStr(x.diagnosedOn),
            status: (x.status ?? 'ACTIVE') as ConditionStatus,
            notes: toNullableStr(x.notes),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        }),
        allergies: allergySnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            substance: String(x.substance ?? ''),
            reaction: toNullableStr(x.reaction),
            severity: (x.severity ?? 'MODERATE') as AllergySeverity,
            notes: toNullableStr(x.notes),
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        }),
        medications: medSnap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            name: String(x.name ?? ''),
            dosage: String(x.dosage ?? ''),
            frequency: String(x.frequency ?? ''),
            route: (x.route ?? 'ORAL') as MedicationRoute,
            startDate: toNullableStr(x.startDate),
            endDate: toNullableStr(x.endDate),
            notes: toNullableStr(x.notes),
            active: x.active !== false,
            createdAt: toIso(x.createdAt),
            updatedAt: toIso(x.updatedAt),
          };
        }),
      } as PatientClinicalSummaryDto as T;
    }

    // ==================== APPOINTMENTS ====================
    if (pathname === '/api/v1/appointments' && method === 'POST') {
      requireRole(user, 'PATIENT');
      const doctorId = String(body.doctorId ?? '').trim();
      const startAtIso = toIso(body.startAt);
      const reason = String(body.reason ?? '').trim();
      if (reason.length < 3) {
        throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Reason for visit must be at least 3 characters.' });
      }

      const docSnap = await getDoc(doc(db, 'doctors', doctorId));
      if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED' || docSnap.data().userStatus === 'INACTIVE') {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Selected doctor is not available.' });
      }
      const d = docSnap.data();
      const timeZone = String(d.timeZone ?? 'Africa/Cairo');
      const slotDurationMinutes = Number(d.slotDurationMinutes ?? 30);
      const schedules = normalizeSchedules(d.schedules);
      const timeOffs = await fetchDoctorTimeOffs(doctorId);

      if (
        !isSlotBookableScheduleWise({
          timeZone,
          slotDurationMinutes,
          schedules,
          timeOffs,
          startAtIso,
        })
      ) {
        throw new ApiError({ status: 409, code: 'SLOT_UNAVAILABLE', detail: 'Selected time slot is unavailable.' });
      }

      const startMs = Date.parse(startAtIso);
      const endMs = startMs + slotDurationMinutes * 60_000;
      const startAt = new Date(startMs).toISOString();
      const endAt = new Date(endMs).toISOString();
      const epochSec = Math.floor(startMs / 1000);
      const doctorLockId = `doc_${doctorId}_${epochSec}`;
      const patientLockId = `pat_${uid}_${epochSec}`;
      const appointmentId = generateId();
      const now = nowIso();

      const apptDocData: DocumentData = {
        id: appointmentId,
        patientId: uid,
        patientName: user.fullName,
        patientEmail: user.email,
        patientPhone: user.phone,
        doctorId,
        doctorName: String(d.fullName ?? ''),
        specialtyNameEn: String(d.specialtyNameEn ?? ''),
        specialtyNameAr: String(d.specialtyNameAr ?? ''),
        clinicName: toNullableStr(d.clinicName),
        clinicAddress: toNullableStr(d.clinicAddress),
        doctorTimeZone: timeZone,
        consultationFee: Number(d.consultationFee ?? 0),
        startAt,
        endAt,
        doctorLockId,
        patientLockId,
        status: 'PENDING',
        reason,
        symptoms: toNullableStr(body.symptoms),
        symptomsStartedOn: toNullableStr(body.symptomsStartedOn),
        notes: toNullableStr(body.notes),
        rejectionReason: null,
        cancellationReason: null,
        cancelledBy: null,
        hasVisitNote: false,
        hasReview: false,
        history: [
          {
            id: generateId(),
            fromStatus: null,
            toStatus: 'PENDING',
            changedBy: uid,
            reason,
            oldStartAt: null,
            newStartAt: startAt,
            changedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      };

      const docLockRef = doc(db, 'slot_locks', `doc_${doctorId}_${epochSec}`);
      const patLockRef = doc(db, 'slot_locks', `pat_${uid}_${epochSec}`);
      const linkRef = doc(db, 'doctor_patient_links', `${doctorId}_${uid}`);
      const apptRef = doc(db, 'appointments', appointmentId);

      await runTransaction(db, async (tx) => {
        const [docLockSnap, patLockSnap, linkSnap] = await Promise.all([
          tx.get(docLockRef),
          tx.get(patLockRef),
          tx.get(linkRef),
        ]);
        if (docLockSnap.exists()) {
          throw new ApiError({ status: 409, code: 'SLOT_UNAVAILABLE', detail: 'This time slot has already been booked.' });
        }
        if (patLockSnap.exists()) {
          throw new ApiError({ status: 409, code: 'PATIENT_TIME_CONFLICT', detail: 'You already have another appointment at this time.' });
        }

        tx.set(docLockRef, {
          kind: 'DOCTOR',
          doctorId,
          appointmentId,
          startAt,
          endAt,
          epochSec,
          createdAt: now,
        });
        tx.set(patLockRef, {
          kind: 'PATIENT',
          patientId: uid,
          doctorId,
          appointmentId,
          startAt,
          endAt,
          epochSec,
          createdAt: now,
        });
        if (!linkSnap.exists()) {
          tx.set(linkRef, {
            doctorId,
            patientId: uid,
            lastAppointmentId: appointmentId,
            createdAt: now,
            updatedAt: now,
          });
        } else {
          tx.update(linkRef, { lastAppointmentId: appointmentId, updatedAt: now });
        }
        tx.set(apptRef, apptDocData);
      });

      await createNotification(doctorId, 'APPOINTMENT_REQUESTED', appointmentId, {
        patientName: user.fullName,
        startAt,
        timeZone,
      });
      await recordAuditLog(uid, 'PATIENT', 'APPOINTMENT_STATUS_CHANGED', 'appointment', appointmentId, {
        toStatus: 'PENDING',
      });

      return (await buildAppointmentDetailDto(appointmentId, apptDocData, { uid, role: user.role })) as T;
    }

    if (pathname === '/api/v1/appointments' && method === 'GET') {
      requireRole(user, 'PATIENT', 'DOCTOR');
      const view = (params.get('view') ?? 'all').toLowerCase();
      const statusFilter = params.get('status') ?? '';
      const page = Number(params.get('page') ?? '0');
      const size = Number(params.get('size') ?? '10');

      const field = user.role === 'PATIENT' ? 'patientId' : 'doctorId';
      const snap = await getDocs(query(collection(db, 'appointments'), where(field, '==', uid)));
      let items = snap.docs.map((d) => docToAppointmentSummary(d.id, d.data()));

      if (view === 'upcoming') {
        items = items
          .filter((a) => a.status === 'PENDING' || a.status === 'CONFIRMED')
          .sort((a, b) => a.startAt.localeCompare(b.startAt));
      } else if (view === 'past') {
        items = items
          .filter((a) => a.status === 'COMPLETED' || a.status === 'CANCELLED' || a.status === 'REJECTED' || a.status === 'NO_SHOW')
          .sort((a, b) => b.startAt.localeCompare(a.startAt));
      } else {
        items.sort((a, b) => b.startAt.localeCompare(a.startAt));
      }

      if (statusFilter) {
        items = items.filter((a) => a.status === statusFilter);
      }

      return paginate(items, page, size) as T;
    }

    const apptActionMatch = pathname.match(
      /^\/api\/v1\/appointments\/([^/]+)\/(confirm|reject|cancel|reschedule|complete|no-show|visit-note|prescriptions|review)$/,
    );
    if (apptActionMatch) {
      const apptId = decodeURIComponent(apptActionMatch[1]);
      const action = apptActionMatch[2];
      const apptRef = doc(db, 'appointments', apptId);

      if (action === 'confirm' && method === 'POST') {
        requireRole(user, 'DOCTOR');
        const docSnap = await getDoc(doc(db, 'doctors', uid));
        if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED') {
          throw new ApiError({ status: 403, code: 'DOCTOR_NOT_APPROVED', detail: 'Doctor account is not approved.' });
        }
        const now = nowIso();
        let updatedData: DocumentData = {};
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(apptRef);
          if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const d = snap.data();
          if (d.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
          if (d.status !== 'PENDING') {
            throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Only pending appointments can be confirmed.' });
          }
          const history = Array.isArray(d.history) ? [...d.history] : [];
          history.push({
            id: generateId(),
            fromStatus: 'PENDING',
            toStatus: 'CONFIRMED',
            changedBy: uid,
            reason: null,
            oldStartAt: null,
            newStartAt: null,
            changedAt: now,
          });
          updatedData = { ...d, status: 'CONFIRMED', history, updatedAt: now };
          tx.update(apptRef, { status: 'CONFIRMED', history, updatedAt: now });
        });
        await createNotification(String(updatedData.patientId), 'APPOINTMENT_CONFIRMED', apptId, {
          doctorName: String(updatedData.doctorName),
          startAt: toIso(updatedData.startAt),
          timeZone: String(updatedData.doctorTimeZone ?? 'Africa/Cairo'),
        });
        await recordAuditLog(uid, 'DOCTOR', 'APPOINTMENT_STATUS_CHANGED', 'appointment', apptId, {
          from: 'PENDING',
          to: 'CONFIRMED',
        });
        return (await buildAppointmentDetailDto(apptId, updatedData, { uid, role: user.role })) as T;
      }

      if (action === 'reject' && method === 'POST') {
        requireRole(user, 'DOCTOR');
        const reason = String(body.reason ?? '').trim();
        if (reason.length < 3) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Rejection reason must be at least 3 characters.' });
        }
        const now = nowIso();
        let updatedData: DocumentData = {};
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(apptRef);
          if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const d = snap.data();
          if (d.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
          if (d.status !== 'PENDING') {
            throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Only pending appointments can be rejected.' });
          }
          const epochSec = Math.floor(Date.parse(toIso(d.startAt)) / 1000);
          const docLockId = typeof d.doctorLockId === 'string' && d.doctorLockId ? d.doctorLockId : `doc_${d.doctorId}_${epochSec}`;
          const patLockId = typeof d.patientLockId === 'string' && d.patientLockId ? d.patientLockId : `pat_${d.patientId}_${epochSec}`;
          const history = Array.isArray(d.history) ? [...d.history] : [];
          history.push({
            id: generateId(),
            fromStatus: 'PENDING',
            toStatus: 'REJECTED',
            changedBy: uid,
            reason,
            oldStartAt: null,
            newStartAt: null,
            changedAt: now,
          });
          updatedData = { ...d, status: 'REJECTED', rejectionReason: reason, history, updatedAt: now };
          tx.update(apptRef, { status: 'REJECTED', rejectionReason: reason, history, updatedAt: now });
          tx.delete(doc(db, 'slot_locks', docLockId));
          tx.delete(doc(db, 'slot_locks', patLockId));
        });
        await createNotification(String(updatedData.patientId), 'APPOINTMENT_REJECTED', apptId, {
          doctorName: String(updatedData.doctorName),
          reason,
        });
        await recordAuditLog(uid, 'DOCTOR', 'APPOINTMENT_STATUS_CHANGED', 'appointment', apptId, {
          from: 'PENDING',
          to: 'REJECTED',
        });
        return (await buildAppointmentDetailDto(apptId, updatedData, { uid, role: user.role })) as T;
      }

      if (action === 'cancel' && method === 'POST') {
        const reason = toNullableStr(body.reason);
        const nowMs = Date.now();
        const now = new Date(nowMs).toISOString();
        let updatedData: DocumentData = {};
        let prevStatus = 'PENDING';
        let cancelledBy: CancelledBy = 'PATIENT';

        await runTransaction(db, async (tx) => {
          const snap = await tx.get(apptRef);
          if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const d = snap.data();
          if (user.role === 'ADMIN') {
            cancelledBy = 'ADMIN';
          } else if (user.role === 'PATIENT' && d.patientId === uid) {
            cancelledBy = 'PATIENT';
            const startMs = Date.parse(toIso(d.startAt));
            if (nowMs >= startMs - CANCELLATION_CUTOFF_MS) {
              throw new ApiError({
                status: 422,
                code: 'CANCELLATION_CUTOFF_PASSED',
                detail: 'Appointments cannot be cancelled less than 2 hours before start time.',
              });
            }
          } else if (user.role === 'DOCTOR' && d.doctorId === uid) {
            cancelledBy = 'DOCTOR';
          } else {
            throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
          }

          if (d.status !== 'PENDING' && d.status !== 'CONFIRMED') {
            throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Appointment is no longer active.' });
          }
          prevStatus = String(d.status);
          const epochSec = Math.floor(Date.parse(toIso(d.startAt)) / 1000);
          const docLockId = typeof d.doctorLockId === 'string' && d.doctorLockId ? d.doctorLockId : `doc_${d.doctorId}_${epochSec}`;
          const patLockId = typeof d.patientLockId === 'string' && d.patientLockId ? d.patientLockId : `pat_${d.patientId}_${epochSec}`;
          const history = Array.isArray(d.history) ? [...d.history] : [];
          history.push({
            id: generateId(),
            fromStatus: prevStatus,
            toStatus: 'CANCELLED',
            changedBy: uid,
            reason,
            oldStartAt: null,
            newStartAt: null,
            changedAt: now,
          });
          updatedData = {
            ...d,
            status: 'CANCELLED',
            cancelledBy,
            cancellationReason: reason,
            doctorLockId: null,
            patientLockId: null,
            history,
            updatedAt: now,
          };
          tx.update(apptRef, {
            status: 'CANCELLED',
            cancelledBy,
            cancellationReason: reason,
            doctorLockId: null,
            patientLockId: null,
            history,
            updatedAt: now,
          });
          tx.delete(doc(db, 'slot_locks', docLockId));
          tx.delete(doc(db, 'slot_locks', patLockId));
        });

        const notifParams = {
          actorName: user.fullName,
          startAt: toIso(updatedData.startAt),
          timeZone: String(updatedData.doctorTimeZone ?? 'Africa/Cairo'),
          reason: reason ?? '',
        };
        if (cancelledBy === 'PATIENT') {
          await createNotification(String(updatedData.doctorId), 'APPOINTMENT_CANCELLED', apptId, notifParams);
        } else if (cancelledBy === 'DOCTOR') {
          await createNotification(String(updatedData.patientId), 'APPOINTMENT_CANCELLED', apptId, notifParams);
        } else {
          await Promise.all([
            createNotification(String(updatedData.patientId), 'APPOINTMENT_CANCELLED', apptId, notifParams),
            createNotification(String(updatedData.doctorId), 'APPOINTMENT_CANCELLED', apptId, notifParams),
          ]);
        }
        await recordAuditLog(uid, user.role, 'APPOINTMENT_STATUS_CHANGED', 'appointment', apptId, {
          from: prevStatus,
          to: 'CANCELLED',
          cancelledBy,
        });
        return (await buildAppointmentDetailDto(apptId, updatedData, { uid, role: user.role })) as T;
      }

      if (action === 'reschedule' && method === 'POST') {
        requireRole(user, 'PATIENT');
        const newStartAtRaw = toIso(body.newStartAt);
        const reason = toNullableStr(body.reason);
        const nowMs = Date.now();
        const now = new Date(nowMs).toISOString();

        const preSnap = await getDoc(apptRef);
        if (!preSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
        const pre = preSnap.data();
        if (pre.patientId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });

        const docSnap = await getDoc(doc(db, 'doctors', String(pre.doctorId)));
        if (!docSnap.exists() || docSnap.data().approvalStatus !== 'APPROVED') {
          throw new ApiError({ status: 409, code: 'SLOT_UNAVAILABLE', detail: 'Doctor is unavailable.' });
        }
        const docData = docSnap.data();
        const timeZone = String(docData.timeZone ?? 'Africa/Cairo');
        const slotDurationMinutes = Number(docData.slotDurationMinutes ?? 30);
        const timeOffs = await fetchDoctorTimeOffs(String(pre.doctorId));

        if (
          !isSlotBookableScheduleWise({
            timeZone,
            slotDurationMinutes,
            schedules: normalizeSchedules(docData.schedules),
            timeOffs,
            startAtIso: newStartAtRaw,
            nowMs,
          })
        ) {
          throw new ApiError({ status: 409, code: 'SLOT_UNAVAILABLE', detail: 'Selected time slot is unavailable.' });
        }

        const newStartMs = Date.parse(newStartAtRaw);
        const newStartAt = new Date(newStartMs).toISOString();
        const newEndAt = new Date(newStartMs + slotDurationMinutes * 60_000).toISOString();
        const newEpochSec = Math.floor(newStartMs / 1000);
        let updatedData: DocumentData = {};
        let oldStartAt = '';

        await runTransaction(db, async (tx) => {
          const snap = await tx.get(apptRef);
          if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const d = snap.data();
          if (d.status !== 'PENDING' && d.status !== 'CONFIRMED') {
            throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Only active appointments can be rescheduled.' });
          }
          oldStartAt = toIso(d.startAt);
          const oldStartMs = Date.parse(oldStartAt);
          if (nowMs >= oldStartMs - CANCELLATION_CUTOFF_MS) {
            throw new ApiError({
              status: 422,
              code: 'CANCELLATION_CUTOFF_PASSED',
              detail: 'Appointments cannot be rescheduled less than 2 hours before start time.',
            });
          }

          const oldEpochSec = Math.floor(oldStartMs / 1000);
          const oldDocLockId = typeof d.doctorLockId === 'string' && d.doctorLockId ? d.doctorLockId : `doc_${d.doctorId}_${oldEpochSec}`;
          const oldPatLockId = typeof d.patientLockId === 'string' && d.patientLockId ? d.patientLockId : `pat_${uid}_${oldEpochSec}`;
          const newDocLockId = `doc_${d.doctorId}_${newEpochSec}`;
          const newPatLockId = `pat_${uid}_${newEpochSec}`;
          const newDocLockRef = doc(db, 'slot_locks', newDocLockId);
          const newPatLockRef = doc(db, 'slot_locks', newPatLockId);

          if (oldEpochSec !== newEpochSec) {
            const [newDocLock, newPatLock] = await Promise.all([tx.get(newDocLockRef), tx.get(newPatLockRef)]);
            if (newDocLock.exists()) {
              throw new ApiError({ status: 409, code: 'SLOT_UNAVAILABLE', detail: 'New slot is already booked.' });
            }
            if (newPatLock.exists()) {
              throw new ApiError({ status: 409, code: 'PATIENT_TIME_CONFLICT', detail: 'You already have another appointment at that time.' });
            }
            tx.delete(doc(db, 'slot_locks', oldDocLockId));
            tx.delete(doc(db, 'slot_locks', oldPatLockId));
            tx.set(newDocLockRef, {
              kind: 'DOCTOR',
              doctorId: d.doctorId,
              appointmentId: apptId,
              startAt: newStartAt,
              endAt: newEndAt,
              epochSec: newEpochSec,
              createdAt: now,
            });
            tx.set(newPatLockRef, {
              kind: 'PATIENT',
              patientId: uid,
              doctorId: d.doctorId,
              appointmentId: apptId,
              startAt: newStartAt,
              endAt: newEndAt,
              epochSec: newEpochSec,
              createdAt: now,
            });
          }

          const history = Array.isArray(d.history) ? [...d.history] : [];
          history.push({
            id: generateId(),
            fromStatus: d.status,
            toStatus: 'PENDING',
            changedBy: uid,
            reason,
            oldStartAt,
            newStartAt,
            changedAt: now,
          });
          updatedData = {
            ...d,
            startAt: newStartAt,
            endAt: newEndAt,
            doctorLockId: newDocLockId,
            patientLockId: newPatLockId,
            status: 'PENDING',
            history,
            updatedAt: now,
          };
          tx.update(apptRef, {
            startAt: newStartAt,
            endAt: newEndAt,
            doctorLockId: newDocLockId,
            patientLockId: newPatLockId,
            status: 'PENDING',
            history,
            updatedAt: now,
          });
        });

        await createNotification(String(updatedData.doctorId), 'APPOINTMENT_RESCHEDULED', apptId, {
          patientName: user.fullName,
          startAt: newStartAt,
          timeZone,
        });
        await recordAuditLog(uid, 'PATIENT', 'APPOINTMENT_STATUS_CHANGED', 'appointment', apptId, {
          rescheduled: true,
          oldStartAt,
          newStartAt,
        });
        return (await buildAppointmentDetailDto(apptId, updatedData, { uid, role: user.role })) as T;
      }

      if ((action === 'complete' || action === 'no-show') && method === 'POST') {
        requireRole(user, 'DOCTOR');
        const targetStatus: AppointmentStatus = action === 'complete' ? 'COMPLETED' : 'NO_SHOW';
        const nowMs = Date.now();
        const now = new Date(nowMs).toISOString();
        let updatedData: DocumentData = {};
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(apptRef);
          if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const d = snap.data();
          if (d.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
          if (d.status !== 'CONFIRMED') {
            throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Only confirmed appointments can be completed.' });
          }
          if (nowMs < Date.parse(toIso(d.startAt))) {
            throw new ApiError({
              status: 422,
              code: 'APPOINTMENT_NOT_STARTED',
              detail: 'Appointment cannot be completed before its scheduled start time.',
            });
          }
          const history = Array.isArray(d.history) ? [...d.history] : [];
          history.push({
            id: generateId(),
            fromStatus: 'CONFIRMED',
            toStatus: targetStatus,
            changedBy: uid,
            reason: null,
            oldStartAt: null,
            newStartAt: null,
            changedAt: now,
          });
          updatedData = { ...d, status: targetStatus, history, updatedAt: now };
          tx.update(apptRef, { status: targetStatus, history, updatedAt: now });
        });
        await recordAuditLog(uid, 'DOCTOR', 'APPOINTMENT_STATUS_CHANGED', 'appointment', apptId, {
          from: 'CONFIRMED',
          to: targetStatus,
        });
        return (await buildAppointmentDetailDto(apptId, updatedData, { uid, role: user.role })) as T;
      }

      if (action === 'visit-note' && method === 'PUT') {
        requireRole(user, 'DOCTOR');
        const apptSnap = await getDoc(apptRef);
        if (!apptSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
        const appt = apptSnap.data();
        if (appt.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
        if (appt.status !== 'CONFIRMED' && appt.status !== 'COMPLETED') {
          throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Encounter notes require a confirmed or completed appointment.' });
        }
        const now = nowIso();
        const noteRef = doc(db, 'visit_notes', apptId);
        const existingNote = await getDoc(noteRef);
        const createdAt = existingNote.exists() ? toIso(existingNote.data().createdAt, now) : now;
        const noteDoc: VisitNoteDto = {
          id: apptId,
          appointmentId: apptId,
          doctorId: uid,
          doctorName: String(appt.doctorName ?? user.fullName),
          specialtyNameEn: String(appt.specialtyNameEn ?? ''),
          specialtyNameAr: String(appt.specialtyNameAr ?? ''),
          patientId: String(appt.patientId),
          patientName: String(appt.patientName ?? ''),
          appointmentStartAt: toIso(appt.startAt),
          chiefComplaint: String(body.chiefComplaint ?? '').trim(),
          diagnosis: toNullableStr(body.diagnosis),
          examination: toNullableStr(body.examination),
          assessment: String(body.assessment ?? '').trim(),
          plan: String(body.plan ?? '').trim(),
          vitalsBp: toNullableStr(body.vitalsBp),
          vitalsHeartRate: body.vitalsHeartRate != null ? Number(body.vitalsHeartRate) : null,
          vitalsTemperatureC: body.vitalsTemperatureC != null ? Number(body.vitalsTemperatureC) : null,
          followUpDate: toNullableStr(body.followUpDate),
          createdAt,
          updatedAt: now,
        };
        await setDoc(noteRef, noteDoc);
        await updateDoc(apptRef, { hasVisitNote: true, updatedAt: now });
        return noteDoc as T;
      }

      if (action === 'prescriptions' && method === 'POST') {
        requireRole(user, 'DOCTOR');
        const apptSnap = await getDoc(apptRef);
        if (!apptSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
        const appt = apptSnap.data();
        if (appt.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
        if (appt.status !== 'CONFIRMED' && appt.status !== 'COMPLETED') {
          throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Prescriptions require a confirmed or completed appointment.' });
        }

        const rawItems = Array.isArray(body.items) ? body.items : [];
        if (rawItems.length === 0) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Add at least one medication.' });
        }
        const rxId = generateId();
        const now = nowIso();
        const items: PrescriptionItemDto[] = rawItems.map((it, idx) => ({
          id: generateId(),
          medicationName: String(it.medicationName ?? '').trim(),
          dosage: String(it.dosage ?? '').trim(),
          frequency: String(it.frequency ?? '').trim(),
          route: (it.route ?? 'ORAL') as MedicationRoute,
          durationDays: it.durationDays != null ? Number(it.durationDays) : null,
          instructions: toNullableStr(it.instructions),
          position: idx,
        }));

        const rxDoc: PrescriptionDto = {
          id: rxId,
          appointmentId: apptId,
          doctorId: uid,
          doctorName: String(appt.doctorName ?? user.fullName),
          specialtyNameEn: String(appt.specialtyNameEn ?? ''),
          specialtyNameAr: String(appt.specialtyNameAr ?? ''),
          patientId: String(appt.patientId),
          patientName: String(appt.patientName ?? ''),
          notes: toNullableStr(body.notes),
          status: 'ACTIVE',
          issuedAt: now,
          updatedAt: now,
          items,
        };
        await setDoc(doc(db, 'prescriptions', rxId), rxDoc);
        await createNotification(String(appt.patientId), 'PRESCRIPTION_ISSUED', apptId, {
          doctorName: String(appt.doctorName ?? user.fullName),
        });
        await recordAuditLog(uid, 'DOCTOR', 'PRESCRIPTION_CREATED', 'prescription', rxId, {
          appointmentId: apptId,
        });
        return rxDoc as T;
      }

      if (action === 'review' && method === 'POST') {
        requireRole(user, 'PATIENT');
        const rating = Number(body.rating);
        if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Rating must be between 1 and 5.' });
        }
        const comment = toNullableStr(body.comment);
        const now = nowIso();
        const reviewRef = doc(db, 'reviews', apptId);
        let reviewDto!: ReviewDto;

        await runTransaction(db, async (tx) => {
          const [apptSnap, revSnap] = await Promise.all([tx.get(apptRef), tx.get(reviewRef)]);
          if (!apptSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
          const appt = apptSnap.data();
          if (appt.patientId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
          if (appt.status !== 'COMPLETED') {
            throw new ApiError({ status: 409, code: 'REVIEW_NOT_ALLOWED', detail: 'Only completed appointments can be reviewed.' });
          }
          if (revSnap.exists()) {
            throw new ApiError({ status: 409, code: 'REVIEW_NOT_ALLOWED', detail: 'You have already reviewed this visit.' });
          }

          const doctorId = String(appt.doctorId);
          const docRef = doc(db, 'doctors', doctorId);
          const docSnap = await tx.get(docRef);
          const oldTotal = docSnap.exists() ? Number(docSnap.data().totalReviews ?? 0) : 0;
          const oldAvg = docSnap.exists() ? Number(docSnap.data().averageRating ?? 0) : 0;
          const newTotal = oldTotal + 1;
          const newAvg = Number(((oldAvg * oldTotal + rating) / newTotal).toFixed(2));

          reviewDto = {
            id: apptId,
            appointmentId: apptId,
            doctorId,
            patientDisplayName: formatPatientDisplayName(user.fullName),
            rating,
            comment,
            createdAt: now,
          };

          tx.set(reviewRef, { ...reviewDto, patientId: uid, updatedAt: now });
          tx.update(apptRef, { hasReview: true, updatedAt: now });
          if (docSnap.exists()) {
            tx.update(docRef, {
              totalReviews: newTotal,
              averageRating: newAvg,
              updatedAt: now,
            });
          }
        });

        return reviewDto as T;
      }
    }

    const apptDetailMatch = pathname.match(/^\/api\/v1\/appointments\/([^/]+)$/);
    if (apptDetailMatch && method === 'GET') {
      const apptId = decodeURIComponent(apptDetailMatch[1]);
      const snap = await getDoc(doc(db, 'appointments', apptId));
      if (!snap.exists()) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Appointment not found.' });
      }
      const d = snap.data();
      if (user.role !== 'ADMIN' && d.patientId !== uid && d.doctorId !== uid) {
        throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'You do not have access to this appointment.' });
      }
      return (await buildAppointmentDetailDto(apptId, d, { uid, role: user.role })) as T;
    }

    const rxCancelMatch = pathname.match(/^\/api\/v1\/prescriptions\/([^/]+)\/cancel$/);
    if (rxCancelMatch && method === 'POST') {
      requireRole(user, 'DOCTOR');
      const rxId = decodeURIComponent(rxCancelMatch[1]);
      const rxRef = doc(db, 'prescriptions', rxId);
      const rxSnap = await getDoc(rxRef);
      if (!rxSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Prescription not found.' });
      const r = rxSnap.data();
      if (r.doctorId !== uid) throw new ApiError({ status: 403, code: 'FORBIDDEN', detail: 'Forbidden.' });
      if (r.status === 'CANCELLED') {
        throw new ApiError({ status: 409, code: 'INVALID_STATUS_TRANSITION', detail: 'Prescription is already cancelled.' });
      }
      const now = nowIso();
      await updateDoc(rxRef, { status: 'CANCELLED', updatedAt: now });
      await recordAuditLog(uid, 'DOCTOR', 'PRESCRIPTION_CANCELLED', 'prescription', rxId);
      return { ...r, id: rxId, status: 'CANCELLED', updatedAt: now } as PrescriptionDto as T;
    }

    // ==================== NOTIFICATIONS ====================
    if (pathname === '/api/v1/notifications/unread-count' && method === 'GET') {
      const snap = await getDocs(
        query(collection(db, 'notifications'), where('userId', '==', uid), where('read', '==', false)),
      );
      return { count: snap.size } as T;
    }

    if (pathname === '/api/v1/notifications' && method === 'GET') {
      const page = Number(params.get('page') ?? '0');
      const size = Number(params.get('size') ?? '15');
      const lang = getActiveLang();
      const snap = await getDocs(query(collection(db, 'notifications'), where('userId', '==', uid)));
      const list: NotificationDto[] = snap.docs
        .map((d) => {
          const x = d.data();
          const notifParams = (typeof x.params === 'object' && x.params !== null ? x.params : {}) as Record<string, unknown>;
          const fallback = buildBilingualNotificationText(String(x.type ?? ''), notifParams);
          const title =
            lang === 'ar'
              ? String(x.titleAr || x.title || fallback.titleAr)
              : String(x.titleEn || x.title || fallback.titleEn);
          const bodyText =
            lang === 'ar'
              ? String(x.bodyAr || x.body || fallback.bodyAr)
              : String(x.bodyEn || x.body || fallback.bodyEn);
          return {
            id: d.id,
            type: String(x.type ?? ''),
            appointmentId: toNullableStr(x.appointmentId),
            params: notifParams,
            title,
            body: bodyText,
            read: Boolean(x.read || x.readAt),
            readAt: x.readAt ? toIso(x.readAt) : null,
            createdAt: toIso(x.createdAt),
          };
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      return paginate(list, page, size) as T;
    }

    if (pathname === '/api/v1/notifications/read-all' && method === 'POST') {
      const snap = await getDocs(
        query(collection(db, 'notifications'), where('userId', '==', uid), where('read', '==', false)),
      );
      if (!snap.empty) {
        const now = nowIso();
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.update(d.ref, { read: true, readAt: now }));
        await batch.commit();
      }
      return { updated: snap.size } as T;
    }

    const notifReadMatch = pathname.match(/^\/api\/v1\/notifications\/([^/]+)\/read$/);
    if (notifReadMatch && method === 'POST') {
      const id = decodeURIComponent(notifReadMatch[1]);
      const ref = doc(db, 'notifications', id);
      const snap = await getDoc(ref);
      if (!snap.exists() || snap.data().userId !== uid) {
        throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Notification not found.' });
      }
      const now = nowIso();
      if (!snap.data().read) {
        await updateDoc(ref, { read: true, readAt: now });
      }
      return { id, read: true, readAt: now } as T;
    }

    // ==================== ADMIN CONSOLE ====================
    if (pathname.startsWith('/api/v1/admin/')) {
      requireRole(user, 'ADMIN');

      if (pathname === '/api/v1/admin/dashboard' && method === 'GET') {
        const [usersSnap, doctorsSnap, apptsSnap, specsSnap] = await Promise.all([
          getDocs(collection(db, 'users')),
          getDocs(collection(db, 'doctors')),
          getDocs(collection(db, 'appointments')),
          getDocs(collection(db, 'specialties')),
        ]);

        const usersList = usersSnap.docs.map((d) => d.data());
        const doctorsList = doctorsSnap.docs.map((d) => d.data());
        const apptsList = apptsSnap.docs.map((d) => d.data());

        const totalPatients = usersList.filter((u) => u.role === 'PATIENT').length;
        const approvedDoctors = doctorsList.filter((d) => d.approvalStatus === 'APPROVED').length;
        const pendingDoctors = doctorsList.filter((d) => d.approvalStatus === 'PENDING').length;
        const rejectedDoctors = doctorsList.filter((d) => d.approvalStatus === 'REJECTED').length;
        const activeSpecialties = specsSnap.docs.filter((s) => s.data().active === true).length;

        const statuses: AppointmentStatus[] = ['PENDING', 'CONFIRMED', 'REJECTED', 'CANCELLED', 'COMPLETED', 'NO_SHOW'];
        const appointmentsByStatus: Record<string, number> = {};
        for (const st of statuses) {
          appointmentsByStatus[st] = apptsList.filter((a) => a.status === st).length;
        }

        const growthMap = new Map<string, { patients: number; doctors: number; admins: number }>();
        for (const u of usersList) {
          const month = toIso(u.createdAt).slice(0, 7);
          if (!month) continue;
          const entry = growthMap.get(month) ?? { patients: 0, doctors: 0, admins: 0 };
          if (u.role === 'PATIENT') entry.patients += 1;
          else if (u.role === 'DOCTOR') entry.doctors += 1;
          else if (u.role === 'ADMIN') entry.admins += 1;
          growthMap.set(month, entry);
        }
        const monthlyUserGrowth: MonthlyGrowthPoint[] = [...growthMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-6)
          .map(([month, c]) => ({ month, ...c }));

        const dailyMap = new Map<string, number>();
        for (const a of apptsList) {
          const day = toIso(a.startAt).slice(0, 10);
          if (!day) continue;
          dailyMap.set(day, (dailyMap.get(day) ?? 0) + 1);
        }
        const dailyAppointmentActivity: DailyActivityPoint[] = [...dailyMap.entries()]
          .sort(([a], [b]) => a.localeCompare(b))
          .slice(-14)
          .map(([date, count]) => ({ date, count }));

        return {
          totalUsers: usersList.length,
          totalPatients,
          totalDoctors: doctorsList.length,
          approvedDoctors,
          pendingDoctors,
          rejectedDoctors,
          totalAppointments: apptsList.length,
          activeSpecialties,
          appointmentsByStatus,
          monthlyUserGrowth,
          dailyAppointmentActivity,
        } as DashboardResponse as T;
      }

      if (pathname === '/api/v1/admin/doctors' && method === 'GET') {
        const approvalStatus = params.get('approvalStatus') ?? '';
        const q = (params.get('query') ?? '').trim().toLowerCase();
        const page = Number(params.get('page') ?? '0');
        const size = Number(params.get('size') ?? '12');

        const [snap, usersSnap] = await Promise.all([
          getDocs(collection(db, 'doctors')),
          getDocs(collection(db, 'users')),
        ]);
        const usersById = new Map(usersSnap.docs.map((u) => [u.id, u.data()]));
        let list: AdminDoctorDto[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const u = usersById.get(docSnap.id);
          return {
            id: docSnap.id,
            email: String(d.email ?? u?.email ?? ''),
            fullName: String(d.fullName ?? u?.fullName ?? ''),
            phone: toNullableStr(d.phone ?? u?.phone),
            userStatus: (d.userStatus ?? u?.status ?? 'ACTIVE') as UserStatus,
            specialtyId: String(d.specialtyId ?? ''),
            specialtyNameEn: String(d.specialtyNameEn ?? ''),
            specialtyNameAr: String(d.specialtyNameAr ?? ''),
            licenseNumber: String(d.licenseNumber ?? ''),
            bio: toNullableStr(d.bio),
            yearsOfExperience: Number(d.yearsOfExperience ?? 0),
            consultationFee: Number(d.consultationFee ?? 0),
            clinicName: toNullableStr(d.clinicName),
            clinicAddress: toNullableStr(d.clinicAddress),
            approvalStatus: (d.approvalStatus ?? 'PENDING') as ApprovalStatus,
            rejectionReason: toNullableStr(d.rejectionReason),
            approvedAt: d.approvedAt ? toIso(d.approvedAt) : null,
            timeZone: String(d.timeZone ?? 'Africa/Cairo'),
            slotDurationMinutes: Number(d.slotDurationMinutes ?? 30),
            hasPhoto: Boolean(d.hasPhoto ?? u?.hasPhoto),
            averageRating: Number(d.averageRating ?? 0),
            totalReviews: Number(d.totalReviews ?? 0),
            createdAt: toIso(d.createdAt),
          };
        });

        if (approvalStatus) {
          list = list.filter((d) => d.approvalStatus === approvalStatus);
        }
        if (q) {
          list = list.filter((d) =>
            [d.fullName, d.email, d.licenseNumber, d.specialtyNameEn, d.specialtyNameAr]
              .filter(Boolean)
              .some((v) => String(v).toLowerCase().includes(q)),
          );
        }
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return paginate(list, page, size) as T;
      }

      const adminDocActionMatch = pathname.match(/^\/api\/v1\/admin\/doctors\/([^/]+)\/(approve|reject)$/);
      if (adminDocActionMatch && method === 'POST') {
        const doctorId = decodeURIComponent(adminDocActionMatch[1]);
        const action = adminDocActionMatch[2];
        const docRef = doc(db, 'doctors', doctorId);
        const docSnap = await getDoc(docRef);
        if (!docSnap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Doctor not found.' });
        const now = nowIso();

        if (action === 'approve') {
          await updateDoc(docRef, {
            approvalStatus: 'APPROVED',
            rejectionReason: null,
            approvedAt: now,
            approvedBy: uid,
            updatedAt: now,
          });
          await updateDoc(doc(db, 'users', doctorId), {
            doctorApprovalStatus: 'APPROVED',
            doctorRejectionReason: null,
            updatedAt: now,
          });
          const photoRef = doc(db, 'user_photos', doctorId);
          const photoSnap = await getDoc(photoRef);
          if (photoSnap.exists()) {
            await updateDoc(photoRef, { isPublicDoctor: true, updatedAt: now });
          }
          await createNotification(doctorId, 'DOCTOR_APPROVED', null, {});
          await recordAuditLog(uid, 'ADMIN', 'DOCTOR_APPROVED', 'doctor', doctorId);
          return { id: doctorId, approvalStatus: 'APPROVED' } as T;
        } else {
          const reason = String(body.reason ?? '').trim();
          if (reason.length < 3) {
            throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Rejection reason must be at least 3 characters.' });
          }
          await updateDoc(docRef, {
            approvalStatus: 'REJECTED',
            rejectionReason: reason,
            updatedAt: now,
          });
          await updateDoc(doc(db, 'users', doctorId), {
            doctorApprovalStatus: 'REJECTED',
            doctorRejectionReason: reason,
            updatedAt: now,
          });
          const photoRef = doc(db, 'user_photos', doctorId);
          const photoSnap = await getDoc(photoRef);
          if (photoSnap.exists()) {
            await updateDoc(photoRef, { isPublicDoctor: false, updatedAt: now });
          }
          await createNotification(doctorId, 'DOCTOR_REJECTED', null, { reason });
          await recordAuditLog(uid, 'ADMIN', 'DOCTOR_REJECTED', 'doctor', doctorId, { reason });
          return { id: doctorId, approvalStatus: 'REJECTED', rejectionReason: reason } as T;
        }
      }

      if (pathname === '/api/v1/admin/users' && method === 'GET') {
        const q = (params.get('query') ?? '').trim().toLowerCase();
        const roleFilter = params.get('role') ?? '';
        const statusFilter = params.get('status') ?? '';
        const page = Number(params.get('page') ?? '0');
        const size = Number(params.get('size') ?? '15');

        const snap = await getDocs(collection(db, 'users'));
        let list = snap.docs.map((d) => docToUserDto(d.id, d.data()));
        if (roleFilter) list = list.filter((u) => u.role === roleFilter);
        if (statusFilter) list = list.filter((u) => u.status === statusFilter);
        if (q) {
          list = list.filter((u) =>
            [u.fullName, u.email, u.phone].filter(Boolean).some((v) => String(v).toLowerCase().includes(q)),
          );
        }
        list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return paginate(list, page, size) as T;
      }

      if (pathname === '/api/v1/admin/users/admins' && method === 'POST') {
        const fullName = String(body.fullName ?? '').trim();
        const email = String(body.email ?? '').trim().toLowerCase();
        const password = String(body.password ?? '');
        if (fullName.length < 2) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Full name must be at least 2 characters.' });
        }
        validatePasswordOrThrow(password);

        const secondaryAuth = getSecondaryFirebaseAuth();
        let newUid = '';
        try {
          const cred = await createUserWithEmailAndPassword(secondaryAuth, email, password);
          newUid = cred.user.uid;
        } finally {
          await signOut(secondaryAuth).catch(() => {});
        }

        const now = nowIso();
        const userDoc = {
          id: newUid,
          email,
          role: 'ADMIN',
          status: 'ACTIVE',
          fullName,
          phone: toNullableStr(body.phone),
          preferredLanguage: body.preferredLanguage === 'ar' ? 'ar' : 'en',
          hasPhoto: false,
          doctorApprovalStatus: null,
          doctorRejectionReason: null,
          createdAt: now,
          updatedAt: now,
        };
        await setDoc(doc(db, 'users', newUid), userDoc);
        await recordAuditLog(uid, 'ADMIN', 'ADMIN_CREATED', 'user', newUid, { email });
        return docToUserDto(newUid, userDoc) as T;
      }

      const userStatusMatch = pathname.match(/^\/api\/v1\/admin\/users\/([^/]+)\/(activate|deactivate)$/);
      if (userStatusMatch && method === 'POST') {
        const targetId = decodeURIComponent(userStatusMatch[1]);
        const nextStatus: UserStatus = userStatusMatch[2] === 'activate' ? 'ACTIVE' : 'INACTIVE';
        if (targetId === uid && nextStatus === 'INACTIVE') {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'You cannot deactivate your own administrator account.' });
        }
        const targetRef = doc(db, 'users', targetId);
        const snap = await getDoc(targetRef);
        if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'User not found.' });
        const now = nowIso();
        await updateDoc(targetRef, { status: nextStatus, updatedAt: now });
        if (snap.data().role === 'DOCTOR') {
          const docRef = doc(db, 'doctors', targetId);
          const dSnap = await getDoc(docRef);
          if (dSnap.exists()) {
            await updateDoc(docRef, { userStatus: nextStatus, updatedAt: now });
          }
        }
        await recordAuditLog(
          uid,
          'ADMIN',
          nextStatus === 'ACTIVE' ? 'USER_ACTIVATED' : 'USER_DEACTIVATED',
          'user',
          targetId,
        );
        const updated = await getDoc(targetRef);
        return docToUserDto(targetId, updated.data()!) as T;
      }

      if (pathname === '/api/v1/admin/specialties' && method === 'GET') {
        const snap = await getDocs(collection(db, 'specialties'));
        const list: SpecialtyDto[] = snap.docs
          .map((d) => {
            const x = d.data();
            return {
              id: d.id,
              nameEn: String(x.nameEn ?? ''),
              nameAr: String(x.nameAr ?? ''),
              descriptionEn: toNullableStr(x.descriptionEn),
              descriptionAr: toNullableStr(x.descriptionAr),
              active: Boolean(x.active),
              createdAt: toIso(x.createdAt),
            };
          })
          .sort((a, b) => a.nameEn.localeCompare(b.nameEn));
        return list as T;
      }

      if (pathname === '/api/v1/admin/specialties' && method === 'POST') {
        const nameEn = String(body.nameEn ?? '').trim();
        const nameAr = String(body.nameAr ?? '').trim();
        if (!nameEn || !nameAr) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Both English and Arabic specialty names are required.' });
        }
        const id = generateId();
        const now = nowIso();
        const item: SpecialtyDto = {
          id,
          nameEn,
          nameAr,
          descriptionEn: toNullableStr(body.descriptionEn),
          descriptionAr: toNullableStr(body.descriptionAr),
          active: body.active !== false,
          createdAt: now,
        };
        await setDoc(doc(db, 'specialties', id), { ...item, updatedAt: now });
        return item as T;
      }

      const adminSpecMatch = pathname.match(/^\/api\/v1\/admin\/specialties\/([^/]+)$/);
      if (adminSpecMatch && method === 'PUT') {
        const id = decodeURIComponent(adminSpecMatch[1]);
        const ref = doc(db, 'specialties', id);
        const snap = await getDoc(ref);
        if (!snap.exists()) throw new ApiError({ status: 404, code: 'NOT_FOUND', detail: 'Specialty not found.' });
        const nameEn = String(body.nameEn ?? snap.data().nameEn ?? '').trim();
        const nameAr = String(body.nameAr ?? snap.data().nameAr ?? '').trim();
        if (!nameEn || !nameAr) {
          throw new ApiError({ status: 400, code: 'VALIDATION_ERROR', detail: 'Both English and Arabic specialty names are required.' });
        }
        const now = nowIso();
        const updated: SpecialtyDto = {
          id,
          nameEn,
          nameAr,
          descriptionEn: toNullableStr(body.descriptionEn),
          descriptionAr: toNullableStr(body.descriptionAr),
          active: Boolean(body.active),
          createdAt: toIso(snap.data().createdAt, now),
        };
        await updateDoc(ref, {
          nameEn,
          nameAr,
          descriptionEn: updated.descriptionEn,
          descriptionAr: updated.descriptionAr,
          active: updated.active,
          updatedAt: now,
        });
        return updated as T;
      }

      if (adminSpecMatch && method === 'DELETE') {
        const id = decodeURIComponent(adminSpecMatch[1]);
        const docsUsingSpec = await getDocs(query(collection(db, 'doctors'), where('specialtyId', '==', id)));
        if (!docsUsingSpec.empty) {
          throw new ApiError({
            status: 409,
            code: 'SPECIALTY_IN_USE',
            detail: 'This specialty is assigned to existing doctors. Deactivate it instead of deleting.',
          });
        }
        await deleteDoc(doc(db, 'specialties', id));
        return undefined as T;
      }

      if (pathname === '/api/v1/admin/appointments' && method === 'GET') {
        const statusFilter = params.get('status') ?? '';
        const page = Number(params.get('page') ?? '0');
        const size = Number(params.get('size') ?? '15');

        const snap = await getDocs(collection(db, 'appointments'));
        let items = snap.docs.map((d) => docToAppointmentSummary(d.id, d.data()));
        if (statusFilter) {
          items = items.filter((a) => a.status === statusFilter);
        }
        items.sort((a, b) => b.startAt.localeCompare(a.startAt));
        return paginate(items, page, size) as T;
      }

      const adminCancelMatch = pathname.match(/^\/api\/v1\/admin\/appointments\/([^/]+)\/cancel$/);
      if (adminCancelMatch && method === 'POST') {
        const apptId = decodeURIComponent(adminCancelMatch[1]);
        return firebaseApiRequest<T>(`/api/v1/appointments/${encodeURIComponent(apptId)}/cancel`, {
          method: 'POST',
          body,
        });
      }

      if (pathname === '/api/v1/admin/audit-logs' && method === 'GET') {
        const actionFilter = params.get('action') ?? '';
        const page = Number(params.get('page') ?? '0');
        const size = Number(params.get('size') ?? '25');
        const snap = await getDocs(collection(db, 'audit_logs'));
        let items: AuditLogDto[] = snap.docs.map((d) => {
          const x = d.data();
          return {
            id: d.id,
            actorId: toNullableStr(x.actorId),
            actorRole: toNullableStr(x.actorRole),
            action: String(x.action ?? ''),
            entityType: toNullableStr(x.entityType),
            entityId: toNullableStr(x.entityId),
            details: toNullableStr(x.details),
            ipAddress: toNullableStr(x.ipAddress),
            createdAt: toIso(x.createdAt),
          };
        });
        if (actionFilter) {
          items = items.filter((l) => l.action === actionFilter);
        }
        items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        return paginate(items, page, size) as T;
      }
    }

    throw new ApiError({
      status: 404,
      code: 'NOT_FOUND',
      detail: `Unsupported endpoint: ${method} ${pathname}`,
    });
  } catch (err) {
    throw mapFirebaseAuthError(err, 'Request failed');
  }
}
