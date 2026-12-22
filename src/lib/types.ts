// ============================================================
// PINE HILLS CMS 2026 — Core types
// All-in-one Campus Management System
// Pine Hills Institute of Nursing and Allied Health Sciences
// Real-data edition — roles mirror the management structure:
//   Supreme MD (Harmain Ghani) · HR · Admission · Accounts · Principal
// ============================================================

export type Role =
  | "SUPREME_MD"
  | "HR"
  | "ADMISSION"
  | "ACCOUNTS"
  | "PRINCIPAL"
  | "TEACHER"
  | "STUDENT"
  | "PARENT";

export const ROLE_LABELS: Record<Role, string> = {
  SUPREME_MD: "Supreme MD",
  HR: "HR",
  ADMISSION: "Admission Officer",
  ACCOUNTS: "Accounts",
  PRINCIPAL: "Principal",
  TEACHER: "Teacher",
  STUDENT: "Student",
  PARENT: "Parent",
};

/** Every management account the Supreme MD can manage in Settings */
export const MANAGEMENT_ROLES: Role[] = ["SUPREME_MD", "HR", "ADMISSION", "ACCOUNTS", "PRINCIPAL"];

export interface User {
  id: string;
  email: string;
  name: string;
  role: Role;
  passwordHash: string;
  salt: string;
  rollNo?: string; // for STUDENT
  designation?: string;
  avatar?: string;
  active?: boolean; // management accounts can be disabled by the MD
  permissions?: string[]; // head keys granted by the Supreme MD (empty = all)
  createdAt?: string;
}

export type StudentStatus = "Enrolled" | "New Admission" | "Graduated" | "Suspended";

export interface Student {
  id: string;
  rollNo: string;
  name: string;
  fatherName: string;
  program: string;
  semester: string;
  gender: "Male" | "Female";
  phone: string;
  guardianPhone: string;
  email: string;
  address: string;
  status: StudentStatus;
  admissionDate: string; // yyyy-mm-dd
  source?: "ERP" | "Entry Test" | "Manual";
  erpToken?: string; // PH-26xxxx-xxxx token from the ERP
  subjects?: string[]; // enrolled subjects / majors
  resultNote?: string;
}

export type StaffCategory = "Lecturer" | "Class Four" | "Guard" | "Administration" | "Other";

export interface Staff {
  id: string;
  empCode: string;
  name: string;
  designation: string;
  category: StaffCategory;
  department: string;
  phone: string;
  email: string;
  salary: number; // whole PKR
  joinDate: string;
  status: "Active" | "On Leave" | "Resigned";
  /** true while HR has not yet filled the real name — record is a numbered placeholder */
  placeholder?: boolean;
}

export interface AttendanceRecord {
  id: string;
  studentId: string;
  date: string; // yyyy-mm-dd
  status: "PRESENT" | "ABSENT" | "LEAVE" | "LATE";
  method?: "Manual" | "ZKTeco";
  deviceId?: string;
}

export interface StaffAttendance {
  id: string;
  staffId: string;
  date: string;
  status: "PRESENT" | "ABSENT" | "LEAVE" | "LATE";
  inTime?: string;
  outTime?: string;
  method?: "Manual" | "ZKTeco";
}

export interface LeaveApp {
  id: string;
  applicantName: string;
  applicantType: "Student" | "Staff";
  reason: string;
  fromDate: string;
  toDate: string;
  status: "Pending" | "Approved" | "Rejected";
  appliedAt: string;
}

export interface Course {
  id: string;
  code: string;
  name: string;
  program: string;
  semester: string;
  teacherName: string;
  credits: number;
}

export interface McqQuestion {
  q: string;
  options: string[];
  answer: number; // 0-based index
}

export interface Test {
  id: string;
  title: string;
  subject: string;
  program: string;
  semester: string;
  topic: string;
  durationMin: number;
  questions: McqQuestion[];
  aiGenerated: boolean;
  createdBy: string;
  createdAt: string;
  status: "Draft" | "Published" | "Closed";
}

export interface TestResult {
  id: string;
  testId: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  score: number; // correct count
  total: number;
  submittedAt: string;
}

/** A real result pulled live from the Pine Hills Entry Test software */
export interface EntryTestResult {
  id: string;
  referenceNumber: string;
  fullName: string;
  fatherName: string;
  rollNumber: string;
  cnicMasked: string;
  whatsapp: string;
  score: number;
  percentage: number;
  totalMarks: number;
  attempted: number;
  submittedAt?: string;
  sections?: { section: string; score: number; total: number; correct: number; attempted: number }[];
  syncedAt: string;
}

export interface FeeHead {
  id: string;
  name: string;
  code: string; // short ledger code e.g. ADM, TUI
  description: string;
  defaultAmount: number; // whole PKR
  active: boolean;
  createdAt: string;
}

export interface Fee {
  id: string;
  studentId: string;
  studentName: string;
  rollNo: string;
  program: string;
  title: string;
  headId?: string; // link to a FeeHead
  type: "Admission" | "Tuition" | "Exam" | "Hostel" | "Transport" | "Other";
  amount: number; // whole PKR
  discount: number;
  month: string; // yyyy-mm
  dueDate: string;
  status: "PAID" | "PENDING" | "OVERDUE";
  method?: "Cash" | "Bank Transfer" | "JazzCash" | "EasyPaisa";
  receiptNo?: string;
  paidAt?: string;
  createdAt: string;
  source?: "ERP" | "CMS"; // ERP-synced entries are immutable here
}

export interface Expense {
  id: string;
  category: string;
  itemName: string;
  amount: number;
  note?: string;
  spentOn: string; // yyyy-mm-dd
  createdAt: string;
  source?: "ERP" | "CMS";
  erpId?: string;
}

/** Live mirror of the Phin-ERP vault (income + expenses) */
export interface ErpSyncState {
  lastSyncAt?: string;
  lastError?: string;
  autoSync: boolean;
  incomeTotal: number;
  expenseTotal: number;
  entriesSynced: number;
}

export interface ZkDevice {
  id: string;
  name: string;
  serial: string;
  ip: string;
  location: string;
  kind: "Fingerprint" | "Face" | "Fingerprint + Face";
  status: "Online" | "Offline" | "Pending";
  lastSync?: string;
  enrolledCount: number;
}

export interface RecruitmentJob {
  id: string;
  title: string;
  category: StaffCategory;
  department: string;
  openings: number;
  applicants: number;
  status: "Open" | "Interviewing" | "Closed";
  postedAt: string;
  note?: string;
}

export interface Vendor {
  id: string;
  name: string;
  category: string;
  phone: string;
  email: string;
  note: string;
}

export interface InventoryItem {
  id: string;
  item: string;
  category: string;
  qty: number;
  unit: string;
  minQty: number;
  location: string;
}

export interface TimetableSlot {
  id: string;
  program: string;
  semester: string;
  day: "Mon" | "Tue" | "Wed" | "Thu" | "Fri";
  start: string; // "09:00"
  end: string;
  subject: string;
  teacher: string;
  room: string;
}

export interface SyllabusPlan {
  id: string;
  program: string;
  semester: string;
  subject: string;
  week: number;
  topic: string;
  status: "Planned" | "In Progress" | "Done";
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  audience: "ALL" | "STUDENTS" | "STAFF";
  pinned: boolean;
  author: string;
  createdAt: string;
}

export interface SmsLog {
  id: string;
  channel: "SMS" | "WHATSAPP";
  recipient: string;
  message: string;
  status: "Sent" | "Queued" | "Failed";
  createdAt: string;
}

export interface Visitor {
  id: string;
  name: string;
  phone: string;
  purpose: string;
  personToMeet: string;
  checkIn: string;
  checkOut?: string;
}

export interface HostelRoom {
  id: string;
  roomNo: string;
  block: string;
  capacity: number;
  occupied: number;
  status: "Available" | "Full" | "Maintenance";
}

export interface TransportRoute {
  id: string;
  name: string;
  vehicleNo: string;
  driver: string;
  phone: string;
  seats: number;
  stops: string;
}

export interface Notification {
  id: string;
  title: string;
  body: string;
  type: "info" | "success" | "warning" | "fee" | "exam";
  read: boolean;
  createdAt: string;
}

export interface CmsSettings {
  theme: "light" | "dark" | "system";
  moduleAccess: Partial<Record<Role, string[]>>; // head keys; missing = full access
  accountsUpdatedAt?: string;
}

export interface DBData {
  users: User[];
  students: Student[];
  staff: Staff[];
  staffAttendance: StaffAttendance[];
  zkDevices: ZkDevice[];
  recruitment: RecruitmentJob[];
  attendance: AttendanceRecord[];
  leaves: LeaveApp[];
  courses: Course[];
  tests: Test[];
  testResults: TestResult[];
  entryTests: EntryTestResult[];
  entryTestSync?: { lastSyncAt?: string; lastError?: string };
  fees: Fee[];
  expenses: Expense[];
  erpSync: ErpSyncState;
  feeHeads: FeeHead[];
  vendors: Vendor[];
  inventory: InventoryItem[];
  timetable: TimetableSlot[];
  syllabus: SyllabusPlan[];
  announcements: Announcement[];
  smsLogs: SmsLog[];
  visitors: Visitor[];
  hostel: HostelRoom[];
  transport: TransportRoute[];
  notifications: Notification[];
  settings: CmsSettings;
  meta: { seededAt: string; version: number };
}

// ------------------------------------------------------------
// REAL academic catalog — programs & subjects as published by
// pinehills.edu.pk (KMU-affiliated curricula) + the ERP registry.
// ------------------------------------------------------------
export const PROGRAMS = [
  "BS Nursing (Generic)",
  "Post RN BSN",
  "Certified Nursing Assistant (CNA)",
  "Lady Health Visitor (LHV)",
  "BS Anesthesia Technology",
  "BS Radiology Technology",
  "BS Surgical Technology",
  "B-Pharmacy",
] as const;

export const PROGRAM_META: Record<string, { years: string; faculty: "Nursing" | "Allied Health Sciences" }> = {
  "BS Nursing (Generic)": { years: "4 Years", faculty: "Nursing" },
  "Post RN BSN": { years: "2 Years", faculty: "Nursing" },
  "Certified Nursing Assistant (CNA)": { years: "2 Years", faculty: "Nursing" },
  "Lady Health Visitor (LHV)": { years: "2 Years", faculty: "Nursing" },
  "BS Anesthesia Technology": { years: "4 Years", faculty: "Allied Health Sciences" },
  "BS Radiology Technology": { years: "4 Years", faculty: "Allied Health Sciences" },
  "BS Surgical Technology": { years: "4 Years", faculty: "Allied Health Sciences" },
  "B-Pharmacy": { years: "5 Years", faculty: "Allied Health Sciences" },
};

/** Subjects & majors per program (KMU-affiliated curriculum, pinehills.edu.pk) */
export const SUBJECTS: Record<string, string[]> = {
  "BS Nursing (Generic)": [
    "Anatomy & Physiology", "Biochemistry", "Fundamentals of Nursing", "Behavioral Sciences",
    "Microbiology", "Pharmacology", "Community Medicine", "Medical-Surgical Nursing",
    "Child Health Nursing", "Maternal & Newborn Health", "Mental Health Nursing",
    "Nursing Research", "Nursing Ethics", "Epidemiology", "Health Assessment",
    "English & Communication", "Islamic Studies / Pak Studies", "Computer Applications",
  ],
  "Post RN BSN": [
    "Behavioral Psychology", "Community Health Nursing", "Teaching-Learning Principles",
    "Introduction to Nursing Research", "Pathophysiology", "Nursing Ethics",
    "Nursing Leadership & Management", "Health Assessment", "Clinical Practicum",
  ],
  "Certified Nursing Assistant (CNA)": [
    "Fundamentals of Nursing", "Personal Hygiene & Grooming", "Vital Signs",
    "Infection Control", "Patient Safety", "Nutrition & Diet Therapy",
    "Basic Pharmacology", "First Aid & Emergency Care",
  ],
  "Lady Health Visitor (LHV)": [
    "Community Midwifery", "Antenatal Care", "Normal Deliveries", "Postnatal Care",
    "Newborn Care", "Family Planning", "Immunization", "Maternal Nutrition", "Communication Skills",
  ],
  "BS Anesthesia Technology": [
    "Human Anatomy", "Physiology", "Biochemistry", "Pharmacology",
    "Principles of Anesthesia", "Anesthesia Equipment", "Clinical Anesthesia Technology",
    "Monitoring & Instrumentation", "Airway Management", "Regional Anesthesia",
    "ICU & Emergency Care", "Sterilization & Infection Control",
  ],
  "BS Radiology Technology": [
    "Human Anatomy", "Physiology", "Radiation Physics", "Radiographic Techniques",
    "Radiographic Positioning I", "Radiographic Positioning II", "CT Scan Technology",
    "MRI Technology", "Ultrasound Imaging", "Radiation Protection", "Quality Assurance",
  ],
  "BS Surgical Technology": [
    "Human Anatomy", "Physiology", "Surgical Instruments", "Sterilization Techniques",
    "Operating Room Technology", "Surgical Procedures I", "Surgical Procedures II",
    "First Aid & Emergency Care", "Biomedical Waste Management",
  ],
  "B-Pharmacy": [
    "Pharmaceutics", "Pharmaceutical Chemistry", "Pharmacognosy", "Pharmacology",
    "Pharmacy Practice", "Physiology", "Biochemistry", "Dispensing Pharmacy",
    "Pharmaceutical Mathematics",
  ],
};

export const SEMESTERS = ["1st", "2nd", "3rd", "4th", "5th", "6th", "7th", "8th"] as const;
export const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri"] as const;

/** Module head keys used for permissions in Settings (Supreme MD) */
export const MODULE_KEYS = [
  "dashboard", "students", "staff", "exams", "attendance", "finance",
  "heads", "reports", "lms", "comms", "campus", "settings",
] as const;
export type ModuleKey = (typeof MODULE_KEYS)[number];
export const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: "Dashboard", students: "Students", staff: "Staff & HR",
  exams: "AI & Exams", attendance: "Attendance", finance: "Fees & Finance",
  heads: "Fee Heads", reports: "Reports & PDFs", lms: "LMS & Timetable",
  comms: "Communication", campus: "Campus Ops", settings: "Settings",
};
