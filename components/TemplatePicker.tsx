"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink } from "@/components/icons";

export type TemplateKind = "launch" | "drop";

type TemplateEntry = {
  id: string;
  name: string;
  kind: TemplateKind;
  file: string;
  description?: string;
};

/**
 * Dropdown over /templates/index.json. Loads the chosen template's HTML into
 * the admin textarea and swaps its TARGET date for the date set in the admin,
 * so a pasted template never counts down to the wrong moment.
 */
export function TemplatePicker({
  kind,
  targetIso,
  hasContent,
  onLoad,
}: {
  kind: TemplateKind;
  targetIso?: string;
  hasContent: boolean;
  onLoad: (html: string) => void;
}) {
  const [templates, setTemplates] = useState<TemplateEntry[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registryFailed, setRegistryFailed] = useState(false);

  useEffect(() => {
    let active = true;

    fetch("/templates/index.json", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return;
        if (!Array.isArray(data?.templates)) {
          setRegistryFailed(true);
          return;
        }
        setTemplates(
          (data.templates as TemplateEntry[]).filter((t) => t.kind === kind)
        );
      })
      .catch(() => {
        if (active) setRegistryFailed(true);
      });

    return () => {
      active = false;
    };
  }, [kind]);

  const selected = templates.find((t) => t.id === selectedId) || null;

  const handleLoad = async () => {
    if (!selected) return;
    if (
      hasContent &&
      !window.confirm(
        "Replace the HTML currently in the field with this template?"
      )
    ) {
      return;
    }

    setBusy(true);
    setError(null);

    try {
      const res = await fetch(selected.file, { cache: "no-store" });
      if (!res.ok) throw new Error(`Template unavailable (${res.status}).`);
      let html = await res.text();

      const parsed = targetIso ? Date.parse(targetIso) : Number.NaN;
      if (Number.isFinite(parsed)) {
        html = html.replace(
          /(var\s+TARGET\s*=\s*new Date\()"[^"]*"(\)\.getTime\(\);)/,
          `$1"${new Date(parsed).toISOString()}"$2`
        );
      }

      onLoad(html);
      setSelectedId("");
    } catch (err: any) {
      setError(err?.message || "Could not load the template.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selectedId}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setError(null);
          }}
          aria-label="Choose a countdown template"
          className="flex-1 min-w-[180px] bg-[#202020] border border-[#2e2e2e] rounded text-xs px-3 py-2 text-white focus:outline-none focus:border-[#555555]"
        >
          <option value="">
            {registryFailed
              ? "Templates unavailable"
              : templates.length
                ? "Choose a template…"
                : "Loading templates…"}
          </option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={handleLoad}
          disabled={!selected || busy}
          className="px-3.5 py-2 rounded bg-white text-black font-semibold uppercase text-[10px] tracking-wider hover:bg-[#e0e0e0] transition disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {busy ? "Loading…" : "Use template"}
        </button>

        {selected && (
          <a
            href={selected.file}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-[#888888] hover:text-white transition"
          >
            Preview <ExternalLink size={11} />
          </a>
        )}
      </div>

      {selected?.description && !error && (
        <p className="text-[10px] text-[#666666]">{selected.description}</p>
      )}

      {error && <p className="text-[10px] text-rose-400">{error}</p>}

      {!error && (
        <p className="text-[10px] text-[#666666]">
          The template's countdown date is replaced with the date set above.
        </p>
      )}
    </div>
  );
}
