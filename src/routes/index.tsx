import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { ATENOS_MARKUP } from "@/legacy/markup";
import * as Vireon from "@/lib/vireon-case.mjs";
import * as Counterfactual from "@/lib/counterfactual.mjs";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Atenos — Strategic response simulation" },
      {
        name: "description",
        content:
          "Rehearse a strategic move: see how competitors, customers, regulators and teams may respond before you commit.",
      },
      { property: "og:title", content: "Atenos — Strategic response simulation" },
      {
        property: "og:description",
        content: "See the response before you move. Rehearse strategic decisions round by round.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function loadScript(src: string) {
  return new Promise<void>((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(el);
  });
}

function Index() {
  useEffect(() => {
    const w = window as unknown as { __atenosBooted?: boolean; AtenosVireon?: typeof Vireon; AtenosCounterfactual?: typeof Counterfactual };
    if (w.__atenosBooted) return;
    w.__atenosBooted = true;
    w.AtenosVireon = Vireon;
    w.AtenosCounterfactual = Counterfactual;
    // The original vanilla app drives the markup by element ids.
    loadScript("/legacy/simulation.js")
      .then(() => loadScript("/legacy/app.js"))
      .catch((err) => console.error(err));
  }, []);

  return <div style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: ATENOS_MARKUP }} />;
}
