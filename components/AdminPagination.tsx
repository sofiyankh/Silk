import React from "react";
import Link from "next/link";

interface AdminPaginationProps {
  currentPage: number;
  totalItems: number;
  pageSize: number;
  basePath: string;
}

export function AdminPagination({
  currentPage,
  totalItems,
  pageSize,
  basePath,
}: AdminPaginationProps) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  if (totalPages <= 1) return null;

  const prevPage = Math.max(1, currentPage - 1);
  const nextPage = Math.min(totalPages, currentPage + 1);

  return (
    <div className="flex items-center justify-between pt-4 border-t border-[#252525] text-xs text-[#aaaaaa]">
      <span>
        Page <strong className="text-white">{currentPage}</strong> of{" "}
        <strong className="text-white">{totalPages}</strong> ({totalItems} total)
      </span>
      <div className="flex items-center gap-2">
        {currentPage > 1 ? (
          <Link
            href={`${basePath}?page=${prevPage}`}
            className="px-3 py-1.5 bg-[#181818] border border-[#2a2a2a] hover:border-white text-white rounded transition"
          >
            ← Prev
          </Link>
        ) : (
          <span className="px-3 py-1.5 bg-[#141414] border border-[#222222] text-[#555555] rounded cursor-not-allowed">
            ← Prev
          </span>
        )}
        {currentPage < totalPages ? (
          <Link
            href={`${basePath}?page=${nextPage}`}
            className="px-3 py-1.5 bg-[#181818] border border-[#2a2a2a] hover:border-white text-white rounded transition"
          >
            Next →
          </Link>
        ) : (
          <span className="px-3 py-1.5 bg-[#141414] border border-[#222222] text-[#555555] rounded cursor-not-allowed">
            Next →
          </span>
        )}
      </div>
    </div>
  );
}
