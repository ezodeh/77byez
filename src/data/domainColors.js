// Every domain maps to one of the logo's own spectral hues — the palette stays
// disciplined (no new colors introduced), while still giving each cluster identity.
export const DOMAIN_COLORS = {
  'visual-identity': '#22d3ee',
  'print-editorial': '#34d399',
  'graphic-campaign': '#fbbf24',
  'art-direction': '#fb923c',
  'video-film': '#e879f9',
  'games': '#8b5cf6',
  'interactive': '#a5f3fc',
};

export function domainColor(domain) {
  return DOMAIN_COLORS[domain] || '#8b8b95';
}
