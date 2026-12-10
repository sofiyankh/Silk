import React from "react";
import { db } from "@/lib/db";
import { ProductsManager } from "./products-manager";
import { AdminPagination } from "@/components/AdminPagination";

export const revalidate = 0;

const PAGE_SIZE = 15;

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  const currentPage = Math.max(1, Number(searchParams?.page) || 1);
  const [products, totalCount] = await Promise.all([
    db.product.findMany({
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      include: {
        category: true,
        images: { orderBy: { position: "asc" } },
        variants: true,
      },
      orderBy: { createdAt: "desc" },
    }),
    db.product.count(),
  ]);

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-6 border-b border-[#252525] gap-4">
        <div>
          <h1 className="text-xl font-bold uppercase tracking-wider text-white">
            Catalog Products ({totalCount})
          </h1>
          <p className="text-xs text-[#888888] mt-0.5">
            Full Product CRUD: Add new designs, edit prices, manage variants & publication
          </p>
        </div>
      </div>

      <ProductsManager initialProducts={products} />
      <AdminPagination
        currentPage={currentPage}
        totalItems={totalCount}
        pageSize={PAGE_SIZE}
        basePath="/admin/products"
      />
    </div>
  );
}
