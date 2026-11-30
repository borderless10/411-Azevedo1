/**
 * Dock inferior: renda à esquerda, chat no centro, gasto à direita.
 * Fica no fluxo do layout (não cobre o scroll).
 */

import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useNavigation } from "../../routes/NavigationContext";
import type { ScreenName } from "../../routes/NavigationContext";
import { useUnreadChatCount } from "../../hooks/useUnreadChatCount";
import { premium } from "../../theme/visaoPremium";

const HIDDEN_SCREENS: ScreenName[] = [
  "Login",
  "Register",
  "AddIncome",
  "EditIncome",
  "AddExpense",
  "EditExpense",
  "Chat",
];

export const shouldShowQuickActionDock = (
  screen: ScreenName,
  hasUser: boolean,
): boolean => hasUser && !HIDDEN_SCREENS.includes(screen);

type SideProps = {
  label: string;
  hint: string;
  tone: "income" | "expense";
  align: "left" | "right";
  onPress: () => void;
};

const SideAction: React.FC<SideProps> = ({
  label,
  hint,
  tone,
  align,
  onPress,
}) => {
  const income = tone === "income";

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${hint} ${label}`}
      style={({ pressed }) => [
        styles.side,
        align === "right" && styles.sideRight,
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.pill,
          align === "right" && styles.pillReverse,
          income ? styles.pillIncome : styles.pillExpense,
        ]}
      >
        <View
          style={[
            styles.sideIcon,
            income ? styles.sideIconIncome : styles.sideIconExpense,
          ]}
        >
          <Ionicons
            name={income ? "add" : "remove"}
            size={16}
            color="#FFFFFF"
          />
        </View>
        <View style={align === "right" ? styles.copyRight : undefined}>
          <Text style={styles.hint}>{hint}</Text>
          <Text style={styles.label}>{label}</Text>
        </View>
      </View>
    </Pressable>
  );
};

export const QuickActionDock: React.FC = () => {
  const { navigate } = useNavigation();
  const unread = useUnreadChatCount();
  const badge = unread > 9 ? "9+" : String(unread);

  return (
    <View style={styles.host} pointerEvents="box-none">
      <View style={styles.rail}>
        <View style={styles.hairline} pointerEvents="none" />
        <SideAction
          label="Renda"
          hint="Adicionar"
          tone="income"
          align="left"
          onPress={() => navigate("AddIncome")}
        />

        <Pressable
          onPress={() => navigate("Chat")}
          accessibilityRole="button"
          accessibilityLabel="Abrir chat"
          style={({ pressed }) => [styles.centerHit, pressed && styles.pressed]}
        >
          <View style={styles.orbHalo} />
          <LinearGradient
            colors={[premium.purple, "#7A12C9", premium.magenta]}
            start={{ x: 0.1, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.orb}
          >
            <Ionicons name="chatbubbles" size={24} color="#FFFFFF" />
          </LinearGradient>
          {unread > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badge}</Text>
            </View>
          ) : null}
          <Text style={styles.centerLabel}>Chat</Text>
        </Pressable>

        <SideAction
          label="Gasto"
          hint="Adicionar"
          tone="expense"
          align="right"
          onPress={() => navigate("AddExpense")}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  host: {
    paddingHorizontal: 14,
    paddingTop: 20,
    paddingBottom: 8,
    alignItems: "center",
    overflow: "visible",
  },
  rail: {
    width: "100%",
    maxWidth: 520,
    height: 88,
    borderRadius: 28,
    backgroundColor: "#120E1A",
    borderWidth: 1,
    borderColor: "rgba(185, 0, 255, 0.32)",
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 6,
    shadowColor: "#B900FF",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.28,
    shadowRadius: 18,
    elevation: 12,
  },
  hairline: {
    position: "absolute",
    top: 0,
    left: 22,
    right: 22,
    height: 1,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  side: {
    flex: 1,
    height: 58,
    justifyContent: "center",
    paddingHorizontal: 4,
  },
  sideRight: {
    alignItems: "flex-end",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 52,
    paddingHorizontal: 10,
    borderRadius: 18,
    borderWidth: 1,
  },
  pillReverse: {
    flexDirection: "row-reverse",
  },
  pillIncome: {
    backgroundColor: "rgba(185, 0, 255, 0.22)",
    borderColor: "rgba(210, 140, 255, 0.7)",
  },
  pillExpense: {
    backgroundColor: "rgba(255, 0, 138, 0.2)",
    borderColor: "rgba(255, 120, 180, 0.7)",
  },
  pressed: {
    opacity: 0.7,
    transform: [{ scale: 0.97 }],
  },
  sideIcon: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  sideIconIncome: {
    backgroundColor: "rgba(185, 0, 255, 0.18)",
    borderColor: "rgba(185, 0, 255, 0.45)",
  },
  sideIconExpense: {
    backgroundColor: "rgba(255, 0, 138, 0.16)",
    borderColor: "rgba(255, 0, 138, 0.42)",
  },
  copyRight: {
    alignItems: "flex-end",
  },
  hint: {
    color: premium.textSecondary,
    fontSize: 10,
    fontWeight: "600",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  label: {
    color: premium.text,
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 0.2,
    marginTop: 1,
  },
  centerHit: {
    width: 78,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -18,
  },
  orbHalo: {
    position: "absolute",
    top: -4,
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: "rgba(185, 0, 255, 0.22)",
  },
  orb: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: "#07050D",
  },
  centerLabel: {
    marginTop: 12,
    color: "#E7D7FF",
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  badge: {
    position: "absolute",
    top: -2,
    right: 6,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    backgroundColor: premium.magenta,
    borderWidth: 2,
    borderColor: "#07050D",
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "800",
  },
});

export default QuickActionDock;
