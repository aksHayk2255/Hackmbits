"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Plus, Trash2, Loader2 } from "lucide-react";
import { SampleBadge, StatusBadge } from "./StatusBadge";
import type { AnnouncementRecord, EntityId } from "@/lib/types";

export function AdminAnnouncementsClient() {
  const [items, setItems] = useState<AnnouncementRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [priority, setPriority] = useState<"info" | "important" | "urgent">("info");
  const [pinned, setPinned] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/announcements");
      const data = await res.json();
      if (res.ok) setItems(data.announcements);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/admin/announcements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, body, priority, pinned, published: true }),
      });
      if (res.ok) {
        setTitle("");
        setBody("");
        setPinned(false);
        setMsg("Announcement published.");
        await load();
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: EntityId) => {
    await fetch(`/api/admin/announcements/${id}`, { method: "DELETE" });
    await load();
  };

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">Post Announcement</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold text-slate-700">Title *</label>
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement headline"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Priority</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as "info" | "important" | "urgent")}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="info">Info</option>
              <option value="important">Important</option>
              <option value="urgent">Urgent</option>
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-semibold text-slate-700">Message *</label>
            <textarea
              required
              rows={2}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Details shown on the public site..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={pinned}
              onChange={(e) => setPinned(e.target.checked)}
            />
            Pin to top
          </label>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
            Publish
          </button>
        </div>
        {msg && <p className="text-xs font-medium text-emerald-700">{msg}</p>}
      </form>

      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-xs text-slate-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading announcements...
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((a) => (
            <div key={a.id} className="flex items-start justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={a.priority} />
                  {Boolean(a.pinned) && (
                    <span className="text-[11px] font-semibold uppercase text-indigo-600">Pinned</span>
                  )}
                  {Boolean(a.is_sample) && <SampleBadge label="Sample" />}
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-slate-900">{a.title}</h3>
                <p className="mt-0.5 text-xs text-slate-600">{a.body}</p>
              </div>
              <button
                type="button"
                onClick={() => handleDelete(a.id)}
                className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
