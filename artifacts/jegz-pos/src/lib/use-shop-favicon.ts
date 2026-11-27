import { useEffect } from 'react';
import { createFaviconDataUrl } from './shop-profile';
import { useShopProfile } from './offline-api';

type IconLinkState = {
  element: HTMLLinkElement;
  href: string;
  type: string;
  sizes: string;
};

let originalIcons: IconLinkState[] | null = null;

function iconLinks(): HTMLLinkElement[] {
  if (typeof document === 'undefined') return [];
  return Array.from(
    document.querySelectorAll<HTMLLinkElement>(
      'link[rel~="icon"], link[rel="apple-touch-icon"]',
    ),
  );
}

function rememberOriginals(links: HTMLLinkElement[]) {
  if (!originalIcons) {
    originalIcons = links.map((element) => ({
      element,
      href: element.getAttribute('href') || '',
      type: element.getAttribute('type') || '',
      sizes: element.getAttribute('sizes') || '',
    }));
  }
}

function restoreOriginals() {
  if (!originalIcons) return;
  for (const state of originalIcons) {
    state.element.setAttribute('href', state.href);
    if (state.type) state.element.setAttribute('type', state.type);
    else state.element.removeAttribute('type');
    if (state.sizes) state.element.setAttribute('sizes', state.sizes);
    else state.element.removeAttribute('sizes');
  }
}

/**
 * Keeps the browser tab icon in sync with the logo uploaded in Settings.
 * Purely presentational — the saved `shopLogo` value is never modified.
 */
export function useShopFavicon() {
  const { logo } = useShopProfile();

  useEffect(() => {
    const links = iconLinks();
    if (links.length === 0) return;
    rememberOriginals(links);

    let cancelled = false;

    const apply = async () => {
      if (!logo) {
        restoreOriginals();
        return;
      }
      try {
        const dataUrl = await createFaviconDataUrl(logo, 180);
        if (cancelled) return;
        for (const link of links) {
          link.setAttribute('href', dataUrl);
          link.setAttribute('type', 'image/png');
          link.setAttribute('sizes', 'any');
        }
      } catch {
        // Keep the bundled favicon if an old/corrupt logo cannot be decoded.
        restoreOriginals();
      }
    };

    void apply();
    return () => {
      cancelled = true;
    };
  }, [logo]);
}
