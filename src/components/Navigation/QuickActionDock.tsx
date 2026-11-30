/**
 * Tab bar inferior no padrão Instagram/WhatsApp (iOS UITabBar).
 * Mesmo visual em iOS, Android e web: 49pt + safe area, full-bleed,
 * fundo quase opaco, 3 abas iguais (ícone 24 + label 10).
 */

import React from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useNavigation } from "../../routes/NavigationContext";
import type { ScreenName } from "../../routes/NavigationContext";
import { useUnreadChatCount } from "../../hooks/useUnreadChatCount";
import { premium } from "../../theme/visaoPremium";

/** Altura clássica UITabBar (sem home indicator). */
export const QUICK_ACTION_DOCK_HEIGHT = 49;
/** Folga no scroll = tab bar + folga. */
export const QUICK_ACTION_DOCK_SCROLL_INSET = 86;

const HIDDEN_SCREENS: ScreenName[] = [
  "Login",
  "Register",
  "AddIncome",
  "EditIncome",
  "AddExpense",
  "EditExpense",
];

export const shouldShowQuickActionDock = (
  screen: ScreenName,
  hasUser: boolean,
): boolean => hasUser && !HIDDEN_SCREENS.includes(screen);

type TabProps = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  active?: boolean;
  badge?: string | null;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
};

const TabItem: React.FC<TabProps> = ({
  label,
  icon,
  color,
  active = false,
  badge,
  onPress,
  style,
}) => (
  <Pressable
    onPress={onPress}
    accessibilityRole="tab"
    accessibilityState={{ selected: active }}
    accessibilityLabel={label}
    hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
    style={({ pressed }) => [
      styles.tab,
      style,
      pressed && styles.tabPressed,
    ]}
  >
    <View style={styles.iconWrap}>
      <Ionicons name={icon} size={24} color={active ? color : "#A8A8A8"} />
      {badge ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge}</Text>
        </View>
      ) : null}
    </View>
    <Text
      style={[styles.tabLabel, { color: active ? color : "#A8A8A8" }]}
      numberOfLines={1}
    >
      {label}
    </Text>
  </Pressable>
);

export const QuickActionDock: React.FC = () => {
  const { navigate, currentScreen } = useNavigation();
  const unread = useUnreadChatCount();
  const insets = useSafeAreaInsets();
  const bottomInset = Math.max(insets.bottom, Platform.OS === "web" ? 8 : 0);
  const badge = unread > 0 ? (unread > 9 ? "9+" : String(unread)) : null;

  return (
    <View
      style={[styles.bar, { paddingBottom: bottomInset }]}
      pointerEvents="box-none"
    >
      {/* Fundo Instagram dark: ~92% opaco — texto atrás não compete */}
      <View
        style={[
          StyleSheet.absoluteFillObject,
          styles.barBg,
          Platform.OS === "web"
            ? ({
                backdropFilter: "blur(20px)",
                WebkitBackdropFilter: "blur(20px)",
              } as object)
            : null,
        ]}
        pointerEvents="none"
      />
      <View style={styles.hairline} pointerEvents="none" />

      <View style={styles.row}>
        <TabItem
          label="Renda"
          icon="add-circle-outline"
          color={premium.purple}
          onPress={() => navigate("AddIncome")}
        />
        <TabItem
          label="Chat"
          icon={currentScreen === "Chat" ? "chatbubbles" : "chatbubbles-outline"}
          color={premium.purple}
          active={currentScreen === "Chat"}
          badge={badge}
          onPress={() => navigate("Chat")}
        />
        <TabItem
          label="Gasto"
          icon="remove-circle-outline"
          color={premium.magenta}
          onPress={() => navigate("AddExpense")}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  bar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 40,
    minHeight: QUICK_ACTION_DOCK_HEIGHT,
  },
  barBg: {
    // Instagram dark tab bar: quase preto opaco (mesmo iOS/Android)
    backgroundColor: "rgba(0, 0, 0, 0.94)",
  },
  hairline: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.12)",
  },
  row: {
    height: QUICK_ACTION_DOCK_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
  },
  tab: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 2,
  },
  tabPressed: {
    opacity: 0.65,
  },
  iconWrap: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    fontSize: 10,
    fontWeight: "500",
    letterSpacing: 0.1,
  },
  badge: {
    position: "absolute",
    top: -3,
    right: -8,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 3,
    backgroundColor: "#F15C6D",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#000",
  },
  badgeText: {
    color: "#FFFFFF",
    fontSize: 9,
    fontWeight: "700",
  },
});

export default QuickActionDock;
