// Small inline stroke icons (currentColor, 24x24 viewBox) — kept as a short fixed set
// rather than data-driven, since these are decorative pairings for list items whose text
// is free-form admin-editable copy, not a fixed taxonomy an icon could be matched against.

export const ROLE_ICONS = [
  // Project manager / art direction — a compass, standing in for directing/steering.
  '<circle cx="12" cy="12" r="9"/><path d="M14.5 9.5 13 13l-3.5 1.5L11 11z"/>',
  // Graphic / visual-identity designer — a pen nib.
  '<path d="M12 3v5"/><path d="M12 8 8 20l4-3 4 3z"/>',
  // Creative developer — code brackets.
  '<path d="m9 8-4 4 4 4"/><path d="m15 8 4 4-4 4"/>',
  // Filmmaker / video maker — a clapperboard.
  '<path d="M3 9.5 20 6l.8 3.9L4 13z"/><rect x="3" y="10" width="18" height="10" rx="1.5"/>',
  // Game designer — a controller.
  '<rect x="2.5" y="8" width="19" height="10" rx="5"/><path d="M7 11v4M5 13h4"/><circle cx="16" cy="11.5" r=".9" fill="currentColor" stroke="none"/><circle cx="18" cy="14" r=".9" fill="currentColor" stroke="none"/>',
];

export function roleIconSvg(index) {
  const inner = ROLE_ICONS[index % ROLE_ICONS.length];
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}

// One glyph each for the platforms visitors actually use — falls back to a generic
// link/globe glyph for anything typed into the admin's free-text platform field that
// isn't one of these (Discord, a personal site, etc.), so that field stays usable for
// any platform, not just the ones with a bespoke icon here.
const SOCIAL_ICONS = {
  instagram: '<rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none"/>',
  youtube: '<path d="M22 12s0-3.4-.4-5a2.5 2.5 0 0 0-1.8-1.8C18.1 4.8 12 4.8 12 4.8s-6.1 0-7.8.4A2.5 2.5 0 0 0 2.4 7C2 8.6 2 12 2 12s0 3.4.4 5a2.5 2.5 0 0 0 1.8 1.8c1.7.4 7.8.4 7.8.4s6.1 0 7.8-.4A2.5 2.5 0 0 0 21.6 17c.4-1.6.4-5 .4-5Z"/><path d="M10 9v6l5-3z" fill="currentColor" stroke="none"/>',
  tiktok: '<path d="M14 4v10.5a3 3 0 1 1-2.4-2.94"/><path d="M14 4a5 5 0 0 0 5 5"/>',
  facebook: '<path d="M14 21v-7h2.5l.5-3H14V9c0-.9.3-1.5 1.7-1.5H17V4.8c-.3 0-1.2-.1-2.3-.1-2.3 0-3.9 1.4-3.9 4v2.2H8.5v3H11v7z"/>',
  twitter: '<path d="M20 5.8c-.6.3-1.3.5-2 .6.7-.4 1.3-1.2 1.5-2-.7.4-1.5.7-2.3.9A3.6 3.6 0 0 0 11 8.5c0 .3 0 .6.1.8-3-.1-5.6-1.6-7.4-3.7-.3.5-.5 1.2-.5 1.8 0 1.2.6 2.3 1.6 3-.5 0-1-.2-1.5-.4v.1c0 1.7 1.2 3.2 2.9 3.5-.3.1-.6.1-1 .1-.2 0-.5 0-.7-.1.5 1.5 1.9 2.5 3.5 2.6A7.3 7.3 0 0 1 3 18.1a10.2 10.2 0 0 0 5.6 1.6c6.7 0 10.4-5.6 10.4-10.4v-.5c.7-.5 1.3-1.2 1.8-1.9z"/>',
  x: '<path d="m4 4 16 16M20 4 4 20"/>',
  linkedin: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7.5 10v7M7.5 7v.01M12 17v-4.5c0-1.4.9-2.5 2.3-2.5s2.2 1 2.2 2.5V17" />',
  behance: '<path d="M3 8h6.5a2.5 2.5 0 0 1 0 5H3z"/><path d="M3 13h7a2.5 2.5 0 0 1 0 5H3z"/><path d="M15 13.5c0-2 1.4-3.5 3.5-3.5s3.5 1.6 3.4 4h-6.8c0 2 1.4 3 3.2 3 1.1 0 1.9-.4 2.5-1.1"/><path d="M15.5 8h5"/>',
  vimeo: '<path d="M22 7.4c-.1 2-1.5 4.7-4.2 8.2-2.8 3.6-5.1 5.4-7 5.4-1.2 0-2.2-1.1-3-3.3L6 11c-.6-2.2-1.2-3.3-1.9-3.3-.1 0-.6.3-1.5.9L2 7.4c1-.9 2-1.8 3-2.7C6.4 3.4 7.7 2.8 8.5 2.7c1.9-.2 3 1.1 3.4 3.8.4 3 .7 4.8 1 5.5.3.9.7 1.3 1.2 1.3.4 0 1-.6 1.7-1.7.7-1.2 1.1-2.1 1.2-2.7.1-1.1-.3-1.6-1.2-1.6-.4 0-.9.1-1.3.3.9-2.9 2.6-4.3 5.1-4.2 1.9 0 2.7 1.2 2.4 3.7z"/>',
};

export function socialIconSvg(platform) {
  const key = (platform || '').trim().toLowerCase().replace(/[^a-z]/g, '');
  const inner = SOCIAL_ICONS[key];
  if (!inner) {
    // Generic link glyph — keeps the free-text platform field usable for anything.
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 15 15 9"/><path d="M11 7l1-1a3.5 3.5 0 0 1 5 5l-1 1"/><path d="M13 17l-1 1a3.5 3.5 0 0 1-5-5l1-1"/></svg>';
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
