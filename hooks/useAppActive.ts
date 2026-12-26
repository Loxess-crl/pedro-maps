import { useEffect, useState } from "react";
import { AppState } from "react-native";

/** False while the phone is locked or the user is in another app. */
export function useAppActive() {
  const [isActive, setIsActive] = useState(
    AppState.currentState !== "background"
  );

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) =>
      setIsActive(state !== "background")
    );
    return () => subscription.remove();
  }, []);

  return isActive;
}
