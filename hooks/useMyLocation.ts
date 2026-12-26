import { useAppActive } from "@/hooks/useAppActive";
import * as Location from "expo-location";
import { useCallback, useEffect, useState } from "react";
import { Alert, Linking } from "react-native";

const LOCATE_TIMEOUT_MS = 10000;

// Android stops showing its dialog after two refusals: ask once per opening,
// and then only when the student presses the button.
let hasAsked = false;

/**
 * The student's own position, only to find themselves on the map.
 * It must stay on the phone: never send it to the API.
 */
export function useMyLocation() {
  const isActive = useAppActive();
  const [isAllowed, setIsAllowed] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  // Runs again on return, in case it was changed in the phone's settings.
  useEffect(() => {
    if (!isActive) return;
    const check = hasAsked
      ? Location.getForegroundPermissionsAsync
      : Location.requestForegroundPermissionsAsync;
    hasAsked = true;
    check()
      .then(({ granted }) => setIsAllowed(granted))
      .catch(() => {});
  }, [isActive]);

  /** Asks again if needed. Null when there is no position to show. */
  const locate = useCallback(async () => {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    setIsLocating(true);
    try {
      const { granted, canAskAgain } =
        await Location.requestForegroundPermissionsAsync();
      setIsAllowed(granted);
      if (!granted) {
        if (!canAskAgain) {
          Alert.alert(
            "Permiso de ubicación",
            "Actívalo en los ajustes para verte en el mapa. Tu ubicación solo se usa en tu teléfono: no la enviamos ni la guardamos.",
            [
              { text: "Ahora no", style: "cancel" },
              { text: "Abrir ajustes", onPress: () => Linking.openSettings() },
            ]
          );
        }
        return null;
      }

      const recent = await Location.getLastKnownPositionAsync({
        maxAge: 30000,
        requiredAccuracy: 100,
      });
      const position =
        recent ??
        (await Promise.race([
          Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          }),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(
              () => reject(new Error("Location timeout")),
              LOCATE_TIMEOUT_MS
            );
          }),
        ]));
      return {
        latitude: position.coords.latitude,
        longitude: position.coords.longitude,
      };
    } catch {
      Alert.alert(
        "No pudimos ubicarte",
        "Revisa que la ubicación del teléfono esté encendida y vuelve a intentarlo."
      );
      return null;
    } finally {
      clearTimeout(timeout);
      setIsLocating(false);
    }
  }, []);

  return { isAllowed, isLocating, locate };
}
