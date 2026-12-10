"use client";

import React, { useCallback, useEffect, useRef } from "react";

const STYLE_ID = "silk-artwork-blur";

// Applied inside the drop page document. Only media is blurred, so the
// countdown, logo copy and layout stay readable while the artwork is hidden.
const BLUR_CSS = `
img, video, picture, canvas, [data-silk-artwork] {
  filter: blur(22px) saturate(0.85);
  transition: filter 0.8s ease;
}
`;

/**
 * Drop page frame. When `blurUntilLaunch` is on, every image inside the page is
 * blurred until the drop time, then revealed without a reload.
 */
export function BlurredDropFrame({
  title,
  html,
  targetAt,
  blurUntilLaunch,
  className,
}: {
  title: string;
  html: string;
  targetAt: string;
  blurUntilLaunch: boolean;
  className?: string;
}) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);

  const sync = useCallback(() => {
    const frame = frameRef.current;
    if (!frame) return;

    let doc: Document | null = null;
    try {
      doc = frame.contentDocument;
    } catch {
      return;
    }
    if (!doc?.head) return;

    const target = targetAt ? Date.parse(targetAt) : Number.NaN;
    const locked =
      blurUntilLaunch && Number.isFinite(target) && Date.now() < target;

    let style = doc.getElementById(STYLE_ID) as HTMLStyleElement | null;
    if (!style) {
      style = doc.createElement("style");
      style.id = STYLE_ID;
      style.textContent = BLUR_CSS;
      doc.head.appendChild(style);
    }

    style.disabled = !locked;
  }, [targetAt, blurUntilLaunch]);

  useEffect(() => {
    sync();

    const target = targetAt ? Date.parse(targetAt) : Number.NaN;
    if (!blurUntilLaunch || !Number.isFinite(target) || Date.now() >= target) {
      return;
    }

    const id = window.setInterval(sync, 1000);
    return () => window.clearInterval(id);
  }, [sync, blurUntilLaunch, targetAt, html]);

  return (
    <iframe
      ref={frameRef}
      title={title}
      srcDoc={html}
      onLoad={sync}
      className={className}
    />
  );
}
