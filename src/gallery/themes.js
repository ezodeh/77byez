import { buildNebulaWisp } from './stars.js';

const MOON_BASE_SCALE = 26;

// Decor-only overlays — never touch layout/content (per the brief). All disabled
// publicly by default; the owner picks one in Appearance. "default" (or anything
// unrecognized) means neutral deep space: nothing added.
const THEMES = {
  christmas: {
    wisps: [
      { color: '210,45,60', scale: 90, pos: [-60, 70, 120] },
      { color: '40,160,90', scale: 80, pos: [70, 50, -110] },
    ],
  },
  easter: {
    wisps: [
      { color: '255,190,210', scale: 100, pos: [-80, 55, 110] },
      { color: '200,220,255', scale: 90, pos: [90, 65, -100] },
      { color: '210,255,210', scale: 85, pos: [0, 90, 160] },
    ],
  },
  ramadan: {
    moonScale: 1.7, // "crescent prominence"
    lanterns: [
      [-30, 20, 40], [35, 18, 55], [-45, 22, -30], [50, 20, -45], [0, 24, 65],
    ],
  },
};

function buildLantern() {
  return buildNebulaWisp('255,190,110', 3.4);
}

function clearThemeDecor(sky) {
  const stale = sky.group.children.filter((c) => c.userData.isThemeDecor);
  stale.forEach((c) => {
    sky.group.remove(c);
    c.material?.map?.dispose();
    c.material?.dispose();
  });
  if (sky.moon.userData.themeScaled) {
    sky.moon.scale.set(MOON_BASE_SCALE, MOON_BASE_SCALE, 1);
    sky.moon.userData.themeScaled = false;
  }
}

export function applyTheme(themeName, sky) {
  clearThemeDecor(sky);
  const cfg = THEMES[themeName];
  if (!cfg) return;

  if (cfg.moonScale) {
    sky.moon.scale.set(MOON_BASE_SCALE * cfg.moonScale, MOON_BASE_SCALE * cfg.moonScale, 1);
    sky.moon.userData.themeScaled = true;
  }

  (cfg.wisps || []).forEach((w) => {
    const sprite = buildNebulaWisp(w.color, w.scale);
    sprite.position.set(...w.pos);
    sprite.userData.isThemeDecor = true;
    sky.group.add(sprite);
  });

  (cfg.lanterns || []).forEach((pos) => {
    const lantern = buildLantern();
    lantern.position.set(...pos);
    lantern.userData.isThemeDecor = true;
    sky.group.add(lantern);
  });
}

export const AVAILABLE_THEMES = ['default', 'christmas', 'easter', 'ramadan'];
