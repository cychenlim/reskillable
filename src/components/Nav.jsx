import { toQuery } from "../lib/route.js";

const ITEMS = [
  { step: "home", label: "Home", icon: "★" },
  { step: "form", label: "About You", icon: "●" },
  { step: "results", label: "My Plan", icon: "◆" },
];

export default function Nav({ route, go, ready }) {
  const follow = (event, step) => {
    // Let Ctrl/Cmd+click and middle-click open a new tab as usual.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    event.preventDefault();
    go({ step });
  };

  return (
    <header className="site-header no-print sticky top-0 z-10 border-b border-neutral-300 bg-white pt-[env(safe-area-inset-top)]">
      <nav aria-label="Main" className="mx-auto flex max-w-5xl flex-wrap items-center gap-1 px-2 py-2 sm:px-3">
        <span translate="no" className="title mr-1 text-xl sm:mr-3 sm:text-2xl">
          Reskillable
        </span>
        {ITEMS.filter((item) => item.step !== "results" || ready).map((item) => (
          <a
            key={item.step}
            href={toQuery({ ...route, step: item.step })}
            onClick={(e) => follow(e, item.step)}
            aria-current={route.step === item.step ? "page" : undefined}
            className="label px-2 py-2 transition-colors duration-200 hover:bg-butter aria-[current=page]:bg-sun sm:px-3"
          >
            <span aria-hidden="true" className="hidden sm:inline">{item.icon} </span>
            {item.label}
          </a>
        ))}      </nav>
    </header>
  );
}
