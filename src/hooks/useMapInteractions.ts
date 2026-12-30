import { useState, useRef } from 'react';
import { getCountriesData, findCountry } from '@/lib/data';
import { TooltipData } from '@/components/map/MapTooltip';
import { VisaCategory } from '@/lib/visa';

interface UseMapInteractionsOptions {
  selectedMonth: string;
  visaData?: {
    byPassport: Record<string, Record<string, VisaCategory>>;
    selectedPassportIso3?: string;
    passportCountryName?: string;
    daysByPassport: Record<string, Record<string, number>>;
  };
}

export const useMapInteractions = (options: UseMapInteractionsOptions | string) => {
  // Support both old signature (just month string) and new signature (options object)
  const selectedMonth = typeof options === 'string' ? options : options.selectedMonth;
  const visaData = typeof options === 'string' ? undefined : options.visaData;
  
  const [tooltip, setTooltip] = useState<(TooltipData & { iso3: string }) | null>(null);
  const lastCountryId = useRef<string | null>(null);
  const touchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const handleCountryHover = (
    event: React.MouseEvent | React.TouchEvent, 
    countryId: string
  ) => {
    // countryId is a world-atlas numeric id (map) or an iso2 code (markers)
    const entry = findCountry(countryId);
    const country = getCountriesData().find(c => c.code === entry?.iso2);
    const data = country?.monthlyData[selectedMonth];

    // Visa mode needs only the country; the climate views need this month's data.
    if (!entry || (!visaData?.selectedPassportIso3 && !data)) return;

    // Only update if we're hovering over a different country
    // This prevents unnecessary re-renders and position jumping
    if (lastCountryId.current === countryId) return;

    lastCountryId.current = countryId;

    // Get the map container position to calculate relative coordinates
    const mapContainer = event.currentTarget.closest('.relative');
    const containerRect = mapContainer?.getBoundingClientRect();
    
    // Handle both mouse and touch events
    let clientX: number, clientY: number;
    if ('touches' in event) {
      // Touch event
      const touch = event.touches[0];
      clientX = touch.clientX;
      clientY = touch.clientY;
    } else {
      // Mouse event
      clientX = event.clientX;
      clientY = event.clientY;
    }
    
    const relativeX = containerRect ? clientX - containerRect.left : clientX;
    const relativeY = containerRect ? clientY - containerRect.top : clientY;

    setTooltip({
      iso3: entry.iso3,
      country: entry.name,
      avgDayTemp: data?.avgDayTemp,
      avgNightTemp: data?.avgNightTemp,
      rainfall: data?.rainfall,
      description: data?.description || '',
      bestTime: data?.bestTime,
      x: relativeX,
      y: relativeY,
      // NEW: Pass regional data if available
      regions: country?.regions,
      selectedMonth: selectedMonth,
    });
  };

  // Visa fields are derived on every render, so an open tooltip updates when the passport file arrives.
  const passport = visaData?.selectedPassportIso3;
  const shownTooltip: TooltipData | null = tooltip && passport ? {
    ...tooltip,
    visaRequirement: visaData.byPassport[passport]?.[tooltip.iso3] || 'n/a',
    visaDays: visaData.daysByPassport[passport]?.[tooltip.iso3],
    passportCountry: visaData.passportCountryName,
  } : tooltip;

  const handleCountryLeave = () => {
    // Clear any existing timeout
    if (touchTimeoutRef.current) {
      clearTimeout(touchTimeoutRef.current);
      touchTimeoutRef.current = null;
    }
    
    setTooltip(null);
    lastCountryId.current = null; // Reset to allow re-entering the same country
  };

  const handleTouchStart = (event: React.TouchEvent, countryId: string) => {
    if (event.cancelable) {
      event.preventDefault();
    }
    handleCountryHover(event, countryId);
  };

  const handleTouchEnd = (event: React.TouchEvent) => {
    if (event.cancelable) {
      event.preventDefault();
    }
    // Add a small delay for touch events to allow for better UX
    touchTimeoutRef.current = setTimeout(() => {
      handleCountryLeave();
    }, 150);
  };

  return {
    tooltip: shownTooltip,
    handleCountryHover,
    handleCountryLeave,
    handleTouchStart,
    handleTouchEnd,
  };
};