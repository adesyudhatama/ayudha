/* ==========================================================================
   AYUDHA - WebAR Card Scanner & Iron Man J.A.R.V.I.S. Hologram Engine
   Tracks ID-Card-Depan.png (Ades) & ID-Card-Ayu-Depan.png (Ayu) via live
   camera QR spatial pose + portrait signature sampling, with 3D Demo mode.
   ========================================================================== */

(() => {
  const PROFILES = {
    ades: {
      unitTag: "UNIT-01 // LOCKED",
      role: "FRONT-END // UI/UX",
      name: "ADES YUDHATAMA, S.Kom.",
      nip: "NIP 199512142020121004",
      jabatan: "Pranata Komputer Ahli Pertama",
      org: "Bagian Organisasi Setda Kab. OKI",
      edu: "S1 Teknik Informatika, UNSRI",
      avg: "AVG 88%",
      portrait: "assets/profil-ades.png",
      cardImg: "assets/arid/ID-Card-Depan.png",
      github: "https://github.com/adesyudhatama",
      skills: [
        { label: "Front-End Developer", value: 80 },
        { label: "UI/UX Design", value: 90 },
        { label: "App Design", value: 95 }
      ]
    },
    ayu: {
      unitTag: "UNIT-02 // LOCKED",
      role: "BACK-END // DATABASE",
      name: "AYU LESTARI, S.Kom.",
      nip: "NIP 199808102020122002",
      jabatan: "Pranata Komputer Ahli Pertama",
      org: "Bagian Hukum Setda Kab. OKI",
      edu: "S1 Teknik Informatika, UNSRI",
      avg: "AVG 88%",
      portrait: "assets/profil-ayu.png",
      cardImg: "assets/arid/ID-Card-Ayu-Depan.png",
      github: "https://github.com/ayulestari10",
      skills: [
        { label: "Database Designer", value: 90 },
        { label: "App Design", value: 80 },
        { label: "Back-End Developer", value: 95 }
      ]
    }
  };

  const modal = document.getElementById("ar-modal");
  if (!modal) return;

  const viewport = document.getElementById("ar-viewport");
  const video = document.getElementById("ar-video");
  const canvas = document.getElementById("ar-process-canvas");
  const ctx = canvas?.getContext("2d", { willReadFrequently: true });

  const simStage = document.getElementById("ar-sim-stage");
  const simCardImg = document.getElementById("ar-sim-card-img");
  const holoAnchor = document.getElementById("holo-anchor");

  const statusText = document.getElementById("ar-status-text");
  const notice = document.getElementById("ar-notice");
  const noticeMsg = document.getElementById("ar-notice-msg");

  const closeBtn = document.getElementById("close-ar-btn");
  const retryBtn = document.getElementById("ar-retry-btn");
  const liveBtn = document.getElementById("ar-mode-live");
  const captureBtn = document.getElementById("ar-capture-btn");
  const flipBtn = document.getElementById("ar-flip-btn");
  const pinBtn = document.getElementById("ar-pin-btn");
  const simButtons = document.querySelectorAll("[data-sim-unit]");

  const shutterFlash = document.getElementById("ar-shutter-flash");
  const captureToast = document.getElementById("ar-capture-toast");
  const captureThumb = document.getElementById("ar-capture-thumb");
  const captureTitle = document.getElementById("ar-capture-title");
  const captureFile = document.getElementById("ar-capture-file");
  const captureDownload = document.getElementById("ar-capture-download");
  const captureShare = document.getElementById("ar-capture-share");
  const captureClose = document.getElementById("ar-capture-close");

  /* Hologram DOM slots */
  const holoUnitTag = document.getElementById("holo-unit-tag");
  const holoRole = document.getElementById("holo-role");
  const holoName = document.getElementById("holo-name");
  const holoNip = document.getElementById("holo-nip");
  const holoJabatan = document.getElementById("holo-jabatan");
  const holoOrg = document.getElementById("holo-org");
  const holoEdu = document.getElementById("holo-edu");
  const holoAvg = document.getElementById("holo-avg");
  const holoPortrait = document.getElementById("holo-portrait");
  const holoSkills = document.getElementById("holo-skills");
  const holoGithub = document.getElementById("holo-github");

  let stream = null;
  let facingMode = "environment";
  let mode = "live"; // "live" | "sim"
  let isOpen = false;
  let isPinned = false;
  let activeUnit = null;
  let lastTriggerEl = null;
  let lastDetectedAt = 0;
  let scanRaf = null;
  let lastScanTick = 0;
  let lastCaptureUrl = null;
  let lastCaptureBlob = null;
  let lastCaptureFilename = "AYUDHA-AR.png";
  let toastHideTimer = null;

  /* Smooth spring state for 3D spatial anchor */
  const pose = {
    x: 0,
    y: 0,
    scale: 1,
    rot: 0,
    tx: 0,
    ty: 0,
    tScale: 1,
    tRot: 0
  };

  const setStatus = (text, locked = false) => {
    if (statusText) statusText.textContent = text;
    viewport?.classList.toggle("is-locked", locked);
  };

  const renderProfile = (unitKey) => {
    const data = PROFILES[unitKey];
    if (!data) return;

    const changed = activeUnit !== unitKey;
    activeUnit = unitKey;

    if (holoUnitTag) holoUnitTag.textContent = data.unitTag;
    if (holoRole) holoRole.textContent = data.role;
    if (holoName) holoName.textContent = data.name;
    if (holoNip) holoNip.textContent = data.nip;
    if (holoJabatan) holoJabatan.textContent = data.jabatan;
    if (holoOrg) holoOrg.textContent = data.org;
    if (holoEdu) holoEdu.textContent = data.edu;
    if (holoAvg) holoAvg.textContent = data.avg;
    if (holoPortrait) {
      holoPortrait.src = data.portrait;
      holoPortrait.alt = `Hologram ${data.name}`;
    }
    if (holoGithub) holoGithub.href = data.github;

    if (holoSkills) {
      holoSkills.innerHTML = data.skills
        .map(
          (s) => `
          <div class="holo-skill-row">
            <div class="holo-skill-head">
              <span>${s.label}</span>
              <b>${s.value}%</b>
            </div>
            <div class="holo-skill-bar"><i style="width:${s.value}%"></i></div>
          </div>`
        )
        .join("");
    }

    if (holoAnchor) {
      holoAnchor.hidden = false;
      if (changed) {
        holoAnchor.classList.remove("is-active");
        void holoAnchor.offsetWidth;
        holoAnchor.classList.add("is-active");
      }
    }

    if (pinBtn) pinBtn.hidden = mode !== "live";
  };

  const hideHologram = () => {
    activeUnit = null;
    if (holoAnchor) {
      holoAnchor.hidden = true;
      holoAnchor.classList.remove("is-active");
    }
    if (pinBtn) {
      pinBtn.hidden = true;
      isPinned = false;
      pinBtn.setAttribute("aria-pressed", "false");
      pinBtn.classList.remove("is-active");
      const pinLabel = pinBtn.querySelector(".ar-btn-label");
      if (pinLabel) pinLabel.textContent = "Kunci Holo";
      else pinBtn.textContent = "Kunci Holo";
    }
    viewport?.classList.remove("is-locked");
  };

  const applyPoseTransform = () => {
    if (!holoAnchor || holoAnchor.hidden) return;
    pose.x += (pose.tx - pose.x) * 0.22;
    pose.y += (pose.ty - pose.y) * 0.22;
    pose.scale += (pose.tScale - pose.scale) * 0.18;
    pose.rot += (pose.tRot - pose.rot) * 0.18;

    holoAnchor.style.transform = `translate3d(calc(-50% + ${pose.x.toFixed(1)}px), calc(-50% + ${pose.y.toFixed(1)}px), 0) rotate(${pose.rot.toFixed(2)}deg) scale(${pose.scale.toFixed(3)})`;
  };

  /* Identify Ades vs Ayu from QR payload OR portrait golden-hijab signature beside QR */
  const classifyCard = (qrResult, imgData, width, height) => {
    const payload = (qrResult.data || "").toLowerCase();
    if (payload.includes("ayu") || payload.includes("19980810")) return "ayu";
    if (payload.includes("ades") || payload.includes("yudha") || payload.includes("19951214")) return "ades";

    /* Sample portrait region to the right & slightly above QR code using QR basis vectors */
    const tl = qrResult.location.topLeftCorner;
    const tr = qrResult.location.topRightCorner;
    const bl = qrResult.location.bottomLeftCorner;

    const ux = tr.x - tl.x;
    const uy = tr.y - tl.y;
    const vx = bl.x - tl.x;
    const vy = bl.y - tl.y;

    let warmOchreCount = 0;
    let totalSamples = 0;
    const data = imgData.data;

    for (let iu = 0; iu < 8; iu += 1) {
      const u = 1.45 + (iu / 7) * 1.45;
      for (let iv = 0; iv < 8; iv += 1) {
        const v = -0.55 + (iv / 7) * 1.35;
        const sx = Math.round(tl.x + u * ux + v * vx);
        const sy = Math.round(tl.y + u * uy + v * vy);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;

        const idx = (sy * width + sx) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];

        totalSamples += 1;
        /* Ayu's signature golden-mustard hijab has strong warm yellow-amber chroma */
        if (r > 135 && g > 95 && b < 95 && r - b > 52 && g - b > 28) {
          warmOchreCount += 1;
        }
      }
    }

    if (totalSamples > 0 && warmOchreCount / totalSamples >= 0.12) {
      return "ayu";
    }
    return "ades";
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

  const updateActiveButtons = (activeMode) => {
    liveBtn?.classList.toggle("is-active", activeMode === "live");
    simButtons.forEach((b) => {
      b.classList.toggle("is-active", activeMode === `sim-${b.dataset.simUnit}`);
    });
  };

  const scanLoop = (now) => {
    if (!isOpen || mode !== "live") return;
    scanRaf = window.requestAnimationFrame(scanLoop);

    applyPoseTransform();

    if (now - lastScanTick < 55) return;
    lastScanTick = now;

    if (!video || video.readyState < 2 || !canvas || !ctx || typeof window.jsQR !== "function") {
      return;
    }

    const vw = video.videoWidth;
    const vh = video.videoHeight;
    if (!vw || !vh) return;

    const targetW = Math.min(480, vw);
    const targetH = Math.round((vh / vw) * targetW);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.drawImage(video, 0, 0, targetW, targetH);
    const frame = ctx.getImageData(0, 0, targetW, targetH);
    const qr = window.jsQR(frame.data, targetW, targetH, { inversionAttempts: "dontInvert" });

    if (qr) {
      lastDetectedAt = now;
      const unit = classifyCard(qr, frame, targetW, targetH);
      renderProfile(unit);
      setStatus(`TARGET LOCKED // ${PROFILES[unit].name}`, true);

      if (!isPinned) {
        /* Map QR center from video coordinates into object-fit:cover screen coordinates */
        const rect = viewport.getBoundingClientRect();
        const coverScale = Math.max(rect.width / targetW, rect.height / targetH);
        const offsetX = (rect.width - targetW * coverScale) / 2;
        const offsetY = (rect.height - targetH * coverScale) / 2;

        const tl = qr.location.topLeftCorner;
        const tr = qr.location.topRightCorner;
        const br = qr.location.bottomRightCorner;
        const bl = qr.location.bottomLeftCorner;

        const qx = (tl.x + tr.x + br.x + bl.x) / 4;
        const qy = (tl.y + tr.y + br.y + bl.y) / 4;

        const screenX = qx * coverScale + offsetX;
        const screenY = qy * coverScale + offsetY;

        /* Center the clear split-wing window around the scanned card so wings flank left & right */
        const rawDx = screenX - rect.width / 2;
        const rawDy = screenY - rect.height / 2;
        const maxDx = rect.width * 0.1;
        const maxDy = rect.height * 0.1;

        pose.tx = Math.max(-maxDx, Math.min(maxDx, rawDx * 0.4));
        pose.ty = Math.max(-maxDy, Math.min(maxDy, rawDy * 0.4));

        const qrWidthPx = Math.hypot(tr.x - tl.x, tr.y - tl.y) * coverScale;
        const dynamicScale = Math.max(0.88, Math.min(1.04, qrWidthPx / 100));
        pose.tScale = dynamicScale;

        const angleDeg = (Math.atan2(tr.y - tl.y, tr.x - tl.x) * 180) / Math.PI;
        pose.tRot = Math.max(-6, Math.min(6, angleDeg * 0.3));
      }
    } else if (!isPinned && activeUnit && now - lastDetectedAt > 1600) {
      hideHologram();
      setStatus("Arahkan kamera ke ID Card AYUDHA (Ades / Ayu)", false);
    }
  };

  const startLiveCamera = async () => {
    mode = "live";
    isPinned = false;
    updateActiveButtons("live");
    if (simStage) simStage.hidden = true;
    if (notice) notice.hidden = true;
    hideHologram();
    setStatus("Mengaktifkan sensor kamera...", false);

    stopCamera();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus("Kamera tidak didukung di browser ini", false);
      if (noticeMsg) {
        noticeMsg.textContent =
          "Browser atau protokol saat ini tidak mendukung akses kamera langsung (gunakan HTTPS/localhost). Anda dapat mencoba Mode Simulasi Kartu di bawah.";
      }
      if (notice) notice.hidden = false;
      return;
    }

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: facingMode },
          width: { ideal: 1280 },
          height: { ideal: 720 }
        },
        audio: false
      });

      if (!isOpen || mode !== "live") {
        stopCamera();
        return;
      }

      video.srcObject = stream;
      await video.play();
      setStatus("Arahkan kamera ke ID Card AYUDHA (Ades / Ayu)", false);
      scanRaf = window.requestAnimationFrame(scanLoop);
    } catch (err) {
      const denied = err && (err.name === "NotAllowedError" || err.name === "PermissionDeniedError");
      setStatus(denied ? "Izin kamera ditolak" : "Kamera tidak tersedia", false);
      if (noticeMsg) {
        noticeMsg.textContent = denied
          ? "Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan Mode Simulasi untuk melihat proyeksi hologram dari ID Card."
          : "Kamera tidak terdeteksi atau halaman dibuka tanpa HTTPS. Anda tetap bisa mencoba proyeksi hologram lewat Mode Simulasi ID Card.";
      }
      if (notice) notice.hidden = false;
    }
  };

  const startSimulation = (unitKey) => {
    mode = "sim";
    stopCamera();
    updateActiveButtons(`sim-${unitKey}`);
    if (notice) notice.hidden = true;
    if (simStage) simStage.hidden = false;
    if (simCardImg && PROFILES[unitKey]) {
      simCardImg.src = PROFILES[unitKey].cardImg;
      simCardImg.alt = `Simulasi ID Card ${PROFILES[unitKey].name}`;
    }

    pose.tx = 0;
    pose.ty = 0;
    pose.tScale = 1;
    pose.tRot = 0;
    pose.x = 0;
    pose.y = 0;
    pose.scale = 1;
    pose.rot = 0;

    renderProfile(unitKey);
    applyPoseTransform();
    setStatus(`SIMULASI AR // ${PROFILES[unitKey].name}`, true);
  };

  const openAR = (triggerEl) => {
    lastTriggerEl = triggerEl || null;
    isOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    closeBtn?.focus();
    startLiveCamera();
  };

  const closeAR = () => {
    if (!isOpen) return;
    isOpen = false;
    stopCamera();
    hideHologram();
    if (simStage) simStage.hidden = true;
    if (notice) notice.hidden = true;
    modal.hidden = true;
    document.body.style.overflow = "";
    lastTriggerEl?.focus();
  };

  document.querySelectorAll("[data-open-ar]").forEach((btn) => {
    btn.addEventListener("click", () => openAR(btn));
  });

  closeBtn?.addEventListener("click", closeAR);
  retryBtn?.addEventListener("click", startLiveCamera);
  liveBtn?.addEventListener("click", startLiveCamera);

  flipBtn?.addEventListener("click", () => {
    facingMode = facingMode === "environment" ? "user" : "environment";
    if (mode === "live") {
      startLiveCamera();
    }
  });

  pinBtn?.addEventListener("click", () => {
    isPinned = !isPinned;
    pinBtn.setAttribute("aria-pressed", String(isPinned));
    pinBtn.classList.toggle("is-active", isPinned);
    const pinLabel = pinBtn.querySelector(".ar-btn-label");
    const nextText = isPinned ? "Lepas" : "Kunci";
    if (pinLabel) pinLabel.textContent = nextText;
    else pinBtn.textContent = nextText;
    if (isPinned) {
      pose.tx = 0;
      pose.ty = -16;
      pose.tScale = 1;
      pose.tRot = 0;
    }
  });

  simButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      const unit = btn.dataset.simUnit;
      if (unit && PROFILES[unit]) {
        startSimulation(unit);
      }
    });
  });

  /* ── High-Resolution AR Photo Capture & Composite Renderer ───────────────── */
  const drawChamferPath = (c, x, y, w, h, cut) => {
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + w - cut, y);
    c.lineTo(x + w, y + cut);
    c.lineTo(x + w, y + h);
    c.lineTo(x + cut, y + h);
    c.lineTo(x, y + h - cut);
    c.closePath();
  };

  const drawCoverMedia = (c, media, mediaW, mediaH, cw, ch, mirror = false) => {
    const scale = Math.max(cw / mediaW, ch / mediaH);
    const dw = mediaW * scale;
    const dh = mediaH * scale;
    const dx = (cw - dw) / 2;
    const dy = (ch - dh) / 2;

    c.save();
    if (mirror) {
      c.translate(cw, 0);
      c.scale(-1, 1);
    }
    c.drawImage(media, dx, dy, dw, dh);
    c.restore();
  };

  const drawHoloPanelToCanvas = (c, data, cw, ch) => {
    const isPortrait = ch >= cw;
    const pad = Math.round(Math.min(cw, ch) * 0.045);

    const drawIdentityCard = (x, y, w, h) => {
      c.save();
      drawChamferPath(c, x, y, w, h, 18);
      const bgGrad = c.createLinearGradient(x, y, x + w, y + h);
      bgGrad.addColorStop(0, "rgba(8, 28, 42, 0.92)");
      bgGrad.addColorStop(1, "rgba(5, 16, 26, 0.94)");
      c.fillStyle = bgGrad;
      c.fill();

      const borderGrad = c.createLinearGradient(x, y, x + w, y + h);
      borderGrad.addColorStop(0, "#38e8ff");
      borderGrad.addColorStop(0.5, "rgba(56, 232, 255, 0.4)");
      borderGrad.addColorStop(1, "#ff66a3");
      c.lineWidth = 2;
      c.strokeStyle = borderGrad;
      c.stroke();

      /* Top cyan tab bar */
      c.fillStyle = "#38e8ff";
      c.fillRect(x + 22, y, 72, 3);

      /* Header strip */
      c.fillStyle = "rgba(56, 232, 255, 0.16)";
      c.fillRect(x + 18, y + 16, 150, 24);
      c.fillStyle = "#38e8ff";
      c.fillRect(x + 18, y + 16, 3, 24);

      c.font = "600 13px 'IBM Plex Mono', monospace";
      c.fillStyle = "#8af4ff";
      c.fillText(data.unitTag, x + 28, y + 32);

      c.textAlign = "right";
      c.fillStyle = "#ff7ab0";
      c.fillText("AYUDHA Profile", x + w - 18, y + 32);
      c.textAlign = "left";

      c.strokeStyle = "rgba(56, 232, 255, 0.25)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x + 18, y + 50);
      c.lineTo(x + w - 18, y + 50);
      c.stroke();

      /* Octagonal Portrait Frame */
      const pSize = Math.min(110, Math.round(h * 0.44));
      const px = x + 18;
      const py = y + 64;
      c.save();
      const oct = pSize * 0.16;
      c.beginPath();
      c.moveTo(px + oct, py);
      c.lineTo(px + pSize - oct, py);
      c.lineTo(px + pSize, py + oct);
      c.lineTo(px + pSize, py + pSize - oct);
      c.lineTo(px + pSize - oct, py + pSize);
      c.lineTo(px + oct, py + pSize);
      c.lineTo(px, py + pSize - oct);
      c.lineTo(px, py + oct);
      c.closePath();
      c.fillStyle = "rgba(6, 22, 34, 0.95)";
      c.fill();
      c.save();
      c.clip();
      if (holoPortrait && holoPortrait.complete && holoPortrait.naturalWidth > 0) {
        const iw = holoPortrait.naturalWidth;
        const ih = holoPortrait.naturalHeight;
        const sc = Math.max(pSize / iw, pSize / ih);
        const dw = iw * sc;
        const dh = ih * sc;
        c.drawImage(holoPortrait, px + (pSize - dw) / 2, py + (pSize - dh) * 0.08, dw, dh);
      }
      c.restore();
      c.strokeStyle = "#38e8ff";
      c.lineWidth = 2;
      c.stroke();
      c.restore();

      /* Identity Text */
      const tx = px + pSize + 16;
      c.font = "600 12px 'IBM Plex Mono', monospace";
      c.fillStyle = "#7df2ff";
      c.fillText(data.role, tx, py + 18);

      c.font = "700 21px 'Chakra Petch', sans-serif";
      c.fillStyle = "#ffffff";
      c.fillText(data.name, tx, py + 46, w - (tx - x) - 18);

      c.font = "500 13px 'IBM Plex Mono', monospace";
      c.fillStyle = "#ff8ab9";
      c.fillText(data.nip, tx, py + 70, w - (tx - x) - 18);

      c.font = "500 14px 'Exo 2', sans-serif";
      c.fillStyle = "#c9f3fa";
      c.fillText(data.jabatan, tx, py + 94, w - (tx - x) - 18);

      /* Meta cells */
      const my = py + pSize + 16;
      const cellW = (w - 46) / 2;
      const cellH = Math.max(46, h - (my - y) - 16);
      [
        { k: "INSTANSI", v: data.org, cx: x + 18 },
        { k: "PENDIDIKAN", v: data.edu, cx: x + 28 + cellW }
      ].forEach((m) => {
        c.fillStyle = "rgba(56, 232, 255, 0.07)";
        c.strokeStyle = "rgba(56, 232, 255, 0.28)";
        c.lineWidth = 1;
        c.fillRect(m.cx, my, cellW, cellH);
        c.strokeRect(m.cx, my, cellW, cellH);
        c.font = "600 11px 'IBM Plex Mono', monospace";
        c.fillStyle = "#7df2ff";
        c.fillText(m.k, m.cx + 10, my + 18);
        c.font = "600 13px 'Exo 2', sans-serif";
        c.fillStyle = "#f0fcff";
        c.fillText(m.v, m.cx + 10, my + 38, cellW - 18);
      });
      c.restore();
    };

    const drawTelemetryCard = (x, y, w, h) => {
      c.save();
      drawChamferPath(c, x, y, w, h, 18);
      const bgGrad = c.createLinearGradient(x, y, x + w, y + h);
      bgGrad.addColorStop(0, "rgba(8, 28, 42, 0.92)");
      bgGrad.addColorStop(1, "rgba(5, 16, 26, 0.94)");
      c.fillStyle = bgGrad;
      c.fill();

      const borderGrad = c.createLinearGradient(x, y, x + w, y + h);
      borderGrad.addColorStop(0, "#38e8ff");
      borderGrad.addColorStop(1, "#ff66a3");
      c.lineWidth = 2;
      c.strokeStyle = borderGrad;
      c.stroke();

      c.fillStyle = "#38e8ff";
      c.fillRect(x + 22, y, 72, 3);

      c.fillStyle = "rgba(56, 232, 255, 0.16)";
      c.fillRect(x + 18, y + 16, 142, 24);
      c.fillStyle = "#38e8ff";
      c.fillRect(x + 18, y + 16, 3, 24);
      c.font = "600 13px 'IBM Plex Mono', monospace";
      c.fillStyle = "#8af4ff";
      c.fillText("SKILL TELEMETRY", x + 28, y + 32);

      c.textAlign = "right";
      c.fillStyle = "#ff7ab0";
      c.fillText(data.avg, x + w - 18, y + 32);
      c.textAlign = "left";

      let sy = y + 72;
      data.skills.forEach((s) => {
        c.font = "500 14px 'Exo 2', sans-serif";
        c.fillStyle = "#e8fbff";
        c.fillText(s.label, x + 18, sy);
        c.textAlign = "right";
        c.font = "600 13px 'IBM Plex Mono', monospace";
        c.fillStyle = "#7df2ff";
        c.fillText(`${s.value}%`, x + w - 18, sy);
        c.textAlign = "left";

        const bw = w - 36;
        c.fillStyle = "rgba(56, 232, 255, 0.16)";
        c.fillRect(x + 18, sy + 8, bw, 8);
        const barGrad = c.createLinearGradient(x + 18, 0, x + 18 + bw, 0);
        barGrad.addColorStop(0, "#38e8ff");
        barGrad.addColorStop(1, "#ff66a3");
        c.fillStyle = barGrad;
        c.fillRect(x + 18, sy + 8, bw * (s.value / 100), 8);
        sy += 44;
      });
      c.restore();
    };

    if (isPortrait) {
      const cardW = cw - pad * 2;
      drawIdentityCard(pad, pad + 64, cardW, 258);
      drawTelemetryCard(pad, ch - pad - 210, cardW, 198);
    } else {
      const cardW = Math.min(430, Math.round(cw * 0.34));
      drawIdentityCard(pad, Math.round((ch - 266) / 2), cardW, 266);
      drawTelemetryCard(cw - pad - cardW, Math.round((ch - 216) / 2), cardW, 216);
    }
  };

  const triggerShutterFlash = () => {
    if (!shutterFlash) return;
    shutterFlash.classList.remove("is-flashing");
    void shutterFlash.offsetWidth;
    shutterFlash.classList.add("is-flashing");
  };

  const showCaptureToast = (url, filename, blob, savedDirect) => {
    if (!captureToast) return;
    if (lastCaptureUrl && lastCaptureUrl !== url) {
      URL.revokeObjectURL(lastCaptureUrl);
    }
    lastCaptureUrl = url;
    lastCaptureBlob = blob;
    lastCaptureFilename = filename;

    if (captureThumb) captureThumb.src = url;
    if (captureTitle) captureTitle.textContent = savedDirect ? "Foto AR Tersimpan" : "Foto AR Siap Disimpan";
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

    const rect = viewport.getBoundingClientRect();
    const isPortrait = rect.height >= rect.width;
    const outW = isPortrait ? 1080 : 1600;
    const outH = isPortrait ? 1440 : 960;

    const out = document.createElement("canvas");
    out.width = outW;
    out.height = outH;
    const c = out.getContext("2d");
    if (!c) return;

    /* 1. Draw live video or simulation backdrop */
    const bgGrad = c.createRadialGradient(outW * 0.5, outH * 0.48, 40, outW * 0.5, outH * 0.5, Math.max(outW, outH) * 0.72);
    bgGrad.addColorStop(0, "#0c1d2b");
    bgGrad.addColorStop(1, "#050910");
    c.fillStyle = bgGrad;
    c.fillRect(0, 0, outW, outH);

    if (mode === "live" && video && video.readyState >= 2 && video.videoWidth > 0) {
      drawCoverMedia(c, video, video.videoWidth, video.videoHeight, outW, outH, facingMode === "user");
    } else if (simCardImg && simCardImg.complete && simCardImg.naturalWidth > 0) {
      const cardH = isPortrait ? outH * 0.3 : outH * 0.54;
      const cardW = (simCardImg.naturalWidth / simCardImg.naturalHeight) * cardH;
      c.save();
      c.shadowColor = "rgba(0, 0, 0, 0.7)";
      c.shadowBlur = 32;
      c.drawImage(simCardImg, (outW - cardW) / 2, (outH - cardH) / 2, cardW, cardH);
      c.restore();
    }

    /* 2. Subtle HUD frame corners & active Hologram Profile */
    const pad = Math.round(Math.min(outW, outH) * 0.045);
    if (activeUnit && PROFILES[activeUnit]) {
      drawHoloPanelToCanvas(c, PROFILES[activeUnit], outW, outH);
    } else {
      const fw = Math.round(Math.min(outW, outH) * 0.58);
      const fh = Math.round(fw * 1.25);
      const fx = Math.round((outW - fw) / 2);
      const fy = Math.round((outH - fh) / 2);
      c.strokeStyle = "#38e8ff";
      c.lineWidth = 4;
      const m = 34;
      c.beginPath();
      c.moveTo(fx, fy + m); c.lineTo(fx, fy); c.lineTo(fx + m, fy);
      c.moveTo(fx + fw - m, fy); c.lineTo(fx + fw, fy); c.lineTo(fx + fw, fy + m);
      c.moveTo(fx, fy + fh - m); c.lineTo(fx, fy + fh); c.lineTo(fx + m, fy + fh);
      c.moveTo(fx + fw - m, fy + fh); c.lineTo(fx + fw, fy + fh); c.lineTo(fx + fw, fy + fh - m);
      c.stroke();
    }

    /* 3. Top AYUDHA AR Watermark Stamp */
    const now = new Date();
    const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}-${String(now.getHours()).padStart(2, "0")}${String(now.getMinutes()).padStart(2, "0")}${String(now.getSeconds()).padStart(2, "0")}`;
    const filename = `AYUDHA-AR-${activeUnit || "SCAN"}-${stamp}.png`;

    c.fillStyle = "rgba(6, 17, 27, 0.82)";
    c.fillRect(pad, pad, 340, 38);
    c.fillStyle = "#38e8ff";
    c.fillRect(pad, pad, 4, 38);
    c.font = "700 15px 'Chakra Petch', sans-serif";
    c.fillStyle = "#ffffff";
    c.fillText("AYUDHA // AR HOLOGRAM", pad + 16, pad + 24);

    /* 4. Export & Auto-Download */
    try {
      const blob = await new Promise((resolve) => out.toBlob(resolve, "image/png", 0.95));
      if (!blob) throw new Error("Blob export failed");
      const url = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();

      showCaptureToast(url, filename, blob, true);
      setStatus(`Foto tersimpan: ${filename}`, Boolean(activeUnit));
    } catch {
      setStatus("Gunakan HTTPS/localhost untuk menyimpan foto AR", Boolean(activeUnit));
    }
  };

  captureBtn?.addEventListener("click", captureARPhoto);

  captureClose?.addEventListener("click", () => {
    if (captureToast) captureToast.hidden = true;
  });

  captureShare?.addEventListener("click", async () => {
    if (!lastCaptureBlob || typeof navigator.share !== "function") return;
    try {
      const file = new File([lastCaptureBlob], lastCaptureFilename, { type: "image/png" });
      await navigator.share({
        title: "AYUDHA AR Hologram",
        text: "Foto profil AR Hologram AYUDHA",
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
