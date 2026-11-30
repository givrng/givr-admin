import type { JSX } from "react";

export type ReviewStatus = "Pending" | "Approved" | "Rejected";
export type AdminRole = "SUPER_ADMIN" | "ADMIN";
export type IdType =  "DL"|"vNIN"|"VOTER_CARD"|"PASSPORT"
export type VerificationStatus = "VERIFIED" | "UNVERIFIED" | "AUTOMATIC_VERIFICATION_FAILED" | "AUTOMATIC_VERIFICATION_SUCCEEDED"|"AUTOMATIC_VERIFICATION_PENDING"|"PENDING";
export interface OrganizationFields {
  organizationName: string;
  address: string;
  cacRegNumber: string;

  idNumber:string;
  idType: IdType;
  contactFullName:string;
  contactDateOfBirth:string;
  verificationStatus:string;
  remark:string;
}
export type ButtonVariant = 'primary' | 'secondary' | 'outline'| 'green'|'disabled'|'void'|'danger';
export interface ButtonProps {
  children: React.ReactNode;
  variant: ButtonVariant;
  onClick?: (E?:React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
}
export interface Organization {
  id: string;
  name: string;
  submitted: OrganizationFields;
  cacDocumentImageUrl: string;
  reviewStatus: ReviewStatus;
  reviewNote?: string;
}

export interface AuthUser {
  email: string;
  role: AdminRole;
}

export interface AuthState {
  user: AuthUser | null;
  token: string | null;
}

export interface AuthContextValue extends AuthState {
  login: (token: string) => void;
  logout: () => void;
}

export interface MetricCardProps {
  label: string;
  value: number;
  icon: JSX.Element;
  active:boolean;
  setActive: ()=>void;
}

// Verification review: individuals and organizations come from different endpoints with different shapes,
// so both are turned into a VerificationItem (see src/verifications.ts) and the page renders that.
export type VerificationKind = "Individual" | "Organization";

export interface DetailRow {
  label: string;
  value: string;
}

export interface VerificationItem {
  /** Unique within one kind; used for selection */
  id: string;
  /** Sent as sessionId to POST /admin/review and PATCH /admin/review/{sessionId}/retry */
  sessionId: number;
  kind: VerificationKind;
  name: string;
  reviewStatus: ReviewStatus;
  reviewNote?: string;
  details: DetailRow[];
  document?: { title: string; url: string; alt: string };
}

/** GET /admin/verifications/individual (VolunteerVerificationSessionDto) */
export interface IndividualVerificationSessionDto {
  verificationSessionId: number;
  idType?: string;
  idNumber?: string;
  firstname?: string;
  middleName?: string;
  lastname?: string;
  individualLogo?: string;
  remark?: string;
  dateOfBirth?: string;
  verificationStatus?: VerificationStatus;
}

export interface PagedModel<T> {
  content: T[];
  page: PageMeta;
}

export interface QueueItemProps {
  item: VerificationItem;
  isActive: boolean;
  onSelect: (id: string) => void;
}

export interface SubmittedDetailsListProps {
  rows: DetailRow[];
}

export interface ComparisonPanelProps {
  title: string;
  rows: DetailRow[];
}

export interface CacDocumentPanelProps {
  title: string;
  imageUrl: string;
  alt: string;
  onPreview: () => void;
}

export interface ComparisonModalProps {
  isOpen: boolean;
  item: VerificationItem;
  onClose: () => void;
}

export interface ReviewActionsProps {
  approveLabel: string;
  note: string;
  onNoteChange: (nextValue: string) => void;
  onApprove: () => void;
  onFlag: () => void;
  onRetry: ()=> void;
}

export interface LoginProps{
  email:string;
  otp:string;
}

export interface ReviewProps{
  reviewId:string;
  review:string;
  isApproved:boolean;
}

// Certificate-related types
export interface CertificateDto {
  certId: string;
  certUrl: string;
  organizationName: string;
  projectTitle: string;
  issuedAt: string;
}

export interface PageMeta {
  size: number;
  number: number;
  totalElements: number;
  totalPages: number;
}

export interface ParticipationDto {
  id: number;
  status: string;
  project: {
    id: number;
    title: string;
    organization?: {
      name: string;
    };
    endDate: string;
  };
  volunteer: {
    firstname?: string;
    middleName?: string;
    lastname?: string;
    email?: string;
    profileUrl?: string;
    location?: {
      state: string;
      lga: string;
    };
  };
  reviewable?: boolean;
  reason?: string;
  endDate?: string;
}

export interface PagedModelParticipationDto {
  content: ParticipationDto[];
  page: PageMeta;
}

export interface BatchCertificateRequest {
  participants: number[];
}

// Initiative review (GET /admin/verifications/initiatives, PATCH /admin/verifications/initiatives/{id}/review)
export type InitiativeReviewStatus = "Pending" | "Approved" | "Rejected";

export interface InitiativeNeed {
  resource: string;
  quantity: number;
}

export interface InitiativeDto {
  id: number;
  title: string;
  description?: string;
  categories?: string[];
  status: string;
  reviewStatus?: InitiativeReviewStatus | null;
  location?: { state?: string; lga?: string };
  address?: string;
  startDate?: string;
  endDate?: string;
  applicationDeadline?: string;
  attendanceHours?: { from?: string; to?: string };
  maxVolunteers?: number;
  requiredSkills?: string[];
  specialRequirements?: string;
  items?: InitiativeNeed[];
  services?: InitiativeNeed[];
  media?: { mediaType?: string; mediaUrl?: string } | null;
  projectFlierUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  creator?: {
    individual?: { volunteerId?: string; firstname?: string; middleName?: string; lastname?: string } | null;
    organization?: { name?: string } | null;
  } | null;
}

export interface PagedModelInitiativeDto {
  content: InitiativeDto[];
  page: PageMeta;
}

/** Body of PATCH /admin/verifications/initiatives/{projectId}/review. `reason` is required (min 1) and is emailed to the creator */
export interface InitiativeReviewRequest {
  projectId: number;
  isApproved: boolean;
  reason: string;
}
