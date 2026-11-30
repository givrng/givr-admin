import type { AxiosInstance } from "axios";
import type {
  DetailRow,
  IndividualVerificationSessionDto,
  Organization,
  PagedModel,
  ReviewStatus,
  VerificationItem,
  VerificationKind,
} from "./types";

/** Statuses the review queue filters by (the `status` query parameter of both list endpoints) */
export const REVIEW_STATUSES: ReviewStatus[] = ["Pending", "Approved", "Rejected"];
const PAGE_SIZE = 100;

const ID_TYPE_LABELS: Record<string, string> = {
  NIN: "NIN",
  vNIN: "Virtual NIN",
  DL: "Driver's licence",
  VOTER_CARD: "Voter's card",
  PASSPORT: "International passport",
};

const AUTOMATIC_STATUS_LABELS: Record<string, string> = {
  VERIFIED: "Verified",
  UNVERIFIED: "Not verified",
  PENDING: "Paid, awaiting review",
  AUTOMATIC_VERIFICATION_PENDING: "Automatic check pending",
  AUTOMATIC_VERIFICATION_SUCCEEDED: "Automatic check passed",
  AUTOMATIC_VERIFICATION_FAILED: "Automatic check failed",
};

const text = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : String(value));
const label = (map: Record<string, string>, value?: string | null) => (value ? map[value] ?? value : "—");

export function fromIndividual(dto: IndividualVerificationSessionDto, reviewStatus: ReviewStatus): VerificationItem {
  const name = [dto.firstname, dto.middleName, dto.lastname].filter(Boolean).join(" ") || "Unnamed individual";
  const details: DetailRow[] = [
    { label: "Full name", value: name },
    { label: "Date of birth", value: text(dto.dateOfBirth) },
    { label: "Identification type", value: label(ID_TYPE_LABELS, dto.idType) },
    { label: "Identification number", value: text(dto.idNumber) },
    { label: "Automatic verification status", value: label(AUTOMATIC_STATUS_LABELS, dto.verificationStatus) },
    { label: "Automatic verification remark", value: text(dto.remark) },
  ];
  return {
    id: `individual-${dto.verificationSessionId}`,
    sessionId: dto.verificationSessionId,
    kind: "Individual",
    name,
    // The individual DTO has no review status; the list was requested for this status, so that's what it is
    reviewStatus,
    details,
    document: dto.individualLogo ? { title: "Photo provided", url: dto.individualLogo, alt: `Photo provided by ${name}` } : undefined,
  };
}

export function fromOrganization(dto: Organization, reviewStatus: ReviewStatus): VerificationItem {
  const f = dto.submitted ?? ({} as Organization["submitted"]);
  const details: DetailRow[] = [
    { label: "Organization name", value: text(f.organizationName) },
    { label: "Address", value: text(f.address) },
    { label: "CAC registration number", value: text(f.cacRegNumber) },
    { label: "Contact full name", value: text(f.contactFullName) },
    { label: "Contact date of birth", value: text(f.contactDateOfBirth) },
    { label: "Identification type", value: label(ID_TYPE_LABELS, f.idType) },
    { label: "Identification number", value: text(f.idNumber) },
    { label: "Automatic verification status", value: label(AUTOMATIC_STATUS_LABELS, f.verificationStatus) },
    { label: "Automatic verification remark", value: text(f.remark) },
  ];
  return {
    id: `organization-${dto.id}`,
    sessionId: Number(dto.id),
    kind: "Organization",
    name: dto.name || f.organizationName || "Unnamed organization",
    reviewStatus: dto.reviewStatus ?? reviewStatus,
    reviewNote: dto.reviewNote,
    details,
    document: dto.cacDocumentImageUrl
      ? { title: "CAC document", url: dto.cacDocumentImageUrl, alt: `CAC registration document for ${dto.name}` }
      : undefined,
  };
}

export type VerificationQueue = Record<ReviewStatus, { items: VerificationItem[]; total: number }>;

/**
 * Loads every status for one kind at once, so the Pending/Approved/Flagged counts are the server's totals
 * and switching status needs no refetch.
 *   Individuals:   GET /admin/verifications/individual?status=…
 *   Organizations: GET /admin/verifications/organization?status=…
 */
export async function loadVerificationQueue(api: AxiosInstance, kind: VerificationKind): Promise<VerificationQueue> {
  const path = kind === "Individual" ? "/verifications/individual" : "/verifications/organization";
  const pages = await Promise.all(
    REVIEW_STATUSES.map((status) =>
      api.get<PagedModel<IndividualVerificationSessionDto | Organization>>(path, {
        params: { status, pageNum: 0, pageSize: PAGE_SIZE, _t: Date.now() },
      }),
    ),
  );
  const queue = {} as VerificationQueue;
  REVIEW_STATUSES.forEach((status, index) => {
    const data = pages[index].data;
    const content = Array.isArray(data?.content) ? data.content : [];
    queue[status] = {
      items: content.map((dto) =>
        kind === "Individual"
          ? fromIndividual(dto as IndividualVerificationSessionDto, status)
          : fromOrganization(dto as Organization, status),
      ),
      total: data?.page?.totalElements ?? content.length,
    };
  });
  return queue;
}
