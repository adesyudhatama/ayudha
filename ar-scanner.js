/* ==========================================================================
   AYUDHA - WebAR Card Scanner + Google <model-viewer> (ARCore / ARKit 360)
   Scans ID-Card-Depan.png (Ades) & ID-Card-Ayu-Depan.png (Ayu) via live QR
   + crown signature recognition, then launches true 3D GLB Hologram inside
   Google <model-viewer> with native ARCore (Android) & ARKit (iOS) 360 lock.
   ========================================================================== */

(() => {
  const PROFILES = {
    ades: {
      code: "UNIT-01 // AR 3D READY",
      name: "ADES YUDHATAMA, S.Kom.",
      modelUrl: "assets/ar-models/ades-hologram.glb",
      github: "https://github.com/adesyudhatama"
    },
    ayu: {
      code: "UNIT-02 // AR 3D READY",
      name: "AYU LESTARI, S.Kom.",
      modelUrl: "assets/ar-models/ayu-hologram.glb",
      github: "https://github.com/ayulestari10"
    }
  };

  const modal = document.getElementById("ar-modal");
  if (!modal) return;

  const viewport = document.getElementById("ar-viewport");
  const video = document.getElementById("ar-video");
  const canvas = document.getElementById("ar-process-canvas");
  const ctx = canvas?.getContext("2d", { willReadFrequently: true });

  const hudChrome = document.getElementById("ar-hud-chrome");
  const modelStage = document.getElementById("ar-model-stage");
  const modelViewer = document.getElementById("ar-model-viewer");
  const mvUnitCode = document.getElementById("mv-unit-code");
  const mvUnitName = document.getElementById("mv-unit-name");
  const mvGithub = document.getElementById("mv-github");

  const statusText = document.getElementById("ar-status-text");
  const notice = document.getElementById("ar-notice");
  const noticeMsg = document.getElementById("ar-notice-msg");

  const closeBtn = document.getElementById("close-ar-btn");
  const retryBtn = document.getElementById("ar-retry-btn");
  const liveBtn = document.getElementById("ar-mode-live");
  const captureBtn = document.getElementById("ar-capture-btn");
  const flipBtn = document.getElementById("ar-flip-btn");
  const simButtons = document.querySelectorAll("[data-sim-unit]");

  const shutterFlash = document.getElementById("ar-shutter-flash");
  const captureToast = document.getElementById("ar-capture-toast");
  const captureThumb = document.getElementById("ar-capture-thumb");
  const captureTitle = document.getElementById("ar-capture-title");
  const captureFile = document.getElementById("ar-capture-file");
  const captureDownload = document.getElementById("ar-capture-download");
  const captureShare = document.getElementById("ar-capture-share");
  const captureClose = document.getElementById("ar-capture-close");

  let stream = null;
  let facingMode = "environment";
  let mode = "scan"; // "scan" | "model"
  let isOpen = false;
  let activeUnit = null;
  let lastTriggerEl = null;
  let scanRaf = null;
  let lastScanTick = 0;
  let isDetecting = false;
  let barcodeDetector = null;

  if (typeof window.BarcodeDetector === "function") {
    try {
      barcodeDetector = new window.BarcodeDetector({ formats: ["qr_code"] });
    } catch {
      barcodeDetector = null;
    }
  }

  let lastCaptureUrl = null;
  let lastCaptureBlob = null;
  let lastCaptureFilename = "AYUDHA-AR.png";
  let toastHideTimer = null;

  const setStatus = (text, locked = false) => {
    if (statusText) statusText.textContent = text;
    viewport?.classList.toggle("is-locked", locked);
  };

  const updateActiveButtons = (activeMode) => {
    liveBtn?.classList.toggle("is-active", activeMode === "scan");
    simButtons.forEach((b) => {
      b.classList.toggle("is-active", activeMode === `model-${b.dataset.simUnit}`);
    });
  };

  const stopCamera = () => {
    if (scanRaf !== null) {
      window.cancelAnimationFrame(scanRaf);
      scanRaf = null;
    }
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    if (video) {
      video.srcObject = null;
    }
  };

  /* Lighting-invariant crown classifier (Ades jet-black hair vs Ayu golden hijab) */
  const classifyCard = (qrResult, imgData, width, height) => {
    const rawPayload = (qrResult.data || "").toLowerCase();
    const cleanPayload = rawPayload.replace(/ayudha/g, "");

    if (cleanPayload.includes("19980810") || cleanPayload.includes("lestari") || /\bayu\b/.test(cleanPayload)) {
      return "ayu";
    }
    if (cleanPayload.includes("19951214") || cleanPayload.includes("ades") || cleanPayload.includes("yudha")) {
      return "ades";
    }

    const tl = qrResult.location.topLeftCorner;
    const tr = qrResult.location.topRightCorner;
    const bl = qrResult.location.bottomLeftCorner;

    const ux = tr.x - tl.x;
    const uy = tr.y - tl.y;
    const vx = bl.x - tl.x;
    const vy = bl.y - tl.y;
    const data = imgData.data;

    let refR = 235;
    let refG = 235;
    let refB = 235;
    let refCount = 0;
    let sumRefR = 0;
    let sumRefG = 0;
    let sumRefB = 0;

    for (let i = 0; i < 6; i += 1) {
      const u = 0.15 + (i / 5) * 0.7;
      const sx = Math.round(tl.x + u * ux - 0.1 * vx);
      const sy = Math.round(tl.y + u * uy - 0.1 * vy);
      if (sx >= 0 && sy >= 0 && sx < width && sy < height) {
        const idx = (sy * width + sx) * 4;
        if (data[idx] > 120 && data[idx + 1] > 120 && data[idx + 2] > 120) {
          sumRefR += data[idx];
          sumRefG += data[idx + 1];
          sumRefB += data[idx + 2];
          refCount += 1;
        }
      }
    }
    if (refCount >= 3) {
      refR = sumRefR / refCount;
      refG = sumRefG / refCount;
      refB = sumRefB / refCount;
    }

    let goldHijabCount = 0;
    let darkHairCount = 0;

    for (let iu = 0; iu < 10; iu += 1) {
      const u = 2.75 + (iu / 9) * 1.4;
      for (let iv = 0; iv < 8; iv += 1) {
        const v = -1.05 + (iv / 7) * 0.9;
        const sx = Math.round(tl.x + u * ux + v * vx);
        const sy = Math.round(tl.y + u * uy + v * vy);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;

        const idx = (sy * width + sx) * 4;
        const r = Math.min(255, (data[idx] / refR) * 240);
        const g = Math.min(255, (data[idx + 1] / refG) * 240);
        const b = Math.min(255, (data[idx + 2] / refB) * 240);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (r > 120 && g > 80 && r - b > 55 && g - b > 26) goldHijabCount += 1;
        if (lum < 78 && Math.abs(r - b) < 32) darkHairCount += 1;
      }
    }

    return goldHijabCount > darkHairCount ? "ayu" : "ades";
  };

  /* Open Google <model-viewer> 3D Hologram & ARCore / ARKit Stage */
  const openModelStage = (unitKey, fromScan = false) => {
    const data = PROFILES[unitKey];
    if (!data) return;

    mode = "model";
    activeUnit = unitKey;
    stopCamera();
    if (notice) notice.hidden = true;
    if (hudChrome) hudChrome.hidden = true;
    if (modelStage) modelStage.hidden = false;

    if (modelViewer) {
      modelViewer.setAttribute("src", data.modelUrl);
      modelViewer.setAttribute("alt", `Hologram 3D ${data.name}`);
      modelViewer.cameraOrbit = "0deg 78deg 108%";
    }
    if (mvUnitCode) mvUnitCode.textContent = data.code;
    if (mvUnitName) mvUnitName.textContent = data.name;
    if (mvGithub) mvGithub.href = data.github;

    updateActiveButtons(`model-${unitKey}`);
    setStatus(
      fromScan
        ? `TERDETEKSI // ${data.name} - Ketuk Tempatkan AR 360°`
        : `HOLOGRAM 3D // Putar 360° atau aktifkan ARCore/ARKit`,
      true
    );
  };

  const runDetectionPass = async () => {
    if (!video || video.readyState < 2 || !canvas || !ctx) return;

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    /* 1. Primary: Native Hardware BarcodeDetector (Google ML Kit on Android Chrome - instant & tiny-QR capable) */
    if (barcodeDetector) {
      try {
        const codes = await barcodeDetector.detect(video);
        if (!isOpen || mode !== "scan") return;
        if (codes && codes.length > 0) {
          const hit = codes[0];
          const pts = hit.cornerPoints;
          if (pts && pts.length >= 4) {
            const sampleW = Math.min(720, vw);
            const sampleH = Math.round((vh / vw) * sampleW);
            const scale = sampleW / vw;
            if (canvas.width !== sampleW || canvas.height !== sampleH) {
              canvas.width = sampleW;
              canvas.height = sampleH;
            }
            ctx.drawImage(video, 0, 0, sampleW, sampleH);
            const frame = ctx.getImageData(0, 0, sampleW, sampleH);
            const normalizedQr = {
              data: hit.rawValue || "",
              location: {
                topLeftCorner: { x: pts[0].x * scale, y: pts[0].y * scale },
                topRightCorner: { x: pts[1].x * scale, y: pts[1].y * scale },
                bottomRightCorner: { x: pts[2].x * scale, y: pts[2].y * scale },
                bottomLeftCorner: { x: pts[3].x * scale, y: pts[3].y * scale }
              }
            };
            const unit = classifyCard(normalizedQr, frame, sampleW, sampleH);
            openModelStage(unit, true);
            return;
          }
        }
      } catch {
        barcodeDetector = null;
      }
    }

    /* 2. Fallback: High-Resolution jsQR (760px wide so small 16% ID-card QR stays crisp) */
    if (typeof window.jsQR !== "function") return;

    const targetW = Math.min(760, vw);
    const targetH = Math.round((vh / vw) * targetW);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.drawImage(video, 0, 0, targetW, targetH);
    const frame = ctx.getImageData(0, 0, targetW, targetH);
    const qr = window.jsQR(frame.data, targetW, targetH, { inversionAttempts: "dontInvert" });

    if (qr) {
      const unit = classifyCard(qr, frame, targetW, targetH);
      openModelStage(unit, true);
    }
  };

  const scanLoop = (now) => {
    if (!isOpen || mode !== "scan") return;
    scanRaf = window.requestAnimationFrame(scanLoop);

    if (isDetecting || now - lastScanTick < 90) return;
    lastScanTick = now;
    isDetecting = true;
    runDetectionPass().finally(() => {
      isDetecting = false;
    });
  };

  const startLiveScanner = async () => {
    mode = "scan";
    activeUnit = null;
    isDetecting = false;
    updateActiveButtons("scan");
    if (modelStage) modelStage.hidden = true;
    if (hudChrome) hudChrome.hidden = false;
    if (notice) notice.hidden = true;
    setStatus("Mengaktifkan sensor kamera...", false);

    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("Kamera tidak didukung di browser ini", false);
      if (noticeMsg) {
        noticeMsg.textContent =
          "Akses kamera membutuhkan HTTPS/localhost. Anda tetap bisa langsung membuka Hologram 3D & ARCore/ARKit di bawah.";
      }
      if (notice) notice.hidden = false;
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1920 },
          height: { ideal: 1080 }
        },
        audio: false
      });

      if (!isOpen || mode !== "scan") {
        stopCamera();
        return;
      }

      /* Enable continuous autofocus if camera hardware supports it (crucial for small ID-card QR) */
      const track = stream.getVideoTracks()[0];
      if (track && typeof track.applyConstraints === "function") {
        track.applyConstraints({ advanced: [{ focusMode: "continuous" }] }).catch(() => {});
      }

      video.srcObject = stream;
      await video.play();
      setStatus("Arahkan kamera ke QR pada ID Card AYUDHA", false);
      scanRaf = window.requestAnimationFrame(scanLoop);
    } catch (err) {
      const denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setStatus(denied ? "Izin kamera ditolak" : "Kamera tidak tersedia", false);
      if (noticeMsg) {
        noticeMsg.textContent = denied
          ? "Izin kamera ditolak. Izinkan akses kamera atau pilih 3D Ades / 3D Ayu untuk membuka Hologram 3D & ARCore/ARKit."
          : "Kamera tidak terdeteksi atau halaman dibuka tanpa HTTPS. Pilih 3D Ades / 3D Ayu untuk membuka Hologram 3D.";
      }
      if (notice) notice.hidden = false;
    }
  };

  /* ── Photo Capture (supports both <model-viewer> 3D Snapshot & Live Video) ─ */
  const triggerShutterFlash = () => {
    if (!shutterFlash) return;
    shutterFlash.classList.remove("is-flashing");
    void shutterFlash.offsetWidth;
    shutterFlash.classList.add("is-flashing");
  };

  const showCaptureToast = (url, filename, blob) => {
    if (!captureToast) return;
    if (lastCaptureUrl && lastCaptureUrl !== url) {
      URL.revokeObjectURL(lastCaptureUrl);
    }
    lastCaptureUrl = url;
    lastCaptureBlob = blob;
    lastCaptureFilename = filename;

    if (captureThumb) captureThumb.src = url;
    if (captureTitle) captureTitle.textContent = "Foto AR 3D Tersimpan";
    if (captureFile) captureFile.textContent = filename;
    if (captureDownload) {
      captureDownload.href = url;
      captureDownload.download = filename;
    }

    if (captureShare) {
      const canShareFile =
        typeof navigator.share === "function" &&
        typeof File === "function" &&
        blob &&
        (!navigator.canShare || navigator.canShare({ files: [new File([blob], filename, { type: "image/png" })] }));
      captureShare.hidden = !canShareFile;
    }

    captureToast.hidden = false;
    window.clearTimeout(toastHideTimer);
    toastHideTimer = window.setTimeout(() => {
      if (captureToast) captureToast.hidden = true;
    }, 8000);
  };

  const captureARPhoto = async () => {
    triggerShutterFlash();
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
    const filename = `AYUDHA-AR3D-${activeUnit || "SCAN"}-${stamp}.png`;

    try {
      let blob = null;
      if (mode === "model" && modelViewer && typeof modelViewer.toBlob === "function") {
        blob = await modelViewer.toBlob({ idealAspect: true, mimeType: "image/png" });
      } else if (video && video.readyState >= 2 && video.videoWidth > 0) {
        const out = document.createElement("canvas");
        out.width = video.videoWidth;
        out.height = video.videoHeight;
        const c = out.getContext("2d");
        if (c) {
          c.drawImage(video, 0, 0, out.width, out.height);
          blob = await new Promise((resolve) => out.toBlob(resolve, "image/png", 0.95));
        }
      }

      if (!blob) throw new Error("Capture unavailable");
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      showCaptureToast(url, filename, blob);
      setStatus(`Foto tersimpan: ${filename}`, Boolean(activeUnit));
    } catch {
      setStatus("Gunakan HTTPS/localhost untuk menyimpan foto AR 3D", Boolean(activeUnit));
    }
  };

  const openAR = (triggerEl) => {
    lastTriggerEl = triggerEl || null;
    isOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    closeBtn?.focus();
    startLiveScanner();
  };

  const closeAR = () => {
    if (!isOpen) return;
    isOpen = false;
    stopCamera();
    if (modelStage) modelStage.hidden = true;
    if (notice) notice.hidden = true;
    if (captureToast) captureToast.hidden = true;
    modal.hidden = true;
    document.body.style.overflow = "";
    lastTriggerEl?.focus();
  };

  document.querySelectorAll("[data-open-ar]").forEach((btn) => {
    btn.addEventListener("click", () => openAR(btn));
  });

  closeBtn?.addEventListener("click", closeAR);
  retryBtn?.addEventListener("click", startLiveScanner);
  liveBtn?.addEventListener("click", startLiveScanner);
  captureBtn?.addEventListener("click", captureARPhoto);

  flipBtn?.addEventListener("click", () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    if (mode === "scan") {
      startLiveScanner();
    }
  });

  simButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const unit = btn.dataset.simUnit;
      if (unit && PROFILES[unit]) {
        openModelStage(unit, false);
      }
    });
  });

  captureClose?.addEventListener("click", () => {
    if (captureToast) captureToast.hidden = true;
  });

  captureShare?.addEventListener("click", async () => {
    if (!lastCaptureBlob || typeof navigator.share !== "function") return;
    try {
      const file = new File([lastCaptureBlob], lastCaptureFilename, { type: "image/png" });
      await navigator.share({
        title: "AYUDHA AR Hologram 3D",
        text: "Foto Hologram 3D AYUDHA",
        files: [file]
      });
    } catch {
      /* User cancelled share sheet */
    }
  });

  window.addEventListener("keydown", (event) => {
    if (isOpen && event.key === "Escape") {
      closeAR();
    }
  });
})();
