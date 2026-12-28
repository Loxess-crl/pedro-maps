import { useEffect, useState } from "react";
import { useWindowDimensions, Platform, View } from "react-native";
import { Marker, MapMarker as NativeMarker, MapMarkerProps } from "react-native-maps";

// Google Maps snapshots custom marker children. On Android the first bitmap
// can precede layout, so allow a short redraw window on mount.
export function MapMarker({
  markerRef,
  ...props
}: MapMarkerProps & { markerRef?: React.Ref<NativeMarker> }) {
  const { scale: density } = useWindowDimensions();
  // Fabric can fall back to a 100 x 100 pixel snapshot on Android. Give
  // every marker a matching canvas so its center stays on the coordinate.
  const size = Platform.OS === "android" ? 100 / density : 40;
  const scale = Math.min(1, size / 37);

  const [tracking, setTracking] = useState(true);
  useEffect(() => {
    const timeout = setTimeout(() => setTracking(false), 1200);
    return () => clearTimeout(timeout);
  }, []);
  return (
    <Marker key={size} ref={markerRef} {...props} tracksViewChanges={tracking}>
      <View
        collapsable={false}
        style={{
          width: size,
          height: size,
          alignItems: "center",
          justifyContent: props.anchor ? "center" : "flex-end",
        }}
      >
        <View style={{ transform: [{ scale }] }}>{props.children}</View>
      </View>
    </Marker>
  );
}
