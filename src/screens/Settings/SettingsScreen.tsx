/**
 * Tela de Configurações
 */

import React, { useRef, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Animated,
  Alert,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Linking,
} from "react-native";

const LEGAL_PRIVACY_URL = "https://visao-cce8f.web.app";
const LEGAL_EXCLUSAO_URL = "https://visao-cce8f.web.app/exclusao-conta";
const LEGAL_TERMOS_URL = "https://visao-cce8f.web.app/termos";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../hooks/useAuth";
import { useNavigation } from "../../routes/NavigationContext";
import { useTheme } from "../../contexts/ThemeContext";
import { Layout } from "../../components/Layout/Layout";
import { authServices } from "../../services/authServices";
import { userService } from "../../services/userServices";
import { RankingPreference } from "../../types/auth";
import {
  cancelDailyExpenseReminder,
  formatReminderTime,
  listScheduledNotifications,
  requestNotificationPermissions,
  scheduleDailyExpenseReminder,
  sendImmediateNotification,
} from "../../services/notificationServices";
import {
  Notifications,
  canUseNativeNotifications,
} from "../../lib/expoNotifications";
import { Picker } from "@react-native-picker/picker";
import { useDesktopWeb } from "../../utils/desktopWeb";
import { DesktopPageCanvas } from "../../components/Layout/DesktopPage";

export const SettingsScreen = () => {

  const desktopWeb = useDesktopWeb();
  const { user, signOut, refreshUser } = useAuth();
  const { navigate } = useNavigation();
  const { theme, colors, isDark, setThemeMode } = useTheme();
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [isTogglingNotifications, setIsTogglingNotifications] = useState(false);
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const changingPasswordRef = useRef(false);
  const [passwordFeedback, setPasswordFeedback] = useState<string>("");
  const [isRankingModalVisible, setIsRankingModalVisible] = useState(false);
  const [selectedRankingPref, setSelectedRankingPref] =
    useState<RankingPreference | null>(null);
  const [isSavingRankingPref, setIsSavingRankingPref] = useState(false);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [deletePassword, setDeletePassword] = useState("");
  const [showDeletePassword, setShowDeletePassword] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [expenseReminderEnabled, setExpenseReminderEnabled] = useState(true);
  const [expenseReminderHour, setExpenseReminderHour] = useState(21);
  const [expenseReminderMinute, setExpenseReminderMinute] = useState(0);
  const [isReminderTimeVisible, setIsReminderTimeVisible] = useState(false);
  const [isSavingReminder, setIsSavingReminder] = useState(false);
  const [autoZeroTrackedExpensesEnabled, setAutoZeroTrackedExpensesEnabled] =
    useState(true);
  const [isSavingAutoZeroTracked, setIsSavingAutoZeroTracked] = useState(false);

  const isCommonUser =
    !user?.isAdmin &&
    user?.role !== "consultor" &&
    user?.role !== "supervisor" &&
    user?.role !== "admin";
  const isRankingHidden = user?.rankingPreference === "hidden";

  const getEffectiveRankingPreference = (): RankingPreference => {
    if (!user) return "unset";
    if (
      user.rankingPreference === "participate" ||
      user.rankingPreference === "view_only" ||
      user.rankingPreference === "hidden" ||
      user.rankingPreference === "unset"
    ) {
      return user.rankingPreference;
    }
    if (user.showInRanking === true) return "participate";
    if (user.showInRanking === false) return "view_only";
    return "unset";
  };

  useEffect(() => {
    const pref = getEffectiveRankingPreference();
    setSelectedRankingPref(pref === "unset" ? null : pref);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    setExpenseReminderEnabled(user.expenseReminderEnabled !== false);
    setExpenseReminderHour(
      typeof user.expenseReminderHour === "number" ? user.expenseReminderHour : 21,
    );
    setExpenseReminderMinute(
      typeof user.expenseReminderMinute === "number"
        ? user.expenseReminderMinute
        : 0,
    );
    setAutoZeroTrackedExpensesEnabled(
      user.autoZeroTrackedExpensesEnabled !== false,
    );
  }, [user]);

  useEffect(() => {
    if (!canUseNativeNotifications) return;
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Notifications.getPermissionsAsync();
        if (!cancelled) {
          setNotificationsEnabled(status === "granted");
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 400,
        useNativeDriver: true,
      }),
      Animated.spring(slideAnim, {
        toValue: 0,
        friction: 8,
        tension: 40,
        useNativeDriver: true,
      }),
    ]).start();
  }, []);

  const handleNotificationsToggle = async (enabled: boolean) => {
    if (isTogglingNotifications) return;
    setIsTogglingNotifications(true);
    try {
      if (enabled) {
        const granted = await requestNotificationPermissions();
        setNotificationsEnabled(granted);
        if (!granted) {
          Alert.alert(
            "Permissão necessária",
            "Ative as notificações nas configurações do celular para receber alertas fora do app.",
          );
          return;
        }
        await scheduleDailyExpenseReminder(
          expenseReminderHour,
          expenseReminderMinute,
        );
        Alert.alert(
          "Notificações ativas",
          "Lembretes e alertas do sistema foram habilitados. Use “Testar notificação” e saia do app para validar a bandeja.",
        );
      } else {
        await cancelDailyExpenseReminder();
        setNotificationsEnabled(false);
      }
    } catch (error) {
      console.error("Erro ao alternar notificações:", error);
      Alert.alert("Erro", "Não foi possível atualizar as notificações agora.");
    } finally {
      setIsTogglingNotifications(false);
    }
  };

  const handleTestNotification = async () => {
    const granted = await requestNotificationPermissions();
    if (!granted) {
      Alert.alert(
        "Permissão necessária",
        "Ative as notificações nas configurações do celular primeiro.",
      );
      return;
    }

    Alert.alert(
      "Teste em 8 segundos",
      "Saia do app agora (Home ou apps recentes). Em ~8s deve aparecer na bandeja do sistema.",
    );
    await sendImmediateNotification(
      "🔔 Teste Visão",
      "Se você está vendo isto fora do app, as notificações do sistema estão ok.",
      { type: "notification_test" },
      { delaySeconds: 8 },
    );
    await listScheduledNotifications();
  };

  const handleLogout = () => {
    Alert.alert("Confirmar Logout", "Tem certeza que deseja sair?", [
      {
        text: "Cancelar",
        style: "cancel",
      },
      {
        text: "Sair",
        style: "destructive",
        onPress: () => {
          void signOut()
            .catch(() => undefined)
            .finally(() => navigate("Login"));
        },
      },
    ]);
  };

  const openDeleteAccountFlow = () => {
    Alert.alert(
      "Excluir conta",
      "Isso apaga permanentemente sua conta e remove o acesso ao app. Dados pessoais do perfil serão anonimizados. Esta ação não pode ser desfeita.",
      [
        { text: "Cancelar", style: "cancel" },
        {
          text: "Continuar",
          style: "destructive",
          onPress: () => {
            setDeletePassword("");
            setIsDeleteModalVisible(true);
          },
        },
      ],
    );
  };

  const handleConfirmDeleteAccount = async () => {
    if (!deletePassword.trim()) {
      Alert.alert("Senha obrigatória", "Digite sua senha para confirmar.");
      return;
    }
    setIsDeletingAccount(true);
    try {
      await authServices.deleteAccount(deletePassword.trim());
      setIsDeleteModalVisible(false);
      setDeletePassword("");
      await signOut();
      navigate("Login");
      Alert.alert("Conta excluída", "Sua conta foi excluída com sucesso.");
    } catch (error: any) {
      Alert.alert(
        "Erro",
        error?.message || "Não foi possível excluir a conta. Tente novamente.",
      );
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const handleChangePassword = async () => {
    if (changingPasswordRef.current) return;

    const fail = (message: string) => {
      setPasswordFeedback(message);
      Alert.alert("Erro", message);
    };

    if (!currentPassword || !newPassword || !confirmPassword) {
      fail("Preencha todos os campos");
      return;
    }

    if (newPassword !== confirmPassword) {
      fail("A nova senha e a confirmação não coincidem");
      return;
    }

    if (newPassword.length < 6) {
      fail("A nova senha deve ter pelo menos 6 caracteres");
      return;
    }

    if (newPassword === currentPassword) {
      fail("A nova senha deve ser diferente da atual");
      return;
    }

    changingPasswordRef.current = true;
    setIsChangingPassword(true);
    setPasswordFeedback("");
    try {
      await authServices.changePassword(currentPassword, newPassword);
      setPasswordFeedback("Senha alterada com sucesso");
      Alert.alert("Sucesso", "Senha alterada com sucesso!");
      setIsPasswordModalVisible(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordFeedback("");
    } catch (error: any) {
      const message =
        error?.message || "Erro ao alterar senha. Tente novamente.";
      setPasswordFeedback(message);
      Alert.alert("Erro", message);
    } finally {
      changingPasswordRef.current = false;
      setIsChangingPassword(false);
    }
  };

  const persistAutoZeroTrackedExpenses = async (enabled: boolean) => {
    if (!user?.id) return;
    const previous = autoZeroTrackedExpensesEnabled;
    setAutoZeroTrackedExpensesEnabled(enabled);
    setIsSavingAutoZeroTracked(true);
    try {
      await userService.updateUser(user.id, {
        autoZeroTrackedExpensesEnabled: enabled,
      });
      await refreshUser();
    } catch (error) {
      console.error("Erro ao salvar auto-zero de gastos acompanhados:", error);
      setAutoZeroTrackedExpensesEnabled(previous);
      Alert.alert(
        "Erro",
        "Não foi possível salvar essa preferência agora.",
      );
    } finally {
      setIsSavingAutoZeroTracked(false);
    }
  };

  const persistExpenseReminder = async (payload: {
    enabled: boolean;
    hour: number;
    minute: number;
  }) => {
    if (!user?.id) return;
    setIsSavingReminder(true);
    try {
      await userService.updateUserPreferences(user.id, {
        expenseReminderEnabled: payload.enabled,
        expenseReminderHour: payload.hour,
        expenseReminderMinute: payload.minute,
      });
      setExpenseReminderEnabled(payload.enabled);
      setExpenseReminderHour(payload.hour);
      setExpenseReminderMinute(payload.minute);
      if (payload.enabled) {
        const granted = await requestNotificationPermissions();
        if (!granted) {
          Alert.alert(
            "Permissão necessária",
            "Ative as notificações nas configurações do celular para receber o lembrete.",
          );
          return;
        }
        await scheduleDailyExpenseReminder(payload.hour, payload.minute);
      } else {
        await cancelDailyExpenseReminder();
      }
      await refreshUser();
    } catch (error) {
      console.error("Erro ao salvar lembrete de gastos:", error);
      Alert.alert("Erro", "Não foi possível salvar o horário do lembrete.");
    } finally {
      setIsSavingReminder(false);
    }
  };

  const handleThemeChange = (value: boolean) => {
    setThemeMode(value ? "dark" : "light");
  };

  const SettingItem: React.FC<{
    icon: keyof typeof Ionicons.glyphMap;
    iconColor: string;
    title: string;
    subtitle?: string;
    onPress?: () => void;
    rightComponent?: React.ReactNode;
  }> = ({ icon, iconColor, title, subtitle, onPress, rightComponent }) => (
    <TouchableOpacity
      style={[styles.settingItem, { backgroundColor: colors.card }]}
      onPress={onPress}
      disabled={!onPress}
      activeOpacity={0.7}
    >
      <View style={[styles.settingIcon, { backgroundColor: `${iconColor}20` }]}>
        <Ionicons name={icon} size={24} color={iconColor} />
      </View>
      <View style={styles.settingContent}>
        <Text style={[styles.settingTitle, { color: colors.text }]}>
          {title}
        </Text>
        {subtitle && (
          <Text
            style={[styles.settingSubtitle, { color: colors.textSecondary }]}
          >
            {subtitle}
          </Text>
        )}
      </View>
      {rightComponent || (
        <Ionicons
          name="chevron-forward"
          size={20}
          color={colors.textSecondary}
        />
      )}
    </TouchableOpacity>
  );

  return (
    <Layout title="Configurações" showBackButton={false} showSidebar={true}>
      <DesktopPageCanvas maxWidth={820}>
      <ScrollView
        style={[styles.container, { backgroundColor: colors.background }]}
       scrollEnabled={!desktopWeb}>
        <Animated.View
          style={[
            styles.content,
            {
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            },
          ]}
        >
          {/* Preferências */}
          <View style={styles.section}>
            <Text
              style={[styles.sectionTitle, { color: colors.textSecondary }]}
            >
              Preferências
            </Text>
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SettingItem
                icon="notifications"
                iconColor="#B900FF"
                title="Notificações"
                subtitle="Receber alertas e lembretes"
                rightComponent={
                  <Switch
                    value={notificationsEnabled}
                    onValueChange={handleNotificationsToggle}
                    disabled={isTogglingNotifications}
                    trackColor={{ false: colors.border, true: "#B900FF" }}
                    thumbColor="#fff"
                  />
                }
              />
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon="notifications-outline"
                iconColor="#B900FF"
                title="Testar notificação"
                subtitle="Agenda alerta em 8s — saia do app para validar"
                onPress={handleTestNotification}
              />
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon="wallet-outline"
                iconColor="#B900FF"
                title="Lembrete para registrar gastos"
                subtitle={
                  expenseReminderEnabled
                    ? `Ativado às ${formatReminderTime(expenseReminderHour, expenseReminderMinute)}`
                    : "Desativado"
                }
                rightComponent={
                  <Switch
                    value={expenseReminderEnabled}
                    onValueChange={(enabled) =>
                      persistExpenseReminder({
                        enabled,
                        hour: expenseReminderHour,
                        minute: expenseReminderMinute,
                      })
                    }
                    disabled={isSavingReminder}
                    trackColor={{ false: colors.border, true: "#B900FF" }}
                    thumbColor="#fff"
                  />
                }
              />
              {expenseReminderEnabled ? (
                <>
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                  <SettingItem
                    icon="time-outline"
                    iconColor="#B900FF"
                    title="Horário"
                    subtitle={formatReminderTime(
                      expenseReminderHour,
                      expenseReminderMinute,
                    )}
                    onPress={() => setIsReminderTimeVisible(true)}
                  />
                </>
              ) : null}
              {isCommonUser ? (
                <>
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                  <SettingItem
                    icon="flash-outline"
                    iconColor="#B900FF"
                    title="Registrar zero automaticamente nos gastos acompanhados"
                    subtitle={
                      autoZeroTrackedExpensesEnabled
                        ? "Ligado (padrão): ao responder Não no Consumo Moderado, registra zero nos gastos acompanhados sem perguntar."
                        : "Desligado: ao responder Não no Consumo Moderado, pergunta se quer zerar os gastos acompanhados."
                    }
                    rightComponent={
                      <Switch
                        value={autoZeroTrackedExpensesEnabled}
                        onValueChange={persistAutoZeroTrackedExpenses}
                        disabled={isSavingAutoZeroTracked}
                        trackColor={{ false: colors.border, true: "#B900FF" }}
                        thumbColor="#fff"
                      />
                    }
                  />
                </>
              ) : null}
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon={isDark ? "moon" : "sunny"}
                iconColor={isDark ? "#B900FF" : "#c084fc"}
                title={isDark ? "Tema Escuro" : "Tema Claro"}
                subtitle={isDark ? "Ativar modo claro" : "Ativar modo escuro"}
                rightComponent={
                  <Switch
                    value={isDark}
                    onValueChange={handleThemeChange}
                    trackColor={{ false: colors.border, true: "#B900FF" }}
                    thumbColor="#fff"
                  />
                }
              />
              {isCommonUser && (
                <>
                  <View
                    style={[styles.divider, { backgroundColor: colors.border }]}
                  />
                  <SettingItem
                    icon="list"
                    iconColor="#B900FF"
                    title="Preferências do Ranking"
                    subtitle="Escolher como utilizar o ranking"
                    onPress={() => setIsRankingModalVisible(true)}
                  />
                </>
              )}
            </View>
          </View>

          {/* Conta */}
          <View style={styles.section}>
            <Text
              style={[styles.sectionTitle, { color: colors.textSecondary }]}
            >
              Conta
            </Text>
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SettingItem
                icon="person"
                iconColor="#B900FF"
                title="Meu Perfil"
                subtitle="Ver informações da conta"
                onPress={() => navigate("Profile")}
              />
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon="lock-closed"
                iconColor="#c084fc"
                title="Alterar Senha"
                subtitle="Modificar senha de acesso"
                onPress={() => setIsPasswordModalVisible(true)}
              />
            </View>
          </View>

          {/* Sistema */}
          <View style={styles.section}>
            <Text
              style={[styles.sectionTitle, { color: colors.textSecondary }]}
            >
              Sistema
            </Text>
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SettingItem
                icon="help-circle"
                iconColor="#6b6480"
                title="Ajuda e Suporte"
                subtitle="Central de ajuda e FAQ"
                onPress={() =>
                  Alert.alert("Em breve", "Funcionalidade em desenvolvimento")
                }
              />
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon="document-text"
                iconColor="#B900FF"
                title="Termos e Privacidade"
                subtitle="Privacidade, termos e exclusão de conta"
                onPress={() =>
                  Alert.alert(
                    "Termos e Privacidade",
                    "Escolha o documento legal para abrir.",
                    [
                      {
                        text: "Privacidade",
                        onPress: () => Linking.openURL(LEGAL_PRIVACY_URL),
                      },
                      {
                        text: "Termos de Uso",
                        onPress: () => Linking.openURL(LEGAL_TERMOS_URL),
                      },
                      {
                        text: "Exclusão de conta",
                        onPress: () => Linking.openURL(LEGAL_EXCLUSAO_URL),
                      },
                      { text: "Cancelar", style: "cancel" },
                    ],
                  )
                }
              />
              <View
                style={[styles.divider, { backgroundColor: colors.border }]}
              />
              <SettingItem
                icon="information-circle"
                iconColor="#a89fc0"
                title="Sobre"
                subtitle={`Versão 1.0.0`}
                onPress={() =>
                  Alert.alert(
                    "Sobre",
                    "Controle Financeiro Pessoal\nVersão 1.0.0\n\nDesenvolvido para gerenciar suas finanças pessoais.",
                  )
                }
              />
            </View>
          </View>

          {/* Ações */}
          <View style={styles.section}>
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <TouchableOpacity
                style={styles.logoutButton}
                onPress={handleLogout}
                activeOpacity={0.7}
              >
                <Ionicons name="log-out-outline" size={24} color="#FF008A" />
                <Text style={styles.logoutText}>Sair da Conta</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Exclusão de conta — sempre no final */}
          <View style={[styles.section, { marginBottom: 40 }]}>
            <Text
              style={[styles.sectionTitle, { color: colors.textSecondary }]}
            >
              Zona de perigo
            </Text>
            <View
              style={[
                styles.sectionCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <TouchableOpacity
                style={styles.deleteAccountButton}
                onPress={openDeleteAccountFlow}
                activeOpacity={0.7}
              >
                <Ionicons name="trash-outline" size={22} color="#FF008A" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.deleteAccountText}>Excluir conta</Text>
                  <Text
                    style={[
                      styles.deleteAccountHint,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Apaga permanentemente sua conta e o acesso ao app
                  </Text>
                </View>
              </TouchableOpacity>
            </View>
          </View>
        </Animated.View>
      </ScrollView>

      {/* Modal de Alteração de Senha */}
      {/* Modal de Preferência do Ranking */}
      <Modal
        visible={isRankingModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsRankingModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsRankingModalVisible(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View
                style={[styles.modalContent, { backgroundColor: colors.card }]}
              >
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Preferências do Ranking
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsRankingModalVisible(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons
                      name="close"
                      size={24}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={{ paddingHorizontal: 20, paddingBottom: 20 }}>
                  <TouchableOpacity
                    style={[
                      styles.optionButtonSmall,
                      selectedRankingPref === "participate" &&
                        styles.optionSelectedSmall,
                    ]}
                    disabled={isSavingRankingPref}
                    onPress={() => setSelectedRankingPref("participate")}
                  >
                    <Text
                      style={[styles.optionTitleSmall, { color: colors.text }]}
                    >
                      Participar
                    </Text>
                    <Text
                      style={[
                        styles.optionTextSmall,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Você aparece no ranking e acompanha as outras pessoas.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.optionButtonSmall,
                      selectedRankingPref === "view_only" &&
                        styles.optionSelectedSmall,
                    ]}
                    disabled={isSavingRankingPref}
                    onPress={() => setSelectedRankingPref("view_only")}
                  >
                    <Text
                      style={[styles.optionTitleSmall, { color: colors.text }]}
                    >
                      Apenas visualizar
                    </Text>
                    <Text
                      style={[
                        styles.optionTextSmall,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Você não aparece no ranking, mas pode acompanhar o
                      resultado.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.optionButtonSmall,
                      selectedRankingPref === "hidden" &&
                        styles.optionSelectedSmall,
                    ]}
                    disabled={isSavingRankingPref}
                    onPress={() => setSelectedRankingPref("hidden")}
                  >
                    <Text
                      style={[styles.optionTitleSmall, { color: colors.text }]}
                    >
                      Esconder ranking
                    </Text>
                    <Text
                      style={[
                        styles.optionTextSmall,
                        { color: colors.textSecondary },
                      ]}
                    >
                      A aba será removida do menu e poderá ser reativada em
                      Configurações.
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[
                      styles.saveButton,
                      (!selectedRankingPref || isSavingRankingPref) &&
                        styles.saveButtonDisabled,
                    ]}
                    disabled={!selectedRankingPref || isSavingRankingPref}
                    onPress={async () => {
                      if (!user?.id || !selectedRankingPref) return;
                      try {
                        setIsSavingRankingPref(true);
                        await userService.updateUserPreferences(user.id, {
                          rankingPreference: selectedRankingPref,
                        });
                        await refreshUser();
                        setIsRankingModalVisible(false);
                        if (selectedRankingPref === "hidden") {
                          Alert.alert(
                            "Atualizado",
                            "Preferência salva. A aba Ranking foi ocultada.",
                          );
                        } else {
                          Alert.alert("Atualizado", "Preferência salva.");
                        }
                      } catch (error) {
                        console.error(
                          "Erro ao salvar preferência de ranking:",
                          error,
                        );
                        Alert.alert(
                          "Erro",
                          "Não foi possível salvar sua preferência agora.",
                        );
                      } finally {
                        setIsSavingRankingPref(false);
                      }
                    }}
                  >
                    {isSavingRankingPref ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.saveButtonText}>Salvar</Text>
                    )}
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={isReminderTimeVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsReminderTimeVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsReminderTimeVisible(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(event) => event.stopPropagation()}
            >
              <View
                style={[styles.modalContent, { backgroundColor: colors.card }]}
              >
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Horário do lembrete
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsReminderTimeVisible(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons
                      name="close"
                      size={24}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
                <View style={{ flexDirection: "row", paddingHorizontal: 8 }}>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.inputLabel,
                        { color: colors.text, textAlign: "center" },
                      ]}
                    >
                      Hora
                    </Text>
                    <Picker
                      selectedValue={expenseReminderHour}
                      onValueChange={(value) =>
                        setExpenseReminderHour(Number(value))
                      }
                    >
                      {Array.from({ length: 24 }, (_, hour) => (
                        <Picker.Item
                          key={hour}
                          label={String(hour).padStart(2, "0")}
                          value={hour}
                          color={colors.text}
                        />
                      ))}
                    </Picker>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.inputLabel,
                        { color: colors.text, textAlign: "center" },
                      ]}
                    >
                      Minuto
                    </Text>
                    <Picker
                      selectedValue={expenseReminderMinute}
                      onValueChange={(value) =>
                        setExpenseReminderMinute(Number(value))
                      }
                    >
                      {Array.from({ length: 60 }, (_, minute) => (
                        <Picker.Item
                          key={minute}
                          label={String(minute).padStart(2, "0")}
                          value={minute}
                          color={colors.text}
                        />
                      ))}
                    </Picker>
                  </View>
                </View>
                <TouchableOpacity
                  style={styles.saveButton}
                  disabled={isSavingReminder}
                  onPress={() => {
                    persistExpenseReminder({
                      enabled: true,
                      hour: expenseReminderHour,
                      minute: expenseReminderMinute,
                    }).then(() => setIsReminderTimeVisible(false));
                  }}
                >
                  {isSavingReminder ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.saveButtonText}>Salvar horário</Text>
                  )}
                </TouchableOpacity>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
      <Modal
        visible={isPasswordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsPasswordModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => setIsPasswordModalVisible(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View
                style={[styles.modalContent, { backgroundColor: colors.card }]}
              >
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Alterar Senha
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsPasswordModalVisible(false)}
                    style={styles.closeButton}
                  >
                    <Ionicons
                      name="close"
                      size={24}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                <ScrollView
                  style={styles.modalScroll}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                 scrollEnabled={!desktopWeb}>
                  {/* Senha Atual */}
                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>
                      Senha Atual
                    </Text>
                    <View
                      style={[
                        styles.passwordInput,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        value={currentPassword}
                        onChangeText={setCurrentPassword}
                        placeholder="Digite sua senha atual"
                        placeholderTextColor={colors.placeholder}
                        secureTextEntry={!showCurrentPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="password"
                        textContentType="password"
                      />
                      <TouchableOpacity
                        onPress={() =>
                          setShowCurrentPassword(!showCurrentPassword)
                        }
                        style={styles.eyeButton}
                      >
                        <Ionicons
                          name={showCurrentPassword ? "eye-off" : "eye"}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {/* Nova Senha */}
                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>
                      Nova Senha
                    </Text>
                    <View
                      style={[
                        styles.passwordInput,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        value={newPassword}
                        onChangeText={setNewPassword}
                        placeholder="Digite sua nova senha"
                        placeholderTextColor={colors.placeholder}
                        secureTextEntry={!showNewPassword}
                        autoCapitalize="none"
                        autoCorrect={false}
                        autoComplete="password-new"
                        textContentType="newPassword"
                      />
                      <TouchableOpacity
                        onPress={() => setShowNewPassword(!showNewPassword)}
                        style={styles.eyeButton}
                      >
                        <Ionicons
                          name={showNewPassword ? "eye-off" : "eye"}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                    <Text
                      style={[
                        styles.inputHint,
                        { color: colors.textSecondary },
                      ]}
                    >
                      Mínimo de 6 caracteres
                    </Text>
                  </View>

                  {/* Confirmar Nova Senha */}
                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>
                      Confirmar Nova Senha
                    </Text>
                    <View
                      style={[
                        styles.passwordInput,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        value={confirmPassword}
                        onChangeText={setConfirmPassword}
                        placeholder="Confirme sua nova senha"
                        autoCorrect={false}
                        autoComplete="password-new"
                        textContentType="newPassword"
                        placeholderTextColor={colors.placeholder}
                        secureTextEntry={!showConfirmPassword}
                        autoCapitalize="none"
                      />
                      <TouchableOpacity
                        onPress={() =>
                          setShowConfirmPassword(!showConfirmPassword)
                        }
                        style={styles.eyeButton}
                      >
                        <Ionicons
                          name={showConfirmPassword ? "eye-off" : "eye"}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  {passwordFeedback ? (
                    <Text style={{ color: colors.text, marginBottom: 12 }}>
                      {passwordFeedback}
                    </Text>
                  ) : null}
                  <View style={styles.modalButtons}>
                    <TouchableOpacity
                      style={[
                        styles.modalButton,
                        styles.cancelButton,
                        { borderColor: colors.border },
                      ]}
                      onPress={() => setIsPasswordModalVisible(false)}
                      disabled={isChangingPassword}
                    >
                      <Text
                        style={[
                          styles.cancelButtonText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Cancelar
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.confirmButton]}
                      onPress={handleChangePassword}
                      disabled={isChangingPassword}
                    >
                      {isChangingPassword ? (
                        <ActivityIndicator color="#fff" size="small" />
                      ) : (
                        <Text style={styles.confirmButtonText}>Alterar</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </ScrollView>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={isDeleteModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => !isDeletingAccount && setIsDeleteModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalOverlay}
            activeOpacity={1}
            onPress={() => !isDeletingAccount && setIsDeleteModalVisible(false)}
          >
            <TouchableOpacity
              activeOpacity={1}
              onPress={(e) => e.stopPropagation()}
            >
              <View
                style={[styles.modalContent, { backgroundColor: colors.card }]}
              >
                <View style={styles.modalHeader}>
                  <Text style={[styles.modalTitle, { color: colors.text }]}>
                    Confirmar exclusão
                  </Text>
                  <TouchableOpacity
                    onPress={() => setIsDeleteModalVisible(false)}
                    style={styles.closeButton}
                    disabled={isDeletingAccount}
                  >
                    <Ionicons
                      name="close"
                      size={24}
                      color={colors.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                <View style={styles.modalScroll}>
                  <Text
                    style={[
                      styles.deleteConfirmCopy,
                      { color: colors.textSecondary },
                    ]}
                  >
                    Digite sua senha para excluir permanentemente a conta.
                  </Text>
                  <View style={styles.inputGroup}>
                    <Text style={[styles.inputLabel, { color: colors.text }]}>
                      Senha
                    </Text>
                    <View
                      style={[
                        styles.passwordInput,
                        {
                          backgroundColor: colors.inputBackground,
                          borderColor: colors.border,
                        },
                      ]}
                    >
                      <TextInput
                        style={[styles.input, { color: colors.text }]}
                        value={deletePassword}
                        onChangeText={setDeletePassword}
                        placeholder="Sua senha atual"
                        placeholderTextColor={colors.placeholder}
                        secureTextEntry={!showDeletePassword}
                        autoCapitalize="none"
                        editable={!isDeletingAccount}
                      />
                      <TouchableOpacity
                        onPress={() => setShowDeletePassword(!showDeletePassword)}
                        style={styles.eyeButton}
                      >
                        <Ionicons
                          name={showDeletePassword ? "eye-off" : "eye"}
                          size={20}
                          color={colors.textSecondary}
                        />
                      </TouchableOpacity>
                    </View>
                  </View>

                  <View style={styles.modalButtons}>
                    <TouchableOpacity
                      style={[
                        styles.modalButton,
                        styles.cancelButton,
                        { borderColor: colors.border },
                      ]}
                      onPress={() => setIsDeleteModalVisible(false)}
                      disabled={isDeletingAccount}
                    >
                      <Text
                        style={[
                          styles.cancelButtonText,
                          { color: colors.textSecondary },
                        ]}
                      >
                        Cancelar
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.modalButton, styles.deleteConfirmButton]}
                      onPress={handleConfirmDeleteAccount}
                      disabled={isDeletingAccount}
                    >
                      {isDeletingAccount ? (
                        <ActivityIndicator color="#fff" size="small" />
                      ) : (
                        <Text style={styles.confirmButtonText}>Excluir</Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </KeyboardAvoidingView>
      </Modal>
          </DesktopPageCanvas>
</Layout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 20,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 12,
    marginLeft: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  sectionCard: {
    borderRadius: 16,
    overflow: "hidden",
    borderWidth: 1,
  },
  settingItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 16,
  },
  settingIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  settingContent: {
    flex: 1,
  },
  settingTitle: {
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 2,
  },
  settingSubtitle: {
    fontSize: 13,
  },
  divider: {
    height: 1,
    marginLeft: 76,
  },
  logoutButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 16,
    gap: 12,
  },
  logoutText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FF008A",
  },
  deleteAccountButton: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    gap: 14,
  },
  deleteAccountText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#FF008A",
    marginBottom: 2,
  },
  deleteAccountHint: {
    fontSize: 12,
  },
  deleteConfirmCopy: {
    fontSize: 14,
    marginBottom: 16,
    lineHeight: 20,
  },
  deleteConfirmButton: {
    backgroundColor: "#FF008A",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalContent: {
    width: "90%",
    maxWidth: 400,
    borderRadius: 20,
    maxHeight: "80%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 20,
    paddingBottom: 16,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  closeButton: {
    padding: 4,
  },
  modalScroll: {
    paddingHorizontal: 20,
    paddingBottom: 20,
  },
  inputGroup: {
    marginBottom: 20,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  passwordInput: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 16,
  },
  eyeButton: {
    padding: 8,
  },
  inputHint: {
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
    marginBottom: 20,
  },
  modalButton: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
    minHeight: 48,
  },
  cancelButton: {
    borderWidth: 1,
  },
  cancelButtonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  confirmButton: {
    backgroundColor: "#B900FF",
  },
  confirmButtonText: {
    fontSize: 16,
    fontWeight: "600",
    color: "#fff",
  },
  optionButtonSmall: {
    borderWidth: 1,
    borderColor: "#333",
    borderRadius: 12,
    padding: 12,
    backgroundColor: "#1f1f1f",
    marginBottom: 8,
  },
  optionSelectedSmall: {
    borderColor: "#B900FF",
    backgroundColor: "rgba(140,82,255,0.06)",
  },
  optionTitleSmall: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 2,
  },
  optionTextSmall: {
    fontSize: 12,
    marginBottom: 4,
  },
  saveButton: {
    marginTop: 8,
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "#B900FF",
    alignItems: "center",
    justifyContent: "center",
    minHeight: 44,
  },
  saveButtonDisabled: {
    opacity: 0.5,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 15,
    fontWeight: "700",
  },
});

export default SettingsScreen;
