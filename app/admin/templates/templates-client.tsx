"use client";

import React, { useEffect, useMemo, useState } from "react";
import { renderCollageToDataUrl } from "@/lib/collage-templates";
import type { StoredCollageTemplate } from "@/lib/collage-templates-store";

export function TemplatesClient({
  initialTemplates,
}: {
  initialTemplates: StoredCollageTemplate[];
}) {
  const [templates, setTemplates] = useState<StoredCollageTemplate[]>(initialTemplates);
  const [jsonText, setJsonText] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});

  const PAGE_SIZE = 9;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return templates;
    return templates.filter(
      (t) =>
        t.name.toLowerCase().includes(q) ||
        t.nameTn.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
    );
  }, [search, templates]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedTemplates = useMemo(
    () => filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filtered, safePage]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const next: Record<string, string> = {};
      for (const tpl of pagedTemplates) {
        if (previews[tpl.id]) {
          next[tpl.id] = previews[tpl.id];
          continue;
        }
        try {
          next[tpl.id] = await renderCollageToDataUrl(tpl, []);
        } catch {
          // ignore
        }
      }
      if (!cancelled) setPreviews((prev) => ({ ...prev, ...next }));
    })();
    return () => {
      cancelled = true;
    };
  }, [pagedTemplates]);

  const handleFileUpload = (files: FileList | null) => {
    const file = files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setJsonText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const handlePublish = async () => {
    if (!jsonText.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      const parsed = JSON.parse(jsonText);
      const res = await fetch("/api/admin/collage-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg(`Error: ${data.error || "Invalid JSON"}`);
      } else {
        setTemplates(data.templates);
        setJsonText("");
        setMsg("Template uploaded & published to Studio!");
      }
    } catch (err: any) {
      setMsg(`Error: ${err?.message || "Invalid JSON syntax"}`);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (tpl: StoredCollageTemplate) => {
    const nextState = tpl.isActive === false;
    const res = await fetch("/api/admin/collage-templates", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: tpl.id, isActive: nextState }),
    });
    const data = await res.json();
    if (res.ok) setTemplates(data.templates);
  };

  const handleDelete = async (id: string) => {
    const res = await fetch(`/api/admin/collage-templates?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (res.ok) setTemplates(data.templates);
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold uppercase tracking-tight text-white">
          Studio Collage Templates
        </h1>
        <p className="text-xs text-[#888888] mt-1">
          Upload custom JSON template designs. Active templates appear immediately in the customer Studio grid.
        </p>
      </div>

      {/* Upload / Paste Custom Design JSON */}
      <div className="bg-[#181818] border border-[#2a2a2a] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            Upload Custom Design Template (.json)
          </h2>
          <label className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider bg-white text-black rounded-sm cursor-pointer hover:bg-neutral-200 transition">
            <span>Choose .JSON File</span>
            <input
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                handleFileUpload(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>

        <textarea
          rows={8}
          value={jsonText}
          onChange={(e) => setJsonText(e.target.value)}
          placeholder='Paste template JSON here (or choose a .json file above)...'
          className="w-full bg-[#121212] border border-[#2a2a2a] p-3 text-xs font-mono text-[#e5e5e5] focus:outline-none focus:border-white"
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            disabled={saving || !jsonText.trim()}
            onClick={handlePublish}
            className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider bg-[#22C55E] text-black rounded-sm hover:bg-[#16A34A] disabled:opacity-40 transition cursor-pointer"
          >
            {saving ? "Publishing..." : "Upload & Publish to Studio"}
          </button>
          {msg && (
            <span
              className={`text-xs font-medium ${
                msg.startsWith("Error") ? "text-red-400" : "text-emerald-400"
              }`}
            >
              {msg}
            </span>
          )}
        </div>
      </div>

      {/* Search + Grid of Templates */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-bold uppercase tracking-wider text-white">
            All Studio Designs ({filtered.length})
          </h2>
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search templates by name or ID..."
            className="w-full sm:w-72 bg-[#181818] border border-[#2a2a2a] px-3 py-2 text-xs text-white focus:outline-none focus:border-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {pagedTemplates.map((tpl) => (
            <div
              key={tpl.id}
              className={`bg-[#181818] border p-4 flex flex-col justify-between gap-3 ${
                tpl.isActive === false ? "border-[#2a2a2a] opacity-60" : "border-[#3a3a3a]"
              }`}
            >
              <div className="space-y-3">
                <div className="aspect-[6/7] w-full bg-[#101010] border border-[#2a2a2a] flex items-center justify-center overflow-hidden p-2">
                  {previews[tpl.id] ? (
                    <img
                      src={previews[tpl.id]}
                      alt={tpl.name}
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-[11px] text-[#666]">Rendering preview...</span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white truncate">{tpl.name}</h3>
                    <span className="text-[10px] font-mono px-2 py-0.5 bg-[#242424] text-[#ccc] rounded">
                      {tpl.photoCount} photos
                    </span>
                  </div>
                  <p className="text-[11px] text-[#888888] mt-1 line-clamp-2">
                    {tpl.description || tpl.id}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => toggleActive(tpl)}
                  className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider rounded-sm cursor-pointer ${
                    tpl.isActive === false
                      ? "bg-[#2a2a2a] text-[#999]"
                      : "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                  }`}
                >
                  {tpl.isActive === false ? "Hidden" : "Active"}
                </button>
                {tpl.isCustom && (
                  <button
                    type="button"
                    onClick={() => handleDelete(tpl.id)}
                    className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-red-400 hover:bg-red-500/10 rounded-sm cursor-pointer"
                  >
                    Delete
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between pt-4 border-t border-[#252525] text-xs text-[#aaaaaa]">
            <span>
              Page <strong className="text-white">{safePage}</strong> of{" "}
              <strong className="text-white">{totalPages}</strong> ({filtered.length} total)
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 bg-[#181818] border border-[#2a2a2a] hover:border-white text-white rounded disabled:opacity-40 cursor-pointer"
              >
                ← Prev
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 bg-[#181818] border border-[#2a2a2a] hover:border-white text-white rounded disabled:opacity-40 cursor-pointer"
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
