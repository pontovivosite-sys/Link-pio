/* Linkápio — Premium Five Effects | no dependencies */
(() => {
  "use strict";

  const root = document.getElementById("root") || document.body;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  const progress = document.createElement("div");
  progress.id = "linkapio-scroll-progress";
  progress.setAttribute("aria-hidden", "true");

  const addProgress = () => {
    if (document.body && !document.getElementById(progress.id)) {
      document.body.appendChild(progress);
    }
  };
  addProgress();
  document.addEventListener("DOMContentLoaded", addProgress, { once: true });

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const scrollState = {
    current: window.scrollY,
    target: window.scrollY,
    raf: 0,
    progressRaf: 0,
    storyRaf: 0
  };

  function updateProgress() {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = "scaleX(" + clamp(window.scrollY / max, 0, 1) + ")";
  }

  /* 1) Desktop wheel inertia only. Touch, keyboard and native scrollbars remain native. */
  function canScrollInside(target, delta) {
    if (!(target instanceof Element)) return false;
    const nested = target.closest(
      "textarea, select, [data-scroll-lock], [data-radix-dialog-content], [role='dialog'], [data-overflow-scroll]"
    );
    if (!nested || nested === document.documentElement || nested === document.body) return false;
    const style = getComputedStyle(nested);
    const scrollable = /(auto|scroll)/.test(style.overflowY);
    if (!scrollable || nested.scrollHeight <= nested.clientHeight + 1) return false;
    return delta > 0
      ? nested.scrollTop + nested.clientHeight < nested.scrollHeight - 1
      : nested.scrollTop > 0;
  }

  function animateWheel() {
    const difference = scrollState.target - scrollState.current;
    if (Math.abs(difference) < .65) {
      scrollState.current = scrollState.target;
      scrollState.raf = 0;
    } else {
      scrollState.current += difference * .115;
      scrollState.raf = requestAnimationFrame(animateWheel);
    }
    window.scrollTo(0, scrollState.current);
    updateProgress();
    scheduleStoryUpdate();
    if (!scrollState.raf) return;
  }

  if (!reducedMotion.matches && finePointer.matches) {
    document.addEventListener("wheel", (event) => {
      if (reducedMotion.matches || !finePointer.matches || event.defaultPrevented || event.ctrlKey || event.metaKey) return;
      if (Math.abs(event.deltaY) < Math.abs(event.deltaX) || event.deltaY === 0) return;
      if (event.target instanceof Element &&
          event.target.closest("input, textarea, select, [contenteditable='true']")) return;
      if (document.querySelector("[role='dialog'], [data-radix-dialog-content]")) return;
      if (canScrollInside(event.target, event.deltaY)) return;

      const multiplier = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? window.innerHeight : 1;
      const movement = clamp(event.deltaY * multiplier, -180, 180);
      if (movement === 0) return;
      event.preventDefault();

      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      scrollState.current = window.scrollY;
      scrollState.target = clamp(scrollState.target + movement, 0, max);
      if (!scrollState.raf) scrollState.raf = requestAnimationFrame(animateWheel);
    }, { passive: false });
  }

  /* Anchors keep their destination and use the same smooth target on desktop. */
  document.addEventListener("click", (event) => {
    if (reducedMotion.matches || !finePointer.matches) return;
    const link = event.target instanceof Element ? event.target.closest("a[href^='#']") : null;
    if (!link) return;
    const id = decodeURIComponent((link.getAttribute("href") || "").slice(1));
    const destination = id ? document.getElementById(id) : null;
    if (!destination) return;
    event.preventDefault();
    const top = window.scrollY + destination.getBoundingClientRect().top;
    scrollState.target = clamp(top, 0, Math.max(0, document.documentElement.scrollHeight - window.innerHeight));
    scrollState.current = window.scrollY;
    if (!scrollState.raf) scrollState.raf = requestAnimationFrame(animateWheel);
    history.replaceState(null, "", "#" + encodeURIComponent(id));
  }, true);

  /* Shared reveal observer. No animation attributes are added until JS is ready. */
  const revealObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute("data-linkapio-reveal", "visible");
          observer.unobserve(entry.target);
        });
      }, { threshold: .12, rootMargin: "0px 0px -34px 0px" })
    : null;

  const maskObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries, observer) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          entry.target.setAttribute("data-linkapio-mask-visible", "true");
          entry.target.dataset.linkapioMaskWasVisible = "true";
          observer.unobserve(entry.target);
        });
      }, { threshold: .28 })
    : null;

  const heroObserver = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((entry) => {
          entry.target.setAttribute("data-linkapio-playing", entry.isIntersecting ? "true" : "false");
        });
      }, { threshold: .08 })
    : null;

  const seenReveal = new WeakSet();
  function reveal(element, direction, delay) {
    if (!(element instanceof HTMLElement) || seenReveal.has(element) || !revealObserver) return;
    if (element.closest(".linkapio-story-pin")) return;
    seenReveal.add(element);
    element.setAttribute("data-linkapio-reveal", direction || "up");
    element.style.setProperty("--linkapio-delay", Math.min(delay || 0, 260) + "ms");
    revealObserver.observe(element);
  }

  /* 2) Measure words into visual lines, then reveal each line behind a mask. */
  function makeMask(element, force) {
    if (!(element instanceof HTMLElement) || !maskObserver) return;
    const source = element.dataset.linkapioMaskSource || element.textContent.replace(/\s+/g, " ").trim();
    if (!source) return;
    const oldWidth = Number(element.dataset.linkapioMaskWidth || 0);
    if (!force && element.dataset.linkapioMaskSource && oldWidth === Math.round(element.getBoundingClientRect().width)) return;

    element.dataset.linkapioMaskSource = source;
    element.dataset.linkapioMaskWidth = String(Math.round(element.getBoundingClientRect().width));
    element.setAttribute("aria-label", source);
    element.classList.add("linkapio-mask-heading");

    const measureFragment = document.createDocumentFragment();
    const wordNodes = [];
    source.split(/\s+/).forEach((word, index) => {
      const span = document.createElement("span");
      span.textContent = word;
      span.style.cssText = "display:inline-block;white-space:nowrap;";
      measureFragment.appendChild(span);
      wordNodes.push(span);
      if (index < source.split(/\s+/).length - 1) measureFragment.appendChild(document.createTextNode(" "));
    });
    element.replaceChildren(measureFragment);

    const lines = [];
    wordNodes.forEach((wordNode) => {
      const y = Math.round(wordNode.getBoundingClientRect().top);
      let line = lines.find((candidate) => candidate.y === y);
      if (!line) {
        line = { y, words: [] };
        lines.push(line);
      }
      line.words.push(wordNode.textContent);
    });

    const finalFragment = document.createDocumentFragment();
    lines.forEach((line, index) => {
      const outer = document.createElement("span");
      outer.className = "linkapio-mask-line";
      outer.setAttribute("aria-hidden", "true");
      const inner = document.createElement("span");
      inner.className = "linkapio-mask-line-inner";
      inner.style.setProperty("--linkapio-line-delay", (index * 105) + "ms");
      inner.textContent = line.words.join(" ");
      outer.appendChild(inner);
      finalFragment.appendChild(outer);
    });
    element.replaceChildren(finalFragment);
    if (element.dataset.linkapioMaskWasVisible === "true") {
      element.setAttribute("data-linkapio-mask-visible", "true");
    } else {
      maskObserver.observe(element);
    }
  }

  /* 3) Assign the existing restaurant hero image as a living photo.
     The landing hub has no single hero photograph, so its lead demo photo is used. */
  const heroFrames = new WeakSet();
  function activateHeroFrame(image, title) {
    if (!(image instanceof HTMLImageElement)) return;
    const frame = image.parentElement;
    if (!frame) return;
    frame.classList.add("linkapio-hero-frame");
    image.classList.add("linkapio-hero-image");
    if (!heroFrames.has(frame)) {
      heroFrames.add(frame);
      if (heroObserver) heroObserver.observe(frame);
      else frame.setAttribute("data-linkapio-playing", reducedMotion.matches ? "false" : "true");
    }
    if (title instanceof HTMLElement) title.setAttribute("data-linkapio-hero-title", "");
  }

  /* 4) Pin the existing three-demo card section; no new copy or content is added. */
  let storyWrapper = null;
  let storySection = null;
  let storyCards = [];
  function setupStory(main) {
    if (!(main instanceof HTMLElement)) return;
    if (storyWrapper && !storyWrapper.isConnected) {
      storyWrapper = null;
      storySection = null;
      storyCards = [];
    }
    if (!storyWrapper) {
      const candidate = Array.from(main.querySelectorAll(":scope > section")).find((section) => {
        const hasDemoButtons = Array.from(section.querySelectorAll("button")).some((button) =>
          /abrir demonstração/i.test(button.textContent || "")
        );
        return hasDemoButtons && section.querySelectorAll("article").length >= 2;
      });
      if (!candidate) return;
      storySection = candidate;
      storyWrapper = document.createElement("div");
      storyWrapper.className = "linkapio-story-spacer";
      storyWrapper.setAttribute("data-linkapio-story-spacer", "");
      candidate.parentNode.insertBefore(storyWrapper, candidate);
      storyWrapper.appendChild(candidate);
      candidate.classList.add("linkapio-story-pin");
      storyCards = Array.from(candidate.querySelectorAll("article"));
      storyCards.forEach((article) => article.setAttribute("data-linkapio-story-card", "upcoming"));
    }
    if (storySection && storyWrapper && storyWrapper.parentElement !== main) {
      const mainHub = Array.from(main.querySelectorAll(":scope > section")).some((section) =>
        /abrir demonstração/i.test(section.textContent || "")
      );
      if (mainHub) main.appendChild(storyWrapper);
    }
    updateStory();
  }

  function updateStory() {
    if (!storyWrapper || !storyCards.length || window.innerWidth <= 760) {
      storyCards.forEach((card) => card.setAttribute("data-linkapio-story-card", "upcoming"));
      return;
    }
    const rect = storyWrapper.getBoundingClientRect();
    const travel = Math.max(1, storyWrapper.offsetHeight - window.innerHeight);
    const progressValue = clamp(-rect.top / travel, 0, 1);
    const activeIndex = Math.min(storyCards.length - 1, Math.floor(progressValue * storyCards.length));
    storyCards.forEach((card, index) => {
      card.setAttribute(
        "data-linkapio-story-card",
        index === activeIndex ? "active" : index < activeIndex ? "past" : "upcoming"
      );
    });
  }

  function scheduleStoryUpdate() {
    if (scrollState.storyRaf) return;
    scrollState.storyRaf = requestAnimationFrame(() => {
      scrollState.storyRaf = 0;
      updateStory();
    });
  }

  /* 5) Shared-image View Transitions across the SPA's existing demo navigation. */
  let replayingClick = false;
  let pendingImage = null;
  const hashName = (value) => {
    let hash = 2166136261;
    for (let index = 0; index < value.length; index++) {
      hash ^= value.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return "linkapio-photo-" + (hash >>> 0).toString(36);
  };

  function applyPendingTransitionImage() {
    if (!pendingImage) return;
    const images = Array.from(root.querySelectorAll("img"));
    let target = null;
    if (pendingImage.src) {
      target = images.find((image) => image.currentSrc === pendingImage.src || image.src === pendingImage.src);
    }
    if (!target && pendingImage.hero) {
      target = root.querySelector("#topo img");
    }
    if (!target) return;
    target.style.viewTransitionName = pendingImage.name;
    pendingImage.target = target;
  }

  document.addEventListener("click", (event) => {
    if (replayingClick || reducedMotion.matches || !document.startViewTransition) return;
    const clicked = event.target instanceof Element ? event.target.closest("button, a, [role='button']") : null;
    if (!clicked) return;
    const label = (clicked.textContent || "").replace(/\s+/g, " ").trim().toLowerCase();
    const isOpenDemo = label.includes("abrir demonstração");
    const isSwitchDemo = clicked.closest("#topo") && !isOpenDemo &&
      /^(hamburgueria|pizzaria|açaí|acai)/i.test(label);
    if (!isOpenDemo && !isSwitchDemo) return;

    const sourceImage = isOpenDemo
      ? clicked.closest("article")?.querySelector("img")
      : root.querySelector("#topo img");
    if (!(sourceImage instanceof HTMLImageElement)) return;

    const source = sourceImage.currentSrc || sourceImage.src;
    const name = isOpenDemo ? hashName(source) : "linkapio-switch-" + hashName(label).replace("linkapio-photo-", "");
    sourceImage.style.viewTransitionName = name;
    pendingImage = isOpenDemo ? { name, src: source, hero: false } : { name, src: "", hero: true };

    event.preventDefault();
    event.stopImmediatePropagation();
    try {
      const transition = document.startViewTransition(async () => {
        replayingClick = true;
        clicked.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
        replayingClick = false;
        await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        applyPendingTransitionImage();
      });
      transition.finished.finally(() => {
        root.querySelectorAll("img").forEach((image) => {
          if (image.style.viewTransitionName === name) image.style.viewTransitionName = "";
        });
        pendingImage = null;
      });
    } catch (_) {
      replayingClick = true;
      clicked.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, view: window }));
      replayingClick = false;
      pendingImage = null;
    }
  }, true);

  let enhanceQueued = false;
  function enhance() {
    const app = document.getElementById("root") || document.body;
    const main = app.querySelector("main");

    const heading = main?.querySelector(":scope > section h1") ||
      app.querySelector("#topo section h2");
    if (heading) makeMask(heading, false);

    app.querySelectorAll("header").forEach((header) => reveal(header, "up", 0));
    if (main) {
      Array.from(main.querySelectorAll(":scope > section")).forEach((section, index) => {
        if (!section.classList.contains("linkapio-story-pin")) {
          reveal(section, index === 1 ? "right" : "up", index * 70);
        }
      });

      setupStory(main);

      main.querySelectorAll("article").forEach((article, index) => {
        if (article.closest(".linkapio-story-pin")) {
          article.setAttribute("data-linkapio-card", "");
          const image = article.querySelector("img");
          if (image) {
            image.loading = "lazy";
            image.decoding = "async";
          }
        } else {
          reveal(article, "up", (index % 3) * 55);
          article.setAttribute("data-linkapio-card", "");
          const image = article.querySelector("img");
          if (image) {
            image.loading = "lazy";
            image.decoding = "async";
          }
        }
      });

      main.querySelectorAll("a, button, [role='button']").forEach((element) => {
        const label = (element.textContent || "").toLowerCase();
        if (/whatsapp|wa\.me|abrir demonstração|quero meu cardápio|quero meu cardapio/.test(label)) {
          element.setAttribute("data-linkapio-action", "");
        }
      });
    }

    const detailHero = app.querySelector("#topo section img");
    if (detailHero) {
      const heroTitle = app.querySelector("#topo section h2");
      activateHeroFrame(detailHero, heroTitle);
      detailHero.loading = "eager";
      detailHero.fetchPriority = "high";
    } else {
      const leadPhoto = main?.querySelector("article img");
      if (leadPhoto) activateHeroFrame(leadPhoto, null);
    }

    applyPendingTransitionImage();
    updateProgress();
    updateStory();
  }

  function queueEnhance() {
    if (enhanceQueued) return;
    enhanceQueued = true;
    requestAnimationFrame(() => {
      enhanceQueued = false;
      enhance();
    });
  }

  enhance();
  const mutationObserver = new MutationObserver((mutations) => {
    if (mutations.some((mutation) => mutation.addedNodes.length)) queueEnhance();
  });
  mutationObserver.observe(root, { childList: true, subtree: true });
  let lastMaskWidth = window.innerWidth;
  window.addEventListener("resize", () => {
    updateProgress();
    scheduleStoryUpdate();
    if (Math.abs(window.innerWidth - lastMaskWidth) > 12) {
      lastMaskWidth = window.innerWidth;
      const heading = (document.getElementById("root") || document.body).querySelector(
        "main > section h1, #topo section h2"
      );
      if (heading) makeMask(heading, true);
    }
  }, { passive: true });

  window.addEventListener("scroll", () => {
    if (!scrollState.raf) {
      scrollState.current = window.scrollY;
      scrollState.target = window.scrollY;
    }
    if (!scrollState.progressRaf) {
      scrollState.progressRaf = requestAnimationFrame(() => {
        scrollState.progressRaf = 0;
        updateProgress();
        scheduleStoryUpdate();
        const frame = root.querySelector("#topo .linkapio-hero-frame");
        if (frame && !reducedMotion.matches) {
          const rect = frame.getBoundingClientRect();
          const distance = clamp((rect.top - window.innerHeight * .5) * -.035, -15, 15);
          frame.style.setProperty("--linkapio-parallax-y", distance + "px");
          const title = root.querySelector("#topo [data-linkapio-hero-title]");
          if (title) title.style.setProperty("--linkapio-title-parallax", clamp(distance * -.35, -6, 6) + "px");
        }
      });
    }
  }, { passive: true });

  reducedMotion.addEventListener?.("change", () => {
    if (reducedMotion.matches) {
      scrollState.target = window.scrollY;
      scrollState.current = window.scrollY;
      if (scrollState.raf) cancelAnimationFrame(scrollState.raf);
      scrollState.raf = 0;
      root.querySelectorAll("[data-linkapio-reveal]").forEach((element) => {
        element.setAttribute("data-linkapio-reveal", "visible");
      });
      root.querySelectorAll("[data-linkapio-mask-visible]").forEach((element) => {
        element.setAttribute("data-linkapio-mask-visible", "true");
      });
    }
  });

  window.addEventListener("load", () => {
    root.querySelectorAll("img").forEach((image) => {
      if (image.getBoundingClientRect().top > window.innerHeight * 1.25 && !image.closest("#topo")) {
        image.loading = "lazy";
      }
    });
  }, { once: true });
})();