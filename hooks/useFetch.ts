import { useAppActive } from "@/hooks/useAppActive";
import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";

/**
 * Loads data when the screen opens and again, without a loading screen, each
 * time the user returns to it. Tabs stay mounted, so it would get old.
 * `load` must keep its identity while it asks for the same data.
 */
export function useFetch<T>(load: () => Promise<T>) {
  const isActive = useAppActive();
  const [data, setData] = useState<T | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  // The load that produced the data on screen.
  const shown = useRef<typeof load | null>(null);
  const lastRequest = useRef(0);

  const reload = useCallback(async () => {
    const request = ++lastRequest.current;
    const isSilent = shown.current === load;
    if (!isSilent) {
      setIsLoading(true);
      setError(null);
    }

    try {
      const result = await load();
      // A slow answer must not replace the one the user asked for later.
      if (request !== lastRequest.current) return;
      shown.current = load;
      setData(result);
      setError(null);
    } catch (err: any) {
      if (request === lastRequest.current && !isSilent) setError(err);
    } finally {
      if (request === lastRequest.current) setIsLoading(false);
    }
  }, [load]);

  const refresh = useCallback(() => {
    shown.current = null;
    void reload();
  }, [reload]);

  useFocusEffect(
    useCallback(() => {
      if (isActive) void reload();
    }, [isActive, reload])
  );

  return { data, isLoading, error, refresh, reload };
}
