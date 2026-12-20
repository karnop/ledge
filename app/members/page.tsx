"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Search, Users } from "lucide-react";
import { PageHeader } from "@/components/PageHeader";
import { Skeleton } from "@/components/Skeleton";
import {
  MemberFormModal,
  type MemberDefaults,
  type MemberRecord,
} from "@/components/MemberFormModal";
import { formatDate, formatINR } from "@/lib/format";
import type { MemberStatus } from "@/models/Member";

interface MembersSummary {
  total: number;
  active: number;
  inactive: number;
  resigned: number;
  totalShares: number;
  shareFaceValue: number;
  totalShareCapital: number;
}

const STATUS_FILTERS: { value: "ALL" | MemberStatus; label: string }[] = [
  { value: "ALL", label: "All" },
  { value: "ACTIVE", label: "Active" },
  { value: "INACTIVE", label: "Inactive" },
  { value: "RESIGNED", label: "Resigned" },
];

const STATUS_BADGE: Record<MemberStatus, string> = {
  ACTIVE: "border-sage-border bg-sage-soft text-sage",
  INACTIVE: "border-border bg-surface-subtle text-muted",
  RESIGNED: "border-rose-200 bg-rose-50 text-rose-700",
};

export default function MembersPage() {
  const [members, setMembers] = useState<MemberRecord[]>([]);
  const [summary, setSummary] = useState<MembersSummary>({
    total: 0,
    active: 0,
    inactive: 0,
    resigned: 0,
    totalShares: 0,
    shareFaceValue: 100,
    totalShareCapital: 0,
  });
  const [defaults, setDefaults] = useState<MemberDefaults>({
    shareFaceValue: 100,
    minShares: 5,
    joiningFee: 100,
  });

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | MemberStatus>("ALL");
  const [refreshTick, setRefreshTick] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingMember, setEditingMember] = useState<MemberRecord | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query), 200);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams();
    if (debouncedQuery.trim()) params.set("q", debouncedQuery.trim());
    if (statusFilter !== "ALL") params.set("status", statusFilter);

    fetch(`/api/members?${params.toString()}`)
      .then(async (res) => {
        const data = (await res.json()) as {
          members?: MemberRecord[];
          summary?: MembersSummary;
          defaults?: MemberDefaults;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(data.error || "Failed to load members.");
        }
        if (!active) return;
        setMembers(data.members ?? []);
        if (data.summary) setSummary(data.summary);
        if (data.defaults) setDefaults(data.defaults);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load members."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [debouncedQuery, statusFilter, refreshTick]);

  function openAddModal() {
    setEditingMember(null);
    setModalOpen(true);
  }

  function openEditModal(member: MemberRecord) {
    setEditingMember(member);
    setModalOpen(true);
  }

  function handleSaved() {
    setModalOpen(false);
    setEditingMember(null);
    setRefreshTick((t) => t + 1);
  }

  return (
    <div>
      <PageHeader
        title="Members"
        description="Society directory, share capital, and membership status."
        actions={
          <button
            type="button"
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Add Member</span>
          </button>
        }
      />

      {/* Summary Strip */}
      <section className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Members
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <>
                {summary.total}
                <span className="ml-1.5 text-xs font-normal text-muted">
                  / 500
                </span>
              </>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Active Members
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? <Skeleton className="h-8 w-16" /> : summary.active}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-surface p-5">
          <p className="text-xs font-medium uppercase tracking-wider text-muted">
            Total Share Capital
          </p>
          <div className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {loading ? (
              <Skeleton className="h-8 w-28" />
            ) : (
              formatINR(summary.totalShareCapital)
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted tabular-nums">
            {loading ? (
              <Skeleton className="h-3.5 w-28" />
            ) : (
              <>
                {summary.totalShares} shares @{" "}
                {formatINR(summary.shareFaceValue)}
              </>
            )}
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted"
            strokeWidth={1.75}
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, MEM ID, or phone…"
            className="w-full rounded-lg border border-border bg-surface py-2 pr-3 pl-9 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none"
          />
        </div>

        <div className="inline-flex rounded-lg border border-border bg-surface p-1">
          {STATUS_FILTERS.map((f) => {
            const active = statusFilter === f.value;
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setStatusFilter(f.value)}
                className={`rounded-md px-3 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "bg-sage-soft text-sage"
                    : "text-muted hover:text-foreground"
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Members Table */}
      <div className="overflow-hidden rounded-xl border border-border bg-surface">
        {loading ? (
          <div className="space-y-3 p-6">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-10 animate-pulse rounded-lg bg-surface-subtle"
              />
            ))}
          </div>
        ) : members.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-sage-soft text-sage">
              <Users className="h-5 w-5" strokeWidth={1.75} />
            </div>
            <p className="mt-3 text-sm font-medium text-foreground">
              {debouncedQuery || statusFilter !== "ALL"
                ? "No matching members found"
                : "No members added yet"}
            </p>
            <p className="mt-1 text-xs text-muted">
              {debouncedQuery || statusFilter !== "ALL"
                ? "Try clearing your search or status filter."
                : "Register your first society member to start bookkeeping."}
            </p>
            {!debouncedQuery && statusFilter === "ALL" && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-sage px-3.5 py-2 text-xs font-medium text-white hover:bg-sage-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add First Member</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-border bg-surface-subtle/60 text-xs font-medium uppercase tracking-wider text-muted">
                  <th className="px-5 py-3">Member ID</th>
                  <th className="px-5 py-3">Name</th>
                  <th className="px-5 py-3">Phone</th>
                  <th className="px-5 py-3 text-right">Shares</th>
                  <th className="px-5 py-3">Joined</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {members.map((m) => (
                  <tr
                    key={m._id}
                    className="transition-colors hover:bg-surface-subtle/40"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs font-medium">
                      <Link
                        href={`/members/${m._id}`}
                        className="text-sage hover:underline"
                      >
                        {m.memberNo}
                      </Link>
                    </td>
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/members/${m._id}`}
                        className="font-medium text-foreground hover:text-sage"
                      >
                        {m.name}
                      </Link>
                      {m.fatherOrSpouseName && (
                        <p className="text-xs text-muted">
                          c/o {m.fatherOrSpouseName}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-muted tabular-nums">
                      {m.phone}
                    </td>
                    <td className="px-5 py-3.5 text-right tabular-nums">
                      <p className="font-medium text-foreground">
                        {formatINR(m.sharesCount * summary.shareFaceValue)}
                      </p>
                      <p className="text-xs text-muted">
                        {m.sharesCount} shares
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-muted tabular-nums">
                      {formatDate(m.joiningDate)}
                    </td>
                    <td className="px-5 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          STATUS_BADGE[m.status]
                        }`}
                      >
                        {m.status}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => openEditModal(m)}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-muted transition-colors hover:bg-surface-subtle hover:text-foreground"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <MemberFormModal
          member={editingMember}
          defaults={defaults}
          onClose={() => setModalOpen(false)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}
