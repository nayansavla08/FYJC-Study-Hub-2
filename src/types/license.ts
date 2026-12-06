export type LicenseStatus = 'AWAITING' | 'ACTIVATED' | 'REJECTED' | 'DEACTIVATED';

export interface StudentLicenseView {
  status: LicenseStatus;
  licenseKey: string;
  validTill: string;
}

export interface AdminStudentLicenseRecord {
  studentId: string;
  name: string;
  email: string;
  rollNo: string;
  division: string;
  phone: string;
  profileCompleted: boolean;
  approvalStatus: 'pending' | 'approved' | 'rejected';
  isBlocked: boolean;
  status: LicenseStatus;
  licenseKey: string;
  validTill: string;
  approvedAt: string | null;
  updatedAt: string | null;
  createdAt: string | null;
}

export type LicenseAuditAction =
  | 'APPROVE'
  | 'REJECT'
  | 'DEACTIVATE'
  | 'ACTIVATE'
  | 'UPDATE_VALID_TILL';

export interface LicenseAuditLogRecord {
  id: string;
  adminId?: string;
  adminEmail: string;
  action: LicenseAuditAction;
  targetStudentId?: string;
  targetStudentName: string;
  targetStudentEmail: string;
  details: string;
  createdAt: string;
}
