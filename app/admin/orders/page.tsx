import React from "react";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { OrdersTable } from "./orders-table";
import { AdminDbError } from "@/components/AdminDbError";
import { AdminPagination } from "@/components/AdminPagination";

export const revalidate = 0;

const PAGE_SIZE = 20;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams?: { page?: string; q?: string };
}) {
  const currentPage = Math.max(1, Number(searchParams?.page) || 1);
  const query = (searchParams?.q || "").trim();
  const where: Prisma.OrderWhereInput = query
    ? {
        OR: [
          { contactName: { contains: query, mode: "insensitive" } },
          { contactPhone: { contains: query } },
          { number: { contains: query, mode: "insensitive" } },
          { city: { contains: query, mode: "insensitive" } },
        ],
      }
    : {};

  let orders: any[] = [];
  let totalCount = 0;
  let designedOrderIds: string[] = [];
  try {
    [orders, totalCount] = await Promise.all([
      // Never select `customDesignJson` here: a single order can hold several
      // megabytes of base64 artwork, and pulling 20 of them makes Postgres
      // cancel the statement (57014) before the page can render.
      db.order.findMany({
        where,
        skip: (currentPage - 1) * PAGE_SIZE,
        take: PAGE_SIZE,
        select: {
          id: true,
          number: true,
          status: true,
          contactName: true,
          contactPhone: true,
          contactEmail: true,
          shippingAddress: true,
          city: true,
          postalCode: true,
          totalMillimes: true,
          subtotalMillimes: true,
          discountMillimes: true,
          shippingMillimes: true,
          discountCode: true,
          paymentMethod: true,
          notes: true,
          createdAt: true,
          items: {
            select: {
              id: true,
              productName: true,
              size: true,
              color: true,
              quantity: true,
              unitMillimes: true,
            },
          },
          statusHistory: { orderBy: { createdAt: "desc" } },
        },
        orderBy: { createdAt: "desc" },
      }),
      db.order.count({ where }),
    ]);

    // Which of these orders actually carry studio artwork? Asking for a
    // boolean keeps the payload tiny; the full JSON is fetched on demand.
    const ids = orders.map((o) => o.id);
    if (ids.length > 0) {
      const flagged = await db.$queryRaw<Array<{ orderId: string }>>`
        SELECT DISTINCT "orderId"
        FROM "OrderItem"
        WHERE "orderId" IN (${Prisma.join(ids)})
          AND "customDesignJson" IS NOT NULL
      `;
      designedOrderIds = flagged.map((row) => row.orderId);
    }
  } catch (err: any) {
    console.error("[Admin] DB unavailable:", err?.message || err);
    return <AdminDbError />;
  }

  const designed = new Set(designedOrderIds);
  const rows = orders.map((order) => ({
    ...order,
    items: order.items.map((item: any) => ({
      ...item,
      hasDesign: designed.has(order.id),
    })),
  }));

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const pageHref = (page: number) =>
    `/admin/orders?page=${page}${query ? `&q=${encodeURIComponent(query)}` : ""}`;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col gap-4 pb-6 border-b border-[#252525] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold uppercase tracking-wider text-white">
            Customer Orders ({totalCount})
          </h1>
          <p className="text-xs text-[#888888] mt-0.5">
            {query
              ? `Filtered by “${query}”`
              : "Audit trail, customer contact numbers, COD verification & CSV / Google Sheets storage"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form action="/admin/orders" className="flex items-center gap-2">
            <input
              type="search"
              name="q"
              defaultValue={query}
              placeholder="Search customer, phone, order #"
              aria-label="Search orders"
              className="w-52 rounded border border-[#2a2a2a] bg-[#181818] px-3 py-2 text-xs text-white placeholder:text-[#666666] focus:border-white focus:outline-none"
            />
            <button
              type="submit"
              className="rounded border border-[#2a2a2a] bg-[#1f1f1f] px-3 py-2 text-xs font-semibold uppercase tracking-wider text-white transition hover:border-white"
            >
              Search
            </button>
            {query && (
              <a
                href="/admin/orders"
                className="text-[11px] text-[#888888] underline underline-offset-2 hover:text-white"
              >
                Clear
              </a>
            )}
          </form>

          <a
            href="/api/admin/orders/export-csv"
            download
            className="flex items-center gap-2 rounded border border-emerald-700/60 bg-emerald-950/80 px-3.5 py-2 text-xs font-semibold uppercase tracking-wider text-emerald-200 transition hover:bg-emerald-900"
          >
            <svg
              className="h-4 w-4"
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
            <span>Export CSV</span>
          </a>
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="rounded border border-[#272727] bg-[#181818] p-10 text-center text-sm text-[#888888]">
          {query ? `No orders match “${query}”.` : "No orders yet."}
        </div>
      ) : (
        <OrdersTable initialOrders={rows} />
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-[#252525] pt-4 text-xs text-[#aaaaaa]">
          <span>
            Page <strong className="text-white">{currentPage}</strong> of{" "}
            <strong className="text-white">{totalPages}</strong> ({totalCount} orders)
          </span>
          <div className="flex items-center gap-2">
            {currentPage > 1 ? (
              <a
                href={pageHref(currentPage - 1)}
                className="rounded border border-[#2a2a2a] bg-[#181818] px-3 py-1.5 text-white transition hover:border-white"
              >
                ← Prev
              </a>
            ) : (
              <span className="cursor-not-allowed rounded border border-[#222222] bg-[#141414] px-3 py-1.5 text-[#555555]">
                ← Prev
              </span>
            )}
            {currentPage < totalPages ? (
              <a
                href={pageHref(currentPage + 1)}
                className="rounded border border-[#2a2a2a] bg-[#181818] px-3 py-1.5 text-white transition hover:border-white"
              >
                Next →
              </a>
            ) : (
              <span className="cursor-not-allowed rounded border border-[#222222] bg-[#141414] px-3 py-1.5 text-[#555555]">
                Next →
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
