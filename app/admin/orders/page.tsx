import React from "react";
import { db } from "@/lib/db";
import { OrdersTable } from "./orders-table";
import { AdminDbError } from "@/components/AdminDbError";
import { AdminPagination } from "@/components/AdminPagination";

export const revalidate = 0;

const PAGE_SIZE = 20;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  const currentPage = Math.max(1, Number(searchParams?.page) || 1);
  let orders: any[] = [];
  let totalCount = 0;
  try {
    [orders, totalCount] = await Promise.all([
      db.order.findMany({
        skip: (currentPage - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        include: {
          items: {
            select: {
              id: true,
              productName: true,
              size: true,
              color: true,
              quantity: true,
              unitMillimes: true,
              customDesignJson: true,
            },
          },
          statusHistory: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.order.count(),
    ]);
  } catch (err: any) {
    console.error("[Admin] DB unavailable:", err?.message || err);
    return <AdminDbError />;
  }

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-[#252525] gap-4">
        <div>
          <h1 className="text-xl font-bold uppercase tracking-wider text-white">
            Customer Orders ({totalCount})
          </h1>
          <p className="text-xs text-[#888888] mt-0.5">
            Audit trail, customer contact numbers, COD verification & CSV / Google Sheets storage
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/api/admin/orders/export-csv"
            download
            className="flex items-center gap-2 px-3.5 py-2 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-700/60 text-emerald-200 text-xs font-semibold uppercase tracking-wider rounded transition"
          >
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
              />
            </svg>
            <span>Export CSV (Google Sheets)</span>
          </a>
        </div>
      </div>

      <OrdersTable initialOrders={orders} />
      <AdminPagination
        currentPage={currentPage}
        totalItems={totalCount}
        pageSize={PAGE_SIZE}
        basePath="/admin/orders"
      />
    </div>
  );
}
