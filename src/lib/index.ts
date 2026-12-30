// Barrel exports for lib utilities
export { mapCountryCode, hasCountryData, findCountry } from './data';
export type { DataCategory, CountryEntry } from './data';
export { 
  createProjection, 
  createPathGenerator, 
  MAP_DIMENSIONS,
  DEFAULT_PROJECTION_CONFIG 
} from './mapProjection';
export type { ProjectionConfig } from './mapProjection';
export { getColorForCountry, getTemperatureColor, getRainfallColor, getBestTimeColor, getCategoryColor } from './mapColors';