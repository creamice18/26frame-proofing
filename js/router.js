const routes = new Map();
let currentCleanup = null;

export function registerRoute(path, handler) {
  routes.set(path, handler);
}

export function navigate(path) {
  if (location.hash !== `#${path}`) {
    location.hash = `#${path}`;
  } else {
    renderCurrentRoute();
  }
}

export function parseHash() {
  const raw = (location.hash || "#/").slice(1);
  const [pathname, queryStr = ""] = raw.split("?");
  const params = new URLSearchParams(queryStr);
  return { pathname: pathname || "/", params };
}

export async function renderCurrentRoute() {
  const { pathname, params } = parseHash();
  const app = document.getElementById("app");
  if (!app) return;

  if (typeof currentCleanup === "function") {
    currentCleanup();
    currentCleanup = null;
  }

  let handler = routes.get(pathname);
  if (!handler && pathname.startsWith("/g/")) {
    handler = routes.get("/g");
  }
  if (!handler) {
    handler = routes.get("/");
  }

  document.querySelectorAll(".nav-pill").forEach((el) => {
    el.classList.toggle("active", el.dataset.route === pathname);
  });

  app.innerHTML = "";
  const cleanup = await handler({ app, pathname, params });
  if (typeof cleanup === "function") currentCleanup = cleanup;
  app.firstElementChild?.classList.add("view-enter");
}

export function startRouter() {
  window.addEventListener("hashchange", renderCurrentRoute);
  renderCurrentRoute();
}
