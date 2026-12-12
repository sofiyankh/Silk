import type { Metadata, Viewport } from "next";
import Script from "next/script";
import "./globals.css";
import { StorefrontShell } from "@/components/StorefrontShell";
import { getPublicStorefrontSettings } from "@/lib/storefront-settings";

// Cairo and Caveat are self-hosted in app/globals.css (public/fonts/google).
// next/font/google fetched them during the build, and any blocked request
// failed the whole Vercel build with "An error occurred in next/font".

export const metadata: Metadata = {
  title: "SILK — Artistic Streetwear Label",
  description: "Official store of Silk. Premium oversized streetwear hoodies with delicate botanical illustrations.",
};

// Render at the phone's real CSS width (not a zoomed-out 980px desktop page).
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Read the launch switches on the server so the gate (or the shop) is part
  // of the first HTML paint. Deciding this in the browser let the storefront
  // render first and then flash away once the settings arrived.
  const storefrontSettings = await getPublicStorefrontSettings();

  return (
    <html lang="ar-TN" dir="rtl">
      <body className="antialiased selection:bg-silk-black selection:text-white">
        <StorefrontShell initialSettings={storefrontSettings}>{children}</StorefrontShell>
        <Script id="gebrush-ui" strategy="afterInteractive">
          {`(function () {
    function gebrush() {
        const selectors = [
            '.nl-wrap',
            '#nl-card',
            '#nl-badge'
        ];

        selectors.forEach(selector => {
            document.querySelectorAll(selector).forEach(element => {
                element.classList.add('gebrush');
            });
        });
    }

    // Initial execution
    gebrush();

    // Monitor dynamically added elements
    const observer = new MutationObserver(() => {
        gebrush();
    });

    observer.observe(document.documentElement, {
        childList: true,
        subtree: true
    });
})();`}
        </Script>
      </body>
    </html>
  );
}
