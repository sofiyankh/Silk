import { NextResponse } from "next/server";
import { loadOrderData } from "@/lib/admin-data";
import { compactDesignJson } from "@/lib/compact-design-json";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

// Build design data from the order's items when no local file exists yet
// (orders placed before design files were written automatically).
async function loadFromDatabase(orderNumber: string) {
  const order = await db.order.findUnique({
    where: { number: orderNumber },
    include: { items: true },
  });
  if (!order) return null;

  const customItems = order.items.filter((it) => it.customDesignJson);
  if (customItems.length === 0) return null;

  return {
    orderNumber: order.number,
    exportedAt: order.createdAt.toISOString(),
    source: "database",
    customer: {
      name: order.contactName,
      phone: order.contactPhone,
      email: order.contactEmail,
      address: order.shippingAddress,
      city: order.city,
      postalCode: order.postalCode,
    },
    designs: customItems.map((it) => ({
      productName: it.productName,
      size: it.size,
      color: it.color,
      quantity: it.quantity,
      project: compactDesignJson(it.customDesignJson!),
    })),
  };
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const orderNumber = searchParams.get("orderNumber");

    if (!orderNumber) {
      return NextResponse.json(
        { error: "orderNumber query parameter is required" },
        { status: 400 }
      );
    }

    const fileData = loadOrderData(orderNumber);
    if (fileData) {
      return NextResponse.json({ success: true, data: fileData });
    }

    const dbData = await loadFromDatabase(orderNumber);

    return NextResponse.json({ success: true, data: dbData });
  } catch (err: any) {
    console.error("Load order data error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to load order data" },
      { status: 500 }
    );
  }
}
