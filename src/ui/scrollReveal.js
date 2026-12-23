// Fades/slides sections and cards in the first time they cross into view. The `.reveal`
// class (which sets the hidden starting state) is added here, not in the markup/CSS by
// default — if JS doesn't run for any reason, content simply shows normally instead of
// staying invisible forever.
export function initScrollReveal(root = document) {
  const targets = root.querySelectorAll('.section, .reveal-item');
  if (!targets.length || !('IntersectionObserver' in window)) return;

  const io = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add('is-visible');
      io.unobserve(entry.target);
    });
  }, { threshold: 0.12, rootMargin: '0px 0px -18% 0px' });

  targets.forEach((el) => {
    el.classList.add('reveal');
    io.observe(el);
  });
}
