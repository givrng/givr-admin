import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import axios from "axios";
import {
  Calendar,
  CheckCircle,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  ExternalLink,
  Loader2,
  MapPin,
  RefreshCcw,
  User,
  X,
  XCircle,
} from "lucide-react";
import useAuthFetch from "../hooks/useAuthFetch";
import { useAlert } from "../hooks/useAlert";
import type { InitiativeDto, InitiativeReviewRequest, InitiativeReviewStatus, PagedModelInitiativeDto } from "../types";

/**
 * Review queue for initiatives created by verified individuals.
 * New initiatives are saved as drafts with reviewStatus "Pending"; an admin approves or rejects each one
 * with a reason, and the backend emails that reason to the creator. Approved drafts can then be published.
 */

// Drafts only: the list endpoint filters by initiative status, so review state is filtered here
const PAGE_SIZE = 100;
const REASON_MAX = 500;
const REASON_MIN_REJECT = 10;

type Tab = "Pending" | "Approved" | "Rejected";
const TABS: { key: Tab; label: string }[] = [
  { key: "Pending", label: "Awaiting review" },
  { key: "Approved", label: "Approved" },
  { key: "Rejected", label: "Rejected" },
];

// Legacy drafts can have no review status; they still need a decision
const reviewStateOf = (initiative: InitiativeDto): InitiativeReviewStatus => initiative.reviewStatus ?? "Pending";

const REJECT_TEMPLATES = [
  "The description doesn't explain clearly what the initiative is or who it helps. Please add more detail and resubmit.",
  "The video doesn't show or explain the initiative. Please upload a short video that introduces it.",
  "The dates or application deadline don't work (for example, the deadline is after the start date). Please correct them.",
  "This initiative asks for money, which Givr doesn't support. Please list only skills, services or items.",
  "The address or location is incomplete. Please add where volunteers should go.",
];
const APPROVE_DEFAULT = "Your initiative has been approved. You can now publish it so volunteers can find it.";

const formatDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
};

const creatorName = (initiative: InitiativeDto) => {
  const person = initiative.creator?.individual;
  const name = [person?.firstname, person?.middleName, person?.lastname].filter(Boolean).join(" ").trim();
  return name || initiative.creator?.organization?.name || "Unknown creator";
};

const errorMessage = (error: unknown, fallback: string) => {
  if (axios.isAxiosError(error)) {
    const data = error.response?.data as { message?: unknown; error?: unknown } | undefined;
    if (typeof data?.message === "string" && data.message.trim()) return data.message;
    if (error.response?.status === 403) return "Your admin session has expired. Please sign in again.";
  }
  return fallback;
};

export function InitiativesPage() {
  const { api } = useAuthFetch();
  const { alertMessage, AlertDialog } = useAlert({ variant: "primary" });

  const [initiatives, setInitiatives] = useState<InitiativeDto[]>([]);
  const [totalDrafts, setTotalDrafts] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState<Tab>("Pending");
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [reviewing, setReviewing] = useState<{ initiative: InitiativeDto; approve: boolean } | null>(null);

  const load = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const { data } = await api.get<PagedModelInitiativeDto>(`/verifications/initiatives?status=DRAFT&pageNum=0&pageSize=${PAGE_SIZE}&_t=${Date.now()}`);
      setInitiatives(data.content ?? []);
      setTotalDrafts(data.page?.totalElements ?? data.content?.length ?? 0);
    } catch (error) {
      setLoadError(errorMessage(error, "We couldn't load initiatives. Please try again."));
    } finally {
      setIsLoading(false);
    }
  }, [api]);

  useEffect(() => { void load(); }, [load]);

  const counts = useMemo(() => {
    const result: Record<Tab, number> = { Pending: 0, Approved: 0, Rejected: 0 };
    initiatives.forEach((initiative) => { result[reviewStateOf(initiative)] += 1; });
    return result;
  }, [initiatives]);

  // Oldest first in the queue, so nobody waits longest; newest first elsewhere
  const visible = useMemo(() => {
    const list = initiatives.filter((initiative) => reviewStateOf(initiative) === tab);
    const time = (i: InitiativeDto) => new Date(i.createdAt ?? 0).getTime();
    return list.sort((a, b) => (tab === "Pending" ? time(a) - time(b) : time(b) - time(a)));
  }, [initiatives, tab]);

  const submitReview = async (initiative: InitiativeDto, approve: boolean, reason: string) => {
    const body: InitiativeReviewRequest = { projectId: initiative.id, isApproved: approve, reason };
    await api.patch(`/verifications/initiatives/${initiative.id}/review`, body);
    // Reflect the decision straight away, then sync with the server
    setInitiatives((current) => current.map((item) => item.id === initiative.id ? { ...item, reviewStatus: approve ? "Approved" : "Rejected" } : item));
    setReviewing(null);
    void load();
    void alertMessage(approve
      ? `"${initiative.title}" was approved. The creator has been notified and can now publish it.`
      : `"${initiative.title}" was rejected. Your reason is included in the email to the creator.`);
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-700"><ClipboardList className="h-5 w-5" /></span>
          <div>
            <h2 className="text-lg font-bold text-slate-900">Initiative review</h2>
            <p className="text-xs text-slate-500 sm:text-sm">Approve or reject initiatives before creators can publish them. Your reason is emailed to the creator.</p>
          </div>
        </div>
        <button type="button" onClick={() => void load()} disabled={isLoading} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
          <RefreshCcw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div role="tablist" aria-label="Review state" className="mb-4 flex flex-wrap gap-2">
        {TABS.map(({ key, label }) => (
          <button
            key={key}
            role="tab"
            type="button"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`rounded-full px-4 py-1.5 text-sm font-semibold transition ${tab === key ? "bg-blue-600 text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"}`}
          >
            {label} <span className={`ml-1 rounded-full px-1.5 text-xs ${tab === key ? "bg-white/25" : "bg-white"}`}>{counts[key]}</span>
          </button>
        ))}
      </div>

      {totalDrafts > initiatives.length && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">Showing the first {initiatives.length} of {totalDrafts} drafts.</p>
      )}

      {loadError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-700">
          {loadError}
          <div><button type="button" onClick={() => void load()} className="mt-3 font-semibold underline">Try again</button></div>
        </div>
      ) : isLoading && initiatives.length === 0 ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500"><Loader2 className="h-5 w-5 animate-spin" /> Loading initiatives…</div>
      ) : visible.length === 0 ? (
        <div className="flex flex-col items-center py-16 text-center text-slate-400">
          <ClipboardList className="mb-3 h-12 w-12 opacity-30" />
          <p className="text-sm font-medium">{tab === "Pending" ? "All caught up. No initiatives are waiting for review." : `No ${tab.toLowerCase()} drafts.`}</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {visible.map((initiative) => (
            <InitiativeRow
              key={initiative.id}
              initiative={initiative}
              expanded={expandedId === initiative.id}
              onToggle={() => setExpandedId((current) => current === initiative.id ? null : initiative.id)}
              onApprove={() => setReviewing({ initiative, approve: true })}
              onReject={() => setReviewing({ initiative, approve: false })}
            />
          ))}
        </ul>
      )}

      {reviewing && (
        <ReviewDialog
          initiative={reviewing.initiative}
          approve={reviewing.approve}
          onCancel={() => setReviewing(null)}
          onSubmit={(reason) => submitReview(reviewing.initiative, reviewing.approve, reason)}
        />
      )}
      <AlertDialog />
    </section>
  );
}

const STATUS_BADGE: Record<InitiativeReviewStatus, string> = {
  Pending: "border-amber-200 bg-amber-50 text-amber-700",
  Approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  Rejected: "border-red-200 bg-red-50 text-red-700",
};

const InitiativeRow: React.FC<{
  initiative: InitiativeDto;
  expanded: boolean;
  onToggle: () => void;
  onApprove: () => void;
  onReject: () => void;
}> = ({ initiative, expanded, onToggle, onApprove, onReject }) => {
  const state = reviewStateOf(initiative);
  const detailsId = `initiative-details-${initiative.id}`;
  return (
    <li className="rounded-xl border border-slate-200">
      <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">{initiative.title}</h3>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-bold ${STATUS_BADGE[state]}`}>{state === "Pending" ? "Awaiting review" : state}</span>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1"><User className="h-3 w-3" /> {creatorName(initiative)}</span>
            {initiative.location?.state && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" /> {[initiative.location.lga, initiative.location.state].filter(Boolean).join(", ")}</span>}
            <span className="inline-flex items-center gap-1"><Calendar className="h-3 w-3" /> {formatDate(initiative.startDate)} – {formatDate(initiative.endDate)}</span>
            <span>Submitted {formatDate(initiative.createdAt)}</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={onToggle} aria-expanded={expanded} aria-controls={detailsId} className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />} Details
          </button>
          {state !== "Rejected" && (
            <button type="button" onClick={onReject} className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm font-bold text-red-700 hover:bg-red-100">
              <XCircle className="h-4 w-4" /> Reject
            </button>
          )}
          {state !== "Approved" && (
            <button type="button" onClick={onApprove} className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-bold text-white hover:bg-emerald-700">
              <CheckCircle className="h-4 w-4" /> Approve
            </button>
          )}
        </div>
      </div>
      {expanded && <InitiativeDetails id={detailsId} initiative={initiative} />}
    </li>
  );
};

const Detail: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-xs font-semibold uppercase tracking-wide text-slate-400">{label}</dt>
    <dd className="mt-0.5 text-sm text-slate-700">{children}</dd>
  </div>
);

const InitiativeDetails: React.FC<{ id: string; initiative: InitiativeDto }> = ({ id, initiative }) => {
  // The backend stores need names in lower case, so only the name is capitalised
  const capitalise = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const needs = [
    ...(initiative.services ?? []).map((need) => `${capitalise(need.resource)} · ${need.quantity} ${need.quantity === 1 ? "person" : "people"}`),
    ...(initiative.items ?? []).map((need) => `${capitalise(need.resource)} × ${need.quantity}`),
  ];
  const video = initiative.media?.mediaUrl;
  return (
    <div id={id} className="grid gap-5 border-t border-slate-100 bg-slate-50/60 p-4 lg:grid-cols-[1fr_20rem]">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2"><Detail label="Description"><span className="whitespace-pre-line">{initiative.description || "—"}</span></Detail></div>
        <Detail label="Category">{initiative.categories?.join(", ") || "—"}</Detail>
        <Detail label="Address">{initiative.address || "—"}</Detail>
        <Detail label="Application deadline">{formatDate(initiative.applicationDeadline)}</Detail>
        <Detail label="Daily hours">{initiative.attendanceHours?.from && initiative.attendanceHours?.to ? `${initiative.attendanceHours.from} – ${initiative.attendanceHours.to}` : "—"}</Detail>
        <Detail label="Maximum volunteers">{initiative.maxVolunteers ?? "—"}</Detail>
        <Detail label="Skills wanted">{initiative.requiredSkills?.length ? initiative.requiredSkills.join(", ") : "—"}</Detail>
        <div className="sm:col-span-2">
          <Detail label="Needs">
            {needs.length ? (
              <ul className="mt-1 flex flex-wrap gap-1.5">{needs.map((need) => <li key={need} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 ring-1 ring-slate-200">{need}</li>)}</ul>
            ) : "—"}
          </Detail>
        </div>
        {initiative.specialRequirements && <div className="sm:col-span-2"><Detail label="Special requirements">{initiative.specialRequirements}</Detail></div>}
      </dl>
      <div className="space-y-3">
        {video ? (
          <video src={video} controls preload="metadata" className="aspect-video w-full rounded-lg bg-black" aria-label={`Video for ${initiative.title}`} />
        ) : (
          <p className="rounded-lg border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">No video attached</p>
        )}
        {initiative.projectFlierUrl && (
          <a href={initiative.projectFlierUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm font-semibold text-blue-700 hover:underline">
            Open flier <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
};

/** Approve/reject with a reason. The reason is what the creator reads in the notification email */
const ReviewDialog: React.FC<{
  initiative: InitiativeDto;
  approve: boolean;
  onCancel: () => void;
  onSubmit: (reason: string) => Promise<void>;
}> = ({ initiative, approve, onCancel, onSubmit }) => {
  const [reason, setReason] = useState(approve ? APPROVE_DEFAULT : "");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const titleId = useId();
  const reasonId = useId();
  const minLength = approve ? 1 : REASON_MIN_REJECT;
  const trimmed = reason.trim();

  useEffect(() => {
    textareaRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape" && !submitting) onCancel(); };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = previousOverflow; window.removeEventListener("keydown", onKey); };
  }, [onCancel, submitting]);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (trimmed.length < minLength) {
      setError(approve ? "Add a short message for the creator." : `Give the creator a reason of at least ${REASON_MIN_REJECT} characters, so they know what to fix.`);
      textareaRef.current?.focus();
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      await onSubmit(trimmed);
    } catch (submitError) {
      setError(errorMessage(submitError, approve ? "We couldn't approve this initiative. Please try again." : "We couldn't reject this initiative. Please try again."));
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 sm:items-center sm:p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !submitting) onCancel(); }}>
      <form role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={handleSubmit} className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-2xl bg-white shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-lg font-bold text-slate-900">{approve ? "Approve initiative" : "Reject initiative"}</h2>
            <p className="truncate text-sm text-slate-500">{initiative.title} · {creatorName(initiative)}</p>
          </div>
          <button type="button" onClick={onCancel} disabled={submitting} aria-label="Close" className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><X className="h-5 w-5" /></button>
        </div>

        <div className="space-y-4 px-5 py-4">
          {!approve && (
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Common reasons</p>
              <div className="flex flex-wrap gap-1.5">
                {REJECT_TEMPLATES.map((template) => (
                  <button
                    key={template}
                    type="button"
                    onClick={() => { setReason(template); setError(""); textareaRef.current?.focus(); }}
                    className="rounded-full border border-slate-200 px-2.5 py-1 text-left text-xs text-slate-700 hover:border-blue-300 hover:bg-blue-50"
                  >
                    {template.split(".")[0]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor={reasonId} className="block text-sm font-semibold text-slate-800">
              {approve ? "Message to the creator" : "Reason for rejection"} <span className="text-red-600">*</span>
            </label>
            <p className="mb-2 text-xs text-slate-500">
              {approve ? "Included in the approval email." : "The creator sees this in the rejection email, so say what to change."}
            </p>
            <textarea
              id={reasonId}
              ref={textareaRef}
              rows={5}
              maxLength={REASON_MAX}
              value={reason}
              onChange={(event) => { setReason(event.target.value); setError(""); }}
              aria-invalid={Boolean(error)}
              aria-describedby={`${reasonId}-count`}
              placeholder={approve ? "" : "e.g. The video doesn't explain the initiative. Please upload a short video that introduces it."}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-200"
            />
            <p id={`${reasonId}-count`} className="mt-1 text-right text-xs text-slate-400">{reason.length}/{REASON_MAX}</p>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          </div>

          {trimmed && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Email preview</p>
              <p className="mt-1 text-sm text-slate-700">
                Your initiative <strong>“{initiative.title}”</strong>{approve ? " was approved." : " was not approved."}
              </p>
              <p className="mt-1 whitespace-pre-line text-sm text-slate-700"><span className="font-semibold">{approve ? "Message" : "Reason"}:</span> {trimmed}</p>
              <p className="mt-2 text-[11px] text-slate-400">The email's exact wording comes from the backend template.</p>
            </div>
          )}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-slate-100 px-5 py-4 sm:flex-row sm:justify-end">
          <button type="button" onClick={onCancel} disabled={submitting} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={submitting} className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-bold text-white disabled:opacity-60 ${approve ? "bg-emerald-600 hover:bg-emerald-700" : "bg-red-600 hover:bg-red-700"}`}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {approve ? "Approve and notify creator" : "Reject and send reason"}
          </button>
        </div>
      </form>
    </div>
  );
};
