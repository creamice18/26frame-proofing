export function toast(message, ms = 3200) {
  const stack = document.getElementById("toastStack");
  if (!stack) return;
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.style.opacity = "0";
    el.style.transform = "translateY(8px)";
    setTimeout(() => el.remove(), 220);
  }, ms);
}

export function openModal(title, contentNodeOrHtml) {
  const backdrop = document.getElementById("modalBackdrop");
  const titleEl = document.getElementById("modalTitle");
  const bodyEl = document.getElementById("modalBody");
  if (!backdrop || !titleEl || !bodyEl) return;
  titleEl.textContent = title;
  if (typeof contentNodeOrHtml === "string") {
    bodyEl.innerHTML = contentNodeOrHtml;
  } else {
    bodyEl.innerHTML = "";
    bodyEl.appendChild(contentNodeOrHtml);
  }
  backdrop.hidden = false;
  return bodyEl;
}

export function closeModal() {
  const backdrop = document.getElementById("modalBackdrop");
  if (backdrop) backdrop.hidden = true;
}

export function initTheme() {
  const saved = localStorage.getItem("26f_theme");
  const prefersLight = window.matchMedia?.("(prefers-color-scheme: light)").matches;
  const initial = saved || (prefersLight ? "light" : "dark");
  applyTheme(initial, false);

  document.getElementById("themeToggle")?.addEventListener("click", () => {
    const current = document.documentElement.getAttribute("data-theme") || "dark";
    const next = current === "dark" ? "light" : "dark";
    if (document.startViewTransition) {
      document.startViewTransition(() => applyTheme(next, false));
    } else {
      applyTheme(next, true);
    }
    localStorage.setItem("26f_theme", next);
  });

  document.getElementById("modalCloseBtn")?.addEventListener("click", closeModal);
  document.getElementById("modalBackdrop")?.addEventListener("click", (e) => {
    if (e.target.id === "modalBackdrop") closeModal();
  });
}

function applyTheme(theme, animate) {
  const root = document.documentElement;
  if (animate) {
    root.classList.add("theme-transition");
    setTimeout(() => root.classList.remove("theme-transition"), 460);
  }
  root.setAttribute("data-theme", theme);
  const meta = document.getElementById("metaThemeColor");
  if (meta) meta.setAttribute("content", theme === "light" ? "#ececef" : "#08080a");
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function formatRupiah(num) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(Number(num) || 0);
}
