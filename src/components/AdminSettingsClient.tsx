"use client";

import React, { useState } from "react";
import { Save, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import type { SiteSetting } from "@/lib/types";

const CATEGORIES = [
  { key: "identity", label: "Identity & Branding" },
  { key: "event", label: "Event Summary" },
  { key: "contact", label: "Contact & Socials" },
  { key: "appearance", label: "Theme & Footer" },
  { key: "template", label: "Template & Mode" },
];

export function AdminSettingsClient({
  initialSettings,
  canEdit,
}: {
  initialSettings: SiteSetting[];
  canEdit: boolean;
}) {
  const [activeTab, setActiveTab] = useState("identity");
  const [values, setValues] = useState<Record<string, string>>(() => {
    const map: Record<string, string> = {};
    for (const s of initialSettings) map[s.key] = s.value;
    return map;
  });
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const visibleSettings = initialSettings.filter((s) => s.category === activeTab);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ settings: values }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ type: "err", text: data.error || "Failed to save settings." });
        return;
      }
      setMessage({
        type: "ok",
        text: `Saved ${data.updatedKeys.length} setting(s). Changes are live immediately on the public site.`,
      });
    } catch {
      setMessage({ type: "err", text: "Network error while saving settings." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setActiveTab(c.key)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
              activeTab === c.key
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-700 ring-1 ring-slate-200 hover:bg-slate-50"
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {message && (
        <div
          className={`flex items-center gap-2 rounded-xl border px-4 py-3 text-xs ${
            message.type === "ok"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {message.type === "ok" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          {message.text}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="space-y-5">
          {visibleSettings.map((s) => {
            const val = values[s.key] ?? "";
            const isPlaceholder = /\[[A-Z0-9_]+\]/.test(val);
            return (
              <div key={s.key} className="border-b border-slate-100 pb-5 last:border-b-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-semibold text-slate-900">{s.label}</label>
                  <div className="flex items-center gap-2">
                    <code className="text-[11px] text-slate-400">{s.key}</code>
                    {isPlaceholder && (
                      <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                        Placeholder
                      </span>
                    )}
                  </div>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">{s.description}</p>

                {s.input_type === "textarea" ? (
                  <textarea
                    rows={3}
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [s.key]: e.target.value }))}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                ) : s.input_type === "boolean" ? (
                  <select
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [s.key]: e.target.value }))}
                    className="mt-2 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="true">Enabled (true)</option>
                    <option value="false">Disabled (false)</option>
                  </select>
                ) : s.key === "accent_color" ? (
                  <select
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [s.key]: e.target.value }))}
                    className="mt-2 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm disabled:bg-slate-50"
                  >
                    <option value="indigo">Indigo</option>
                    <option value="emerald">Emerald</option>
                    <option value="sky">Sky</option>
                    <option value="violet">Violet</option>
                    <option value="amber">Amber</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={val}
                    onChange={(e) => setValues((p) => ({ ...p, [s.key]: e.target.value }))}
                    className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-50"
                  />
                )}
              </div>
            );
          })}
        </div>

        {canEdit ? (
          <div className="mt-6 flex justify-end border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-indigo-500 disabled:opacity-60"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Changes
            </button>
          </div>
        ) : (
          <p className="mt-4 text-xs text-amber-700">
            Only <strong>super_admin</strong> accounts can modify global site settings.
          </p>
        )}
      </div>
    </div>
  );
}
