import React from "react";
import type { Metadata } from "next";
import { SilkStudioClient } from "@/components/studio/SilkStudioClient";

export const metadata: Metadata = {
  title: "SILK Design Studio — 2D Pattern & 3D Hoodie Customizer",
  description:
    "Design your SILK 450GSM hoodie piece by piece in real centimeters and preview it live on our 3D model.",
};

export default function StudioPage() {
  return <SilkStudioClient />;
}
