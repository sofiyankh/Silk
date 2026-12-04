import { NextResponse } from "next/server";
import { saveOrderData } from "@/lib/admin-data";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { csvData, orderNumber } = body;

    if (!csvData) {
      return NextResponse.json(
        { error: "CSV data is required" },
        { status: 400 }
      );
    }

    // Parse CSV data
    // Expected CSV format: orderNumber,studioDesignJson (header row included)
    // or just raw rows without header
    const lines = csvData.split(/\r?\n/).filter((line: string) => line.trim().length > 0);
    
    if (lines.length === 0) {
      return NextResponse.json(
        { error: "CSV file is empty" },
        { status: 400 }
      );
    }

    // Skip header row if it contains "orderNumber"
    const dataLines = lines[0].toLowerCase().includes("ordernumber")
      ? lines.slice(1)
      : lines;

    const results: Array<{ success: boolean; orderNumber: string; error?: string }> = [];

    for (const line of dataLines) {
      const columns = parseCSVLine(line);
      if (columns.length < 2) {
        results.push({
          success: false,
          orderNumber: "",
          error: `Invalid CSV row (expected 2 columns): ${line}`,
        });
        continue;
      }

      const orderNumberFromCsv = columns[0].trim();
      const studioDesignJson = columns[1].trim();

      if (!orderNumberFromCsv) {
        results.push({
          success: false,
          orderNumber: "",
          error: "Empty order number in CSV row",
        });
        continue;
      }

      try {
        // Save the JSON data locally (primary storage)
        saveOrderData(orderNumberFromCsv, JSON.parse(studioDesignJson));

        // Database update is optional - local save is the critical part for admin dashboard
        // The Order model doesn't have studioDesignJson field; data saved locally suffices

        results.push({
          success: true,
          orderNumber: orderNumberFromCsv,
        });
      } catch (saveError: any) {
        results.push({
          success: false,
          orderNumber: orderNumberFromCsv,
          error: saveError.message || "Failed to save data",
        });
      }
    }

    const successful = results.filter((r) => r.success).length;
    const failed = results.filter((r) => !r.success).length;

    return NextResponse.json({
      success: true,
      message: `Import complete: ${successful} saved, ${failed} failed`,
      results,
    });
  } catch (err: any) {
    console.error("Import CSV error:", err);
    return NextResponse.json(
      { error: err.message || "Failed to import CSV" },
      { status: 500 }
    );
  }
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];

    if (char === '"') {
      if (inQuotes && i + 1 < line.length && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }

  result.push(current);
  return result;
}