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
  const simCardWrap = simStage?.querySelector(".ar-sim-card-wrap");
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

  /* Smooth 6-DoF Planar Homography + Pokemon GO World-Lock Gyroscope Fusion */
  const FOCAL_PX = 900;
  const pose = {
    /* Current & target 3D orthonormal basis + translation in CV camera space */
    r1: [1, 0, 0],
    r2: [0, 1, 0],
    t: [0, 0, FOCAL_PX],
    tr1: [1, 0, 0],
    tr2: [0, 1, 0],
    tt: [0, 0, FOCAL_PX],
    /* World-locked anchor saved when QR is detected (persists when camera pans away) */
    anchorR1: [1, 0, 0],
    anchorR2: [0, 1, 0],
    anchorT: [0, 0, FOCAL_PX],
    anchorAlpha: null,
    anchorBeta: null,
    anchorGamma: null,
    hasLivePose: false
  };

  /* Live device gyroscope state (degrees) */
  const gyro = {
    available: false,
    alpha: 0,
    beta: 0,
    gamma: 0
  };

  /* Interactive 3D touch/pointer drag & mobile gyroscope offsets (for Simulation mode) */
  const orbit = {
    dragging: false,
    startX: 0,
    startY: 0,
    baseRotY: 0,
    baseRotX: 0,
    userRotX: 0,
    userRotY: 0,
    gyroRotX: 0,
    gyroRotY: 0,
    baseScale: 1
  };
  let simRaf = null;

  const wrapDeg = (deg) => {
    let d = deg % 360;
    if (d > 180) d -= 360;
    if (d < -180) d += 360;
    return d;
  };

  /* Rotate a 3D vector in camera space by inverse camera pan/tilt/roll (Pokemon GO World Lock) */
  const rotateVecByCameraDelta = (v, dYawDeg, dPitchDeg, dRollDeg) => {
    const ry = (dYawDeg * Math.PI) / 180;
    const rx = (dPitchDeg * Math.PI) / 180;
    const rz = (dRollDeg * Math.PI) / 180;

    /* 1. Yaw around Y (camera turns right -> world object moves left) */
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const x1 = v[0] * cy + v[2] * sy;
    const y1 = v[1];
    const z1 = -v[0] * sy + v[2] * cy;

    /* 2. Pitch around X (camera tilts up -> world object moves down) */
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const x2 = x1;
    const y2 = y1 * cx - z1 * sx;
    const z2 = y1 * sx + z1 * cx;

    /* 3. Roll around Z */
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    return [x2 * cz - y2 * sz, x2 * sz + y2 * cz, z2];
  };

  /* Solve 8x8 linear system (Gaussian elimination with partial pivoting) for 4-point Homography */
  const solveHomography = (src, dst) => {
    const A = [];
    for (let i = 0; i < 4; i += 1) {
      const [x, y] = src[i];
      const [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    const n = 8;
    for (let col = 0; col < n; col += 1) {
      let pivot = col;
      for (let r = col + 1; r < n; r += 1) {
        if (Math.abs(A[r][col]) > Math.abs(A[pivot][col])) pivot = r;
      }
      if (Math.abs(A[pivot][col]) < 1e-8) return null;
      [A[col], A[pivot]] = [A[pivot], A[col]];
      const div = A[col][col];
      for (let c = col; c <= n; c += 1) A[col][c] /= div;
      for (let r = 0; r < n; r += 1) {
        if (r === col) continue;
        const factor = A[r][col];
        for (let c = col; c <= n; c += 1) A[r][c] -= factor * A[col][c];
      }
    }
    return [A[0][8], A[1][8], A[2][8], A[3][8], A[4][8], A[5][8], A[6][8], A[7][8], 1];
  };

  /* Decompose 2D Homography H into true 3D pose (r1, r2, t) for camera focal length f */
  const decomposeHomographyToPose = (H, cx, cy, f) => {
    /* M = K^-1 * H */
    const m00 = (H[0] - cx * H[6]) / f;
    const m01 = (H[1] - cx * H[7]) / f;
    const m02 = (H[2] - cx * H[8]) / f;
    const m10 = (H[3] - cy * H[6]) / f;
    const m11 = (H[4] - cy * H[7]) / f;
    const m12 = (H[5] - cy * H[8]) / f;
    const m20 = H[6];
    const m21 = H[7];
    const m22 = H[8];

    const n1 = Math.hypot(m00, m10, m20);
    const n2 = Math.hypot(m01, m11, m21);
    const lam = (n1 + n2) / 2;
    if (lam < 1e-6) return null;

    /* Ensure card is in front of camera (tz > 0) */
    const sign = m22 / lam < 0 ? -1 : 1;
    const s = sign / lam;

    let r1 = [m00 * s, m10 * s, m20 * s];
    let r2 = [m01 * s, m11 * s, m21 * s];
    /* Note: s = 1 / lam already has pixel units (f / scale), so do NOT multiply by f again */
    const t = [m02 * s, m12 * s, m22 * s];

    /* Orthonormalize r1, r2 via Gram-Schmidt so 3D basis has zero shear */
    const len1 = Math.hypot(r1[0], r1[1], r1[2]) || 1;
    r1 = [r1[0] / len1, r1[1] / len1, r1[2] / len1];
    const dot = r1[0] * r2[0] + r1[1] * r2[1] + r1[2] * r2[2];
    r2 = [r2[0] - dot * r1[0], r2[1] - dot * r1[1], r2[2] - dot * r1[2]];
    const len2 = Math.hypot(r2[0], r2[1], r2[2]) || 1;
    r2 = [r2[0] / len2, r2[1] / len2, r2[2] / len2];

    /* Keep card within reasonable 3D depth range (avoid near-plane clipping at z >= f) */
    if (t[2] < 240 || t[2] > 4200) return null;
    return { r1, r2, t };
  };

  const cross3 = (a, b) => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];

  const resetPoseState = () => {
    pose.r1 = [1, 0, 0];
    pose.r2 = [0, 1, 0];
    pose.t = [0, 0, FOCAL_PX];
    pose.tr1 = [1, 0, 0];
    pose.tr2 = [0, 1, 0];
    pose.tt = [0, 0, FOCAL_PX];
    pose.anchorR1 = [1, 0, 0];
    pose.anchorR2 = [0, 1, 0];
    pose.anchorT = [0, 0, FOCAL_PX];
    pose.anchorAlpha = null;
    pose.anchorBeta = null;
    pose.anchorGamma = null;
    pose.hasLivePose = false;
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
    voteHistory = [];
    if (holoAnchor) {
      holoAnchor.hidden = true;
      holoAnchor.classList.remove("is-active");
    }
    if (pinBtn) {
      pinBtn.hidden = true;
      isPinned = false;
    }
    resetPoseState();
    viewport?.classList.remove("is-locked");
  };

  const applyPoseTransform = () => {
    const rect = viewport ? viewport.getBoundingClientRect() : { width: 1140, height: 800 };

    if (mode === "live" && pose.hasLivePose) {
      /* If QR is temporarily out of frame, keep object World-Locked using Phone Gyroscope (Pokemon GO style) */
      const qrStale = performance.now() - lastDetectedAt > 140;
      if (qrStale && gyro.available && pose.anchorAlpha !== null) {
        const dYaw = wrapDeg(gyro.alpha - pose.anchorAlpha);
        const dPitch = gyro.beta - pose.anchorBeta;
        const dRoll = wrapDeg(gyro.gamma - pose.anchorGamma) * 0.45;
        pose.tr1 = rotateVecByCameraDelta(pose.anchorR1, dYaw, dPitch, dRoll);
        pose.tr2 = rotateVecByCameraDelta(pose.anchorR2, dYaw, dPitch, dRoll);
        pose.tt = rotateVecByCameraDelta(pose.anchorT, dYaw, dPitch, dRoll);
      }

      /* Smoothly interpolate 3D basis & translation, then re-orthonormalize */
      const a = 0.28;
      for (let i = 0; i < 3; i += 1) {
        pose.r1[i] += (pose.tr1[i] - pose.r1[i]) * a;
        pose.r2[i] += (pose.tr2[i] - pose.r2[i]) * a;
        pose.t[i] += (pose.tt[i] - pose.t[i]) * a;
      }
      const l1 = Math.hypot(pose.r1[0], pose.r1[1], pose.r1[2]) || 1;
      const r1 = [pose.r1[0] / l1, pose.r1[1] / l1, pose.r1[2] / l1];
      const d = r1[0] * pose.r2[0] + r1[1] * pose.r2[1] + r1[2] * pose.r2[2];
      let r2 = [pose.r2[0] - d * r1[0], pose.r2[1] - d * r1[1], pose.r2[2] - d * r1[2]];
      const l2 = Math.hypot(r2[0], r2[1], r2[2]) || 1;
      r2 = [r2[0] / l2, r2[1] / l2, r2[2] / l2];

      /* Hide gracefully if user turns camera completely behind the world-locked hologram (t[2] <= 120) */
      if (holoAnchor) {
        holoAnchor.style.visibility = pose.t[2] <= 120 ? "hidden" : "visible";
      }
      if (pose.t[2] <= 120) return;

      /* Card surface normal pointing OUT of the card toward camera (+Z in CSS) */
      const n = cross3(r1, r2);
      const tx = pose.t[0];
      const ty = pose.t[1];
      const tzCss = Math.min(FOCAL_PX - 160, FOCAL_PX - pose.t[2]);

      /* Column-major CSS matrix3d in viewport camera space with perspective(900px) */
      const m = [
        r1[0], r1[1], -r1[2], 0,
        r2[0], r2[1], -r2[2], 0,
        -n[0], -n[1], n[2], 0,
        tx, ty, tzCss, 1
      ].map((v) => v.toFixed(5));

      if (holoAnchor && !holoAnchor.hidden) {
        holoAnchor.style.transform = `perspective(${FOCAL_PX}px) matrix3d(${m.join(",")}) translate3d(-50%, -50%, 0)`;
      }
      return;
    }

    /* Simulation mode: identical Left-Wing | Card | Right-Wing rig scaled cleanly to viewport */
    const fitScale = Math.min(1, (rect.width - 16) / 1140);
    const rx = orbit.userRotX + orbit.gyroRotX;
    const ry = orbit.userRotY + orbit.gyroRotY;
    const sc = fitScale * orbit.baseScale;

    if (holoAnchor && !holoAnchor.hidden) {
      holoAnchor.style.visibility = "visible";
      holoAnchor.style.transform = `perspective(${FOCAL_PX}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(${sc.toFixed(3)}, ${sc.toFixed(3)}, ${sc.toFixed(3)}) translate3d(-50%, -50%, 0)`;
    }

    if (mode === "sim" && simCardWrap) {
      simCardWrap.style.transform = `perspective(${FOCAL_PX}px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) scale3d(${sc.toFixed(3)}, ${sc.toFixed(3)}, ${sc.toFixed(3)})`;
    }
  };

  const startSimLoop = () => {
    if (simRaf !== null) return;
    const tick = () => {
      if (!isOpen || mode !== "sim") {
        simRaf = null;
        return;
      }
      applyPoseTransform();
      simRaf = window.requestAnimationFrame(tick);
    };
    simRaf = window.requestAnimationFrame(tick);
  };

  const stopSimLoop = () => {
    if (simRaf !== null) {
      window.cancelAnimationFrame(simRaf);
      simRaf = null;
    }
  };

  /* Identify Ades vs Ayu from QR payload (excluding shared "ayudha" brand word)
     + lighting-invariant crown region classifier (Ades black hair vs Ayu golden hijab) */
  let voteHistory = [];

  const classifyCard = (qrResult, imgData, width, height) => {
    const rawPayload = (qrResult.data || "").toLowerCase();
    const cleanPayload = rawPayload.replace(/ayudha/g, "");

    if (cleanPayload.includes("19980810") || cleanPayload.includes("lestari") || /\bayu\b/.test(cleanPayload)) {
      return "ayu";
    }
    if (cleanPayload.includes("19951214") || cleanPayload.includes("ades") || cleanPayload.includes("yudha")) {
      return "ades";
    }

    /* Sample exact crown/head region relative to QR basis vectors:
       On both 638x1011 ID cards, QR sits at x=9..25%, y=48.5..58.5% (~101x101px)
       and the top-of-head crown sits at u = 2.75..4.15, v = -1.05..-0.15 */
    const tl = qrResult.location.topLeftCorner;
    const tr = qrResult.location.topRightCorner;
    const bl = qrResult.location.bottomLeftCorner;

    const ux = tr.x - tl.x;
    const uy = tr.y - tl.y;
    const vx = bl.x - tl.x;
    const vy = bl.y - tl.y;

    const data = imgData.data;

    /* Estimate local card white reference from QR quiet zone just above QR (u=0.2..0.8, v=-0.12) */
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
    let totalSamples = 0;

    for (let iu = 0; iu < 10; iu += 1) {
      const u = 2.75 + (iu / 9) * 1.4;
      for (let iv = 0; iv < 8; iv += 1) {
        const v = -1.05 + (iv / 7) * 0.9;
        const sx = Math.round(tl.x + u * ux + v * vx);
        const sy = Math.round(tl.y + u * uy + v * vy);
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;

        const idx = (sy * width + sx) * 4;
        /* White-balance normalize pixel to 0..255 scale */
        const r = Math.min(255, (data[idx] / refR) * 240);
        const g = Math.min(255, (data[idx + 1] / refG) * 240);
        const b = Math.min(255, (data[idx + 2] / refB) * 240);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        totalSamples += 1;
        /* Ayu's golden-mustard hijab: strong warm yellow chroma (high R & G, low B) */
        if (r > 120 && g > 80 && r - b > 55 && g - b > 26) {
          goldHijabCount += 1;
        }
        /* Ades's jet-black hair: very low luminance and neutral chroma */
        if (lum < 78 && Math.abs(r - b) < 32) {
          darkHairCount += 1;
        }
      }
    }

    const detected = goldHijabCount > darkHairCount ? "ayu" : "ades";

    /* 5-frame majority smoothing so single camera frame glare never flips identity */
    voteHistory.push(detected);
    if (voteHistory.length > 5) voteHistory.shift();
    const ayuVotes = voteHistory.filter((v) => v === "ayu").length;
    return ayuVotes > voteHistory.length / 2 ? "ayu" : "ades";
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

    if (now - lastScanTick < 32) return;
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

        /* Map the 4 QR corners into viewport screen coordinates */
        const toScreen = (pt) => [pt.x * coverScale + offsetX, pt.y * coverScale + offsetY];
        const dstPts = [toScreen(tl), toScreen(tr), toScreen(br), toScreen(bl)];

        /* Unified QR square in local 3D card coordinates (identical rig on mobile & desktop) */
        const qrSizeLocal = 68;
        const qrOffX = -qrSizeLocal * 0.78;
        const qrOffY = qrSizeLocal * 0.14;
        const half = qrSizeLocal / 2;
        const srcPts = [
          [qrOffX - half, qrOffY - half],
          [qrOffX + half, qrOffY - half],
          [qrOffX + half, qrOffY + half],
          [qrOffX - half, qrOffY + half]
        ];

        const H = solveHomography(srcPts, dstPts);
        if (H) {
          const decomposed = decomposeHomographyToPose(H, rect.width / 2, rect.height / 2, FOCAL_PX);
          if (decomposed) {
            pose.tr1 = decomposed.r1;
            pose.tr2 = decomposed.r2;
            pose.tt = decomposed.t;

            /* Update Pokemon GO World Anchor whenever QR is directly observed */
            pose.anchorR1 = [...decomposed.r1];
            pose.anchorR2 = [...decomposed.r2];
            pose.anchorT = [...decomposed.t];
            if (gyro.available) {
              pose.anchorAlpha = gyro.alpha;
              pose.anchorBeta = gyro.beta;
              pose.anchorGamma = gyro.gamma;
            }

            if (!pose.hasLivePose) {
              pose.r1 = [...decomposed.r1];
              pose.r2 = [...decomposed.r2];
              pose.t = [...decomposed.t];
              pose.hasLivePose = true;
            }
          }
        }
      }
    } else if (activeUnit && pose.hasLivePose && gyro.available) {
      /* Pokemon GO mode: keep hologram world-locked at the card's real-world spot even when camera pans away */
      setStatus(`WORLD LOCKED // ${PROFILES[activeUnit].name}`, true);
    } else if (activeUnit && !gyro.available && now - lastDetectedAt > 4000) {
      /* On desktop without gyroscope, release after 4s if card is removed */
      hideHologram();
      setStatus("Arahkan kamera ke ID Card AYUDHA (Ades / Ayu)", false);
    }
  };

  const startLiveCamera = async () => {
    mode = "live";
    isPinned = false;
    stopSimLoop();
    resetPoseState();
    orbit.userRotX = 0;
    orbit.userRotY = 0;
    orbit.baseScale = 1;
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

    resetPoseState();
    orbit.userRotX = 0;
    orbit.userRotY = 0;
    orbit.baseScale = 1;

    renderProfile(unitKey);
    applyPoseTransform();
    startSimLoop();
    setStatus(`SIMULASI 3D // Geser atau miringkan perangkat`, true);
  };

  const openAR = (triggerEl) => {
    lastTriggerEl = triggerEl || null;
    isOpen = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    closeBtn?.focus();

    /* Unlock iOS 13+ Gyroscope permission inside user click gesture for Pokemon GO World-Lock */
    if (typeof DeviceOrientationEvent !== "undefined" && typeof DeviceOrientationEvent.requestPermission === "function") {
      DeviceOrientationEvent.requestPermission().catch(() => {});
    }

    startLiveCamera();
  };

  const closeAR = () => {
    if (!isOpen) return;
    isOpen = false;
    stopCamera();
    stopSimLoop();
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
    hideHologram();
    setStatus("Arahkan kamera ke ID Card AYUDHA (Ades / Ayu)", false);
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

  /* ── Interactive 3D Touch/Pointer Drag Orbit + Mobile Gyroscope ─────────── */
  viewport?.addEventListener("pointerdown", (event) => {
    if (event.target.closest("button, a")) return;
    if (mode !== "sim" && !isPinned) return;
    orbit.dragging = true;
    orbit.startX = event.clientX;
    orbit.startY = event.clientY;
    orbit.baseRotY = orbit.userRotY;
    orbit.baseRotX = orbit.userRotX;
    viewport.setPointerCapture?.(event.pointerId);
  });

  viewport?.addEventListener("pointermove", (event) => {
    if (!orbit.dragging) return;
    const dx = event.clientX - orbit.startX;
    const dy = event.clientY - orbit.startY;
    orbit.userRotY = Math.max(-34, Math.min(34, orbit.baseRotY + dx * 0.22));
    orbit.userRotX = Math.max(-24, Math.min(24, orbit.baseRotX - dy * 0.18));
  });

  const endDrag = () => {
    orbit.dragging = false;
  };
  viewport?.addEventListener("pointerup", endDrag);
  viewport?.addEventListener("pointercancel", endDrag);

  viewport?.addEventListener(
    "wheel",
    (event) => {
      if (!isOpen || (mode !== "sim" && !isPinned)) return;
      event.preventDefault();
      orbit.baseScale = Math.max(0.75, Math.min(1.25, orbit.baseScale - event.deltaY * 0.0008));
    },
    { passive: false }
  );

  window.addEventListener("deviceorientation", (event) => {
    if (!isOpen) return;
    if (typeof event.alpha === "number" && typeof event.beta === "number" && typeof event.gamma === "number") {
      gyro.available = true;
      gyro.alpha = event.alpha;
      gyro.beta = event.beta;
      gyro.gamma = event.gamma;

      /* Subtle gyro parallax in Simulation mode */
      const gY = Math.max(-22, Math.min(22, event.gamma * 0.45));
      const gX = Math.max(-18, Math.min(18, (event.beta - 45) * 0.35));
      orbit.gyroRotY += (gY - orbit.gyroRotY) * 0.18;
      orbit.gyroRotX += (-gX - orbit.gyroRotX) * 0.18;
    }
  });

  window.addEventListener("keydown", (event) => {
    if (isOpen && event.key === "Escape") {
      closeAR();
    }
  });
})();
