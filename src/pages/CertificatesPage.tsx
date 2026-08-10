import { useEffect, useState, useCallback } from "react";
import type {
  ParticipationDto,
  PagedModelParticipationDto,
  BatchCertificateRequest,
} from "../types";
import useAuthFetch from "../hooks/useAuthFetch";
import { useConfirmAsk } from "../hooks/useConfirm";
import { useAlert } from "../hooks/useAlert";
import { PageLoader } from "../icon/icons";
import {
  Award,
  CheckCircle,
  CheckSquare,
  Square,
  User,
  MapPin,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileCheck,
  Search,
  X,
} from "lucide-react";

const PAGE_SIZE = 30;

export function CertificatesPage() {
  const {api} = useAuthFetch();
  const { confirmAsk, ConfirmDialog } = useConfirmAsk();
  const { alertMessage, AlertDialog } = useAlert({});

  const [participants, setParticipants] = useState<ParticipationDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isApproving, setIsApproving] = useState(false);
  const [pageMeta, setPageMeta] = useState({
    number: 0,
    totalElements: 0,
    totalPages: 0,
  });
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [searchQuery, setSearchQuery] = useState("");

  const fetchPendingCertificates = useCallback(
    async (page: number) => {
      try {
        setIsLoading(true);
        const response = await api.get<PagedModelParticipationDto>(
          `/certificate/pending?page=${page}&size=${PAGE_SIZE}&_t=${Date.now()}`
        );
        const data = response.data;

        if (data.content.length === 0 && data.page.number > 0) {
          const previousPage = data.page.number - 1;
          const previousResponse = await api.get<PagedModelParticipationDto>(
            `/certificate/pending?page=${previousPage}&size=${PAGE_SIZE}&_t=${Date.now()}`
          );
          setParticipants(previousResponse.data.content);
          setPageMeta(previousResponse.data.page);
        } else {
          setParticipants(data.content);
          setPageMeta(data.page);
        }

        setSelectedIds(new Set());
      } catch {
        alertMessage("Failed to load pending certificates.");
      } finally {
        setIsLoading(false);
      }
    },
    [api, alertMessage]
  );

  useEffect(() => {
    fetchPendingCertificates(currentPage);
  }, [currentPage, fetchPendingCertificates]);

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    const filtered = getFilteredParticipants();
    if (filtered.every((p) => selectedIds.has(p.id))) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filtered.forEach((p) => next.delete(p.id));
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        filtered.forEach((p) => next.add(p.id));
        return next;
      });
    }
  };

  const approveSingle = async (participantId: number) => {
    const confirmed = await confirmAsk({
      question:
        "Issue certificate to this volunteer? This action cannot be undone.",
      trueAnswer: "Approve",
      falseAnswer: "Cancel",
    });
    if (!confirmed) return;

    // Optimistic removal — immediately remove from pending UI
    setParticipants((prev) => prev.filter((p) => p.id !== participantId));
    setPageMeta((prev) => ({
      ...prev,
      totalElements: Math.max(0, prev.totalElements - 1),
    }));

    try {
      setIsApproving(true);
      await api.patch(`/certificate/${participantId}/approve`);
      // Re-fetch to sync with server reality
      await fetchPendingCertificates(currentPage);
      alertMessage("Certificate issued successfully.");
    } catch {
      // Roll back optimistic removal on failure
      await fetchPendingCertificates(currentPage);
      alertMessage("Failed to approve certificate.");
    } finally {
      setIsApproving(false);
    }
  };

  const approveBatch = async () => {
    if (selectedIds.size === 0) return;

    // Capture values BEFORE optimistic removal and set clearing
    const count = selectedIds.size;
    const idsToApprove = Array.from(selectedIds);

    const confirmed = await confirmAsk({
      question: `Issue certificates to ${count} volunteer${count > 1 ? "s" : ""}? This cannot be undone.`,
      trueAnswer: "Approve All",
      falseAnswer: "Cancel",
    });
    if (!confirmed) return;

    // Optimistic removal — immediately remove approved items from pending UI
    const approvedSet = new Set(idsToApprove);
    setParticipants((prev) => prev.filter((p) => !approvedSet.has(p.id)));
    setPageMeta((prev) => ({
      ...prev,
      totalElements: Math.max(0, prev.totalElements - count),
    }));
    setSelectedIds(new Set());

    try {
      setIsApproving(true);
      const body: BatchCertificateRequest = {
        participants: idsToApprove,
      };

      if (count === 1) {
        await api.patch(`/certificate/${body.participants[0]}/approve`);
      } else {
        await api.patch("/certificate/approve", body);
      }

      // Re-fetch to sync with server reality
      await fetchPendingCertificates(currentPage);
      alertMessage(
        `${count} certificate${count > 1 ? "s" : ""} issued successfully.`
      );
    } catch {
      // Roll back optimistic removal on failure
      await fetchPendingCertificates(currentPage);
      alertMessage("Failed to approve certificates in batch.");
    } finally {
      setIsApproving(false);
    }
  };

  const getFilteredParticipants = () => {
    if (!searchQuery.trim()) return participants;
    const q = searchQuery.toLowerCase();
    return participants.filter(
      (p) =>
        `${p.volunteer.firstname || ""} ${p.volunteer.lastname || ""}`
          .toLowerCase()
          .includes(q) ||
        p.project.title.toLowerCase().includes(q) ||
        (p.volunteer.email || "").toLowerCase().includes(q)
    );
  };

  const formatDate = (dateStr: string) => {
    return new Date(dateStr).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  const filtered = getFilteredParticipants();
  const allFilteredSelected =
    filtered.length > 0 && filtered.every((p) => selectedIds.has(p.id));

  return (
    <div className="min-h-[70vh]">
      {(isLoading || isApproving) && (
        <PageLoader message={isApproving ? "Processing..." : undefined} />
      )}
      <ConfirmDialog />
      <AlertDialog />

      {/* ====== HEADER ====== */}
      <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 sm:h-11 sm:w-11">
            <Award className="h-5 w-5 text-amber-600 sm:h-6 sm:w-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight sm:text-xl">
              Certificate Management
            </h2>
            <p className="text-xs text-slate-500 sm:text-sm">
              {pageMeta.totalElements} pending certificate
              {pageMeta.totalElements !== 1 ? "s" : ""} awaiting approval
            </p>
          </div>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-slate-200 py-2.5 pl-9 pr-9 text-sm shadow-sm transition-colors focus:border-amber-400 focus:ring-2 focus:ring-amber-200"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {/* ====== BATCH ACTION BAR (STICKY) ====== */}
      {selectedIds.size > 0 && (
        <div className="sticky top-0 z-20 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-800">
            <CheckSquare className="h-5 w-5 shrink-0" />
            <span>
              {selectedIds.size} volunteer
              {selectedIds.size > 1 ? "s" : ""} selected
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setSelectedIds(new Set())}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition-colors hover:bg-white/60 hover:text-slate-900"
            >
              Clear
            </button>
            <button
              onClick={approveBatch}
              disabled={isApproving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-bold text-white shadow-sm transition-colors hover:bg-amber-600 disabled:opacity-50"
            >
              <FileCheck className="h-4 w-4" />
              Approve {selectedIds.size > 1 ? "All" : ""}
            </button>
          </div>
        </div>
      )}

      {/* ====== TABLE ====== */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {/* ===== DESKTOP HEADER ROW ===== */}
        <div className="hidden md:grid md:grid-cols-12 md:gap-4 md:border-b md:border-slate-200 md:bg-slate-50 md:px-6 md:py-3.5 md:text-xs md:font-bold md:uppercase md:tracking-wider md:text-slate-500">
          <div className="col-span-1 flex items-center">
            <button
              onClick={toggleSelectAll}
              className="rounded p-0.5 transition-colors hover:bg-slate-200"
              title={allFilteredSelected ? "Deselect all" : "Select all"}
            >
              {allFilteredSelected ? (
                <CheckSquare className="h-5 w-5 text-amber-600" fill="currentColor" />
              ) : (
                <Square className="h-5 w-5 text-slate-400" />
              )}
            </button>
          </div>
          <div className="col-span-3">Volunteer</div>
          <div className="col-span-3">Project</div>
          <div className="col-span-2">Status</div>
          <div className="col-span-1">Completed</div>
          <div className="col-span-2 text-right">Action</div>
        </div>

        {/* ===== EMPTY STATE ===== */}
        {filtered.length === 0 && !isLoading ? (
          <div className="flex flex-col items-center justify-center px-4 py-20 text-slate-400">
            <Award className="mb-3 h-12 w-12 opacity-20" />
            <p className="text-sm font-medium text-center">
              {searchQuery
                ? "No matching pending certificates."
                : "All caught up! No pending certificates."}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map((participant) => {
              const isSelected = selectedIds.has(participant.id);
              const volunteerName =
                `${participant.volunteer.firstname || ""} ${participant.volunteer.middleName || ""} ${participant.volunteer.lastname || ""}`
                  .trim()
                  .replace(/\s+/g, " ");
              const formattedDate = participant.endDate
                ? formatDate(participant.endDate)
                : formatDate(participant.project.endDate);

              return (
                <div
                  key={participant.id}
                  className={`px-4 py-4 transition-colors sm:px-6 ${
                    isSelected ? "bg-amber-50/50" : "hover:bg-slate-50"
                  }`}
                >
                  {/* ====== DESKTOP ROW ====== */}
                  <div className="hidden md:grid md:grid-cols-12 md:items-center md:gap-4">
                    {/* Checkbox */}
                    <div className="col-span-1 flex items-center">
                      <button
                        onClick={() => toggleSelect(participant.id)}
                        className="rounded p-0.5 transition-colors hover:bg-slate-200"
                        title={isSelected ? "Deselect" : "Select"}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-5 w-5 text-amber-600" fill="currentColor" />
                        ) : (
                          <Square className="h-5 w-5 text-slate-400" />
                        )}
                      </button>
                    </div>

                    {/* Volunteer */}
                    <div className="col-span-3 flex min-w-0 items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                        {participant.volunteer.profileUrl ? (
                          <img
                            src={participant.volunteer.profileUrl}
                            alt={volunteerName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-4 w-4 text-slate-400" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {volunteerName || "Unknown"}
                        </p>
                        {participant.volunteer.location?.state && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{participant.volunteer.location.state}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Project */}
                    <div className="col-span-3 min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">
                        {participant.project.title}
                      </p>
                      {participant.project.organization?.name && (
                        <p className="truncate text-xs text-slate-500">
                          {participant.project.organization.name}
                        </p>
                      )}
                    </div>

                    {/* Status */}
                    <div className="col-span-2">
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-700">
                        <Calendar className="h-3 w-3" />
                        {participant.status === "COMPLETED"
                          ? "Completed"
                          : participant.status}
                      </span>
                    </div>

                    {/* Date */}
                    <div className="col-span-1 text-xs text-slate-500">
                      {formattedDate}
                    </div>

                    {/* Action */}
                    <div className="col-span-2 flex justify-end">
                      <button
                        onClick={() => approveSingle(participant.id)}
                        disabled={isApproving}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <CheckCircle className="h-4 w-4" />
                        Issue Certificate
                      </button>
                    </div>
                  </div>

                  {/* ====== MOBILE CARD ====== */}
                  <div className="flex flex-col gap-3 md:hidden">
                    {/* Top row: select + volunteer info */}
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleSelect(participant.id)}
                        className="mt-1 rounded p-0.5 transition-colors hover:bg-slate-200"
                        title={isSelected ? "Deselect" : "Select"}
                      >
                        {isSelected ? (
                          <CheckSquare className="h-5 w-5 text-amber-600" fill="currentColor" />
                        ) : (
                          <Square className="h-5 w-5 text-slate-400" />
                        )}
                      </button>

                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200 bg-slate-100">
                        {participant.volunteer.profileUrl ? (
                          <img
                            src={participant.volunteer.profileUrl}
                            alt={volunteerName}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <User className="h-4 w-4 text-slate-400" />
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {volunteerName || "Unknown"}
                        </p>
                        {participant.volunteer.location?.state && (
                          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{participant.volunteer.location.state}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Details grid with labels */}
                    <div className="ml-11 grid grid-cols-2 gap-x-3 gap-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3">
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Project</span>
                        <p className="mt-0.5 text-xs font-semibold text-slate-800 truncate">
                          {participant.project.title}
                        </p>
                        {participant.project.organization?.name && (
                          <p className="text-[11px] text-slate-500 truncate mt-0.5">
                            {participant.project.organization.name}
                          </p>
                        )}
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Status</span>
                        <div className="mt-0.5">
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700">
                            <Calendar className="h-3 w-3" />
                            {participant.status === "COMPLETED" ? "Completed" : participant.status}
                          </span>
                        </div>
                      </div>

                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Completed</span>
                        <p className="mt-0.5 text-xs text-slate-600">{formattedDate}</p>
                      </div>

                      <div className="flex items-end">
                        {/* empty for grid alignment */}
                      </div>
                    </div>

                    {/* Action — full width on mobile */}
                    <button
                      onClick={() => approveSingle(participant.id)}
                      disabled={isApproving}
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm font-bold text-emerald-700 transition-colors active:bg-emerald-100 disabled:opacity-50 min-h-[44px]"
                    >
                      <CheckCircle className="h-4 w-4" />
                      Issue Certificate
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ====== PAGINATION ====== */}
      {pageMeta.totalPages > 1 && (
        <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-between">
          <p className="text-xs text-slate-500 sm:text-sm">
            Showing{" "}
            <span className="font-semibold text-slate-700">
              {currentPage * PAGE_SIZE + 1}
            </span>
            {" – "}
            <span className="font-semibold text-slate-700">
              {Math.min((currentPage + 1) * PAGE_SIZE, pageMeta.totalElements)}
            </span>
            {" of "}
            <span className="font-semibold text-slate-700">
              {pageMeta.totalElements}
            </span>
          </p>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setCurrentPage((p) => Math.max(0, p - 1))}
              disabled={currentPage === 0}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
              <span className="hidden sm:inline">Previous</span>
            </button>

            {/* Page number pills — hidden on mobile (too narrow) */}
            <div className="mx-1 hidden items-center gap-1 sm:flex">
              {Array.from({ length: Math.min(pageMeta.totalPages, 7) }, (_, i) => {
                let pageNum: number;
                if (pageMeta.totalPages <= 7) {
                  pageNum = i;
                } else if (currentPage < 3) {
                  pageNum = i;
                } else if (currentPage > pageMeta.totalPages - 4) {
                  pageNum = pageMeta.totalPages - 7 + i;
                } else {
                  pageNum = currentPage - 3 + i;
                }
                return (
                  <button
                    key={pageNum}
                    onClick={() => setCurrentPage(pageNum)}
                    className={`flex h-9 w-9 items-center justify-center rounded-lg text-sm font-bold transition-colors ${
                      currentPage === pageNum
                        ? "bg-amber-500 text-white shadow-sm"
                        : "text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {pageNum + 1}
                  </button>
                );
              })}
            </div>

            {/* Mobile: show "Page X of Y" instead of number pills */}
            <span className="text-xs font-medium text-slate-500 sm:hidden">
              Page {currentPage + 1} of {pageMeta.totalPages}
            </span>

            <button
              onClick={() => setCurrentPage((p) => Math.min(pageMeta.totalPages - 1, p + 1))}
              disabled={currentPage >= pageMeta.totalPages - 1}
              className="inline-flex min-h-[44px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span className="hidden sm:inline">Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default CertificatesPage;