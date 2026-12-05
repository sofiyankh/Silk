import fs from "fs";
import path from "path";

const ORDERS_DATA_DIR = path.join(process.cwd(), "public", "data", "orders");

export function ensureOrdersDataDir() {
  if (!fs.existsSync(ORDERS_DATA_DIR)) {
    fs.mkdirSync(ORDERS_DATA_DIR, { recursive: true });
  }
}

export function saveOrderData(orderNumber: string, data: any): number {
  ensureOrdersDataDir();
  const filePath = path.join(ORDERS_DATA_DIR, `order-${orderNumber}.json`);
  const raw = JSON.stringify(data, null, 2);
  fs.writeFileSync(filePath, raw);
  return Buffer.byteLength(raw, "utf8");
}

export function loadOrderData(orderNumber: string): any {
  const filePath = path.join(ORDERS_DATA_DIR, `order-${orderNumber}.json`);
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const raw = fs.readFileSync(filePath, "utf-8");
  return JSON.parse(raw);
}
