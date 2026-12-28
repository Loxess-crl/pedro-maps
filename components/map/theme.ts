import { useColorScheme } from "@/lib/useColorScheme";
import type { MapStyleElement } from "react-native-maps";

export const ink = "#101B30";
export const lime = "#C0F858";
export const font = {
  body: "JakartaMedium",
  medium: "JakartaSemi",
  bold: "JakartaBold",
  display: "JakartaExtra",
};

const light = {
  surface: "#FFFFFF",
  background: "#F1F4F8",
  text: "#0C192E",
  muted: "#54647A",
  border: "#DFE6EF",
  primary: "#114FD1",
  tint: "#EDF3FF",
  onPrimary: "#FFFFFF",
  positive: "#007650",
  success: "#E0F8EC",
  warning: "#98500B",
  caution: "#FFF0D9",
  danger: "#BF263F",
  alert: "#FFE8EB",
  line: "#1959FF",
  outline: "#FFFFFF",
  passed: "#8B99AF",
};
const dark = {
  surface: "#111D30",
  background: "#081322",
  text: "#F4F8FF",
  muted: "#ABBCD3",
  border: "#2B3C54",
  primary: "#92BBFF",
  tint: "#1B335A",
  onPrimary: ink,
  positive: "#73F2BE",
  success: "#123C37",
  warning: "#FFCC78",
  caution: "#462E1C",
  danger: "#FF9C9F",
  alert: "#482733",
  line: "#4AB9FF",
  outline: "#051021",
  passed: "#7589A5",
};

const common: MapStyleElement[] = [
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
];
const day = [
  { elementType: "geometry", stylers: [{ color: "#E7EAF1" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#556681" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#F6F8FC" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#FFFFFF" }] },
  { featureType: "road.arterial", elementType: "geometry.stroke", stylers: [{ color: "#D7DDE7" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#FFF7D9" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#C7EBD6" }] },
  { featureType: "poi.school", elementType: "geometry", stylers: [{ color: "#DDDFF4" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#AECFF5" }] },
  ...common,
];
const night = [
  { elementType: "geometry", stylers: [{ color: "#162338" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#B0C1D9" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#142138" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#153B38" }] },
  { featureType: "poi.school", elementType: "geometry", stylers: [{ color: "#222E4C" }] },
  { featureType: "road", elementType: "geometry.fill", stylers: [{ color: "#33455F" }] },
  { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1D2C44" }] },
  { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#516680" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#09203C" }] },
  ...common,
];

export function useMapTheme() {
  const { isDarkColorScheme } = useColorScheme();
  return {
    colors: isDarkColorScheme ? dark : light,
    mapStyle: isDarkColorScheme ? night : day,
    mode: isDarkColorScheme ? ("dark" as const) : ("light" as const),
  };
}
export const initialRegion = {
  latitude: -6.7134,
  longitude: -79.9084,
  latitudeDelta: 0.05,
  longitudeDelta: 0.05,
};
export const shadow = {
  elevation: 6,
  shadowColor: "#05142D",
  shadowOpacity: 0.18,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 4 },
};
