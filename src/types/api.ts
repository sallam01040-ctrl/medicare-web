export type Role = 'PATIENT' | 'DOCTOR' | 'ADMIN';
export type UserStatus = 'ACTIVE' | 'INACTIVE';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER' | 'PREFER_NOT_TO_SAY';
export type BloodType =
  | 'A_POS'
  | 'A_NEG'
  | 'B_POS'
  | 'B_NEG'
  | 'AB_POS'
  | 'AB_NEG'
  | 'O_POS'
  | 'O_NEG'
  | 'UNKNOWN';
export type AllergySeverity = 'MILD' | 'MODERATE' | 'SEVERE';
export type ConditionStatus = 'ACTIVE' | 'CHRONIC' | 'MANAGED' | 'RESOLVED';
export type MedicationRoute =
  | 'ORAL'
  | 'TOPICAL'
  | 'INHALED'
  | 'INJECTION'
  | 'SUBLINGUAL'
  | 'RECTAL'
  | 'OPHTHALMIC'
  | 'OTHER';
export type AppointmentStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED'
  | 'NO_SHOW';
export type CancelledBy = 'PATIENT' | 'DOCTOR' | 'ADMIN';
export type PrescriptionStatus = 'ACTIVE' | 'CANCELLED';

export interface FieldErrorDetail {
  field: string;
  message: string;
}

export interface ProblemDetail {
  type?: string;
  title?: string;
  status: number;
  detail: string;
  instance?: string;
  code?: string;
  errors?: FieldErrorDetail[];
  requestId?: string;
}

export interface PageResponse<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface UserDto {
  id: string;
  email: string;
  role: Role;
  status: UserStatus;
  fullName: string;
  phone: string | null;
  preferredLanguage: 'en' | 'ar';
  hasPhoto: boolean;
  doctorApprovalStatus: ApprovalStatus | null;
  doctorRejectionReason: string | null;
  createdAt: string;
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  expiresInSeconds: number;
  user: UserDto;
}

export interface SpecialtyDto {
  id: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string | null;
  descriptionAr: string | null;
  active: boolean;
  createdAt: string;
}

export interface DoctorScheduleDto {
  id?: string;
  dayOfWeek: number;
  startTime: string;
  endTime: string;
}

export interface DoctorTimeOffDto {
  id: string;
  startAt: string;
  endAt: string;
  reason: string | null;
  createdAt: string;
}

export interface AvailableSlotDto {
  startAt: string;
  endAt: string;
  localDate: string;
  localStartTime: string;
  localEndTime: string;
}

export interface DoctorSlotsResponse {
  doctorId: string;
  timeZone: string;
  slotDurationMinutes: number;
  slots: AvailableSlotDto[];
}

export interface DoctorSummaryDto {
  id: string;
  fullName: string;
  clinicName: string | null;
  clinicAddress: string | null;
  specialtyId: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  yearsOfExperience: number;
  consultationFee: number;
  approvalStatus: ApprovalStatus;
  timeZone: string;
  slotDurationMinutes: number;
  hasPhoto: boolean;
  averageRating: number;
  totalReviews: number;
}

export interface PublicDoctorDetailDto {
  id: string;
  fullName: string;
  bio: string | null;
  clinicName: string | null;
  clinicAddress: string | null;
  specialtyId: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  yearsOfExperience: number;
  consultationFee: number;
  timeZone: string;
  slotDurationMinutes: number;
  hasPhoto: boolean;
  averageRating: number;
  totalReviews: number;
  schedules: DoctorScheduleDto[];
}

export interface MyDoctorProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredLanguage: 'en' | 'ar';
  licenseNumber: string;
  bio: string | null;
  clinicName: string | null;
  clinicAddress: string | null;
  specialtyId: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  yearsOfExperience: number;
  consultationFee: number;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  timeZone: string;
  slotDurationMinutes: number;
  hasPhoto: boolean;
  averageRating: number;
  totalReviews: number;
  createdAt: string;
}

export interface PatientProfileDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredLanguage: 'en' | 'ar';
  hasPhoto: boolean;
  dateOfBirth: string | null;
  gender: Gender | null;
  bloodType: BloodType | null;
  heightCm: number | null;
  weightKg: number | null;
  address: string | null;
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  createdAt: string;
}

export interface MedicalConditionDto {
  id: string;
  name: string;
  description: string | null;
  diagnosedOn: string | null;
  status: ConditionStatus;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientAllergyDto {
  id: string;
  substance: string;
  reaction: string | null;
  severity: AllergySeverity;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PatientMedicationDto {
  id: string;
  name: string;
  dosage: string;
  frequency: string;
  route: MedicationRoute;
  startDate: string | null;
  endDate: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PatientClinicalSummaryDto {
  patient: PatientProfileDto;
  conditions: MedicalConditionDto[];
  allergies: PatientAllergyDto[];
  medications: PatientMedicationDto[];
}

export interface AppointmentSummaryDto {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  clinicName: string | null;
  doctorTimeZone: string;
  consultationFee: number | null;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  reason: string;
  hasVisitNote: boolean;
  hasReview: boolean;
  createdAt: string;
}

export interface StatusHistoryDto {
  id: string;
  fromStatus: string | null;
  toStatus: string;
  changedBy: string | null;
  reason: string | null;
  oldStartAt: string | null;
  newStartAt: string | null;
  changedAt: string;
}

export interface VisitNoteSummaryDto {
  id: string;
  chiefComplaint: string;
  diagnosis: string | null;
  examination: string | null;
  assessment: string;
  plan: string;
  vitalsBp: string | null;
  vitalsHeartRate: number | null;
  vitalsTemperatureC: number | null;
  followUpDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionItemDto {
  id: string;
  medicationName: string;
  dosage: string;
  frequency: string;
  route: MedicationRoute;
  durationDays: number | null;
  instructions: string | null;
  position?: number;
}

export interface PrescriptionSummaryDto {
  id: string;
  status: PrescriptionStatus;
  notes: string | null;
  issuedAt: string;
  items: PrescriptionItemDto[];
}

export interface ReviewSummaryDto {
  id: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface AppointmentDetailDto {
  id: string;
  patientId: string;
  patientName: string;
  patientEmail: string;
  patientPhone: string | null;
  doctorId: string;
  doctorName: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  clinicName: string | null;
  clinicAddress: string | null;
  doctorTimeZone: string;
  consultationFee: number;
  startAt: string;
  endAt: string;
  status: AppointmentStatus;
  reason: string;
  symptoms: string | null;
  symptomsStartedOn: string | null;
  notes: string | null;
  rejectionReason: string | null;
  cancellationReason: string | null;
  cancelledBy: CancelledBy | null;
  createdAt: string;
  updatedAt: string;
  history: StatusHistoryDto[];
  visitNote: VisitNoteSummaryDto | null;
  prescriptions: PrescriptionSummaryDto[];
  review: ReviewSummaryDto | null;
}

export interface VisitNoteDto {
  id: string;
  appointmentId: string;
  doctorId: string;
  doctorName: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  patientId: string;
  patientName: string;
  appointmentStartAt: string | null;
  chiefComplaint: string;
  diagnosis: string | null;
  examination: string | null;
  assessment: string;
  plan: string;
  vitalsBp: string | null;
  vitalsHeartRate: number | null;
  vitalsTemperatureC: number | null;
  followUpDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PrescriptionDto {
  id: string;
  appointmentId: string;
  doctorId: string;
  doctorName: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  patientId: string;
  patientName: string;
  notes: string | null;
  status: PrescriptionStatus;
  issuedAt: string;
  updatedAt: string;
  items: PrescriptionItemDto[];
}

export interface ReviewDto {
  id: string;
  appointmentId: string;
  doctorId: string;
  patientDisplayName: string;
  rating: number;
  comment: string | null;
  createdAt: string;
}

export interface DoctorReviewsResponse {
  averageRating: number;
  totalReviews: number;
  reviews: PageResponse<ReviewDto>;
}

export interface NotificationDto {
  id: string;
  type: string;
  appointmentId: string | null;
  params: Record<string, unknown>;
  title: string;
  body: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface MonthlyGrowthPoint {
  month: string;
  patients: number;
  doctors: number;
  admins: number;
}

export interface DailyActivityPoint {
  date: string;
  count: number;
}

export interface DashboardResponse {
  totalUsers: number;
  totalPatients: number;
  totalDoctors: number;
  approvedDoctors: number;
  pendingDoctors: number;
  rejectedDoctors: number;
  totalAppointments: number;
  activeSpecialties: number;
  appointmentsByStatus: Record<string, number>;
  monthlyUserGrowth: MonthlyGrowthPoint[];
  dailyAppointmentActivity: DailyActivityPoint[];
}

export interface AdminDoctorDto {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  userStatus: UserStatus;
  specialtyId: string;
  specialtyNameEn: string;
  specialtyNameAr: string;
  licenseNumber: string;
  bio: string | null;
  yearsOfExperience: number;
  consultationFee: number;
  clinicName: string | null;
  clinicAddress: string | null;
  approvalStatus: ApprovalStatus;
  rejectionReason: string | null;
  approvedAt: string | null;
  timeZone: string;
  slotDurationMinutes: number;
  hasPhoto: boolean;
  averageRating: number;
  totalReviews: number;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorId: string | null;
  actorRole: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
}
