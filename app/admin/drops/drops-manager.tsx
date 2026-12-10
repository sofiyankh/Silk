"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Save,
  Trash2,
  Plus,
  CheckCircle2,
  ExternalLink,
  Sparkles,
  Clock,
} from "@/components/icons";
import { TemplatePicker } from "@/components/TemplatePicker";

export type AdminDrop = {
  id: string;
  slug: string;
  title: string;
  enabled: boolean;
  blurUntilLaunch: boolean;
  targetAt: string;
  html: string;
  popupTitle: string;
  popupText: string;
  popupImage: string;
};

function toDatetimeLocal(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function DropToggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 rounded-full border transition ${
        checked
          ? "bg-emerald-500/80 border-emerald-400/60"
          : "bg-[#202020] border-[#3a3a3a]"
      }`}
    >
      <span
        className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white transition-transform ${
          checked ? "translate-x-[22px]" : "translate-x-0.5"
        }`}
        style={{ top: 2 }}
      />
    </button>
  );
}

// Keep the Drop ID valid while typing: lowercase, dashes instead of spaces,
// no other characters. The server still validates on create.
function sanitizeSlugInput(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-{2,}/g, "-")
    .replace(/^-+/, "");
}

function dropStatus(drop: AdminDrop): { label: string; className: string } {
  if (!drop.enabled) return { label: "Off", className: "text-[#777777]" };
  const target = drop.targetAt ? Date.parse(drop.targetAt) : Number.NaN;
  if (!Number.isFinite(target)) return { label: "No date", className: "text-amber-400" };
  if (target > Date.now()) return { label: "Live", className: "text-emerald-400" };
  return { label: "Ended", className: "text-[#777777]" };
}

export function DropsManager({ initialDrops }: { initialDrops: AdminDrop[] }) {
  const [drops, setDrops] = useState<AdminDrop[]>(initialDrops);
  const [selectedId, setSelectedId] = useState<string | null>(
    initialDrops[0]?.id ?? null
  );
  const [newSlug, setNewSlug] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selected = useMemo(
    () => drops.find((d) => d.id === selectedId) || null,
    [drops, selectedId]
  );

  const updateLocal = (id: string, patch: Partial<AdminDrop>) => {
    setDrops((prev) =>
      prev.map((d) => (d.id === id ? { ...d, ...patch } : d))
    );
  };

  const handleCreate = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    const slug = newSlug.trim().replace(/-+$/, "");
    if (!slug) {
      setError("Enter a Drop ID first (for example: spider-drop-01).");
      return;
    }

    try {
      const res = await fetch("/api/admin/drops", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug, title: slug }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to create drop.");
        return;
      }

      const created = data.drop as AdminDrop;
      const normalized: AdminDrop = {
        ...created,
        blurUntilLaunch: Boolean(created.blurUntilLaunch),
        targetAt: created.targetAt || "",
        html: created.html || "",
        popupTitle: created.popupTitle || "",
        popupText: created.popupText || "",
        popupImage: created.popupImage || "",
      };
      setDrops((prev) => [normalized, ...prev]);
      setSelectedId(normalized.id);
      setNewSlug("");
    } catch (e) {
      console.error(e);
      setError("Failed to create drop.");
    }
  };

  const handleToggle = async (drop: AdminDrop) => {
    const nextEnabled = !drop.enabled;
    updateLocal(drop.id, { enabled: nextEnabled });

    try {
      const res = await fetch(`/api/admin/drops/${drop.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      if (!res.ok) {
        updateLocal(drop.id, { enabled: drop.enabled });
      }
    } catch (e) {
      console.error(e);
      updateLocal(drop.id, { enabled: drop.enabled });
    }
  };

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      const res = await fetch(`/api/admin/drops/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: selected.title,
          enabled: selected.enabled,
          blurUntilLaunch: selected.blurUntilLaunch,
          targetAt: selected.targetAt
            ? new Date(selected.targetAt).toISOString()
            : "",
          html: selected.html,
          popupTitle: selected.popupTitle,
          popupText: selected.popupText,
          popupImage: selected.popupImage,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Failed to save drop.");
        return;
      }
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (e) {
      console.error(e);
      setError("Failed to save drop.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selected) return;
    if (!window.confirm(`Delete the drop "${selected.slug}"?`)) return;

    try {
      const res = await fetch(`/api/admin/drops/${selected.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setError("Failed to delete drop.");
        return;
      }
      const remaining = drops.filter((d) => d.id !== selected.id);
      setDrops(remaining);
      setSelectedId(remaining[0]?.id ?? null);
    } catch (e) {
      console.error(e);
      setError("Failed to delete drop.");
    }
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-[#252525] gap-4">
        <div>
          <h1 className="text-xl font-bold uppercase tracking-wider text-white">
            Drops & Countdown Pages
          </h1>
          <p className="text-xs text-[#888888] mt-0.5">
            Manage each drop&apos;s custom countdown HTML and the popup card that announces it
          </p>
        </div>
      </div>

      {error && (
        <div className="p-3 bg-rose-950/80 border border-rose-800 text-rose-300 rounded text-xs">
          {error}
        </div>
      )}

      {saved && (
        <div className="p-3 bg-emerald-950/80 border border-emerald-800 text-emerald-300 rounded flex items-center gap-2 text-xs">
          <CheckCircle2 size={16} />
          <span>Drop saved.</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6 items-start">
        {/* Drop list + switchers */}
        <div className="space-y-3">
          <form
            onSubmit={handleCreate}
            className="bg-[#181818] border border-[#272727] rounded p-3 space-y-2"
          >
            <label
              htmlFor="new-drop-id"
              className="text-[10px] uppercase tracking-wider text-[#888888]"
            >
              New Drop ID
            </label>
            <input
              id="new-drop-id"
              type="text"
              value={newSlug}
              onChange={(e) => {
                setNewSlug(sanitizeSlugInput(e.target.value));
                if (error) setError(null);
              }}
              placeholder="spider-drop-01"
              autoComplete="off"
              className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3 py-2 text-white focus:outline-none focus:border-[#555555] font-mono"
            />
            <button
              type="submit"
              className="w-full flex items-center justify-center gap-2 bg-white text-black font-semibold uppercase text-[10px] tracking-wider px-3 py-2 rounded hover:bg-[#e0e0e0] transition"
            >
              <Plus size={13} /> Create drop
            </button>
          </form>

          <div className="space-y-2">
            {drops.length === 0 && (
              <p className="text-[11px] text-[#777777] bg-[#181818] border border-[#272727] rounded p-4">
                No drops yet. Create one to give it a countdown page and popup card.
              </p>
            )}

            {drops.map((drop) => {
              const status = dropStatus(drop);
              const active = drop.id === selectedId;
              return (
                <div
                  key={drop.id}
                  className={`flex items-center justify-between gap-3 border rounded px-3 py-2.5 transition ${
                    active
                      ? "bg-[#252525] border-[#3a3a3a]"
                      : "bg-[#181818] border-[#272727] hover:border-[#3a3a3a]"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedId(drop.id)}
                    className="flex-1 min-w-0 text-left"
                  >
                    <span className="block text-[11px] font-semibold text-white truncate">
                      {drop.title || drop.slug}
                    </span>
                    <span className="flex items-center gap-2 text-[10px] text-[#777777] font-mono truncate">
                      <span>/{drop.slug}</span>
                      <span className={status.className}>• {status.label}</span>
                    </span>
                  </button>
                  <DropToggle
                    checked={drop.enabled}
                    onChange={() => handleToggle(drop)}
                    label={`Toggle countdown for ${drop.slug}`}
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Editor */}
        {selected ? (
          <div className="bg-[#181818] border border-[#272727] p-6 rounded space-y-5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-white">
                  {selected.title || selected.slug}
                </h2>
                <Link
                  href={`/drop/${selected.slug}`}
                  target="_blank"
                  className="flex items-center gap-1 text-[10px] uppercase tracking-wider text-[#999999] hover:text-white"
                >
                  Preview <ExternalLink size={11} />
                </Link>
              </div>
              <button
                type="button"
                onClick={handleDelete}
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-rose-400 hover:text-rose-300"
              >
                <Trash2 size={13} /> Delete
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-[11px] uppercase tracking-wider text-[#888888]">
                  Drop Title
                </label>
                <input
                  type="text"
                  value={selected.title}
                  onChange={(e) =>
                    updateLocal(selected.id, { title: e.target.value })
                  }
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3.5 py-2.5 text-white focus:outline-none focus:border-[#555555]"
                />
              </div>

              <div className="space-y-1">
                <label className="text-[11px] uppercase tracking-wider text-[#888888] flex items-center gap-2">
                  <Clock size={13} /> Drop Launch Date & Time
                </label>
                <input
                  type="datetime-local"
                  value={toDatetimeLocal(selected.targetAt)}
                  onChange={(e) =>
                    updateLocal(selected.id, {
                      targetAt: e.target.value
                        ? new Date(e.target.value).toISOString()
                        : "",
                    })
                  }
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3.5 py-2.5 text-white focus:outline-none focus:border-[#555555]"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 py-3 border-y border-[#252525]">
              <div className="space-y-1">
                <span className="text-[11px] uppercase tracking-wider text-white">
                  Countdown Page Active
                </span>
                <p className="text-[10px] text-[#777777]">
                  When on and the launch time is in the future, the drop page countdown is live
                  and the popup card announces this drop.
                </p>
              </div>
              <DropToggle
                checked={selected.enabled}
                onChange={() => handleToggle(selected)}
                label="Toggle countdown page"
              />
            </div>

            <div className="flex items-center justify-between gap-4 py-3 border-b border-[#252525]">
              <div className="space-y-1">
                <span className="text-[11px] uppercase tracking-wider text-white">
                  Blur the Drop Image Until Launch
                </span>
                <p className="text-[10px] text-[#777777]">
                  Images on the drop page and the popup artwork stay blurred until the
                  countdown ends, so the design is not revealed early.
                </p>
              </div>
              <DropToggle
                checked={selected.blurUntilLaunch}
                onChange={() =>
                  updateLocal(selected.id, {
                    blurUntilLaunch: !selected.blurUntilLaunch,
                  })
                }
                label="Blur the drop image until launch"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] uppercase tracking-wider text-[#888888]">
                Drop Page HTML
              </label>
              <TemplatePicker
                kind="drop"
                targetIso={selected.targetAt}
                hasContent={Boolean(selected.html.trim())}
                onLoad={(html) => updateLocal(selected.id, { html })}
              />
              <textarea
                value={selected.html}
                onChange={(e) =>
                  updateLocal(selected.id, { html: e.target.value })
                }
                rows={10}
                spellCheck={false}
                placeholder="<html>...paste the full countdown page HTML here...</html>"
                className="w-full bg-[#101010] border border-[#2e2e2e] rounded text-[11px] leading-relaxed px-3.5 py-3 text-[#d8d8d8] font-mono focus:outline-none focus:border-[#555555] resize-y"
              />
              <span className="text-[10px] text-[#666666]">
                Leave empty to use the built-in countdown page.
              </span>
            </div>

            <div className="bg-[#141414] border border-[#272727] rounded p-4 space-y-4">
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-white flex items-center gap-2">
                <Sparkles size={13} /> Popup Ad Card
              </h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-[#888888]">
                    Popup Title
                  </label>
                  <input
                    type="text"
                    value={selected.popupTitle}
                    onChange={(e) =>
                      updateLocal(selected.id, { popupTitle: e.target.value })
                    }
                    placeholder="The Spider Drop is coming"
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3.5 py-2.5 text-white focus:outline-none focus:border-[#555555]"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[11px] uppercase tracking-wider text-[#888888]">
                    Popup Image URL
                  </label>
                  <input
                    type="text"
                    value={selected.popupImage}
                    onChange={(e) =>
                      updateLocal(selected.id, { popupImage: e.target.value })
                    }
                    placeholder="/brand/models/editorial/sakura-mirror-portrait.png"
                    className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3.5 py-2.5 text-white focus:outline-none focus:border-[#555555]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] uppercase tracking-wider text-[#888888]">
                  Popup Text
                </label>
                <textarea
                  value={selected.popupText}
                  onChange={(e) =>
                    updateLocal(selected.id, { popupText: e.target.value })
                  }
                  rows={2}
                  placeholder="Limited pieces. First come, first served."
                  className="w-full bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3.5 py-2.5 text-white focus:outline-none focus:border-[#555555] resize-y"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="flex items-center gap-2 bg-white text-black font-semibold uppercase text-[11px] px-5 py-2.5 rounded hover:bg-[#e0e0e0] transition disabled:opacity-50"
              >
                <Save size={14} />
                <span>{saving ? "Saving..." : "Save Drop"}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="bg-[#181818] border border-[#272727] p-10 rounded text-center text-[11px] text-[#777777]">
            Select a drop to edit its countdown page and popup card.
          </div>
        )}
      </div>
    </div>
  );
}
