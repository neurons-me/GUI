// src/themes/index.ts
// Global tokens shared by all themes (radius, spacing, zIndex, etc.)
export type { Theme as MuiTheme } from '@mui/material/styles';
// Theme persistence utilities
export { getInitialThemeId, usePersistentThemeId } from './utils/persistence';
// Theme context and Theme component
export { ThemeContext, useThemeContext } from '@/gui-internals/Contexts/ThemeContext';
export { default as Theme } from './Theme';
// A surface over media (hero scrim, glass card, brand mark, ink) that follows the active Theme
export { glassSurface, ensureContrast, GLASS_BACKDROP, GLASS_RADIUS, GLASS_INK_MIN_CONTRAST, GLASS_MUTED_MIN_CONTRAST, GLASS_ACCENT_MIN_CONTRAST } from './glassSurface';
export type { GlassSurface, GlassStyle } from './glassSurface';
export { useGlassSurface } from './useGlassSurface';
export { default as DomIcon } from '@/gui/Atoms/Icon/DomIcon';
// Theme catalog UI (components)
export { default as ThemesCatalog } from './Catalog/Catalog';
// Back-compat / simple docs API (some pages expect `window.GUI.Catalog`)
export { default as Catalog } from './Catalog/Catalog';
export {
  GuiThemes,
  FlatGuiThemes,
  getGuiThemes,
  getFlatGuiThemes,
  getGuiTheme,
  getFlatGuiTheme
} from './utils/catalog';
