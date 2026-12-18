/* ── Page Loader (Mecha Split-Shutter Boot Sequence + SVG Lock Ring) ─────── */
const pageLoader = document.querySelector(".page-loader");

if (pageLoader) {
  const pctEl = document.getElementById("loader-pct");
  const statusEl = document.getElementById("loader-status");
  const ringFill = document.getElementById("loader-ring-fill");
  const segments = Array.from(pageLoader.querySelectorAll(".loader-segments i"));
  const reduceBoot = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const RING_CIRCUMFERENCE = 289;
  let bootClosed = false;

  const finishBoot = () => {
    if (bootClosed) return;
    bootClosed = true;
    if (reduceBoot) {
      pageLoader.remove();
      return;
    }
    pageLoader.classList.add("is-locked");
    if (statusEl) statusEl.textContent = "SYSTEM // ONLINE";

    window.setTimeout(() => {
      pageLoader.classList.add("is-unlocking");
      window.setTimeout(() => {
        pageLoader.classList.add("is-opening");
        window.setTimeout(() => {
          pageLoader.remove();
        }, 560);
      }, 160);
    }, 90);
  };

  if (reduceBoot) {
    finishBoot();
  } else {
    const startTime = performance.now();
    const duration = 520;

    const tickBoot = (now) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const pct = Math.round(eased * 100);

      if (pctEl) {
        pctEl.textContent = `${String(pct).padStart(2, "0")}%`;
      }

      if (ringFill) {
        ringFill.style.strokeDashoffset = (RING_CIRCUMFERENCE * (1 - eased)).toFixed(1);
      }

      const litCount = Math.ceil(eased * segments.length);
      segments.forEach((seg, i) => {
        seg.classList.toggle("is-lit", i < litCount);
      });

      if (t < 1) {
        window.requestAnimationFrame(tickBoot);
      } else {
        finishBoot();
      }
    };

    window.requestAnimationFrame(tickBoot);
    window.setTimeout(finishBoot, 1200);
  }
}

/* ── Theme Toggle (Icon-Only Spring Shuttle + Smooth Circular Ripple) ────── */
const root = document.documentElement;
const themeToggle = document.getElementById("theme-toggle");
const themeShuttle = themeToggle?.querySelector(".theme-shuttle");

let shuttleX = 0;
let shuttleTarget = 0;
let shuttleVel = 0;
let shuttleRaf = null;

const stepShuttle = () => {
  const force = (shuttleTarget - shuttleX) * 0.2;
  shuttleVel = (shuttleVel + force) * 0.68;
  shuttleX += shuttleVel;

  /* Subtle velocity-based horizontal stretch for tactile spring physics */
  const stretch = Math.min(0.14, Math.abs(shuttleVel) * 0.018);
  const sx = 1 + stretch;
  const sy = 1 - stretch * 0.45;

  if (themeShuttle) {
    themeShuttle.style.transform = `translate3d(${shuttleX.toFixed(2)}px, 0, 0) scale(${sx.toFixed(3)}, ${sy.toFixed(3)})`;
  }

  if (Math.abs(shuttleTarget - shuttleX) < 0.05 && Math.abs(shuttleVel) < 0.05) {
    shuttleX = shuttleTarget;
    shuttleVel = 0;
    if (themeShuttle) {
      themeShuttle.style.transform = `translate3d(${shuttleX}px, 0, 0) scale(1, 1)`;
    }
    shuttleRaf = null;
  } else {
    shuttleRaf = window.requestAnimationFrame(stepShuttle);
  }
};

const moveShuttle = (isDark, instant = false) => {
  shuttleTarget = isDark ? 36 : 0;
  if (instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    shuttleX = shuttleTarget;
    shuttleVel = 0;
    if (themeShuttle) {
      themeShuttle.style.transform = `translate3d(${shuttleX}px, 0, 0)`;
    }
    return;
  }
  if (shuttleRaf === null) {
    shuttleRaf = window.requestAnimationFrame(stepShuttle);
  }
};

const applyTheme = (theme, instant = false) => {
  const isDark = theme === "dark";
  root.setAttribute("data-theme", isDark ? "dark" : "light");
  if (themeToggle) {
    themeToggle.setAttribute("aria-pressed", String(isDark));
    themeToggle.setAttribute(
      "aria-label",
      isDark ? "Aktifkan mode terang" : "Aktifkan mode gelap"
    );
  }
  moveShuttle(isDark, instant);
};

const savedTheme = (() => {
  try {
    return window.localStorage.getItem("ayudha-theme");
  } catch {
    return null;
  }
})();

applyTheme(savedTheme === "dark" ? "dark" : "light", true);

themeToggle?.addEventListener("click", (event) => {
  const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
  const save = () => {
    applyTheme(next, false);
    try {
      window.localStorage.setItem("ayudha-theme", next);
    } catch {
      // Ignore storage errors in restricted browsing contexts
    }
  };

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (reduceMotion) {
    save();
    return;
  }

  const rect = themeToggle.getBoundingClientRect();
  const x = event.clientX || rect.left + rect.width / 2;
  const y = event.clientY || rect.top + rect.height / 2;
  const maxRadius = Math.hypot(
    Math.max(x, window.innerWidth - x),
    Math.max(y, window.innerHeight - y)
  );

  if (typeof document.startViewTransition === "function") {
    const transition = document.startViewTransition(() => {
      save();
    });

    transition.ready
      .then(() => {
        document.documentElement.animate(
          {
            clipPath: [
              `circle(0px at ${x}px ${y}px)`,
              `circle(${maxRadius}px at ${x}px ${y}px)`
            ]
          },
          {
            duration: 680,
            easing: "cubic-bezier(0.22, 1, 0.36, 1)",
            pseudoElement: "::view-transition-new(root)"
          }
        );
      })
      .catch(() => {
        // Theme is already applied if transition animation is skipped
      });
  } else {
    const ripple = document.createElement("div");
    ripple.className = "theme-ripple-fallback";
    ripple.style.setProperty("--rx", `${x}px`);
    ripple.style.setProperty("--ry", `${y}px`);
    ripple.style.background = next === "dark" ? "#111318" : "#eceef2";
    document.body.appendChild(ripple);
    void ripple.offsetWidth;
    ripple.style.clipPath = `circle(${maxRadius}px at ${x}px ${y}px)`;
    window.setTimeout(() => {
      save();
      ripple.style.opacity = "0";
      window.setTimeout(() => ripple.remove(), 260);
    }, 340);
  }
});

/* ── Interactive Unit Dossier Switcher ───────────────────────────────────── */
const tabButtons = Array.from(document.querySelectorAll("[data-unit-filter]"));
const dossierGrid = document.getElementById("dossier-grid");
const dossierPlates = Array.from(document.querySelectorAll(".dossier-plate"));

const setUnitFilter = (filter, highlightUnit = null) => {
  tabButtons.forEach((btn) => {
    const active = btn.dataset.unitFilter === filter;
    btn.classList.toggle("is-active", active);
    btn.setAttribute("aria-selected", String(active));
  });

  if (dossierGrid) {
    dossierGrid.classList.toggle("is-single", filter !== "all");
  }

  dossierPlates.forEach((plate) => {
    const unit = plate.dataset.unit;
    const show = filter === "all" || unit === filter;
    plate.hidden = !show;
    plate.classList.toggle("is-highlighted", highlightUnit !== null && unit === highlightUnit);
    if (show) {
      plate.classList.add("visible");
      plate.classList.remove("is-entering");
      void plate.offsetWidth;
      plate.classList.add("is-entering");
    }
  });
};

tabButtons.forEach((btn, idx) => {
  btn.addEventListener("click", () => {
    setUnitFilter(btn.dataset.unitFilter || "all");
  });

  btn.addEventListener("keydown", (event) => {
    let targetIdx = null;
    if (event.key === "ArrowRight") targetIdx = (idx + 1) % tabButtons.length;
    if (event.key === "ArrowLeft") targetIdx = (idx - 1 + tabButtons.length) % tabButtons.length;
    if (event.key === "Home") targetIdx = 0;
    if (event.key === "End") targetIdx = tabButtons.length - 1;

    if (targetIdx !== null) {
      event.preventDefault();
      tabButtons[targetIdx].focus();
      setUnitFilter(tabButtons[targetIdx].dataset.unitFilter || "all");
    }
  });
});

document.querySelectorAll("[data-select-unit]").forEach((trigger) => {
  trigger.addEventListener("click", () => {
    const unit = trigger.getAttribute("data-select-unit");
    if (!unit) return;
    setUnitFilter(unit, unit);
  });
});

/* ── Scroll Reveal ───────────────────────────────────────────────────────── */
const revealItems = document.querySelectorAll(".reveal");

if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("visible");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.12 }
  );

  revealItems.forEach((item, index) => {
    item.style.transitionDelay = `${Math.min(index * 55, 220)}ms`;
    revealObserver.observe(item);
  });
} else {
  revealItems.forEach((item) => item.classList.add("visible"));
}

/* ── Active Section Tracking (Desktop & Mobile Nav) ──────────────────────── */
const navLinks = document.querySelectorAll(".desktop-nav a, .mobile-dock a");
const trackedSections = document.querySelectorAll("section[id]");

if (navLinks.length && trackedSections.length && "IntersectionObserver" in window) {
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          const id = entry.target.getAttribute("id");
          navLinks.forEach((link) => {
            link.classList.toggle("is-active", link.getAttribute("href") === `#${id}`);
          });
        }
      });
    },
    { rootMargin: "-25% 0px -55% 0px", threshold: 0 }
  );

  trackedSections.forEach((sec) => sectionObserver.observe(sec));
}

/* ── Header Scroll Visibility (Keeps visible when keyboard-focused) ──────── */
const siteHeader = document.querySelector(".site-header");
let lastScrollY = window.scrollY;
let ticking = false;

const updateHeader = () => {
  const currentY = window.scrollY;
  const delta = currentY - lastScrollY;
  const activeEl = document.activeElement;
  const headerHasKeyboardFocus = Boolean(
    activeEl && siteHeader?.contains(activeEl) && activeEl.matches(":focus-visible")
  );

  if (Math.abs(delta) >= 6 && siteHeader) {
    if (delta > 0 && currentY > 120 && !headerHasKeyboardFocus) {
      siteHeader.classList.add("is-minimized");
    } else if (delta < 0) {
      siteHeader.classList.remove("is-minimized");
    }
    lastScrollY = currentY;
  } else if (siteHeader && currentY <= 40) {
    siteHeader.classList.remove("is-minimized");
  }

  /* Update Floating Mecha Scroll-to-Top visibility & progress gauge */
  if (scrollTopBtn) {
    scrollTopBtn.classList.toggle("is-visible", currentY > 360);
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    const pct = Math.min(100, Math.max(0, (currentY / maxScroll) * 100));
    scrollTopBtn.style.setProperty("--scroll-pct", `${pct.toFixed(1)}%`);
  }

  ticking = false;
};

/* ── Floating Back-to-Top & Brand Home Smooth Scroll ─────────────────────── */
const scrollTopBtn = document.getElementById("scroll-top-btn");
const scrollToTop = () => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  siteHeader?.classList.remove("is-minimized");
  window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
};

scrollTopBtn?.addEventListener("click", (event) => {
  scrollToTop();
  if (event.detail > 0) scrollTopBtn.blur();
});

const brandLink = document.querySelector(".brand");
brandLink?.addEventListener("click", (event) => {
  event.preventDefault();
  scrollToTop();
  if (event.detail > 0) brandLink.blur();
});

window.addEventListener(
  "scroll",
  () => {
    if (!ticking) {
      window.requestAnimationFrame(updateHeader);
      ticking = true;
    }
  },
  { passive: true }
);

/* ── Spring-Damper Physics Engine (Auto-Sleep RAF) ───────────────────────── */
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const hasFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

if (!prefersReducedMotion) {
  const springs = [];
  let rafId = null;

  const wakePhysics = () => {
    if (rafId === null) {
      rafId = window.requestAnimationFrame(stepPhysics);
    }
  };

  const createSpring = (stiffness, damping, onUpdate) => {
    const spring = {
      value: 0,
      target: 0,
      velocity: 0,
      stiffness,
      damping,
      onUpdate,
      setTarget(next) {
        this.target = next;
        wakePhysics();
      }
    };
    springs.push(spring);
    return spring;
  };

  const stepPhysics = () => {
    let anyActive = false;

    for (let i = 0; i < springs.length; i += 1) {
      const s = springs[i];
      const force = (s.target - s.value) * s.stiffness;
      s.velocity = (s.velocity + force) * s.damping;
      s.value += s.velocity;

      const settled = Math.abs(s.target - s.value) < 0.002 && Math.abs(s.velocity) < 0.002;
      if (settled) {
        s.value = s.target;
        s.velocity = 0;
      } else {
        anyActive = true;
      }
      s.onUpdate(s.value);
    }

    if (anyActive) {
      rafId = window.requestAnimationFrame(stepPhysics);
    } else {
      rafId = null;
    }
  };

  /* 1. Precision Dial Ring & Tactile Logo Core Physics */
  const gyroCore = document.getElementById("gyro-core");
  const outerRing = gyroCore?.querySelector(".reticle-outer");
  const coreLogo = gyroCore?.querySelector(".chassis-logo-core");
  const heroChassis = document.querySelector(".hero-chassis");
  const backdropBack = document.querySelector(".mecha-layer-back");
  const backdropFront = document.querySelector(".mecha-layer-front");

  let dialDetent = 0;
  let coreDx = 0;
  let coreDy = 0;
  let coreScale = 1;

  const renderCoreLogo = () => {
    if (!coreLogo) return;
    coreLogo.style.transform = `translate3d(${coreDx.toFixed(2)}px, ${coreDy.toFixed(2)}px, 0) scale(${coreScale.toFixed(4)})`;
  };

  const dialSpring = createSpring(0.08, 0.78, (deg) => {
    if (outerRing) {
      outerRing.style.transform = `rotate(${deg.toFixed(2)}deg)`;
    }
  });

  const coreXSpring = createSpring(0.14, 0.74, (v) => {
    coreDx = v;
    renderCoreLogo();
  });

  const coreYSpring = createSpring(0.14, 0.74, (v) => {
    coreDy = v;
    renderCoreLogo();
  });

  const coreScaleSpring = createSpring(0.14, 0.72, (v) => {
    coreScale = 1 + v;
    renderCoreLogo();
  });

  const backdropSpring = createSpring(0.08, 0.78, (y) => {
    if (backdropBack) {
      const shiftBack = Math.min(Math.max(-y * 0.03, -40), 40);
      backdropBack.style.transform = `translate3d(0, ${shiftBack.toFixed(2)}px, 0)`;
    }
    if (backdropFront) {
      const shiftFront = Math.min(Math.max(-y * 0.07, -40), 40);
      backdropFront.style.transform = `translate3d(0, ${shiftFront.toFixed(2)}px, 0)`;
    }
  });

  const syncDial = () => {
    dialSpring.setTarget(window.scrollY * 0.14 + dialDetent);
  };

  window.addEventListener(
    "scroll",
    () => {
      backdropSpring.setTarget(window.scrollY);
      syncDial();
    },
    { passive: true }
  );

  heroChassis?.addEventListener("pointermove", (e) => {
    if (!hasFinePointer || !gyroCore) return;
    const rect = gyroCore.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const pull = Math.max(0, 1 - Math.hypot(dx, dy) / 220);
    coreXSpring.setTarget(Math.max(-5, Math.min(5, (dx / 22) * pull)));
    coreYSpring.setTarget(Math.max(-5, Math.min(5, (dy / 22) * pull)));
  });

  heroChassis?.addEventListener("pointerleave", () => {
    coreXSpring.setTarget(0);
    coreYSpring.setTarget(0);
    coreScaleSpring.setTarget(0);
  });

  gyroCore?.addEventListener("pointerenter", () => {
    coreScaleSpring.setTarget(0.06);
  });

  gyroCore?.addEventListener("pointerleave", () => {
    coreScaleSpring.setTarget(0);
  });

  gyroCore?.addEventListener("click", () => {
    dialDetent += 90;
    syncDial();
  });

  /* 2. Tactile Magnetic Spring Controls & 3D Inertial Armor Plate Tilt (Desktop Pointer) */
  if (hasFinePointer) {
    const magneticTargets = document.querySelectorAll(".btn, .theme-toggle, .header-cta");
    magneticTargets.forEach((el) => {
      el.classList.add("physics-magnetic");
      let mx = 0;
      let my = 0;

      const applyTransform = () => {
        el.style.transform =
          Math.abs(mx) < 0.01 && Math.abs(my) < 0.01
            ? ""
            : `translate3d(${mx.toFixed(2)}px, ${my.toFixed(2)}px, 0)`;
      };

      const sx = createSpring(0.18, 0.72, (v) => {
        mx = v;
        applyTransform();
      });
      const sy = createSpring(0.18, 0.72, (v) => {
        my = v;
        applyTransform();
      });

      el.addEventListener("pointermove", (e) => {
        const rect = el.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        sx.setTarget(nx * 9);
        sy.setTarget(ny * 7);
      });

      el.addEventListener("pointerleave", () => {
        sx.setTarget(0);
        sy.setTarget(0);
      });
    });

    const tiltTargets = document.querySelectorAll(
      ".hero-chassis, .project-flagship, .project-plate"
    );
    tiltTargets.forEach((el) => {
      el.classList.add("physics-tilt");
      let rx = 0;
      let ry = 0;

      const applyTilt = () => {
        el.style.transform =
          Math.abs(rx) < 0.01 && Math.abs(ry) < 0.01
            ? ""
            : `perspective(1000px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
      };

      const srx = createSpring(0.12, 0.76, (v) => {
        rx = v;
        applyTilt();
      });
      const sry = createSpring(0.12, 0.76, (v) => {
        ry = v;
        applyTilt();
      });

      el.addEventListener("pointermove", (e) => {
        const rect = el.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        srx.setTarget(-ny * 5);
        sry.setTarget(nx * 5);
      });

      el.addEventListener("pointerleave", () => {
        srx.setTarget(0);
        sry.setTarget(0);
      });
    });

    /* 3. Subtle Spring Portrait Depth inside Dossier Stages */
    document.querySelectorAll(".dossier-plate").forEach((card) => {
      const portrait = card.querySelector(".stage-portrait");
      if (!portrait) return;

      let px = 0;
      let py = 0;
      let ps = 1;

      const applyPortrait = () => {
        portrait.style.transform =
          Math.abs(px) < 0.01 && Math.abs(py) < 0.01 && Math.abs(ps - 1) < 0.001
            ? ""
            : `translate3d(${px.toFixed(2)}px, ${py.toFixed(2)}px, 0) scale(${ps.toFixed(4)})`;
      };

      const spx = createSpring(0.11, 0.78, (v) => {
        px = v;
        applyPortrait();
      });
      const spy = createSpring(0.11, 0.78, (v) => {
        py = v;
        applyPortrait();
      });
      const sps = createSpring(0.12, 0.76, (v) => {
        ps = 1 + v;
        applyPortrait();
      });

      card.addEventListener("pointermove", (e) => {
        const rect = card.getBoundingClientRect();
        const nx = (e.clientX - rect.left) / rect.width - 0.5;
        const ny = (e.clientY - rect.top) / rect.height - 0.5;
        spx.setTarget(nx * -8);
        spy.setTarget(ny * -4);
        sps.setTarget(0.03);
      });

      card.addEventListener("pointerleave", () => {
        spx.setTarget(0);
        spy.setTarget(0);
        sps.setTarget(0);
      });
    });
  }
}

/* ── Certificate Inspection Lightbox ─────────────────────────────────────── */
const awardCatalog = [
  {
    code: "AWD-01 // NASIONAL",
    title: "Piagam Penghargaan Menteri Hukum RI (Peringkat III Nasional)",
    src: "assets/penghargaan/jdih-3-nasional.jpg",
    download: "Piagam-Menteri-Hukum-RI-JDIH-OKI.jpg"
  },
  {
    code: "AWD-02 // BPHN",
    title: "Piagam Penghargaan BPHN Kementerian Hukum RI (Peringkat I Sumsel)",
    src: "assets/penghargaan/bphn.jpg",
    download: "Piagam-BPHN-JDIH-OKI.jpg"
  },
  {
    code: "AWD-03 // KANWIL",
    title: "Sertifikat Penghargaan Kanwil Kemenkum Sumsel (Terbaik Ke-I Sumsel)",
    src: "assets/penghargaan/kemenkum.jpg",
    download: "Sertifikat-Kanwil-Kemenkum-Sumsel-JDIH-OKI.jpg"
  },
  {
    code: "AWD-04 // KAB. OKI",
    title: "Piagam Penghargaan Bupati Ogan Komering Ilir (Predikat Istimewa AA)",
    src: "assets/penghargaan/bupati-oki.jpg",
    download: "Piagam-Bupati-OKI-JDIH.jpg"
  },
  {
    code: "AWD-05 // INOVATOR",
    title: "Piagam Penghargaan Lomba Pemilihan Inovator 2026 (Pemenang 4: Inovasi MATURITY)",
    src: "assets/penghargaan/inovator.png",
    download: "Piagam-Inovator-Maturity-OKI-2026.png"
  }
];

const lightbox = document.getElementById("award-lightbox");
const lightboxCode = document.getElementById("lightbox-code");
const lightboxTitle = document.getElementById("lightbox-title");
const lightboxImg = document.getElementById("lightbox-img");
const lightboxDownload = document.getElementById("lightbox-download");
const lightboxPrev = document.getElementById("lightbox-prev");
const lightboxNext = document.getElementById("lightbox-next");
const lightboxCloseBtn = lightbox?.querySelector(".lightbox-close");

let currentAwardIdx = 0;
let lastTriggerEl = null;

const renderAward = (index) => {
  const safeIdx = (index + awardCatalog.length) % awardCatalog.length;
  currentAwardIdx = safeIdx;
  const item = awardCatalog[safeIdx];
  if (lightboxCode) lightboxCode.textContent = item.code;
  if (lightboxTitle) lightboxTitle.textContent = item.title;
  if (lightboxImg) {
    lightboxImg.src = item.src;
    lightboxImg.alt = item.title;
  }
  if (lightboxDownload) {
    lightboxDownload.href = item.src;
    lightboxDownload.setAttribute("download", item.download);
  }
};

const openLightbox = (index, trigger) => {
  if (!lightbox) return;
  lastTriggerEl = trigger || null;
  renderAward(index);
  lightbox.hidden = false;
  document.body.style.overflow = "hidden";
  lightboxCloseBtn?.focus();
};

const closeLightbox = () => {
  if (!lightbox || lightbox.hidden) return;
  lightbox.hidden = true;
  document.body.style.overflow = "";
  lastTriggerEl?.focus();
};

document.querySelectorAll("[data-lightbox-index]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const idx = Number(btn.getAttribute("data-lightbox-index")) || 0;
    openLightbox(idx, btn);
  });
});

document.querySelectorAll("[data-lightbox-close]").forEach((el) => {
  el.addEventListener("click", closeLightbox);
});

lightboxPrev?.addEventListener("click", () => renderAward(currentAwardIdx - 1));
lightboxNext?.addEventListener("click", () => renderAward(currentAwardIdx + 1));

window.addEventListener("keydown", (event) => {
  if (!lightbox || lightbox.hidden) return;
  if (event.key === "Escape") closeLightbox();
  if (event.key === "ArrowLeft") renderAward(currentAwardIdx - 1);
  if (event.key === "ArrowRight") renderAward(currentAwardIdx + 1);
});
