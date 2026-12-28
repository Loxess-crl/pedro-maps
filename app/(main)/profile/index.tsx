import { Action, Field, Screen, StateMessage, ui } from "@/components/TransitUI";
import { font, ink, lime, useMapTheme } from "@/components/map/theme";
import { useAuth } from "@/hooks/use-auth";
import { User } from "@/interfaces/user.interface";
import { getApiErrorMessage } from "@/services/axiosClient";
import { getMe, UpdateMePayload, updateMe } from "@/services/userService";

import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  RefreshControl,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

const ROLE_LABELS: Record<string, string> = {
  admin: "Administrador",
  secretary: "Secretaría",
  student: "Estudiante",
  client: "Cliente",
  device: "Dispositivo",
};

const ProfilePage = () => {
  const { logout } = useAuth();
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isEditModalVisible, setIsEditModalVisible] = useState(false);
  const [editFormData, setEditFormData] = useState<Partial<User>>({});

  const fetchUser = async () => {
    try {
      setIsLoading(true);
      setError(null);
      const res = await getMe();
      setUser(res.data);
    } catch {
      setError("Error al cargar los datos del perfil");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchUser();
  }, []);

  const handleUpdateProfile = async (updatedData: Partial<User>) => {
    try {
      if (
        !updatedData.name?.trim() ||
        !updatedData.ln_pat?.trim() ||
        !updatedData.ln_mat?.trim() ||
        !updatedData.email?.trim()
      ) {
        Alert.alert("Datos incompletos", "Completa los campos obligatorios.");
        return;
      }

      const payload: UpdateMePayload = {
        name: updatedData.name.trim(),
        ln_pat: updatedData.ln_pat.trim(),
        ln_mat: updatedData.ln_mat.trim(),
        email: updatedData.email.trim(),
        phone: updatedData.phone?.trim() || null,
      };

      setSaving(true);
      await updateMe(payload);
      await fetchUser();

      setIsEditModalVisible(false);
      Alert.alert("Éxito", "Perfil actualizado correctamente");
    } catch (error) {
      Alert.alert(
        "Error",
        getApiErrorMessage(error, "No se pudo actualizar el perfil. Inténtalo de nuevo.")
      );
    } finally {
      setSaving(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Cerrar Sesión", "¿Estás seguro que deseas cerrar sesión?", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Cerrar Sesión",
        style: "destructive",
        onPress: () => {
          logout();
        },
      },
    ]);
  };

  const openEditModal = () => {
    if (user) {
      setEditFormData({
        name: user.name,
        ln_pat: user.ln_pat,
        ln_mat: user.ln_mat,
        phone: user.phone,
        email: user.email,
      });
      setIsEditModalVisible(true);
    }
  };

  const getUserInitials = (user: User) => {
    return `${user.name?.charAt(0)}${user.ln_pat?.charAt(0)}`.toUpperCase();
  };

  const [saving, setSaving] = useState(false);
  const { colors: c } = useMapTheme();
  const fields = [
    ["name", "Nombres"],
    ["ln_pat", "Apellido paterno"],
    ["ln_mat", "Apellido materno"],
    ["email", "Correo electrónico"],
    ["phone", "Teléfono"],
  ] as const;
  return (
    <Screen title="Mi perfil">
      {error || !user ? (
        <StateMessage
          loading={isLoading}
          title={error || "Perfil no disponible"}
          icon="person-outline"
          retry={fetchUser}
        />
      ) : (
        <ScrollView
          contentContainerStyle={ui.stack}
          refreshControl={
            <RefreshControl refreshing={isLoading} onRefresh={fetchUser} tintColor={c.primary} />
          }
        >
          <View style={[ui.card, { backgroundColor: ink, padding: 22 }]}>
            <View style={[ui.row, { justifyContent: "space-between" }]}>
              <View
                style={{
                  backgroundColor: lime,
                  width: 64,
                  height: 64,
                  borderRadius: 25,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Text style={{ color: ink, fontFamily: font.display, fontSize: 25 }}>
                  {getUserInitials(user)}
                </Text>
              </View>
              <TouchableOpacity
                accessibilityLabel="Editar perfil"
                accessibilityRole="button"
                onPress={openEditModal}
                style={[ui.icon, { backgroundColor: "#283750" }]}
              >
                <Ionicons name="pencil-outline" color="#fff" size={22} />
              </TouchableOpacity>
            </View>
            <View style={{ gap: 6 }}>
              <Text style={[ui.heading, { color: "#fff", fontSize: 23 }]}>
                {user.name} {user.ln_pat} {user.ln_mat}
              </Text>
              <Text style={[ui.small, { color: "#C3CFE3" }]}>{user.email}</Text>
            </View>
            <View style={[ui.row, { flexWrap: "wrap" }]}>
              {user.roles.map((r) => (
                <Text style={[ui.small, { color: lime }]} key={r.id}>
                  {ROLE_LABELS[r.name] ?? r.name}
                </Text>
              ))}
              <Text style={[ui.small, { color: "#C3CFE3" }]}>ID {user.id}</Text>
            </View>
          </View>
          <View style={[ui.card, { backgroundColor: c.surface }]}>
            <Text style={[ui.heading, { color: c.text }]}>Datos personales</Text>
            {fields.map(([key, label]) => (
              <View style={{ gap: 4 }} key={key}>
                <Text style={[ui.small, { color: c.muted }]}>{label}</Text>
                <Text style={[ui.body, { color: c.text }]}>{user[key] || "Sin registrar"}</Text>
              </View>
            ))}
          </View>
          <Action label="Editar perfil" icon="create-outline" onPress={openEditModal} />
          <TouchableOpacity
            accessibilityRole="button"
            onPress={handleLogout}
            style={[ui.row, { alignSelf: "center", minHeight: 48 }]}
          >
            <Ionicons name="log-out-outline" size={21} color={c.danger} />
            <Text style={[ui.link, { color: c.danger }]}>Cerrar sesión</Text>
          </TouchableOpacity>
        </ScrollView>
      )}
      <Modal
        visible={isEditModalVisible}
        animationType="slide"
        onRequestClose={() => setIsEditModalVisible(false)}
      >
        <SafeAreaView style={{ backgroundColor: c.surface, flex: 1 }}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === "ios" ? "padding" : "height"}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[ui.stack, { paddingTop: 16, gap: 17 }]}
            >
              <View style={[ui.row, { justifyContent: "space-between" }]}>
                <Text style={[ui.heading, { fontSize: 25, color: c.text }]}>Editar perfil</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Cancelar"
                  onPress={() => setIsEditModalVisible(false)}
                  style={[ui.icon, { backgroundColor: c.background }]}
                >
                  <Ionicons name="close" size={22} color={c.text} />
                </TouchableOpacity>
              </View>
              {fields.map(([key, label]) => (
                <Field
                  key={key}
                  label={label + (key === "phone" ? " (opcional)" : "")}
                  value={editFormData[key] ?? ""}
                  keyboardType={
                    key === "phone" ? "phone-pad" : key === "email" ? "email-address" : "default"
                  }
                  autoCapitalize={key === "email" ? "none" : "words"}
                  onChangeText={(value) => setEditFormData((data) => ({ ...data, [key]: value }))}
                />
              ))}
              <Action
                label="Guardar cambios"
                icon="checkmark"
                loading={saving}
                onPress={() => handleUpdateProfile(editFormData)}
              />
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </Screen>
  );
};
export default ProfilePage;
