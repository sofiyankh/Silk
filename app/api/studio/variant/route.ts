import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const size = (searchParams.get("size") || "M").toUpperCase();

    const product = await db.product.findFirst({
      where: { slug: "essential-blank-hoodie" },
      include: {
        images: { orderBy: { position: "asc" } },
        variants: true,
      },
    });

    if (!product) {
      return NextResponse.json({ error: "Base hoodie product not found" }, { status: 404 });
    }

    const variant =
      product.variants.find((v) => v.size.toUpperCase() === size) ||
      product.variants.find((v) => v.size.toUpperCase() === "M") ||
      product.variants[0];

    if (!variant) {
      return NextResponse.json({ error: "No variant found" }, { status: 404 });
    }

    return NextResponse.json({
      variantId: variant.id,
      productId: product.id,
      productSlug: product.slug,
      size: variant.size,
      stock: variant.stock,
      priceMillimes: 89000, // Custom Studio 450GSM Hoodie price
      image:
        product.images[0]?.url ||
        "/hoodies/models/blank-model/men/white/whitehoodiefront.png",
    });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || "Failed to load studio variant" },
      { status: 500 }
    );
  }
}
