"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Edit3, Save, Loader2, X } from "lucide-react";
import { SampleBadge, StatusBadge } from "./StatusBadge";
import type { EntityId, ParsedEvent } from "@/lib/types";

interface EventDraft {
  id?: EntityId;
  slug: string;
  title: string;
  tagline: string;
  description: string;
  category: string;
  status: "draft" | "published" | "closed" | "archived";
  date_label: string;
  venue: string;
  mode: string;
  team_size_min: number;
  team_size_max: number;
  team_size_label: string;
  registration_fee: number;
  registration_fee_label: string;
  max_teams: number;
  registration_open: boolean;
  is_featured: boolean;
  rules: Array<{ title: string; description: string }>;
  schedule: Array<{ day: string; time: string; title: string; description: string; location?: string }>;
  prizes: Array<{ rank: string; title: string; amount: string; description?: string }>;
  sponsors: Array<{ name: string; tier: string; website?: string }>;
  tracks: Array<{ name: string; description: string }>;
  faqs: Array<{ question: string; answer: string }>;
}

const blankEvent = (): EventDraft => ({
  slug: "",
  title: "[EVENT_NAME]",
  tagline: "[EVENT_TAGLINE]",
  description: "",
  category: "Hackathon",
  status: "draft",
  date_label: "[EVENT_DATE]",
  venue: "[EVENT_VENUE]",
  mode: "Offline",
  team_size_min: 1,
  team_size_max: 4,
  team_size_label: "[TEAM_SIZE]",
  registration_fee: 0,
  registration_fee_label: "[REGISTRATION_FEE]",
  max_teams: 100,
  registration_open: true,
  is_featured: false,
  rules: [],
  schedule: [],
  prizes: [],
  sponsors: [],
  tracks: [],
  faqs: [],
});

export function AdminEventsClient() {
  const [events, setEvents] = useState<ParsedEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EventDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/events");
      const data = await res.json();
      if (res.ok) setEvents(data.events);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    setMsg(null);
    try {
      const isNew = !editing.id;
      const res = await fetch(isNew ? "/api/admin/events" : `/api/admin/events/${editing.id}`, {
        method: isNew ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ type: "err", text: data.error || "Could not save event." });
        return;
      }
      setMsg({ type: "ok", text: isNew ? "Event created." : "Event updated." });
      setEditing(null);
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: EntityId) => {
    if (!confirm("Delete this event and all linked registrations?")) return;
    const res = await fetch(`/api/admin/events/${id}`, { method: "DELETE" });
    if (res.ok) {
      setMsg({ type: "ok", text: "Event deleted." });
      await load();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => {
            setEditing(blankEvent());
            setMsg(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500"
        >
          <Plus className="h-4 w-4" />
          New Event
        </button>
      </div>

      {msg && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            msg.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {msg.text}
        </div>
      )}

      {editing && (
        <form
          onSubmit={handleSave}
          className="space-y-6 rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">
              {editing.id ? "Edit Event" : "Create Event"}
            </h2>
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Title *</label>
              <input
                required
                value={editing.title}
                onChange={(e) => setEditing((p) => (p ? { ...p, title: e.target.value } : p))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">URL Slug *</label>
              <input
                required
                pattern="[a-z0-9-]+"
                value={editing.slug}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, slug: e.target.value.toLowerCase() } : p))
                }
                placeholder="e.g. main-hackathon"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Category</label>
              <input
                value={editing.category}
                onChange={(e) => setEditing((p) => (p ? { ...p, category: e.target.value } : p))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Tagline</label>
              <input
                value={editing.tagline}
                onChange={(e) => setEditing((p) => (p ? { ...p, tagline: e.target.value } : p))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Status</label>
              <select
                value={editing.status}
                onChange={(e) =>
                  setEditing((p) =>
                    p ? { ...p, status: e.target.value as EventDraft["status"] } : p
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="closed">Closed</option>
                <option value="archived">Archived</option>
              </select>
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-semibold text-slate-700">Description</label>
              <textarea
                rows={3}
                value={editing.description}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, description: e.target.value } : p))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Date Label</label>
              <input
                value={editing.date_label}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, date_label: e.target.value } : p))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Venue</label>
              <input
                value={editing.venue}
                onChange={(e) => setEditing((p) => (p ? { ...p, venue: e.target.value } : p))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mode</label>
              <input
                value={editing.mode}
                onChange={(e) => setEditing((p) => (p ? { ...p, mode: e.target.value } : p))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Team Size Min</label>
              <input
                type="number"
                min={1}
                value={editing.team_size_min}
                onChange={(e) =>
                  setEditing((p) =>
                    p ? { ...p, team_size_min: Number(e.target.value) } : p
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Team Size Max</label>
              <input
                type="number"
                min={1}
                value={editing.team_size_max}
                onChange={(e) =>
                  setEditing((p) =>
                    p ? { ...p, team_size_max: Number(e.target.value) } : p
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Team Size Label</label>
              <input
                value={editing.team_size_label}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, team_size_label: e.target.value } : p))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Fee Amount (0 = Free)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={editing.registration_fee}
                onChange={(e) =>
                  setEditing((p) =>
                    p ? { ...p, registration_fee: Number(e.target.value) } : p
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Fee Display Label</label>
              <input
                value={editing.registration_fee_label}
                onChange={(e) =>
                  setEditing((p) =>
                    p ? { ...p, registration_fee_label: e.target.value } : p
                  )
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Max Teams</label>
              <input
                type="number"
                min={1}
                value={editing.max_teams}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, max_teams: Number(e.target.value) } : p))
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-6 text-xs">
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={editing.registration_open}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, registration_open: e.target.checked } : p))
                }
              />
              Registration Open
            </label>
            <label className="inline-flex items-center gap-2 font-medium text-slate-700">
              <input
                type="checkbox"
                checked={editing.is_featured}
                onChange={(e) =>
                  setEditing((p) => (p ? { ...p, is_featured: e.target.checked } : p))
                }
              />
              Featured on Home Page
            </label>
          </div>

          {/* Dynamic Structured Sub-editors */}
          <div className="grid gap-5 border-t border-slate-100 pt-5 lg:grid-cols-2">
            {/* Rules */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Rules ({editing.rules.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing((p) =>
                      p ? { ...p, rules: [...p.rules, { title: "", description: "" }] } : p
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Rule
                </button>
              </div>
              {editing.rules.map((r, i) => (
                <div key={i} className="flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="flex-1 space-y-1">
                    <input
                      placeholder="Rule title"
                      value={r.title}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                rules: p.rules.map((x, idx) =>
                                  idx === i ? { ...x, title: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Rule description"
                      value={r.description}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                rules: p.rules.map((x, idx) =>
                                  idx === i ? { ...x, description: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing((p) =>
                        p ? { ...p, rules: p.rules.filter((_, idx) => idx !== i) } : p
                      )
                    }
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Prizes */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Prizes ({editing.prizes.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing((p) =>
                      p
                        ? {
                            ...p,
                            prizes: [...p.prizes, { rank: "", title: "", amount: "[PRIZE_AMOUNT]" }],
                          }
                        : p
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Prize
                </button>
              </div>
              {editing.prizes.map((pr, i) => (
                <div key={i} className="flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="grid flex-1 grid-cols-3 gap-1">
                    <input
                      placeholder="Rank"
                      value={pr.rank}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                prizes: p.prizes.map((x, idx) =>
                                  idx === i ? { ...x, rank: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Title"
                      value={pr.title}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                prizes: p.prizes.map((x, idx) =>
                                  idx === i ? { ...x, title: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Amount"
                      value={pr.amount}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                prizes: p.prizes.map((x, idx) =>
                                  idx === i ? { ...x, amount: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing((p) =>
                        p ? { ...p, prizes: p.prizes.filter((_, idx) => idx !== i) } : p
                      )
                    }
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Schedule */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Schedule ({editing.schedule.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing((p) =>
                      p
                        ? {
                            ...p,
                            schedule: [
                              ...p.schedule,
                              { day: "Day 1", time: "[TIME]", title: "", description: "" },
                            ],
                          }
                        : p
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Slot
                </button>
              </div>
              {editing.schedule.map((sc, i) => (
                <div key={i} className="flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="grid flex-1 grid-cols-3 gap-1">
                    <input
                      placeholder="Day"
                      value={sc.day}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                schedule: p.schedule.map((x, idx) =>
                                  idx === i ? { ...x, day: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Time"
                      value={sc.time}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                schedule: p.schedule.map((x, idx) =>
                                  idx === i ? { ...x, time: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Session title"
                      value={sc.title}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                schedule: p.schedule.map((x, idx) =>
                                  idx === i ? { ...x, title: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing((p) =>
                        p ? { ...p, schedule: p.schedule.filter((_, idx) => idx !== i) } : p
                      )
                    }
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>

            {/* Sponsors */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800">Sponsors ({editing.sponsors.length})</span>
                <button
                  type="button"
                  onClick={() =>
                    setEditing((p) =>
                      p
                        ? {
                            ...p,
                            sponsors: [...p.sponsors, { name: "[SPONSOR_NAME]", tier: "Partner" }],
                          }
                        : p
                    )
                  }
                  className="text-xs font-semibold text-indigo-600 hover:underline"
                >
                  + Add Sponsor
                </button>
              </div>
              {editing.sponsors.map((sp, i) => (
                <div key={i} className="flex gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2">
                  <div className="grid flex-1 grid-cols-2 gap-1">
                    <input
                      placeholder="Sponsor name"
                      value={sp.name}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                sponsors: p.sponsors.map((x, idx) =>
                                  idx === i ? { ...x, name: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <input
                      placeholder="Tier"
                      value={sp.tier}
                      onChange={(e) =>
                        setEditing((p) =>
                          p
                            ? {
                                ...p,
                                sponsors: p.sponsors.map((x, idx) =>
                                  idx === i ? { ...x, tier: e.target.value } : x
                                ),
                              }
                            : p
                        )
                      }
                      className="rounded border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setEditing((p) =>
                        p ? { ...p, sponsors: p.sponsors.filter((_, idx) => idx !== i) } : p
                      )
                    }
                    className="text-rose-500 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              Save Event
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading events...
        </div>
      ) : events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
          No events created yet. Click “New Event” to add one.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <div
              key={ev.id}
              className="flex flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge status={ev.status} />
                <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                  {ev.category}
                </span>
                {ev.is_sample && <SampleBadge label="Sample" />}
              </div>
              <h3 className="mt-2.5 text-base font-bold text-slate-900">{ev.title}</h3>
              <p className="mt-0.5 text-xs text-slate-500">
                /{ev.slug} · {ev.registered_teams_count ?? 0}/{ev.max_teams} teams · Fee:{" "}
                {ev.registration_fee > 0 ? `INR ${ev.registration_fee}` : "Free"}
              </p>
              <div className="mt-4 flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: ev.id,
                      slug: ev.slug,
                      title: ev.title,
                      tagline: ev.tagline,
                      description: ev.description,
                      category: ev.category,
                      status: ev.status,
                      date_label: ev.date_label,
                      venue: ev.venue,
                      mode: ev.mode,
                      team_size_min: ev.team_size_min,
                      team_size_max: ev.team_size_max,
                      team_size_label: ev.team_size_label,
                      registration_fee: ev.registration_fee,
                      registration_fee_label: ev.registration_fee_label,
                      max_teams: ev.max_teams,
                      registration_open: ev.registration_open,
                      is_featured: ev.is_featured,
                      rules: ev.rules,
                      schedule: ev.schedule,
                      prizes: ev.prizes,
                      sponsors: ev.sponsors,
                      tracks: ev.tracks,
                      faqs: ev.faqs,
                    })
                  }
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(ev.id)}
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" /> Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
