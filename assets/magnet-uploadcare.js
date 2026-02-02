// assets/magnet-uploadcare.js

const MAGNETS = {
  "50x50": { wIn: 1.97, hIn: 1.97, minDpi: 240 },
  "90x65": { wIn: 3.54, hIn: 2.56, minDpi: 240 }
};

async function getImageDpi(url, wIn, hIn) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = url;
  });
  const dpiX = img.naturalWidth / wIn;
  const dpiY = img.naturalHeight / hIn;
  return Math.floor(Math.min(dpiX, dpiY));
}

async function validateDpiOrReject(urls, magnetKey) {
  const cfg = MAGNETS[magnetKey] || MAGNETS["50x50"];
  const report = [];

  for (const url of urls) {
    const dpi = await getImageDpi(url, cfg.wIn, cfg.hIn);
    report.push({ url, dpi, ok: dpi >= cfg.minDpi });
  }

  const bad = report.filter(r => !r.ok);
  if (bad.length) {
    const lowest = Math.min(...bad.map(b => b.dpi));
    return { ok: false, report, lowest };
  }

  return { ok: true, report, lowest: null };
}

function extractCdnUrlsFromOutputState(state) {
  const entries = state?.successEntries || [];
  return entries.map(e => e?.cdnUrl).filter(Boolean);
}

function initMagnetUploader(root = document) {
  const btn = root.querySelector("#openUploaderBtn");
  const ctxEl = root.querySelector("#uploaderCtx");
  const urlsInput = root.querySelector("#magnet_upload_urls");
  const sizeInput = root.querySelector("#magnet_size");
  const dpiInput = root.querySelector("#magnet_dpi_report");
  const status = root.querySelector("#uploadStatus");

  if (!btn || !ctxEl || !urlsInput) return;

  const api = ctxEl.getAPI?.();
  if (!api || typeof api.initFlow !== "function") {
    btn.addEventListener("click", () => {
      alert("Uploader not ready yet. Please refresh the page and try again.");
    }, { once: true });
    return;
  }

  btn.addEventListener("click", () => {
    if (status) status.textContent = "";
    api.initFlow(); // ✅ THIS opens the Uploadcare modal
  });

  // Poll output state after modal closes (simple & reliable)
  const poll = async () => {
    const state = api.getOutputCollectionState?.();
    const urls = extractCdnUrlsFromOutputState(state);
    if (!urls.length) return;

    const magnetKey = sizeInput?.value || "50x50";
    if (status) status.textContent = "Checking image quality…";

    const { ok, report, lowest } = await validateDpiOrReject(urls, magnetKey);

    if (!ok) {
      urlsInput.value = "";
      if (dpiInput) dpiInput.value = "";
      if (status) status.textContent =
        `⚠️ Image quality too low (${lowest} DPI). Recommended: 300 DPI. Please upload a higher-resolution image.`;
      return;
    }

    urlsInput.value = urls.join(", ");
    if (dpiInput) dpiInput.value = JSON.stringify(report);

    btn.textContent = `Uploaded (${urls.length}) ✓`;
    if (status) status.textContent = "Ready to add to cart.";
  };

  // When the page regains focus after the modal, read results
  window.addEventListener("focus", () => setTimeout(poll, 300));
}

document.addEventListener("DOMContentLoaded", () => initMagnetUploader());

// Horizon uses dynamic rendering/page transitions sometimes – re-init just in case:
document.addEventListener("shopify:section:load", (e) => initMagnetUploader(e.target));
document.addEventListener("shopify:section:reorder", (e) => initMagnetUploader(e.target));
