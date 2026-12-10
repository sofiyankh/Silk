import React from "react";
import Link from "next/link";

/**
 * Shown when Admin → Settings switches the collections page off
 * ("collections.enabled" = false).
 */
export function CollectionsClosed() {
  return (
    <div className="min-h-[70vh] grid place-items-center bg-silk-bg px-6 text-center">
      <div className="max-w-md space-y-3">
        <p className="text-[10px] uppercase tracking-[0.35em] text-silk-grey">
          SILK Collections
        </p>
        <h1 className="text-2xl font-medium text-silk-black">
          The collections archive is currently closed.
        </h1>
        <p className="text-sm text-silk-grey">
          Please check back soon or keep browsing the shop.
        </p>
        <Link
          href="/shop"
          className="inline-block bg-silk-black text-white text-[11px] uppercase tracking-[0.2em] font-semibold px-6 py-3 hover:bg-black transition"
        >
          Browse the shop
        </Link>
      </div>
    </div>
  );
}
