// branchTone.ts — a rail branch's colour: a theme palette name, the same for its rail line, its pane's edge, the accent
// lines inside it and its part of the address, so the eye follows a branch by colour. Theme-derived (light and dark).
import type { Theme } from '@mui/material/styles';

export type BranchTone = 'primary' | 'secondary' | 'warning' | 'info' | 'success';

/** A branch's colour from the theme (primary when it declares none). */
export const branchColor = (t: Theme, tone: BranchTone = 'primary') => (t.palette[tone] ?? t.palette.primary).main;
