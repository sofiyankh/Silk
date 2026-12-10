/**
 * Built-in full-screen countdown page. Rendered inside an iframe (srcDoc) by the
 * storefront gate and drop pages whenever the admin has not pasted custom HTML.
 * The page reloads itself at zero so the storefront unlocks without a manual refresh.
 */
export function buildCountdownHtml({
  eyebrow,
  title,
  targetIso,
}: {
  eyebrow: string;
  title: string;
  targetIso: string;
}): string {
  const safeTitle = title.replace(/</g, "&lt;").replace(/>/g, "&gt;");

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${safeTitle}</title>
<style>
  *{box-sizing:border-box}
  html,body{margin:0;height:100%}
  body{background:#0b0b0b;color:#f4f1ea;font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;display:grid;place-items:center;text-align:center;padding:32px}
  .eyebrow{letter-spacing:.45em;text-transform:uppercase;font-size:11px;color:#8a8a8a;margin:0 0 18px}
  h1{font-size:clamp(26px,5vw,44px);font-weight:600;letter-spacing:.02em;margin:0 0 10px;text-transform:uppercase}
  .sub{font-size:13px;color:#7d7d7d;margin:0 0 44px}
  .cd{font-variant-numeric:tabular-nums;font-size:clamp(30px,7vw,58px);font-weight:300;letter-spacing:.08em;color:#ffffff;margin:0 0 14px}
  .labels{display:flex;gap:clamp(18px,4vw,44px);justify-content:center;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#6d6d6d}
  .date{margin-top:46px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#5c5c5c}
</style>
</head>
<body>
  <div>
    <p class="eyebrow">${eyebrow}</p>
    <h1>${safeTitle}</h1>
    <p class="sub">The countdown is live. The doors open automatically.</p>
    <p class="cd" id="cd">-- : -- : -- : --</p>
    <div class="labels"><span>Days</span><span>Hours</span><span>Minutes</span><span>Seconds</span></div>
    <p class="date" id="date"></p>
  </div>
<script>
(function () {
  var target = new Date(${JSON.stringify(targetIso)}).getTime();
  var cd = document.getElementById("cd");
  var dateEl = document.getElementById("date");
  if (dateEl && !isNaN(target)) {
    dateEl.textContent = new Date(target).toLocaleString(undefined, {
      dateStyle: "long",
      timeStyle: "short",
    });
  }
  function pad(n) { return String(n).padStart(2, "0"); }
  function tick() {
    var diff = target - Date.now();
    if (isNaN(diff)) { cd.textContent = "-- : -- : -- : --"; return; }
    if (diff <= 0) { location.reload(); return; }
    var s = Math.floor(diff / 1000);
    var d = Math.floor(s / 86400); s %= 86400;
    var h = Math.floor(s / 3600); s %= 3600;
    var m = Math.floor(s / 60); s %= 60;
    cd.textContent = pad(d) + " : " + pad(h) + " : " + pad(m) + " : " + pad(s);
    setTimeout(tick, 1000);
  }
  tick();
})();
</script>
</body>
</html>`;
}
