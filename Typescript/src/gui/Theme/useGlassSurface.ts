import React from 'react';
import { useTheme } from '@mui/material/styles';
import { glassSurface, type GlassSurface } from './glassSurface';

/** glassSurface() for the active Theme, recomputed only when the theme changes. */
export function useGlassSurface(): GlassSurface {
  const theme = useTheme();
  return React.useMemo(() => glassSurface(theme), [theme]);
}

export default useGlassSurface;
