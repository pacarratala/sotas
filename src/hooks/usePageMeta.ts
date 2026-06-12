import { useEffect } from "react";

type PageMeta = {
  title: string;
  description?: string;
  /** Absolute path starting with "/" — becomes self-referencing canonical. */
  canonicalPath?: string;
  lang?: string;
};

function upsertMeta(name: string, content: string) {
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute("name", name);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let el = document.querySelector('link[rel="canonical"]');
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

/**
 * Sets <title>, meta description, and self-referencing canonical for a route.
 * Use absolute paths (e.g. "/auth"); resolved against window.location.origin
 * so canonicals always match the actual deployed domain.
 */
export function usePageMeta({ title, description, canonicalPath, lang }: PageMeta) {
  useEffect(() => {
    const prevTitle = document.title;
    const prevLang = document.documentElement.lang;
    document.title = title;
    if (description) upsertMeta("description", description);
    if (canonicalPath) {
      const href = `${window.location.origin}${canonicalPath}`;
      upsertCanonical(href);
    }
    if (lang) document.documentElement.lang = lang;
    return () => {
      document.title = prevTitle;
      if (lang) document.documentElement.lang = prevLang;
    };
  }, [title, description, canonicalPath, lang]);
}
