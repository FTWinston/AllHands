import type { Resolution } from 'common-data/types/ResolutionState';

export const formatResolution = ({ width, height }: Resolution) => `${width} × ${height}`;
