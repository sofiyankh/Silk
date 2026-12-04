import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { sendWhatsAppNotification } from "@/lib/whatsapp-service";
import { saveOrderData } from "@/lib/admin-data";
import { compactDesignJson } from "@/lib/compact-design-json";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

const DEBUG_PERF = true;

// Vercel caps serverless request bodies at 4.5 MB, so refuse anything close to
// that limit here with a clear message instead of the platform's generic 413.
// Large artwork is compressed in the studio before it reaches this route.
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const MAX_DESIGN_BYTES = 3.5 * 1024 * 1024;

// Large design JSON makes the order transaction slow (Supabase pooler + 1 MB of
// base64). The default function timeout is too short for that.
export const maxDuration = 60;

// Throttle storefront revalidation during order bursts (15s cooldown)
const REVALIDATE_COOLDOWN_MS = 15000;
let lastStorefrontRevalidateAt = 0;

// Generate next collision-safe order number
async function generateOrderNumber(client: Prisma.TransactionClient | typeof db): Promise<string> {
  const latestOrder = await client.order.findFirst({
    orderBy: { createdAt: "desc" },
    select: { number: true },
  });

  let nextSequence = 1;
  if (latestOrder?.number) {
    const match = latestOrder.number.match(/\d+/);
    if (match) {
      nextSequence = parseInt(match[0], 10) + 1;
    }
  }

  return `ORD-${String(nextSequence).padStart(6, "0")}`;
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      items,
      shippingInfo,
      paymentMethod = "COD",
      discountCode,
    } = body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "No items in order" }, { status: 400 });
    }

    if (!shippingInfo || !shippingInfo.fullName || !shippingInfo.phone || !shippingInfo.address) {
      return NextResponse.json({ error: "Missing required shipping information" }, { status: 400 });
    }

    // Payload size guard: reject oversized designs before touching the DB.
    const bodySizeBytes = Buffer.byteLength(JSON.stringify(body), "utf8");
    if (bodySizeBytes > MAX_BODY_BYTES) {
      return NextResponse.json(
        { error: "Request payload too large (max 4 MB). Please use a smaller image." },
        { status: 413 }
      );
    }
    for (const it of items) {
      if (
        typeof it?.customDesignJson === "string" &&
        Buffer.byteLength(it.customDesignJson, "utf8") > MAX_DESIGN_BYTES
      ) {
        return NextResponse.json(
          { error: "A single design is too large (max 3.5 MB). Please use a smaller image." },
          { status: 413 }
        );
      }
    }

    const requestStartTime = Date.now();

    // Step 7 optimization: Pre-fetch all variants & prices in ONE query before the transaction.
    // The order number lookup runs at the same time: both are independent reads
    // and every query is a round trip to the hosted database.
    const variantIds = items.map((it: any) => it.variantId).filter(Boolean);
    const orderNumberPromise = generateOrderNumber(db);
    const variantLookupStart = DEBUG_PERF ? performance.now() : 0;
    const variantsList = await db.variant.findMany({
      where: { id: { in: variantIds } },
      include: { product: true },
    });
    if (DEBUG_PERF) {
      console.log(
        `[Orders] variant lookup ms=${(performance.now() - variantLookupStart).toFixed(1)} count=${variantsList.length}`
      );
    }
    const variantsMap = new Map(variantsList.map((v) => [v.id, v]));

    for (const item of items) {
      if (!item.variantId || !item.quantity || item.quantity <= 0) {
        return NextResponse.json({ error: "Invalid item format or quantity" }, { status: 400 });
      }
      const variant = variantsMap.get(item.variantId);
      if (!variant) {
        return NextResponse.json({ error: `Variant ${item.variantId} not found` }, { status: 400 });
      }
      if (variant.stock < item.quantity) {
        return NextResponse.json(
          { error: `Insufficient stock for ${variant.product.nameEn} (${variant.size}). Only ${variant.stock} available.` },
          { status: 400 }
        );
      }
    }

    // Build order items & totals upfront (no interactive tx yet)
    let subtotalMillimes = 0;
    const orderItemsData: {
      variantId: string;
      productName: string;
      size: string;
      color: string;
      quantity: number;
      unitMillimes: number;
      customDesignJson: string | null;
    }[] = [];

    for (const item of items) {
      const variant = variantsMap.get(item.variantId)!;
      const isCustom = Boolean(item.isCustomDesign && item.customDesignJson);
      const unitPrice = isCustom
        ? 89000
        : variant.priceOverrideMillimes ?? variant.product.basePriceMillimes;
      subtotalMillimes += unitPrice * item.quantity;

      orderItemsData.push({
        variantId: variant.id,
        productName: isCustom
          ? item.name || "Custom SILK Studio 450GSM Hoodie"
          : variant.product.nameEn,
        size: variant.size,
        color: item.color || variant.color,
        quantity: item.quantity,
        unitMillimes: unitPrice,
        customDesignJson: isCustom ? String(item.customDesignJson) : null,
      });
    }

    if (DEBUG_PERF) {
      for (const it of orderItemsData) {
        console.log(
          `[Orders] item customDesignJson bytes=${it.customDesignJson ? Buffer.byteLength(it.customDesignJson, "utf8") : 0}`
        );
      }
    }

    let discountMillimes = 0;
    let validatedDiscountCode: string | null = null;
    if (discountCode && typeof discountCode === "string") {
      const cleanCode = discountCode.trim().toUpperCase();
      if (cleanCode === "SILK10") {
        discountMillimes = Math.round((subtotalMillimes * 10) / 100);
        validatedDiscountCode = "SILK10";
      } else if (cleanCode === "WELCOME") {
        discountMillimes = Math.round((subtotalMillimes * 15) / 100);
        validatedDiscountCode = "WELCOME";
      }
    }

    const shippingMillimes = subtotalMillimes >= 100000 ? 0 : 7000;
    const totalMillimes = Math.max(0, subtotalMillimes - discountMillimes + shippingMillimes);
    const orderNumberStart = DEBUG_PERF ? performance.now() : 0;
    const initialOrderNumber = await orderNumberPromise;
    if (DEBUG_PERF) {
      console.log(
        `[Orders] orderNumber=${initialOrderNumber} ms=${(performance.now() - orderNumberStart).toFixed(1)}`
      );
    }
    const orderCreatedAt = new Date();
    const contactName = shippingInfo.fullName.trim();
    const contactPhone = shippingInfo.phone.trim();
    const contactEmail = (shippingInfo.email || "").trim();
    const shippingAddress = `${shippingInfo.address.trim()}, ${shippingInfo.city || "Tunis"}`;
    const city = shippingInfo.city || "Tunis";
    const postalCode = shippingInfo.postalCode || "1000";
    const notes = shippingInfo.notes ? shippingInfo.notes.trim() : null;

    const sheetWebhook = process.env.GOOGLE_SHEET_WEBHOOK_URL;

    // 1. Log the order to Google Sheets in the BACKGROUND. The sheet is an
    //    external backup log, so it must never sit in front of the database
    //    write: the customer has already uploaded the design artwork with this
    //    request, and waiting a few extra seconds for Apps Script made the
    //    checkout look stuck. This promise resolves true when the row exists.
    let sheetSync: Promise<boolean> = Promise.resolve(false);
    if (sheetWebhook) {
      const customItems = orderItemsData.filter((it) => it.customDesignJson);
      const customSummary = customItems
        .map((it) => {
          try {
            const parsed = JSON.parse(it.customDesignJson!);
            const pieces = Object.entries(parsed.panels || {})
              .filter(([, arr]: any) => Array.isArray(arr) && arr.length > 0)
              .map(([pName, arr]: any) => `${pName}: ${arr.map((a: any) => `${a.name} (${a.sizeCm?.width}x${a.sizeCm?.height}cm)`).join(", ")}`)
              .join(" | ");
            return `Size ${parsed.hoodieSize} (${parsed.garmentColor}) [${pieces}]`;
          } catch {
            return "Custom Design";
          }
        })
        .join(" ; ");

      const compactJson = customItems
        .map((it) => compactDesignJson(it.customDesignJson))
        .filter(Boolean);

      sheetSync = fetch(sheetWebhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber: initialOrderNumber,
          orderDate: orderCreatedAt.toISOString(),
          customerName: contactName,
          customerPhone: contactPhone,
          customerEmail: contactEmail,
          governorate: shippingInfo.governorate || city,
          city,
          shippingAddress,
          postalCode,
          itemsSummary: orderItemsData
            .map((it) => `${it.productName} (${it.color}/${it.size}) x${it.quantity}${it.customDesignJson ? " [Custom Design]" : ""}`)
            .join(" | "),
          totalPieces: orderItemsData.reduce((s, it) => s + it.quantity, 0),
          subtotalTND: (subtotalMillimes / 1000).toFixed(3),
          discountTND: (discountMillimes / 1000).toFixed(3),
          discountCode: validatedDiscountCode || "",
          shippingTND: (shippingMillimes / 1000).toFixed(3),
          totalTND: (totalMillimes / 1000).toFixed(3),
          paymentMethod: "COD",
          status: "PENDING",
          notes: notes || "",
          customDesignSummary: customSummary,
          customDesignJson: compactJson.length > 0 ? JSON.stringify(compactJson) : "",
          dbStatus: "PENDING_DB_SAVE",
        }),
        signal: AbortSignal.timeout(8000),
      }).then(
        () => true,
        (sheetErr: any) => {
          console.warn(
            "[Orders] Initial Google Sheet sync failed (non-fatal):",
            sheetErr?.message
          );
          return false;
        }
      );
      // Never leave an unhandled rejection behind when the client aborts.
      sheetSync.catch(() => false);
    }

    // 2. Persist to the database BEFORE responding. An order shown as
    // confirmed to the customer must actually exist in the DB — never return
    // success for a background save that can still fail.
    //
    // The stock decrement and the order insert go out as ONE batched
    // transaction (array form). An interactive transaction cannot be used
    // here: the database sits behind Supabase's PgBouncer pooler, where a
    // client-held transaction can be left open for minutes (P2028 "Transaction
    // already closed: 151003 ms passed"). The batch is a single transaction on
    // one pooled connection, so it is atomic, fast, and safe with PgBouncer.
    const MAX_ATTEMPTS = 3;
    const createOrderWithRetries = async () => {
      let orderNumber = initialOrderNumber;
      let lastError: any = null;

      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        try {
          const operations: any[] = items.map((item: any) =>
            db.variant.update({
              where: { id: item.variantId },
              data: { stock: { decrement: item.quantity } },
            })
          );

          operations.push(
            db.order.create({
              data: {
                number: orderNumber,
                userId: null,
                addressId: null,
                status: "PENDING",
                subtotalMillimes,
                discountMillimes,
                shippingMillimes,
                totalMillimes,
                discountCode: validatedDiscountCode,
                contactName,
                contactPhone,
                contactEmail,
                shippingAddress,
                city,
                postalCode,
                paymentMethod: "COD",
                notes,
                items: {
                  create: orderItemsData,
                },
                statusHistory: {
                  create: {
                    status: "PENDING",
                    changedBy: "customer",
                    note: "Client order placed via COD (Cash On Delivery)",
                  },
                },
              },
            })
          );

          const results = await db.$transaction(operations);
          // The order insert is the last operation in the batch.
          return results[results.length - 1];
        } catch (err: any) {
          lastError = err;
          const isNumberCollision =
            err?.code === "P2002" && String(err?.meta?.target || "").includes("number");
          const isExpiredTransaction =
            err?.code === "P2028" ||
            /transaction already closed|expired transaction|transaction.*timed out/i.test(err?.message || "");
          const isConnectionError =
            err?.code === "P1017" || /connection.*closed/i.test(err?.message || "");

          if (isNumberCollision) {
            orderNumber = await generateOrderNumber(db);
          } else if (!isExpiredTransaction && !isConnectionError) {
            throw err;
          }

          if (attempt === MAX_ATTEMPTS) throw err;
          console.warn(
            `[Orders] DB save attempt ${attempt} failed (${err?.code || err?.message}), retrying…`
          );
          await new Promise((res) => setTimeout(res, 150 * attempt));
        }
      }
      throw lastError;
    };

    let createdOrder: any;
    const dbStartedAt = Date.now();
    try {
      createdOrder = await createOrderWithRetries();
    } catch (dbErr: any) {
      console.error("[Orders] DB save failed:", dbErr?.message || dbErr);
      // The row must exist before it can be flagged, and this path is rare, so
      // it is fine to wait for the sheet log here.
      const sheetRowReady = await sheetSync;
      if (sheetWebhook && sheetRowReady) {
        await fetch(sheetWebhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "updateDbStatus",
            orderNumber: initialOrderNumber,
            dbStatus: "NOT_SAVED_IN_DB",
            dbError: dbErr?.message || "Database save failed",
          }),
          signal: AbortSignal.timeout(4000),
        }).catch(() => {});
      }
      return NextResponse.json(
        {
          error:
            "We could not save your order. Your cart is safe — please try again in a moment.",
        },
        { status: 500 }
      );
    }

    const dbSavedAt = Date.now();
    if (DEBUG_PERF) {
      console.log(
        `[Orders] transaction ms=${dbSavedAt - dbStartedAt}`
      );
    }

    if (sheetWebhook) {
      // The row was requested before the DB write, so by now it is usually
      // already appended: this wait does not add the sheet time to the DB
      // time, it only overlaps them. It stays awaited because a serverless
      // function can freeze right after the response, which would silently
      // lose the CSV row.
      const sheetWaitStart = Date.now();
      const sheetRowReady = await sheetSync;
      if (DEBUG_PERF) {
        console.log(`[Orders] sheetSync wait ms=${Date.now() - sheetWaitStart} ready=${sheetRowReady}`);
      }
      if (sheetRowReady) {
        // Indicator only (the database is authoritative): best-effort, so a
        // slow Apps Script run never holds the customer's confirmation.
        void fetch(sheetWebhook, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "updateDbStatus",
            orderNumber: initialOrderNumber,
            finalOrderNumber: createdOrder.number,
            orderId: createdOrder.id,
            dbStatus: "SAVED_IN_DB",
          }),
          signal: AbortSignal.timeout(8000),
        }).catch(() => {});
      }
    }

    // 3. Save the studio design JSON next to the order so the admin
    // dashboard can load it (public/data/orders/order-<number>.json).
    const customItems = orderItemsData.filter((it) => it.customDesignJson);
    let savedFileBytes = 0;
    let fileWriteMs = 0;
    if (customItems.length > 0) {
      const saveStart = DEBUG_PERF ? performance.now() : Date.now();
      try {
        savedFileBytes = saveOrderData(createdOrder.number, {
          orderNumber: createdOrder.number,
          exportedAt: new Date().toISOString(),
          customer: {
            name: contactName,
            phone: contactPhone,
            email: contactEmail,
            address: shippingAddress,
            city,
            postalCode,
          },
          designs: customItems.map((it) => ({
            productName: it.productName,
            size: it.size,
            color: it.color,
            quantity: it.quantity,
            project: compactDesignJson(it.customDesignJson),
          })),
        });
      } catch (fileErr: any) {
        console.warn("[Orders] Could not write design JSON file (non-fatal):", fileErr?.message);
      }
      fileWriteMs = performance.now() - saveStart;
      if (DEBUG_PERF) {
        console.log(
          `[Orders] saveOrderData ms=${fileWriteMs.toFixed(1)} bytes=${savedFileBytes}`
        );
      }
    }

    // Admin alert only: never keep the customer waiting on WhatsApp.
    void sendWhatsAppNotification({
      orderNumber: createdOrder.number,
      customerName: contactName,
      customerPhone: contactPhone,
      customerEmail: contactEmail,
      shippingAddress,
      city,
      postalCode,
      subtotalMillimes,
      discountMillimes,
      shippingMillimes,
      totalMillimes,
      discountCode: validatedDiscountCode,
      paymentMethod: "COD",
      notes,
      items: orderItemsData.map((it) => ({
        productName: it.productName,
        color: it.color,
        size: it.size,
        quantity: it.quantity,
        unitPriceMillimes: it.unitMillimes,
      })),
    }).catch(() => {});

    try {
      const now = Date.now();
      if (now - lastStorefrontRevalidateAt >= REVALIDATE_COOLDOWN_MS) {
        lastStorefrontRevalidateAt = now;
        revalidatePath("/");
        revalidatePath("/shop");
        revalidatePath("/collections");
        const productSlugs = Array.from(new Set(variantsList.map((v) => v.product?.slug).filter(Boolean)));
        for (const slug of productSlugs) {
          revalidatePath(`/product/${slug}`);
        }
      }
    } catch {}

    if (process.env.NODE_ENV === "development") {
      console.log(
        `[Orders] ${createdOrder.number} saved in ${Date.now() - requestStartTime}ms` +
          ` (db ${dbSavedAt - dbStartedAt}ms, body ${dbStartedAt - requestStartTime}ms,` +
          ` sheet ${Date.now() - dbSavedAt}ms)`
      );
    }

    if (DEBUG_PERF) {
      console.log(`[Orders] total ms=${Date.now() - requestStartTime}`);
    }

    return NextResponse.json({
      success: true,
      perf: DEBUG_PERF
        ? {
            bodyBytes: bodySizeBytes,
            designBytes: orderItemsData.reduce(
              (sum, it) =>
                sum + (it.customDesignJson ? Buffer.byteLength(it.customDesignJson, "utf8") : 0),
              0
            ),
            transactionMs: dbSavedAt - dbStartedAt,
            fileBytes: savedFileBytes,
            fileMs: +fileWriteMs.toFixed(1),
            totalMs: Date.now() - requestStartTime,
          }
        : undefined,
      order: {
        number: createdOrder.number,
        status: "PENDING",
        subtotalMillimes,
        discountMillimes,
        shippingMillimes,
        totalMillimes,
        contactName,
        contactPhone,
        contactEmail,
        shippingAddress,
        city,
        postalCode,
        paymentMethod: "COD",
      },
    });
  } catch (err: any) {
    console.error("Order creation error:", err?.message || "Unknown error");
    return NextResponse.json(
      { error: err.message || "Failed to create order" },
      { status: err.status || 400 }
    );
  }
}
