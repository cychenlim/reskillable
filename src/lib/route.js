// Keeps the screen and the choices in the URL. CV text never goes in here.
import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";

const DEFAULTS = { step: "home", job: "", target: "", pivot: "", state: "W.P. Kuala Lumpur", study: "3-5", demo: "" };

function read() {
  const params = new URLSearchParams(window.location.search);
  return Object.fromEntries(Object.entries(DEFAULTS).map(([key, value]) => [key, params.get(key) ?? value]));
}

export function toQuery(route) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(route)) {
    if (value && value !== DEFAULTS[key]) params.set(key, value);
  }
  const query = params.toString();
  return query ? `?${query}` : window.location.pathname;
}

export function useRoute() {
  const [route, setRoute] = useState(read);

  useEffect(() => {
    const onPop = () => setRoute(read());
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const go = useCallback((patch) => {
    const current = read();
    const next = { ...current, ...patch };
    const newStep = next.step !== current.step;
    window.history[newStep ? "pushState" : "replaceState"](null, "", toQuery(next));
    if (!newStep) return setRoute(next);
    const show = () => {
      flushSync(() => setRoute(next));
      window.scrollTo({ top: 0, behavior: "instant" });
    };
    // Cross-fades between screens where the browser can, unless the person prefers less motion.
    if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return show();
    // A skipped transition (a hidden tab, or a second click) still shows the new screen.
    document.startViewTransition(show).ready.catch(() => {});
  }, []);

  return [route, go];
}
