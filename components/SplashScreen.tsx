import { View } from "react-native";
import { Brand } from "./TransitUI";
import { ink } from "./map/theme";

export default function SplashScreen() {
  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: ink }}>
      <Brand inverse />
    </View>
  );
}
