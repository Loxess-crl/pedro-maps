import { Screen, StateMessage, ui } from "@/components/TransitUI";
import { font, ink, lime, useMapTheme } from "@/components/map/theme";
import { useSchedule } from "@/hooks/useSchedule";
import { Schedule } from "@/interfaces/schedule.interface";
import { Ionicons } from "@expo/vector-icons";
import { addDays, addWeeks, endOfWeek, format, isToday, startOfWeek, subWeeks } from "date-fns";
import { es } from "date-fns/locale";
import { useCallback, useMemo, useState } from "react";
import { RefreshControl, ScrollView, Text, TouchableOpacity, View } from "react-native";

const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

const WEEKDAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

interface GroupedSchedules {
  [key: number]: Schedule[];
}

const formatClock = (time: string) => time.split(":").slice(0, 2).join(":").padStart(5, "0");
export default function WeeklyScheduleScreen() {
  const [selectedWeek, setSelectedWeek] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(new Date().getDay());

  const params = useMemo(() => {
    // Local dates: toISOString() is UTC and shifts them a day in Peru.
    const formatDate = (date: Date) => format(date, "yyyy-MM-dd");
    const start = startOfWeek(selectedWeek, { weekStartsOn: 1 });
    const end = endOfWeek(selectedWeek, { weekStartsOn: 1 });

    return {
      start_date: formatDate(start),
      end_date: formatDate(end),
    };
  }, [selectedWeek]);

  const { data: schedules, isLoading, error, refresh } = useSchedule(params);

  const groupedSchedules = useMemo(() => {
    if (!schedules) return {};
    const grouped: GroupedSchedules = {};
    schedules.forEach((schedule) => {
      // Schedules for one specific date have no weekday. sh_date is a plain
      // date, so it is read in UTC to avoid moving it to the previous day.
      const dayKey = schedule.sh_weekday ?? new Date(schedule.sh_date!).getUTCDay();
      if (!grouped[dayKey]) grouped[dayKey] = [];
      grouped[dayKey].push(schedule);
    });
    Object.keys(grouped).forEach((day) => {
      grouped[Number(day)].sort((a, b) => a.t_start.localeCompare(b.t_start));
    });
    return grouped;
  }, [schedules]);

  const handlePreviousWeek = useCallback(() => {
    setSelectedWeek((prev) => subWeeks(prev, 1));
    setSelectedDay(null);
  }, []);

  const handleNextWeek = useCallback(() => {
    setSelectedWeek((prev) => addWeeks(prev, 1));
    setSelectedDay(null);
  }, []);

  const formatWeekRange = useCallback(() => {
    const start = startOfWeek(selectedWeek, { weekStartsOn: 1 });
    const end = endOfWeek(selectedWeek, { weekStartsOn: 1 });
    if (start.getMonth() === end.getMonth()) {
      return `${format(start, "d")} - ${format(end, "d 'de' MMMM", { locale: es })}`;
    }
    return `${format(start, "d MMM", { locale: es })} - ${format(end, "d MMM yyyy", { locale: es })}`;
  }, [selectedWeek]);

  const { colors: c } = useMapTheme();
  const start = startOfWeek(selectedWeek, { weekStartsOn: 1 });
  const days = [1, 2, 3, 4, 5, 6, 0];
  const visible = days.filter(
    (d) => (selectedDay === null || selectedDay === d) && groupedSchedules[d]?.length
  );
  return (
    <Screen
      title="Horarios"
      action={
        <TouchableOpacity
          accessibilityRole="button"
          onPress={() => {
            setSelectedWeek(new Date());
            setSelectedDay(new Date().getDay());
          }}
          style={[
            ui.row,
            {
              paddingHorizontal: 16,
              minHeight: 40,
              borderRadius: 22,
              backgroundColor: c.surface,
              gap: 7,
            },
          ]}
        >
          <Ionicons name="today-outline" size={17} color={c.primary} />
          <Text style={[ui.link, { color: c.primary }]}>Hoy</Text>
        </TouchableOpacity>
      }
    >
      <ScrollView
        contentContainerStyle={ui.stack}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isLoading} onRefresh={refresh} tintColor={c.primary} />
        }
      >
        <View style={[ui.card, { backgroundColor: ink, paddingHorizontal: 12, paddingTop: 10 }]}>
          <View style={[ui.row, { justifyContent: "space-between" }]}>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Semana anterior"
              onPress={handlePreviousWeek}
              style={ui.icon}
            >
              <Ionicons name="chevron-back" color="#fff" size={21} />
            </TouchableOpacity>
            <Text style={[ui.link, { color: "#fff", fontSize: 16, flexShrink: 1 }]}>
              {formatWeekRange()}
            </Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Semana siguiente"
              onPress={handleNextWeek}
              style={ui.icon}
            >
              <Ionicons name="chevron-forward" color="#fff" size={21} />
            </TouchableOpacity>
          </View>
          <View style={{ flexDirection: "row", gap: 3 }}>
            {days.map((day, i) => {
              const selected = day === selectedDay;
              const date = addDays(start, i);
              return (
                <TouchableOpacity
                  key={day}
                  accessibilityRole="button"
                  accessibilityLabel={format(date, "EEEE d 'de' MMMM", { locale: es })}
                  accessibilityState={{ selected }}
                  onPress={() => setSelectedDay(selected ? null : day)}
                  style={{
                    flex: 1,
                    alignItems: "center",
                    paddingVertical: 10,
                    borderRadius: 17,
                    gap: 6,
                    backgroundColor: selected ? lime : isToday(date) ? "#283852" : "transparent",
                  }}
                >
                  <Text
                    maxFontSizeMultiplier={1.15}
                    style={{
                      fontFamily: font.medium,
                      fontSize: 11,
                      color: selected ? ink : "#BFCCDF",
                    }}
                  >
                    {WEEKDAYS_SHORT[day]}
                  </Text>
                  <Text
                    maxFontSizeMultiplier={1.2}
                    style={{
                      fontFamily: font.display,
                      fontSize: 18,
                      color: selected ? ink : "#fff",
                    }}
                  >
                    {date.getDate()}
                  </Text>
                  <View
                    style={{
                      height: 5,
                      width: 5,
                      borderRadius: 3,
                      backgroundColor:
                        !isLoading && !error && groupedSchedules[day]?.length
                          ? selected
                            ? ink
                            : lime
                          : "transparent",
                    }}
                  />
                </TouchableOpacity>
              );
            })}
          </View>
        </View>
        {isLoading || error || !visible.length ? (
          <StateMessage
            icon="calendar-outline"
            loading={isLoading}
            retry={refresh}
            title={error ? "No se pudieron cargar los horarios" : "Sin salidas programadas"}
            detail={
              error
                ? "Comprueba tu conexión e inténtalo de nuevo."
                : selectedDay === null
                  ? "Prueba con otra semana."
                  : "Elige otro día o toca el día seleccionado para ver toda la semana."
            }
          />
        ) : (
          visible.map((day) => (
            <View key={day} style={{ gap: 11 }}>
              <View style={[ui.row, { justifyContent: "space-between", paddingTop: 8 }]}>
                <Text style={[ui.heading, { color: c.text }]}>{WEEKDAYS[day]}</Text>
                <Text style={[ui.small, { color: c.muted }]}>
                  {groupedSchedules[day].length}{" "}
                  {groupedSchedules[day].length === 1 ? "salida" : "salidas"}
                </Text>
              </View>
              {groupedSchedules[day].map((s) => (
                <View key={s.id} style={[ui.card, { backgroundColor: c.surface, gap: 11 }]}>
                  <View style={ui.row}>
                    <Text
                      style={{
                        fontFamily: font.display,
                        color: c.text,
                        fontSize: 23,
                        letterSpacing: -0.7,
                      }}
                    >
                      {formatClock(s.t_start)}
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color={c.muted} />
                    <Text style={[ui.heading, { color: c.muted }]}>{formatClock(s.t_end)}</Text>
                    <View style={{ flex: 1 }} />
                    <Ionicons name="bus-outline" size={19} color={c.primary} />
                    <Text style={[ui.link, { color: c.primary, flexShrink: 1 }]}>
                      {s.transport_unit?.plate ?? "Por asignar"}
                    </Text>
                  </View>
                  <Text style={[ui.body, { fontFamily: font.bold, color: c.text }]}>
                    {s.route?.name}
                  </Text>
                  {!!s.transport_unit && (
                    <Text style={[ui.small, { color: c.muted }]}>
                      Capacidad de {s.transport_unit.capacity} pasajeros
                    </Text>
                  )}
                </View>
              ))}
            </View>
          ))
        )}
      </ScrollView>
    </Screen>
  );
}
