"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowDownLeft,
  CalendarClock,
  CalendarDays,
  Plus,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import {
  CollectRdInstallmentModal,
  NewFdModal,
  NewRdModal,
  RdScheduleModal,
  type RdAccountRecord,
  type RdMemberOption,
} from "@/components/RdModals";
import { formatDate, formatINR } from "@/lib/format";
import type { LateFeeConfig } from "@/lib/lateFee";
import type { DepositAccountStatus } from "@/models/DepositAccount";
import type { IRdScheme, RdInterestMethod } from "@/models/Settings";

interface RdSummary {
  activeRds: number;
  totalRds: number;
  totalRdDeposited: number;
  totalRdProjectedMaturity: number;
  activeFds: number;
  totalFdPrincipal: number;
}

interface RdDefaults {
  defaultRdRate: number;
  defaultRdTenureMonths: number;
  rdInterestMethod: RdInterestMethod;
  rdSchemes: IRdScheme[];
  defaultFdRate: number;
  enableFdModule: boolean;
}

const STATUS_BADGE: Record<DepositAccountStatus, string> = {
  ACTIVE: "border-sage-border bg-sage-soft text-sage",
  MATURED: "border-border bg-surface-subtle text-foreground",
  CLOSED: "border-border bg-surface-subtle text-muted",
};

const PAGE_SIZE = 25;

export default function RecurringDepositsPage() {
  const [rds, setRds] = useState<RdAccountRecord[]>([]);
  const [fds, setFds] = useState<RdAccountRecord[]>([]);
  const [members, setMembers] = useState<RdMemberOption[]>([]);
  const [summary, setSummary] = useState<RdSummary>({
    activeRds: 0,
    totalRds: 0,
    totalRdDeposited: 0,
    totalRdProjectedMaturity: 0,
    activeFds: 0,
    totalFdPrincipal: 0,
  });
  const [defaults, setDefaults] = useState<RdDefaults>({
    defaultRdRate: 10,
    defaultRdTenureMonths: 12,
    rdInterestMethod: "SIMPLE",
    rdSchemes: [
      { tenureMonths: 12, interestRate: 10 },
      { tenureMonths: 24, interestRate: 11 },
    ],
    defaultFdRate: 8.5,
    enableFdModule: false,
  });
  const [lateFeeConfig, setLateFeeConfig] = useState<LateFeeConfig>({
    monthlyDueDay: 10,
    graceDays: 5,
    lateFeeType: "FLAT",
    lateFeeAmount: 50,
  });

  const [activeTab, setActiveTab] = useState<"rd" | "fd">("rd");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "ALL" | DepositAccountStatus
  >("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshTick, setRefreshTick] = useState(0);

  // Modals
  const [newRdOpen, setNewRdOpen] = useState(false);
  const [newFdOpen, setNewFdOpen] = useState(false);
  const [collectModal, setCollectModal] = useState<{
    account: RdAccountRecord;
    month?: string;
  } | null>(null);
  const [scheduleModal, setScheduleModal] = useState<RdAccountRecord | null>(
    null
  );

  useEffect(() => {
    let active = true;
    fetch("/api/rd")
      .then(async (res) => {
        const data = (await res.json()) as {
          rds?: RdAccountRecord[];
          fds?: RdAccountRecord[];
          members?: RdMemberOption[];
          summary?: RdSummary;
          defaults?: RdDefaults;
          lateFeeConfig?: LateFeeConfig;
          error?: string;
        };
        if (!res.ok) throw new Error(data.error || "Failed to load RDs.");
        if (!active) return;
        setRds(data.rds ?? []);
        setFds(data.fds ?? []);
        setMembers(data.members ?? []);
        if (data.summary) setSummary(data.summary);
        if (data.defaults) setDefaults(data.defaults);
        if (data.lateFeeConfig) setLateFeeConfig(data.lateFeeConfig);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Failed to load RDs.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTick]);

  const filteredRds = rds.filter((rd) => {
    if (statusFilter !== "ALL" && rd.status !== statusFilter) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      rd.accountNo.toLowerCase().includes(q) ||
      rd.memberId?.name?.toLowerCase().includes(q) ||
      rd.memberId?.memberNo?.toLowerCase().includes(q) ||
      rd.memberId?.phone?.toLowerCase().includes(q)
    );
  });

  const totalPages = Math.max(1, Math.ceil(filteredRds.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedRds = filteredRds.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  async function handleCloseFd(fd: RdAccountRecord) {
    const ok = window.confirm(
      `Mark FD ${fd.accountNo} (${fd.memberId?.name}) as Matured with payout ${formatINR(fd.projectedMaturity ?? fd.balance)}?`
    );
    if (!ok) return;
    try {
      const res = await fetch(`/api/rd/${fd._id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "MATURE",
          payoutAmount: fd.projectedMaturity ?? fd.balance,
        }),
      });
      if (!res.ok) throw new Error("Failed to mature FD.");
      setRefreshTick((t) => t + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to mature FD.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Recurring Deposits"
        description="Track member RDs, monthly installments, auto late fines, and maturity values."
        actions={
          <>
            {defaults.enableFdModule && (
              <button
                type="button"
                disabled={members.length === 0}
                onClick={() => setNewFdOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle disabled:opacity-50"
              >
                <Plus className="h-4 w-4 text-muted" />
                <span>New FD</span>
              </button>
            )}
            <button
              type="button"
              disabled={members.length === 0}
              onClick={() => setNewRdOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:opacity-50"
            >
              <Plus className="h-4 w-4" strokeWidth={2} />
              <span>New RD</span>
            </button>
          </>
        }
      />

      {/* Summary Strip */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active RDs
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <>
                {summary.activeRds}
                <span className="ml-1.5 text-xs font-normal text-muted">
                  / {summary.totalRds} total
                </span>
              </>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total RD Deposited
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalRdDeposited)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            Prior balances + recorded installments
          </p>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Projected Active Maturity
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalRdProjectedMaturity)
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted">
            At full tenure completion
          </p>
        </div>
      </section>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Optional Tabs (only show FD tab when enabled in Settings) */}
      {defaults.enableFdModule && (
        <div className="mb-5 flex items-center gap-6 border-b border-border">
          <button
            type="button"
            onClick={() => setActiveTab("rd")}
            className={`relative pb-3 text-sm font-medium transition-colors ${
              activeTab === "rd"
                ? "text-sage"
                : "text-muted hover:text-foreground"
            }`}
          >
            <span>Recurring Deposits</span>
            <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
              {rds.length}
            </span>
            {activeTab === "rd" && (
              <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
            )}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("fd")}
            className={`relative pb-3 text-sm font-medium transition-colors ${
              activeTab === "fd"
                ? "text-sage"
                : "text-muted hover:text-foreground"
            }`}
          >
            <span>Fixed Deposits</span>
            <span className="ml-1.5 rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-muted tabular-nums">
              {fds.length}
            </span>
            {activeTab === "fd" && (
              <span className="absolute right-0 bottom-0 left-0 h-0.5 rounded-full bg-sage" />
            )}
          </button>
        </div>
      )}

      {activeTab === "rd" || !defaults.enableFdModule ? (
        <>
          {/* Search & Status Filter */}
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-xs">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Search RD no, member, or phone…"
                className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
              />
            </div>

            <div className="inline-flex rounded-lg border border-border bg-surface p-1">
              {(["ALL", "ACTIVE", "MATURED", "CLOSED"] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setStatusFilter(s);
                    setPage(1);
                  }}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                    statusFilter === s
                      ? "bg-sage-soft text-sage"
                      : "text-muted hover:text-foreground"
                  }`}
                >
                  {s === "ALL"
                    ? "All"
                    : s.charAt(0) + s.slice(1).toLowerCase()}
                </button>
              ))}
            </div>
          </div>

          {/* RD Table */}
          <section className="overflow-hidden rounded-xl border border-border bg-surface">
            {loading ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="h-10 animate-pulse rounded-lg bg-surface-subtle"
                  />
                ))}
              </div>
            ) : filteredRds.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft text-sage">
                  <CalendarClock className="h-5 w-5" strokeWidth={1.75} />
                </div>
                <p className="mt-3 text-sm font-medium text-foreground">
                  {query.trim() || statusFilter !== "ALL"
                    ? "No matching RDs found"
                    : "No recurring deposits yet"}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Create an RD for a member — you can include prior months
                  already deposited.
                </p>
                {!query.trim() && statusFilter === "ALL" && members.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setNewRdOpen(true)}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sage px-3.5 py-2 text-xs font-medium text-white hover:bg-sage-hover"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Create First RD</span>
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                        <th className="px-5 py-3">RD No</th>
                        <th className="px-5 py-3">Member</th>
                        <th className="px-5 py-3 text-right">Installment</th>
                        <th className="px-5 py-3">Progress</th>
                        <th className="px-5 py-3 text-right">Deposited</th>
                        <th className="px-5 py-3 text-right">Maturity</th>
                        <th className="px-5 py-3">Status</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {pagedRds.map((rd) => (
                        <tr
                          key={rd._id}
                          className="transition-colors hover:bg-surface-subtle/40"
                        >
                          <td className="px-5 py-3.5">
                            <p className="font-mono text-xs font-medium text-sage">
                              {rd.accountNo}
                            </p>
                            <p className="text-[11px] text-muted tabular-nums">
                              {rd.interestRate}% p.a.
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            {rd.memberId ? (
                              <Link
                                href={`/members/${rd.memberId._id}`}
                                className="font-medium text-foreground hover:text-sage"
                              >
                                {rd.memberId.name}
                              </Link>
                            ) : (
                              <span className="text-muted">Unknown</span>
                            )}
                            {rd.memberId && (
                              <p className="font-mono text-[11px] text-muted">
                                {rd.memberId.memberNo}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right font-medium text-foreground tabular-nums">
                            {formatINR(rd.installmentAmount)}
                            <span className="text-xs font-normal text-muted">
                              /mo
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-xs text-muted tabular-nums">
                            <p className="font-medium text-foreground">
                              {rd.totalInstallmentsPaid ?? 0} / {rd.tenureMonths}{" "}
                              mo
                            </p>
                            {rd.priorInstallmentsPaid > 0 && (
                              <p className="text-[11px] text-muted">
                                ({rd.priorInstallmentsPaid} prior)
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right font-semibold text-foreground tabular-nums">
                            {formatINR(rd.balance)}
                          </td>
                          <td className="px-5 py-3.5 text-right tabular-nums">
                            <p className="text-sm font-medium text-foreground">
                              {formatINR(rd.projectedMaturity ?? rd.balance)}
                            </p>
                            <p className="text-[11px] text-muted">
                              {formatDate(rd.maturityDate)}
                            </p>
                          </td>
                          <td className="px-5 py-3.5">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                                STATUS_BADGE[rd.status]
                              }`}
                            >
                              {rd.status}
                            </span>
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {rd.status === "ACTIVE" && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setCollectModal({ account: rd })
                                  }
                                  className="inline-flex items-center gap-1 rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage transition-colors hover:bg-sage hover:text-white"
                                >
                                  <ArrowDownLeft className="h-3.5 w-3.5" />
                                  <span>Collect</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setScheduleModal(rd)}
                                className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
                              >
                                <CalendarDays className="h-3.5 w-3.5" />
                                <span>Manage</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between border-t border-border px-5 py-3 text-xs text-muted">
                    <span className="tabular-nums">
                      Page {safePage} of {totalPages}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="rounded-md border border-border bg-surface px-2.5 py-1 font-medium text-foreground hover:bg-surface-subtle disabled:opacity-40"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      ) : (
        /* Optional Low-Key Fixed Deposits Tab */
        <section className="overflow-hidden rounded-xl border border-border bg-surface">
          {fds.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-muted">
              No fixed deposits recorded. Click <strong>New FD</strong> above to
              add one.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                    <th className="px-5 py-3">FD No</th>
                    <th className="px-5 py-3">Member</th>
                    <th className="px-5 py-3 text-right">Principal</th>
                    <th className="px-5 py-3 text-right">Maturity</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {fds.map((fd) => (
                    <tr
                      key={fd._id}
                      className="transition-colors hover:bg-surface-subtle/40"
                    >
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs font-medium text-sage">
                          {fd.accountNo}
                        </p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {fd.interestRate}% · {fd.tenureMonths} mo
                        </p>
                      </td>
                      <td className="px-5 py-3.5 font-medium text-foreground">
                        {fd.memberId?.name ?? "Unknown"}
                      </td>
                      <td className="px-5 py-3.5 text-right font-semibold text-foreground tabular-nums">
                        {formatINR(fd.balance)}
                      </td>
                      <td className="px-5 py-3.5 text-right tabular-nums">
                        <p className="font-medium text-foreground">
                          {formatINR(fd.projectedMaturity ?? fd.balance)}
                        </p>
                        <p className="text-[11px] text-muted">
                          {formatDate(fd.maturityDate)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                            STATUS_BADGE[fd.status]
                          }`}
                        >
                          {fd.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {fd.status === "ACTIVE" && (
                          <button
                            type="button"
                            onClick={() => handleCloseFd(fd)}
                            className="rounded-md border border-sage-border bg-sage-soft px-2.5 py-1 text-xs font-medium text-sage hover:bg-sage hover:text-white"
                          >
                            Mature
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Modals */}
      {newRdOpen && (
        <NewRdModal
          members={members}
          schemes={defaults.rdSchemes}
          rdInterestMethod={defaults.rdInterestMethod}
          defaultRate={defaults.defaultRdRate}
          defaultTenure={defaults.defaultRdTenureMonths}
          onClose={() => setNewRdOpen(false)}
          onSaved={() => {
            setNewRdOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {newFdOpen && (
        <NewFdModal
          members={members}
          defaultRate={defaults.defaultFdRate}
          onClose={() => setNewFdOpen(false)}
          onSaved={() => {
            setNewFdOpen(false);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {collectModal && (
        <CollectRdInstallmentModal
          account={collectModal.account}
          initialMonth={collectModal.month}
          lateFeeConfig={lateFeeConfig}
          onClose={() => setCollectModal(null)}
          onSaved={() => {
            setCollectModal(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}

      {scheduleModal && (
        <RdScheduleModal
          account={scheduleModal}
          onClose={() => setScheduleModal(null)}
          onCollectMonth={(month) => {
            const acc = scheduleModal;
            setScheduleModal(null);
            setCollectModal({ account: acc, month });
          }}
          onUpdated={() => {
            setScheduleModal(null);
            setRefreshTick((t) => t + 1);
          }}
        />
      )}
    </div>
  );
}
