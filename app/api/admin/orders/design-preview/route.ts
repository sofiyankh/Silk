import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { loadOrderData } from "@/lib/admin-data";

export const dynamic = "force-dynamic";

function safeParse(json: string | null | undefined): any {
  if (!json) return null;
  try {
    return JSON.parse(json);
  } catch {
    return null;
  }
}

// Returns the full studio project for an order (artwork images included) so the
// admin can see a 2D model of the hoodie with every design at its real
// coordinates. Database data wins because local files are saved with compacted
// artwork markers; the file is only a fallback.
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

    const order = await db.order.findUnique({
      where: { number: orderNumber },
      include: { items: true },
    });

    const customer = order
      ? {
          name: order.contactName,
          phone: order.contactPhone,
          email: order.contactEmail,
          address: order.shippingAddress,
          city: order.city,
          postalCode: order.postalCode,
        }
      : null;

    const customItems = order ? order.items.filter((it) => it.customDesignJson) : [];
    const designs = customItems
      .map((it) => ({
        productName: it.productName,
        size: it.size,
        color: it.color,
        quantity: it.quantity,
        kind: "studio" as const,
        project: safeParse(it.customDesignJson),
      }))
      .filter((d) => d.project && d.project.panels);

    if (designs.length > 0) {
      return NextResponse.json({
        success: true,
        data: { orderNumber, source: "database", customer, designs },
      });
    }

    // Fallback to the local order file (artwork may only be stored as markers).
    const fileData = loadOrderData(orderNumber);
    if (fileData) {
      if (Array.isArray(fileData.designs)) {
        const fileDesigns = fileData.designs
          .map((d: any) => ({
            productName: d.productName,
            size: d.size,
            color: d.color,
            quantity: d.quantity,
            kind: "studio" as const,
            project: d.project || null,
          }))
          .filter((d: any) => d.project && d.project.panels);
        if (fileDesigns.length > 0) {
          return NextResponse.json({
            success: true,
            data: {
              orderNumber,
              source: "file",
              customer: fileData.customer || customer,
              designs: fileDesigns,
            },
          });
        }
      }

      // Legacy canvas format (logos on a 1200x900 canvas).
      if (Array.isArray(fileData.logos)) {
        return NextResponse.json({
          success: true,
          data: {
            orderNumber,
            source: "file",
            customer: fileData.customer || customer,
            designs: [
              {
                productName: fileData.productName || "Custom order",
                size: fileData.size,
                color: fileData.color,
                quantity: 1,
                kind: "canvas",
                project: {
                  hoodieSize: fileData.size,
                  garmentColor:
                    fileData.fabric?.color || fileData.color || "#1b1b1b",
                  colorName: fileData.color,
                  canvasWidth: fileData.canvasWidth || 1200,
                  canvasHeight: fileData.canvasHeight || 900,
                  logos: fileData.logos,
                  designNotes: fileData.designNotes,
                },
              },
            ],
          },
        });
      }
    }

    return NextResponse.json({ success: true, data: null });
  } catch (err: any) {
    console.error("Design preview error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to build design preview" },
      { status: 500 }
    );
  }
}
