/* Linkápio — progressive motion enhancements */
(() => {
  "use strict";
  const root = document.getElementById("root") || document.body;
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const progress = document.createElement("div");
  progress.id = "linkapio-scroll-progress";
  progress.setAttribute("aria-hidden", "true");
  document.addEventListener("DOMContentLoaded", () => {
    if (!document.getElementById(progress.id)) document.body.appendChild(progress);
  }, { once: true });
  if (document.body && !document.getElementById(progress.id)) document.body.appendChild(progress);

  let scrollFrame = 0;
  const updateProgress = () => {
    const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    progress.style.transform = \`scaleX(\${Math.min(1, Math.max(0, window.scrollY / max))})\`;
    scrollFrame = 0;
  };
  window.addEventListener("scroll", () => {
    if (!scrollFrame) scrollFrame = requestAnimationFrame(updateProgress);
  }, { passive: true });
  window.addEventListener("resize", updateProgress, { passive: true });
  updateProgress();

  if (reduced || !("IntersectionObserver" in window)) return;

  const seen = new WeakSet();
  const observer = new IntersectionObserver((entries, currentObserver) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.setAttribute("data-linkapio-visible", "true");
      currentObserver.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -36px 0px" });

  const reveal = (el, direction = "up", delay = 0) => {
    if (!(el instanceof HTMLElement) || seen.has(el)) return;
    if (el.closest("[data-linkapio-reveal]")) return;
    seen.add(el);
    el.setAttribute("data-linkapio-reveal", direction);
    el.style.setProperty("--linkapio-motion-delay", \`\${Math.min(delay, 320)}ms\`);
    observer.observe(el);
  };

  const card = (el) => {
    if (!(el instanceof HTMLElement) || el.hasAttribute("data-linkapio-card")) return;
    el.setAttribute("data-linkapio-card", "");
    el.addEventListener("pointermove", (event) => {
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--linkapio-x", \`\${event.clientX - rect.left}px\`);
      el.style.setProperty("--linkapio-y", \`\${event.clientY - rect.top}px\`);
    }, { passive: true });
  };

  const action = (el) => {
    if (el instanceof HTMLElement && !el.hasAttribute("data-linkapio-action")) {
      el.setAttribute("data-linkapio-action", "");
    }
  };

  const enhance = () => {
    const app = document.getElementById("root") || document.body;
    const header = app.querySelector("header");
    if (header) reveal(header, "up", 0);

    const main = app.querySelector("main");
    if (!main) return;

    const sections = Array.from(main.querySelectorAll(":scope > section"));
    sections.forEach((section, index) => {
      if (index === 0) section.setAttribute("data-linkapio-hero", "");
      reveal(section, index === 1 ? "from-right" : "up", index * 75);
    });

    // Demo cards on the hub and product cards in each restaurant menu.
    const cards = main.querySelectorAll("article, [class*='group flex flex-col overflow-hidden']");
    cards.forEach((el, index) => {
      card(el);
      reveal(el, "zoom", (index % 4) * 65);
    });

    // Product images and visual feature blocks.
    main.querySelectorAll("img").forEach((el, index) => {
      if (!el.closest("[data-linkapio-reveal]")) reveal(el, "zoom", (index % 3) * 45);
    });

    // Only identify commercial actions by their labels/URL. Cart and dialog controls are left alone.
    main.querySelectorAll("a, button, [role='button']").forEach((el) => {
      const value = \`\${el.textContent || ""} \${el.getAttribute("aria-label") || ""} \${el.getAttribute("href") || ""}\`.toLowerCase();
      if (/whatsapp|wa\\.me|abrir demonstração|quero meu cardápio|quero meu cardapio|pedir pelo whatsapp/.test(value)) action(el);
    });
  };

  enhance();
  let pending = false;
  const mutations = new MutationObserver((items) => {
    if (!items.some((item) => item.addedNodes.length)) return;
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => { pending = false; enhance(); });
  });
  mutations.observe(root, { childList: true, subtree: true });
  window.setTimeout(() => mutations.disconnect(), 15000);
})();