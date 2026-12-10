import React from "react";
import { readMergedTemplates } from "@/lib/collage-templates-store";
import { TemplatesClient } from "./templates-client";

export const dynamic = "force-dynamic";

export default async function AdminTemplatesPage() {
  const templates = await readMergedTemplates();
  return <TemplatesClient initialTemplates={templates} />;
}
