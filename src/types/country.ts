export interface RegionalData {
    name: string;
    description: string;
    coordinates?: [number, number]; // Optional center point for region
    monthlyData: {
      [month: string]: MonthData;
    };
}
  
export interface CountryData {
    name: string;
    code: string; // ISO Alpha-2 code
    coordinates: [number, number]; // [lat, lng]
    // Alternative country identifiers for mapping
    alternativeCodes?: {
        alpha3?: string; // ISO Alpha-3 code
        numeric?: string; // ISO numeric code  
        commonNames?: string[]; // Common alternative names
    };
    monthlyData: {
        [month: string]: MonthData;
    };
    // Regional subdivisions for large countries with climate variations
    regions?: RegionalData[];
}

export interface MonthData {
    avgDayTemp: number; // Celsius
    avgNightTemp: number; // Celsius
    rainfall: number; // mm
    description?: string;
    bestTime: 'best' | 'okay' | 'avoid'; // Best time to visit rating
    // 1991-2020 normals from scripts/build_climate.ts
    wetDays?: number; // days with >= 1 mm rain
    humidity?: number; // %
    dewPoint?: number; // Celsius
    sunshine?: number; // hours per day
    seaTemp?: number; // Celsius, absent inland
    stormRisk?: number; // share of years with a tropical storm within 300 km, 0..1
    score?: number; // 0-100 comfort score behind bestTime
}