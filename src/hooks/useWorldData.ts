import { useState, useEffect } from 'react';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import type { FeatureCollection } from 'geojson';

type Atlas = Topology<{ countries: GeometryCollection<{ name: string }> }>;

export const useWorldData = () => {
  const [worldData, setWorldData] = useState<FeatureCollection | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const loadWorldData = async () => {
      try {
        setLoading(true);
        // JSON imports type `type` as string, not the literal 'Topology'.
        const world = (await import('world-atlas/countries-50m.json')).default as unknown as Atlas;
        setWorldData(feature(world, world.objects.countries));
        setError(null);
      } catch (err) {
        console.error('Error loading world data:', err);
        setError('Failed to load world map data');
        setWorldData(null);
      } finally {
        setLoading(false);
      }
    };

    loadWorldData();
  }, []);

  return {
    worldData,
    loading,
    error,
  };
};
