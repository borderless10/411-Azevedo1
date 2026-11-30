import React, { useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  Modal,
  FlatList,
  Pressable,
  Platform,
  StyleSheet,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme } from "../../contexts/ThemeContext";
import { isValidConsultationPreferredDay } from "../../utils/consultationScheduling";

const DAYS = Array.from({ length: 31 }, (_, index) => index + 1);
const IS_WEB = Platform.OS === "web";

type Props = {
  day: number | null;
  onChangeDay: (day: number) => void;
  style?: ViewStyle;
  modalTitle?: string;
  modalHint?: string;
  placeholder?: string;
};

export const ConsultationPreferredDayPicker: React.FC<Props> = ({
  day,
  onChangeDay,
  style,
  modalTitle = "Melhor dia do mês",
  modalHint = "Escolha o dia fixo sugerido para agendar a consultoria.",
  placeholder = "Selecionar dia do mês",
}) => {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selectedDay = isValidConsultationPreferredDay(day) ? day : null;

  const selectDay = (item: number) => {
    onChangeDay(item);
    setOpen(false);
  };

  const dayButton = (item: number, web = false) => {
    const active = selectedDay === item;
    return (
      <TouchableOpacity
        key={item}
        style={[
          web ? styles.webDayCell : styles.dayCell,
          {
            backgroundColor: active ? colors.primary : colors.inputBackground,
            borderColor: active ? colors.primary : colors.border,
          },
        ]}
        onPress={() => selectDay(item)}
      >
        <Text
          style={[
            web ? styles.webDayCellText : styles.dayCellText,
            { color: active ? "#fff" : colors.text },
          ]}
        >
          {item}
        </Text>
      </TouchableOpacity>
    );
  };

  return (
    <View style={style}>
      <TouchableOpacity
        style={[
          styles.trigger,
          IS_WEB && styles.triggerWeb,
          {
            backgroundColor: colors.inputBackground,
            borderColor: colors.border,
          },
        ]}
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={
          selectedDay ? `Melhor dia: dia ${selectedDay}` : placeholder
        }
      >
        <Ionicons name="calendar-outline" size={20} color={colors.primary} />
        <Text style={[styles.triggerText, { color: colors.text }]}>
          {selectedDay ? `Dia ${selectedDay}` : placeholder}
        </Text>
        <Text style={[styles.triggerHint, { color: colors.textSecondary }]}>
          do mês
        </Text>
        <Ionicons name="chevron-down" size={18} color={colors.textSecondary} />
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <Pressable style={styles.backdropHit} onPress={() => setOpen(false)} />
          <View
            style={[
              IS_WEB ? styles.webModal : styles.modal,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.webPanelHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: colors.text }]}>
                  {modalTitle}
                </Text>
                <Text
                  style={[styles.modalHint, { color: colors.textSecondary }]}
                >
                  {modalHint}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setOpen(false)}
                hitSlop={8}
                accessibilityLabel="Fechar"
              >
                <Ionicons name="close" size={22} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            {IS_WEB ? (
              <View style={styles.webGrid}>{DAYS.map((item) => dayButton(item, true))}</View>
            ) : (
              <FlatList
                data={DAYS}
                keyExtractor={(item) => String(item)}
                numColumns={7}
                columnWrapperStyle={styles.dayRow}
                contentContainerStyle={styles.dayGrid}
                renderItem={({ item }) => dayButton(item)}
              />
            )}

            <TouchableOpacity
              style={[styles.closeButton, { borderColor: colors.border }]}
              onPress={() => setOpen(false)}
            >
              <Text style={[styles.closeButtonText, { color: colors.text }]}>
                Fechar
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  triggerWeb: {
    maxWidth: 420,
  },
  triggerText: {
    flex: 1,
    fontSize: 16,
    fontWeight: "600",
  },
  triggerHint: {
    fontSize: 13,
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.55)",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  backdropHit: {
    ...StyleSheet.absoluteFillObject,
  },
  modal: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    maxHeight: "80%",
    width: "100%",
    maxWidth: 420,
    zIndex: 2,
  },
  webModal: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
    width: 400,
    maxWidth: "100%",
    zIndex: 2,
    shadowColor: "#000",
    shadowOpacity: 0.28,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 16 },
    elevation: 24,
  },
  webPanelHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    marginBottom: 16,
  },
  webGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 10,
  },
  webDayCell: {
    width: 44,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  webDayCellText: {
    fontSize: 15,
    fontWeight: "700",
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 4,
  },
  modalHint: {
    fontSize: 13,
    lineHeight: 18,
  },
  dayGrid: {
    gap: 8,
  },
  dayRow: {
    gap: 8,
    marginBottom: 8,
  },
  dayCell: {
    flex: 1,
    minWidth: 36,
    aspectRatio: 1,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCellText: {
    fontSize: 14,
    fontWeight: "700",
  },
  closeButton: {
    marginTop: 16,
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: "center",
  },
  closeButtonText: {
    fontWeight: "600",
  },
});

export default ConsultationPreferredDayPicker;
