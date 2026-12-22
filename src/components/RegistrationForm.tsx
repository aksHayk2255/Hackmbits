"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2, Clock, AlertCircle, Loader2 } from "lucide-react";
import type { EntityId, ParsedEvent } from "@/lib/types";

interface MemberDraft {
  full_name: string;
  email: string;
  phone: string;
  institution: string;
  department: string;
  year_of_study: string;
}

const emptyMember = (institution = ""): MemberDraft => ({
  full_name: "",
  email: "",
  phone: "",
  institution,
  department: "",
  year_of_study: "",
});

function selectedOrDefaultMin(ev: ParsedEvent | null): number {
  return ev ? Math.max(1, ev.team_size_min) : 1;
}

function selectedEventMax(ev: ParsedEvent | null): number {
  return ev ? Math.max(1, ev.team_size_max) : 4;
}

export function RegistrationForm({
  events,
  initialSlug,
  registrationEnabled,
}: {
  events: ParsedEvent[];
  initialSlug?: string;
  registrationEnabled: boolean;
}) {
  const router = useRouter();
  const openEvents = useMemo(
    () => events.filter((e) => e.registration_open && e.status === "published"),
    [events]
  );
  const initialEvent =
    openEvents.find((e) => e.slug === initialSlug) ||
    openEvents[0] ||
    null;
  const hasOpenEvent = openEvents.length > 0;
  const minMembers = Math.max(1, selectedOrDefaultMin(initialEvent));
  const maxMembers = selectedEventMax(initialEvent);

  const [eventId, setEventId] = useState<EntityId>(initialEvent?.id ?? "");
  const selectedEvent = useMemo(
    () => openEvents.find((e) => String(e.id) === String(eventId)) ?? null,
    [openEvents, eventId]
  );
  const effectiveMin = Math.max(1, selectedEvent?.team_size_min ?? minMembers);
  const effectiveMax = Math.max(effectiveMin, selectedEvent?.team_size_max ?? maxMembers);

  const [teamName, setTeamName] = useState("");
  const [institution, setInstitution] = useState("");
  const [track, setTrack] = useState(initialEvent?.tracks[0]?.name ?? "");
  const [members, setMembers] = useState<MemberDraft[]>(() =>
    Array.from({ length: minMembers }, () => emptyMember())
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState<{
    registration_code: string;
    team_code: string;
    status: string;
    review_status?: string;
    payment_required: boolean;
    leader_email: string;
    message?: string;
  } | null>(null);

  const handleEventChange = (newId: string) => {
    const ev = openEvents.find((e) => String(e.id) === newId);
    setEventId(ev ? ev.id : newId);
    if (!ev) return;
    setTrack(ev.tracks[0]?.name ?? "");
    setMembers((prev) => {
      const min = Math.max(1, ev.team_size_min);
      const max = Math.max(min, ev.team_size_max);
      if (prev.length < min) {
        return [...prev, ...Array.from({ length: min - prev.length }, () => emptyMember(institution))];
      }
      if (prev.length > max) {
        return prev.slice(0, max);
      }
      return prev;
    });
  };

  const updateMember = (idx: number, field: keyof MemberDraft, value: string) => {
    setMembers((prev) => prev.map((m, i) => (i === idx ? { ...m, [field]: value } : m)));
  };

  const addMember = () => {
    if (members.length >= effectiveMax) return;
    setMembers((prev) => [...prev, emptyMember(institution)]);
  };

  const removeMember = (idx: number) => {
    if (members.length <= effectiveMin) return;
    setMembers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    if (!selectedEvent) {
      setError(
        "No open event is currently configured in the database. Submissions will open once an organizer activates registration for an event."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/public/registrations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          event_id: selectedEvent.id,
          team_name: teamName,
          institution,
          track,
          members: members.map((m) => ({
            ...m,
            institution: m.institution || institution,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Registration failed. Please check all fields.");
        return;
      }

      if (data.payment_required) {
        const params = new URLSearchParams({ email: data.leader_email });
        router.push(`/payment/${data.registration_code}?${params.toString()}`);
        return;
      }
      setConfirmation(data);
    } catch {
      setError("Network error while submitting registration.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!registrationEnabled) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
        <h2 className="text-lg font-bold text-amber-950">Registration Is Closed</h2>
        <p className="mt-2 text-sm text-amber-900">
          Organizers have temporarily closed new team registrations. Please check back later or contact support.
        </p>
      </div>
    );
  }

  if (!hasOpenEvent) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">
          Registration Is Currently Unavailable
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          There are no events currently open for team registration. Please check back soon or contact the organizers for updates.
        </p>
      </div>
    );
  }

  if (confirmation) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-xs">
        <Clock className="mx-auto h-12 w-12 text-amber-500" />
        <h2 className="mt-4 text-2xl font-bold text-slate-900">
          Registration Submitted
        </h2>
        <p className="mx-auto mt-2 max-w-md text-sm text-slate-600">
          Your registration has been submitted successfully and is awaiting administrator approval.
        </p>
        <div className="mx-auto mt-6 max-w-sm rounded-xl border border-slate-200 bg-slate-50 p-4 text-left text-sm">
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Registration Code</span>
            <code className="font-mono font-bold text-slate-900">{confirmation.registration_code}</code>
          </div>
          <div className="flex justify-between py-1">
            <span className="text-slate-500">Team Code</span>
            <code className="font-mono font-semibold text-slate-800">{confirmation.team_code}</code>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-slate-500">Registration Status</span>
            <span className="inline-flex items-center rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              Pending — Awaiting Admin Approval
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() =>
            router.push(
              `/status?code=${encodeURIComponent(confirmation.registration_code)}&email=${encodeURIComponent(confirmation.leader_email)}`
            )
          }
          className="mt-6 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500"
        >
          View Registration Status
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Step 1: Event & Team Info */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900">1. Team Details</h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {openEvents.length > 1 && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Select Event *</label>
              <select
                value={String(eventId)}
                onChange={(e) => handleEventChange(e.target.value)}
                required
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {openEvents.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title} — {ev.registration_fee_label}
                  </option>
                ))}
              </select>
              {selectedEvent && (
                <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-500">
                  <span>Team size: {selectedEvent.team_size_min}–{selectedEvent.team_size_max}</span>
                  <span>Fee: {selectedEvent.registration_fee > 0 ? `INR ${selectedEvent.registration_fee}` : "Free"}</span>
                  <span>Venue: {selectedEvent.venue}</span>
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700">Team Name *</label>
            <input
              type="text"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
              placeholder="Enter team name"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Institution / College *</label>
            <input
              type="text"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              required
              placeholder="[COLLEGE_NAME]"
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          {selectedEvent && selectedEvent.tracks.length > 0 && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Preferred Track</label>
              <select
                value={track}
                onChange={(e) => setTrack(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
              >
                {selectedEvent.tracks.map((t, i) => (
                  <option key={i} value={t.name}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* Step 2: Team Roster */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">2. Team Members</h2>
            <p className="text-xs text-slate-500">
              Member 1 is the Team Leader (their email is used for payment submission and status lookup).
            </p>
          </div>
          {members.length < effectiveMax && (
            <button
              type="button"
              onClick={addMember}
              className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Member
            </button>
          )}
        </div>

        <div className="mt-5 space-y-5">
          {members.map((member, idx) => (
            <div key={idx} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wide text-slate-700">
                  {idx === 0 ? "Team Leader (Member 1)" : `Team Member ${idx + 1}`}
                </span>
                {idx > 0 && members.length > effectiveMin && (
                  <button
                    type="button"
                    onClick={() => removeMember(idx)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove
                  </button>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={member.full_name}
                    onChange={(e) => updateMember(idx, "full_name", e.target.value)}
                    placeholder="Full name"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Email *</label>
                  <input
                    type="email"
                    required
                    value={member.email}
                    onChange={(e) => updateMember(idx, "email", e.target.value)}
                    placeholder="participant@example.invalid"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Phone *</label>
                  <input
                    type="tel"
                    required
                    value={member.phone}
                    onChange={(e) => updateMember(idx, "phone", e.target.value)}
                    placeholder="[CONTACT_NUMBER]"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Institution *</label>
                  <input
                    type="text"
                    required
                    value={member.institution || institution}
                    onChange={(e) => updateMember(idx, "institution", e.target.value)}
                    placeholder="[COLLEGE_NAME]"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Department</label>
                  <input
                    type="text"
                    value={member.department}
                    onChange={(e) => updateMember(idx, "department", e.target.value)}
                    placeholder="Optional"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600">Year of Study</label>
                  <input
                    type="text"
                    value={member.year_of_study}
                    onChange={(e) => updateMember(idx, "year_of_study", e.target.value)}
                    placeholder="e.g. Year 2"
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-6">
        <div className="text-sm text-slate-600">
          {!hasOpenEvent ? (
            <>Registration fee and payment instructions will appear once an event is published.</>
          ) : selectedEvent && selectedEvent.registration_fee > 0 ? (
            <>
              Next step: submit manual payment proof for{" "}
              <span className="font-bold text-slate-900">
                INR {selectedEvent.registration_fee}
              </span>{" "}
              after receiving your registration code.
            </>
          ) : (
            <>This event has no registration fee — your registration will be submitted for administrator approval.</>
          )}
        </div>
        <button
          type="submit"
          disabled={submitting || !hasOpenEvent}
          className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
          {!hasOpenEvent
            ? "Registration Not Open Yet"
            : selectedEvent && selectedEvent.registration_fee > 0
            ? "Continue to Payment"
            : "Submit Registration"}
        </button>
      </div>
    </form>
  );
}
