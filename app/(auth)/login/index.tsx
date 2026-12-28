import SplashScreen from "@/components/SplashScreen";
import { Brand, Action, Field, ui } from "@/components/TransitUI";
import { ink, lime, useMapTheme } from "@/components/map/theme";
import { useAuth } from "@/hooks/use-auth";
import { getApiErrorMessage } from "@/services/axiosClient";
import { Ionicons } from "@expo/vector-icons";
import { GoogleSignin } from "@react-native-google-signin/google-signin";
import { useRouter } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface LoginFormData {
  email: string;
  password: string;
}

interface LoginErrors {
  email?: string;
  password?: string;
  general?: string;
}

export const SignUpScreen: React.FC = () => {
  const { colors: c } = useMapTheme();
  const { top, bottom } = useSafeAreaInsets();
  const router = useRouter();
  const { login, loginWithFirebase, user, token, ready } = useAuth();

  GoogleSignin.configure({
    webClientId: process.env.EXPO_PUBLIC_WEB_CLIENT_ID,
  });
  const [formData, setFormData] = useState<LoginFormData>({
    email: "",
    password: "",
  });
  const [errors, setErrors] = useState<LoginErrors>({});
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (user && token) {
      router.replace("/(main)/home");
    }
  }, [user, token, router]);

  const validateForm = useCallback((): boolean => {
    const newErrors: LoginErrors = {};

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!formData.email.trim()) {
      newErrors.email = "El correo es requerido";
    } else if (!emailRegex.test(formData.email)) {
      newErrors.email = "Ingresa un correo válido";
    }

    if (!formData.password) {
      newErrors.password = "La contraseña es requerida";
    } else if (formData.password.length < 6) {
      newErrors.password = "La contraseña debe tener al menos 6 caracteres";
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }, [formData]);

  const handleInputChange = useCallback(
    (field: keyof LoginFormData, value: string) => {
      setFormData((prev) => ({ ...prev, [field]: value }));

      if (errors[field]) {
        setErrors((prev) => ({ ...prev, [field]: undefined }));
      }
    },
    [errors]
  );

  const handleGoogleLogin = async () => {
    let idToken: string | null = null;
    let reason = "sin identificador";
    // Otherwise Google reuses the last account without letting the user choose.
    // Only a convenience: failing here must not prevent the login.
    await GoogleSignin.signOut().catch(() => null);
    try {
      const response = await GoogleSignin.signIn();
      // The user closed the account picker.
      if (response.type !== "success") return;
      idToken = response.data.idToken;
    } catch (error) {
      console.log("Google sign-in failed:", error);
      reason = String((error as { code?: string }).code ?? error);
    }

    if (!idToken) {
      Alert.alert(
        "Error",
        `No se pudo iniciar sesión con Google. Vuelve a intentarlo.\n\nCódigo: ${reason}`
      );
    } else {
      setIsLoading(true);
      try {
        await loginWithFirebase(idToken);
      } catch (error) {
        const errorMessage = getApiErrorMessage(
          error,
          "Error al iniciar sesión. Verifica tus credenciales."
        );

        setErrors({ general: errorMessage });

        Alert.alert("Error de inicio de sesión", errorMessage, [
          { text: "Entendido", style: "default" },
        ]);
      } finally {
        setIsLoading(false);
      }
    }
  };

  const handleEmailLogin = useCallback(async () => {
    if (isLoading) return;

    setErrors({});

    if (!validateForm()) return;

    setIsLoading(true);

    try {
      await login(formData.email.trim(), formData.password);
    } catch (error) {
      const errorMessage = getApiErrorMessage(
        error,
        "Error al iniciar sesión. Verifica tus credenciales."
      );

      setErrors({ general: errorMessage });

      Alert.alert("Error de inicio de sesión", errorMessage, [
        { text: "Entendido", style: "default" },
      ]);
    } finally {
      setIsLoading(false);
    }
  }, [formData, isLoading, login, validateForm]);

  const togglePasswordVisibility = useCallback(() => {
    setShowPassword((prev) => !prev);
  }, []);

  if (!ready) {
    return <SplashScreen />;
  }

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={{ flex: 1, backgroundColor: ink }}
    >
      <StatusBar style="light" />
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            paddingHorizontal: 24,
            paddingTop: top + 26,
            paddingBottom: 62,
            flexGrow: 1,
            justifyContent: "space-between",
            gap: 46,
          }}
        >
          <Brand inverse />
          <View style={{ gap: 8 }}>
            <Text style={[ui.eyebrow, { color: lime }]}>Transporte universitario · UNPRG</Text>
            <Text style={[ui.title, { fontSize: 37, color: "#fff" }]}>Tu viaje al campus</Text>
          </View>
        </View>
        <View
          style={[
            ui.sheet,
            {
              flexGrow: 2,
              padding: 24,
              paddingBottom: bottom + 28,
              gap: 18,
              backgroundColor: c.surface,
            },
          ]}
        >
          <Text style={[ui.heading, { fontSize: 24, color: c.text }]}>Inicia sesión</Text>
          {!!errors.general && (
            <Text accessibilityLiveRegion="polite" style={[ui.small, { color: c.danger }]}>
              {errors.general}
            </Text>
          )}
          <Field
            label="Correo institucional"
            placeholder="nombre@unprg.edu.pe"
            error={errors.email}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            autoCorrect={false}
            value={formData.email}
            onChangeText={(v) => handleInputChange("email", v)}
          />
          <Field
            label="Contraseña"
            placeholder="Ingresa tu contraseña"
            autoComplete="password"
            secureTextEntry={!showPassword}
            autoCorrect={false}
            autoCapitalize="none"
            onSubmitEditing={handleEmailLogin}
            error={errors.password}
            value={formData.password}
            onChangeText={(v) => handleInputChange("password", v)}
            accessory={
              <Pressable
                hitSlop={10}
                onPress={togglePasswordVisibility}
                accessibilityRole="button"
                accessibilityLabel={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                <Ionicons
                  name={showPassword ? "eye-off-outline" : "eye-outline"}
                  size={22}
                  color={c.muted}
                />
              </Pressable>
            }
          />
          <Action
            label={isLoading ? "Iniciando sesión…" : "Iniciar sesión"}
            loading={isLoading}
            icon="arrow-forward"
            onPress={handleEmailLogin}
          />
          <View style={ui.row}>
            <View style={{ height: 1, flex: 1, backgroundColor: c.border }} />
            <Text style={[ui.small, { color: c.muted }]}>o</Text>
            <View style={{ height: 1, flex: 1, backgroundColor: c.border }} />
          </View>
          <Action
            secondary
            icon="logo-google"
            label="Continuar con Google"
            disabled={isLoading}
            onPress={handleGoogleLogin}
          />
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
export default SignUpScreen;
