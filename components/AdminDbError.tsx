"use client";

import React from "react";

export function AdminDbError() {
  return (
    <div className="max-w-xl mx-auto mt-12 bg-[#181818] border border-rose-700/60 p-6 rounded space-y-3 text-center">
      <p className="text-sm font-semibold text-rose-300">
        Database temporarily unavailable. Refresh in a few seconds.
      </p>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="text-xs text-white underline"
      >
        Reload
      </button>
    </div>
  );
}
