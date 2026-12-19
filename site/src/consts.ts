// Site-wide constants — single source of truth for identity & SEO.

// The host and the base path are set once, as `site` and `base` in
// astro.config.mjs. A bare "/docs/" points outside this site, at the root of
// michalaferber.github.io, so internal URLs go through one of these.
const BASE = import.meta.env.BASE_URL.replace(/\/$/, '');
/** Link or asset on this site: '/docs/' → '/tomatick2/docs/'. */
export const withBase = (path: string) => `${BASE}${path}`;
/** Absolute URL on this site, for canonicals, social cards, and sitemaps. */
export const absoluteUrl = (path: string) =>
  new URL(withBase(path), import.meta.env.SITE).href;

export const SITE = {
  name: 'Tomatick',
  url: absoluteUrl('/'),
  tagline: 'A menu bar timer, stopwatch, alarm & pomodoro — now a single Go binary.',
  description:
    'A menu bar timer, stopwatch, alarm, and pomodoro in one icon, with a timestamped ' +
    'history of every run. A single Go binary. Open source, MIT, no tracking.',
  // This site and its releases both live here now (tomatick2, the Go rewrite).
  // legacyRepo below is the original macOS-only Python app and its own site history.
  repo: 'https://github.com/MichalAFerber/tomatick2',
  releases: 'https://github.com/MichalAFerber/tomatick2/releases',
  legacyRepo: 'https://github.com/MichalAFerber/tomatick',
  author: 'Michal Ferber',
  authorUrl: 'https://michalferber.dev/',
  brandUrl: 'https://techguywithabeard.com/',
  twitterCreator: '@michalaferber',
  // The site's name inside Plausible, not its address: the history is filed under it.
  plausibleDomain: 'tomatick.us',
  plausibleSrc:
    'https://plausible.thompsonblack.us/js/script.outbound-links.file-downloads.tagged-events.js',
  ogImage: '/og.png',
} as const;

// Contact routing. SUPPORT_EMAIL is what the page shows when the form is not
// yet active; MAILER_PRODUCT is the herald registry slug the mailer keys its
// per-product config on (from address, recipient, Origin allowlist, Turnstile
// secret). Both must match the registry row for slug `tomatick_us`.
export const SUPPORT_EMAIL = 'support@tomatick.us';
export const MAILER_PRODUCT = 'tomatick_us';

// Product footer nav (§1 product-site footer variant).
export const NAV = {
  product: [
    { label: 'Quick Start', href: withBase('/docs/') },
    { label: 'Download', href: SITE.releases, external: true },
    { label: 'Source', href: SITE.repo, external: true },
  ],
  about: [
    { label: 'Contact', href: withBase('/contact/') },
    { label: 'Privacy', href: withBase('/privacy/') },
    { label: 'Terms', href: withBase('/terms/') },
  ],
} as const;
