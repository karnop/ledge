"use client";

import { useState, type FormEvent } from "react";
import { Trash2, X } from "lucide-react";
import { formatINR, toDateInputValue } from "@/lib/format";
import type { MemberStatus } from "@/models/Member";

export interface MemberRecord {
  _id: string;
  memberNo: string;
  name: string;
  fatherOrSpouseName: string;
  phone: string;
  address: string;
  dob?: string | null;
  nominee: {
    name: string;
    relation: string;
    phone: string;
  };
  kyc: {
    aadhaarNo: string;
    panNo: string;
  };
  sharesCount: number;
  joiningFeePaid: number;
  joiningDate: string;
  status: MemberStatus;
  notes: string;
}

export interface MemberDefaults {
  shareFaceValue: number;
  minShares: number;
  joiningFee: number;
}

interface MemberFormModalProps {
  member: MemberRecord | null;
  defaults: MemberDefaults;
  onClose: () => void;
  onSaved: () => void;
}

const INPUT_CLASS =
  "mt-1 w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted/60 focus:border-sage focus:outline-none";
const LABEL_CLASS = "block text-xs font-medium text-muted";

export function MemberFormModal({
  member,
  defaults,
  onClose,
  onSaved,
}: MemberFormModalProps) {
  const isEdit = Boolean(member);

  const [name, setName] = useState(member?.name ?? "");
  const [fatherOrSpouseName, setFatherOrSpouseName] = useState(
    member?.fatherOrSpouseName ?? ""
  );
  const [phone, setPhone] = useState(member?.phone ?? "");
  const [address, setAddress] = useState(member?.address ?? "");
  const [dob, setDob] = useState(toDateInputValue(member?.dob));
  const [joiningDate, setJoiningDate] = useState(
    toDateInputValue(member?.joiningDate) || toDateInputValue(new Date())
  );
  const [status, setStatus] = useState<MemberStatus>(
    member?.status ?? "ACTIVE"
  );
  const [sharesCount, setSharesCount] = useState(
    member ? member.sharesCount : defaults.minShares
  );
  const [joiningFeePaid, setJoiningFeePaid] = useState(
    member ? member.joiningFeePaid : defaults.joiningFee
  );
  const [nomineeName, setNomineeName] = useState(member?.nominee?.name ?? "");
  const [nomineeRelation, setNomineeRelation] = useState(
    member?.nominee?.relation ?? ""
  );
  const [nomineePhone, setNomineePhone] = useState(
    member?.nominee?.phone ?? ""
  );
  const [aadhaarNo, setAadhaarNo] = useState(member?.kyc?.aadhaarNo ?? "");
  const [panNo, setPanNo] = useState(member?.kyc?.panNo ?? "");
  const [notes, setNotes] = useState(member?.notes ?? "");

  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const shareCapital = (Number.isFinite(sharesCount) ? sharesCount : 0) * defaults.shareFaceValue;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");

    const payload = {
      name,
      fatherOrSpouseName,
      phone,
      address,
      dob: dob || null,
      joiningDate: joiningDate || undefined,
      status,
      sharesCount,
      joiningFeePaid,
      nominee: {
        name: nomineeName,
        relation: nomineeRelation,
        phone: nomineePhone,
      },
      kyc: {
        aadhaarNo,
        panNo,
      },
      notes,
    };

    try {
      const url = isEdit ? `/api/members/${member!._id}` : "/api/members";
      const method = isEdit ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to save member.");
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save member.");
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!member) return;
    const confirmed = window.confirm(
      `Delete ${member.name} (${member.memberNo})? This cannot be undone.`
    );
    if (!confirmed) return;

    setDeleting(true);
    setError("");
    try {
      const res = await fetch(`/api/members/${member._id}`, {
        method: "DELETE",
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data.error || "Failed to delete member.");
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete member.");
      setDeleting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/25 p-4 backdrop-blur-[1px]">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-surface">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border px-6 py-4">
          <div>
            <h2 className="text-base font-semibold text-foreground">
              {isEdit ? `Edit Member · ${member!.memberNo}` : "Add New Member"}
            </h2>
            <p className="mt-0.5 text-xs text-muted">
              {isEdit
                ? "Update member profile, shares, or status."
                : "Member ID (MEM-xxx) will be generated automatically."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-muted hover:bg-surface-subtle hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-6 overflow-y-auto px-6 py-5"
        >
          {error && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {error}
            </div>
          )}

          {/* Basic Info */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Personal Details
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="m-name" className={LABEL_CLASS}>
                  Full Name *
                </label>
                <input
                  id="m-name"
                  type="text"
                  required
                  autoFocus
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Rajesh Kumar"
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-father" className={LABEL_CLASS}>
                  Father / Spouse Name
                </label>
                <input
                  id="m-father"
                  type="text"
                  value={fatherOrSpouseName}
                  onChange={(e) => setFatherOrSpouseName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-phone" className={LABEL_CLASS}>
                  Phone Number *
                </label>
                <input
                  id="m-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="10-digit mobile"
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="m-dob" className={LABEL_CLASS}>
                  Date of Birth
                </label>
                <input
                  id="m-dob"
                  type="date"
                  value={dob}
                  onChange={(e) => setDob(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-joined" className={LABEL_CLASS}>
                  Joining Date
                </label>
                <input
                  id="m-joined"
                  type="date"
                  value={joiningDate}
                  onChange={(e) => setJoiningDate(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-status" className={LABEL_CLASS}>
                  Status
                </label>
                <select
                  id="m-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as MemberStatus)}
                  className={INPUT_CLASS}
                >
                  <option value="ACTIVE">Active</option>
                  <option value="INACTIVE">Inactive</option>
                  <option value="RESIGNED">Resigned</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="m-address" className={LABEL_CLASS}>
                  Address
                </label>
                <input
                  id="m-address"
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Shares & Joining Fee */}
          <div className="border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Shares &amp; Admission
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label htmlFor="m-shares" className={LABEL_CLASS}>
                  Shares Held
                </label>
                <input
                  id="m-shares"
                  type="number"
                  min={0}
                  step={1}
                  value={sharesCount}
                  onChange={(e) => setSharesCount(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
              <div>
                <label className={LABEL_CLASS}>
                  Share Capital (@ {formatINR(defaults.shareFaceValue)})
                </label>
                <div className="mt-1 flex h-[38px] items-center rounded-lg border border-sage-border bg-sage-soft px-3 text-sm font-medium text-sage tabular-nums">
                  {formatINR(shareCapital)}
                </div>
              </div>
              <div>
                <label htmlFor="m-fee" className={LABEL_CLASS}>
                  Joining Fee Paid (₹)
                </label>
                <input
                  id="m-fee"
                  type="number"
                  min={0}
                  step="any"
                  value={joiningFeePaid}
                  onChange={(e) => setJoiningFeePaid(Number(e.target.value))}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* Nominee */}
          <div className="border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              Nominee
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div>
                <label htmlFor="m-nom-name" className={LABEL_CLASS}>
                  Nominee Name
                </label>
                <input
                  id="m-nom-name"
                  type="text"
                  value={nomineeName}
                  onChange={(e) => setNomineeName(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-nom-rel" className={LABEL_CLASS}>
                  Relation
                </label>
                <input
                  id="m-nom-rel"
                  type="text"
                  placeholder="e.g. Spouse, Son"
                  value={nomineeRelation}
                  onChange={(e) => setNomineeRelation(e.target.value)}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="m-nom-phone" className={LABEL_CLASS}>
                  Nominee Phone
                </label>
                <input
                  id="m-nom-phone"
                  type="tel"
                  value={nomineePhone}
                  onChange={(e) => setNomineePhone(e.target.value)}
                  className={`${INPUT_CLASS} tabular-nums`}
                />
              </div>
            </div>
          </div>

          {/* KYC Reference */}
          <div className="border-t border-border pt-5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-muted">
              KYC Reference (Bookkeeping)
            </h3>
            <div className="mt-3 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <label htmlFor="m-aadhaar" className={LABEL_CLASS}>
                  Aadhaar Number
                </label>
                <input
                  id="m-aadhaar"
                  type="text"
                  value={aadhaarNo}
                  onChange={(e) => setAadhaarNo(e.target.value)}
                  placeholder="XXXX XXXX XXXX"
                  className={`${INPUT_CLASS} font-mono`}
                />
              </div>
              <div>
                <label htmlFor="m-pan" className={LABEL_CLASS}>
                  PAN Number
                </label>
                <input
                  id="m-pan"
                  type="text"
                  value={panNo}
                  onChange={(e) => setPanNo(e.target.value.toUpperCase())}
                  placeholder="ABCDE1234F"
                  className={`${INPUT_CLASS} font-mono uppercase`}
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="m-notes" className={LABEL_CLASS}>
                  Notes
                </label>
                <textarea
                  id="m-notes"
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Optional remarks…"
                  className={INPUT_CLASS}
                />
              </div>
            </div>
          </div>

          {/* Footer Actions */}
          <div className="flex items-center justify-between border-t border-border pt-4">
            <div>
              {isEdit && (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={deleting || saving}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 transition-colors hover:bg-rose-50 disabled:opacity-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{deleting ? "Deleting…" : "Delete"}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border bg-surface px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-surface-subtle"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || deleting}
                className="rounded-lg bg-sage px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-sage-hover disabled:opacity-50"
              >
                {saving
                  ? "Saving…"
                  : isEdit
                  ? "Save Changes"
                  : "Create Member"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
