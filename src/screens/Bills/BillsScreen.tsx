/**
 * Tela de Contas a Pagar
 */

import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Pressable,
  Animated,
  Modal,
  TextInput,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { Layout } from "../../components/Layout/Layout";
import { useAuth } from "../../contexts/AuthContext";
import { useTheme } from "../../contexts/ThemeContext";
import { useNavigation } from "../../routes/NavigationContext";
import {
  DECIMAL_INPUT_KEYBOARD,
  formatCurrency,
  sanitizeDecimalInput,
} from "../../utils/currencyUtils";
import {
  createBill,
  getBills,
  updateBill,
  markBillAsPaid,
  markBillAsUnpaid,
  deleteBill,
  updateOverdueBills,
} from "../../services/billServices";
import { planningServices } from "../../services/planningServices";
import { isPayablePlanningBill } from "../../types/planning";
import {
  clientSeesOverdueHighlight,
  openObligationDueDate,
} from "../../utils/planningBillRules";
import expenseServices from "../../services/expenseServices";
import {
  scheduleBillNotification,
  cancelBillNotification,
  requestNotificationPermissions,
  syncBillNotifications,
} from "../../services/notificationServices";
import { Bill } from "../../types/bill";
import { classifyDueDate } from "../../utils/dueDateFromDay";
import ConfirmDeleteModal from "../../components/ui/ConfirmDeleteModal";
import { creditCardServices } from "../../services/creditCardServices";
import { CreditCard } from "../../types/creditCard";
import { ActingForClientBanner } from "../../components/Staff/ActingForClientBanner";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDesktopWeb } from "../../utils/desktopWeb";
import { DesktopPageCanvas } from "../../components/Layout/DesktopPage";
import { QUICK_ACTION_DOCK_HEIGHT } from "../../components/Navigation/QuickActionDock";

export const BillsScreen = () => {

  const desktopWeb = useDesktopWeb();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors } = useTheme();
  const { currentScreen, navigate, params } = useNavigation() as any;
  const clientId = String(params?.clientId || "");
  const isConsultorManagingClient =
    !!clientId &&
    (user?.role === "consultor" ||
      user?.role === "supervisor" ||
      user?.role === "admin" ||
      user?.isAdmin);
  const billsOwnerId = isConsultorManagingClient ? clientId : user?.id || "";
  const usePlanningBills =
    user?.role === "user" ||
    user?.role === "cliente_premium" ||
    isConsultorManagingClient;
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  // Estados
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [isModalVisible, setIsModalVisible] = useState(false);
  const [isDeleteModalVisible, setIsDeleteModalVisible] = useState(false);
  const [billToDelete, setBillToDelete] = useState<Bill | null>(null);
  const [isPayModalVisible, setIsPayModalVisible] = useState(false);
  const [billToPay, setBillToPay] = useState<Bill | null>(null);
  const [expectedPayBill, setExpectedPayBill] = useState<Bill | null>(null);
  const [unpaidConfirmBill, setUnpaidConfirmBill] = useState<Bill | null>(null);
  const [payHow, setPayHow] = useState<"cash" | "credit_card">("cash");
  const [payCards, setPayCards] = useState<CreditCard[]>([]);
  const [payCardId, setPayCardId] = useState("");
  const [paying, setPaying] = useState(false);
  const [filter, setFilter] = useState<"all" | "pending" | "paid" | "overdue">(
    "all",
  );
  const [isPlanningSource, setIsPlanningSource] = useState(false);

  // Form estados
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [billRecurring, setBillRecurring] = useState(false);
  const [formPaymentMethod, setFormPaymentMethod] = useState<
    "cash" | "debit_card" | "credit_card" | "pix"
  >("cash");
  const [saving, setSaving] = useState(false);

  const normalizePaymentMethodForExpense = (
    raw?: string,
  ): "cash" | "debit_card" | "credit_card" | "pix" | "other" => {
    const normalized = String(raw || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (
      normalized.includes("debito") ||
      normalized.includes("debit")
    ) {
      return "debit_card";
    }
    if (
      normalized.includes("credito") ||
      normalized.includes("credit") ||
      normalized.includes("card") ||
      normalized.includes("cart")
    ) {
      return "credit_card";
    }
    if (normalized.includes("pix")) return "pix";
    if (normalized.includes("cash") || normalized.includes("dinheiro")) {
      return "cash";
    }
    return "cash";
  };

  const isCreditPaymentMethod = (raw?: string) =>
    normalizePaymentMethodForExpense(raw) === "credit_card";

  const getPlannedPayGroupLabel = (raw?: string) =>
    isCreditPaymentMethod(raw) ? "cartão de crédito" : "dinheiro";

  const getPaymentMethodDisplay = (raw?: string) => {
    const value = String(raw || "")
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    if (value.includes("split")) {
      return {
        label: "Cartão + Dinheiro/Pix",
        icon: "swap-horizontal-outline" as const,
      };
    }
    if (value.includes("debito") || value.includes("debit")) {
      return { label: "Débito", icon: "card-outline" as const };
    }
    if (
      value.includes("credito") ||
      value.includes("credit") ||
      value.includes("card") ||
      value.includes("cart")
    ) {
      return { label: "Cartão de crédito", icon: "card" as const };
    }
    if (value.includes("pix")) {
      return { label: "PIX", icon: "flash-outline" as const };
    }
    if (value.includes("cash") || value.includes("dinheiro")) {
      return { label: "Dinheiro", icon: "cash-outline" as const };
    }
    return { label: "Não informado", icon: "help-circle-outline" as const };
  };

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

  useEffect(() => {
    if (currentScreen === "Bills" && user && billsOwnerId) {
      loadBills();
      if (!isConsultorManagingClient) {
        requestNotificationPermissions();
      }
    }
  }, [currentScreen, user, billsOwnerId, isConsultorManagingClient]);

  const getPlanningBillStatus = (
    bill: any,
    cycleStartedAt?: Date | null,
  ): Bill["status"] => {
    const paidAt = bill?.paidDate
      ? typeof bill.paidDate?.toDate === "function"
        ? bill.paidDate.toDate()
        : new Date(bill.paidDate)
      : null;
    const paidAtValid = paidAt && !isNaN(paidAt.getTime()) ? paidAt : null;
    const paidInCurrentCycle =
      Boolean(paidAtValid) &&
      (!cycleStartedAt ||
        paidAtValid!.getTime() >= new Date(cycleStartedAt).getTime());

    if (paidInCurrentCycle) {
      return "paid";
    }

    const rawDueDate = bill?.dueDate;
    const storedDue =
      rawDueDate && typeof rawDueDate?.toDate === "function"
        ? rawDueDate.toDate()
        : rawDueDate instanceof Date
          ? rawDueDate
          : null;
    if (
      clientSeesOverdueHighlight(
        {
          dueDay: bill?.dueDay,
          dueDate: storedDue,
          status: paidInCurrentCycle ? "paid" : "pending",
          paidDate: paidInCurrentCycle ? paidAtValid : null,
          inactive: bill?.inactive,
        },
        new Date(),
      )
    ) {
      return "overdue";
    }

    return "pending";
  };

  const loadBills = async () => {
    if (!user || !billsOwnerId) return;

    try {
      // Só bloqueia a tela no 1º load. Reload com modal aberto não desmonta o modal.
      if (!hasLoadedOnce) {
        setLoading(true);
      }
      if (usePlanningBills) {
        setIsPlanningSource(true);

        await planningServices.syncOverduePlanningBills(billsOwnerId);

        let planning = await planningServices.getPlanning(billsOwnerId);

        if (
          !planning &&
          user.consultantId &&
          !isConsultorManagingClient
        ) {
          if (__DEV__) {
            console.log("[BILLS] planning não existe, criando um vazio", {
              userId: billsOwnerId,
              consultantId: user.consultantId,
            });
          }
          try {
            await planningServices.savePlanning(user.consultantId, billsOwnerId, {
              consultantId: user.consultantId,
            } as any);
            planning = await planningServices.getPlanning(billsOwnerId);
          } catch (e) {
            console.warn("[BILLS] erro ao criar planning básico", e);
          }
        }

        if (__DEV__) {
          console.log("[BILLS] loadBills planning-source", {
            userId: billsOwnerId,
            role: user.role,
            isConsultorManagingClient,
            planningExists: !!planning,
            billsCount: planning?.bills?.length || 0,
            expectedExpensesCount: planning?.expectedExpenses?.length || 0,
            planning: planning
              ? {
                  id: planning.id,
                  consultantId: planning.consultantId,
                  bills: planning.bills?.map((b) => ({
                    id: b.id,
                    name: b.name,
                    amount: b.amount,
                  })),
                  expectedExpenses: planning.expectedExpenses?.map((e) => ({
                    id: e.id,
                    source: e.source,
                    amount: e.amount,
                  })),
                }
              : "NO_PLANNING",
          });
        }
        const cycleStartedAt = planning?.consumoModeradoCycleStartedAt
          ? new Date(planning.consumoModeradoCycleStartedAt)
          : null;
        const mapping_result = { mapped: 0, expectedExpenses: 0 };
        const mapped = (planning?.bills || [])
          .filter(isPayablePlanningBill)
          .filter((b) => isConsultorManagingClient || b.inactive !== true)
          .map((b) => {
          mapping_result.mapped++;
          const obligationDate = openObligationDueDate({
            dueDay: b.dueDay,
            dueDate: b.dueDate || null,
            status: b.status,
            paidDate: b.paidDate || null,
            inactive: b.inactive,
          });
          const status = getPlanningBillStatus(b, cycleStartedAt);
          return {
            id: b.id!,
            userId: billsOwnerId,
            title: b.name,
            description: b.notes,
            amount: b.amount,
            paymentMethod: b.paymentMethod as any,
            dueDate: obligationDate || undefined,
            dueDay: b.dueDay,
            status,
            paidDate: status === "paid" ? b.paidDate : undefined,
            notificationId: undefined,
            createdAt: b.createdAt || new Date(),
            updatedAt: b.updatedAt || new Date(),
            inactive: b.inactive === true,
            markedOverdue: b.markedOverdue === true,
            recurring: b.recurring === true,
          } as Bill;
        });

        // Mapear gastos esperados pontuais (somente contas, sem acompanhamento diário)
        let paidSourceBillIds = new Set<string>();
        try {
          paidSourceBillIds =
            await expenseServices.getPaidSourceBillIds(billsOwnerId);
        } catch (paidIdsErr) {
          console.warn(
            "[BILLS] erro ao carregar pagamentos de gastos esperados:",
            paidIdsErr,
          );
        }

        const todayForExpected = new Date();
        todayForExpected.setHours(0, 0, 0, 0);

        const mappedExpectedExpenses = (planning?.expectedExpenses || [])
          .filter(isPayablePlanningBill)
          .map((exp) => {
            mapping_result.expectedExpenses++;
            // Usar o expectedMonth para calcular uma data estimada
            let dueDate = new Date();
            if (exp.expectedMonth) {
              const [year, month] = exp.expectedMonth.split("-");
              if (year && month) {
                dueDate = new Date(parseInt(year), parseInt(month) - 1, 1);
              }
            }
            dueDate.setHours(0, 0, 0, 0);

            const isPaid = Boolean(exp.id && paidSourceBillIds.has(exp.id));
            const status: Bill["status"] = isPaid
              ? "paid"
              : dueDate < todayForExpected
                ? "overdue"
                : "pending";

            return {
              id: exp.id!,
              userId: billsOwnerId,
              title: exp.source || "Gasto Esperado",
              description: exp.notes,
              amount: exp.amount,
              paymentMethod: exp.paymentMethod as any,
              dueDate,
              status,
              paidDate: isPaid ? new Date() : undefined,
              notificationId: undefined,
              createdAt: exp.createdAt || new Date(),
              updatedAt: exp.updatedAt || new Date(),
              _isExpectedExpense: true as any,
            } as Bill;
          });

        // Mesclar bills e expected expenses
        if (__DEV__) {
          console.log("[BILLS] setting bills state", {
            mappingResult: mapping_result,
            billsToSet: mapped.length,
            expectedExpensesToSet: mappedExpectedExpenses.length,
            totalCount: mapped.length + mappedExpectedExpenses.length,
            bills: mapped.map((b) => ({
              id: b.id,
              title: b.title,
              amount: b.amount,
            })),
            expectedExpenses: mappedExpectedExpenses.map((e) => ({
              id: e.id,
              title: e.title,
              amount: e.amount,
            })),
          });
        }
        const mergedPlanningBills = [...mapped, ...mappedExpectedExpenses];

        // Contas criadas diretamente na coleção `bills` (legado / antes do fix)
        try {
          const directBills = await getBills(billsOwnerId);
          const planningIds = new Set(
            mergedPlanningBills.map((billItem) => billItem.id),
          );
          for (const directBill of directBills) {
            if (planningIds.has(directBill.id)) continue;
            mergedPlanningBills.push({
              ...directBill,
              _fromDirectCollection: true,
            } as Bill);
          }
        } catch (directErr) {
          console.warn("[BILLS] erro ao mesclar contas diretas:", directErr);
        }

        setBills(mergedPlanningBills);
        if (!isConsultorManagingClient) {
          void syncBillNotifications(mergedPlanningBills).catch((err) => {
            console.log("[BILLS] erro ao sincronizar notificações:", err);
          });
        }
      } else {
        setIsPlanningSource(false);
        if (__DEV__) {
          console.log("[BILLS] loadBills direct bills source", {
            userId: billsOwnerId,
            role: user.role,
          });
        }
        await updateOverdueBills(user.id);
        const data = await getBills(user.id);
        if (__DEV__) {
          console.log("[BILLS] direct bills loaded", {
            count: data.length,
            statuses: data.map((b) => ({
              id: b.id,
              status: b.status,
              dueDate: b.dueDate,
            })),
          });
        }
        setBills(data);
        void syncBillNotifications(data).catch((err) => {
          console.log("[BILLS] erro ao sincronizar notificações:", err);
        });
      }
    } catch (error) {
      console.error("Erro ao carregar contas:", error);
      Alert.alert("Erro", "Não foi possível carregar as contas");
    } finally {
      setLoading(false);
      setHasLoadedOnce(true);
    }
  };

  const parseDueDateInput = (raw: string): Date | null => {
    const parts = raw.trim().split("/").filter(Boolean);
    if (parts.length === 1) {
      const day = parseInt(parts[0], 10);
      if (!Number.isFinite(day) || day < 1 || day > 31) return null;
      return openObligationDueDate({ dueDay: day });
    }
    if (parts.length === 3) {
      const due = new Date(
        parseInt(parts[2], 10),
        parseInt(parts[1], 10) - 1,
        parseInt(parts[0], 10),
      );
      return isNaN(due.getTime()) ? null : due;
    }
    return null;
  };

  const handleCreateBill = async () => {
    if (!user || !title || !amount) {
      Alert.alert("Erro", "Preencha nome e valor");
      return;
    }

    try {
      setSaving(true);

      const dueText = dueDate.trim();
      const dueDateObj = dueText ? parseDueDateInput(dueText) : null;
      if (dueText && !dueDateObj) {
        Alert.alert(
          "Erro",
          "Data inválida. Informe só o dia (ex.: 13) ou DD/MM/YYYY",
        );
        return;
      }
      if (!isPlanningSource && !dueDateObj) {
        Alert.alert("Erro", "Informe o vencimento");
        return;
      }

      const amountValue = parseFloat(
        amount.replace(/[^0-9.,]/g, "").replace(",", "."),
      );

      const newBill = isPlanningSource
        ? await (async () => {
            const dueFields = dueDateObj
              ? { dueDay: dueDateObj.getDate(), dueDate: dueDateObj }
              : {};
            const created = isConsultorManagingClient
              ? await planningServices.addBill(user.id, billsOwnerId, {
                  name: title,
                  amount: amountValue,
                  notes: description || undefined,
                  paymentMethod: formPaymentMethod,
                  recurring: billRecurring,
                  ...dueFields,
                } as any)
              : await planningServices.addBillByClient(billsOwnerId, {
                  name: title,
                  amount: amountValue,
                  notes: description || undefined,
                  paymentMethod: formPaymentMethod,
                  recurring: billRecurring,
                  ...dueFields,
                } as any);
            return {
              id: created.id!,
              userId: billsOwnerId,
              title: created.name,
              description: created.notes,
              amount: created.amount,
              paymentMethod: formPaymentMethod,
              dueDate: dueDateObj || undefined,
              status: "pending" as const,
              createdAt: created.createdAt || new Date(),
              updatedAt: created.updatedAt || new Date(),
            } as Bill;
          })()
        : await createBill(billsOwnerId, {
            title,
            description: description || undefined,
            amount: amountValue,
            paymentMethod: formPaymentMethod,
            dueDate: dueDateObj as Date,
          });

      if (!isPlanningSource && dueDateObj) {
        const notificationId = await scheduleBillNotification(
          newBill.id,
          title,
          amountValue,
          dueDateObj,
        );

        if (notificationId) {
          await updateBill(newBill.id, { notificationId });
        }
      }

      Alert.alert("Sucesso", "Conta cadastrada com sucesso!");
      setIsModalVisible(false);
      resetForm();
      loadBills();
    } catch (error) {
      console.error("Erro ao criar conta:", error);
      Alert.alert("Erro", "Não foi possível criar a conta");
    } finally {
      setSaving(false);
    }
  };

  const markBillPaidAfterExpense = async (bill: Bill) => {
    if ((bill as any)._isExpectedExpense) {
      return;
    }

    try {
      if (isConsultorManagingClient) {
        await planningServices.markBillAsPaidByConsultor(
          user!.id,
          billsOwnerId,
          bill.id,
        );
        return;
      }

      await planningServices.markBillAsPaidByClient(billsOwnerId, bill.id);
    } catch {
      await markBillAsPaid(bill.id);
    }
    await cancelBillNotification(bill.id);
  };

  const handleMarkAsPaid = async (bill: Bill) => {
    if ((bill as any)._isExpectedExpense) {
      setExpectedPayBill(bill);
      return;
    }

    const plannedCard = isCreditPaymentMethod(bill.paymentMethod);
    setBillToPay(bill);
    setPayHow(plannedCard ? "credit_card" : "cash");
    setPayCardId("");
    setIsPayModalVisible(true);

    creditCardServices
      .getCreditCards(billsOwnerId)
      .then((cards) => {
        const active = cards.filter((card) => card.isActive !== false);
        setPayCards(active);
        if (plannedCard && active.length === 1) {
          setPayCardId(active[0].id);
        }
      })
      .catch(() => setPayCards([]));
  };

  const closeExpectedPayModal = () => {
    setExpectedPayBill(null);
  };

  const goToExpectedExpensePayment = () => {
    if (!expectedPayBill) return;
    const bill = expectedPayBill;
    setExpectedPayBill(null);
    navigate("AddExpense", {
      prefillExpenseType: "bill",
      prefillBillId: bill.id,
      prefillDate: new Date().toISOString(),
      prefillDescription: bill.title,
      returnTo: "Bills",
    });
  };

  const closePayModal = () => {
    setIsPayModalVisible(false);
    setBillToPay(null);
    setPayCardId("");
    setPaying(false);
  };

  const confirmPayBill = async () => {
    if (!billToPay || paying) return;

    if (payHow === "credit_card" && !payCardId) {
      Alert.alert("Cartão", "Selecione o cartão usado no pagamento.");
      return;
    }

    try {
      setPaying(true);

      await expenseServices.createExpense(billsOwnerId, {
        value: Number(billToPay.amount) || 0,
        description: billToPay.title,
        date: new Date(),
        category: "Conta",
        paymentMethod: payHow,
        sourceBillId: billToPay.id,
        ...(payHow === "credit_card" && payCardId ? { cardId: payCardId } : {}),
      });

      await markBillPaidAfterExpense(billToPay);
      closePayModal();
      loadBills();
    } catch (error) {
      console.error("[BILLS] Erro ao marcar conta como paga:", error);
      Alert.alert("Erro", "Não foi possível marcar como paga");
      setPaying(false);
    }
  };

  const handleDeleteBill = async (bill: Bill) => {
    if ((bill as any)._isExpectedExpense && !isConsultorManagingClient) {
      return Alert.alert(
        "Ação não permitida",
        "Gastos esperados são gerenciados pelo consultor e não podem ser excluídos. Solicite ao consultor para remover esta conta.",
      );
    }

    setBillToDelete(bill);
    setIsDeleteModalVisible(true);
  };

  const confirmDelete = async () => {
    if (!billToDelete || !user) return;
    try {
      setSaving(true);

      if ((billToDelete as any)._isExpectedExpense) {
        await planningServices.deleteExpectedExpense(
          user.id,
          billsOwnerId,
          billToDelete.id,
        );
      } else if ((billToDelete as any)._fromDirectCollection) {
        await cancelBillNotification(billToDelete.id);
        await deleteBill(billToDelete.id);
      } else if (isConsultorManagingClient) {
        await planningServices.deleteBill(
          user.id,
          billsOwnerId,
          billToDelete.id,
        );
      } else if (isPlanningSource) {
        await planningServices.deleteBillByClient(billsOwnerId, billToDelete.id);
      } else {
        await cancelBillNotification(billToDelete.id);
        await deleteBill(billToDelete.id);
      }

      setIsDeleteModalVisible(false);
      setBillToDelete(null);
      loadBills();
    } catch (error) {
      console.error("[BILLS] Erro ao excluir conta:", error);
      Alert.alert("Erro", "Não foi possível excluir a conta");
    } finally {
      setSaving(false);
    }
  };

  const handleMarkAsUnpaid = async (bill: Bill) => {
    setUnpaidConfirmBill(bill);
  };

  const closeUnpaidConfirmModal = () => {
    setUnpaidConfirmBill(null);
  };

  const confirmMarkAsUnpaid = async () => {
    const bill = unpaidConfirmBill;
    if (!bill) return;

    setUnpaidConfirmBill(null);

    try {
      if ((bill as any)._isExpectedExpense) {
        await expenseServices.deleteExpenseBySourceBillId(
          billsOwnerId,
          bill.id,
        );
        loadBills();
        return;
      }

      if (isPlanningSource) {
        await planningServices.markBillAsUnpaidByClient(
          billsOwnerId,
          bill.id,
        );
      } else {
        await markBillAsUnpaid(bill.id);
        await scheduleBillNotification(
          bill.id,
          bill.title,
          Number(bill.amount) || 0,
          new Date(bill.dueDate),
        );
      }

      const removedExpense =
        await expenseServices.deleteExpenseBySourceBillId(
          billsOwnerId,
          bill.id,
        );

      if (!removedExpense) {
        console.log(
          "[BILLS] nenhum gasto vinculado foi encontrado para remover",
          {
            billId: bill.id,
          },
        );
      }

      loadBills();
    } catch (error) {
      Alert.alert("Erro", "Não foi possível marcar como não paga");
    }
  };

  const cancelDelete = () => {
    setIsDeleteModalVisible(false);
    setBillToDelete(null);
  };

  const resetForm = () => {
    setTitle("");
    setDescription("");
    setAmount("");
    setDueDate("");
    setFormPaymentMethod("cash");
  };

  const handleDateChange = (text: string) => {
    // Remover todos os caracteres não numéricos
    const numbers = text.replace(/[^0-9]/g, "");

    // Se está vazio, limpar o campo
    if (numbers.length === 0) {
      setDueDate("");
      return;
    }

    // Aplicar máscara DD/MM/YYYY
    let formatted = "";

    if (numbers.length <= 2) {
      formatted = numbers;
    } else if (numbers.length <= 4) {
      formatted = numbers.substring(0, 2) + "/" + numbers.substring(2);
    } else {
      formatted =
        numbers.substring(0, 2) +
        "/" +
        numbers.substring(2, 4) +
        "/" +
        numbers.substring(4, 8);
    }

    setDueDate(formatted);
  };

  const getFilteredBills = () => {
    if (filter === "all") return bills;
    return bills.filter((bill) => bill.status === filter);
  };

  const formatDate = (date: Date): string => {
    const d = new Date(date);
    const day = d.getDate().toString().padStart(2, "0");
    const month = (d.getMonth() + 1).toString().padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  };

  const getStatusColor = (status: string, dueDate?: Date) => {
    if (status === "paid") return colors.success;
    if (status === "overdue") return colors.danger;
    if (dueDate && classifyDueDate(dueDate) === "due_today") return "#d97706";
    return colors.warning;
  };

  const getStatusLabel = (status: string, dueDate?: Date) => {
    if (status === "paid") return "Paga";
    if (status === "overdue") return "Vencida";
    if (!dueDate) return "Sem vencimento";
    if (classifyDueDate(dueDate) === "due_today") return "Vence hoje";
    return "A vencer";
  };

  const activeBills = bills.filter((bill) => !(bill as any).inactive);
  const filteredBills = getFilteredBills();
  const totalPending = activeBills
    .filter((b) => b.status === "pending")
    .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);
  const totalOverdue = activeBills
    .filter((b) => b.status === "overdue")
    .reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

  const screenTitle = isConsultorManagingClient
    ? "Contas do Cliente"
    : "Contas";
  const showBackButton = isConsultorManagingClient;
  const showSidebar = !isConsultorManagingClient;

  if (loading) {
    return (
      <Layout
        title={screenTitle}
        showBackButton={showBackButton}
        showSidebar={showSidebar}
      >
        <View
          style={[
            styles.loadingContainer,
            { backgroundColor: colors.background },
          ]}
        >
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={[styles.loadingText, { color: colors.text }]}>
            Carregando contas...
          </Text>
        </View>
      </Layout>
    );
  }

  return (
    <Layout
      title={screenTitle}
      showBackButton={showBackButton}
      showSidebar={showSidebar}
    >
      <DesktopPageCanvas>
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
          <ActingForClientBanner clientId={clientId} />
          {/* Resumo */}
          <View style={styles.summaryContainer}>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons name="time-outline" size={24} color={colors.warning} />
              <Text
                style={[styles.summaryLabel, { color: colors.textSecondary }]}
              >
                Pendentes
              </Text>
              <Text style={[styles.summaryValue, { color: colors.warning }]}>
                {formatCurrency(totalPending)}
              </Text>
            </View>
            <View
              style={[
                styles.summaryCard,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name="alert-circle-outline"
                size={24}
                color={colors.danger}
              />
              <Text
                style={[styles.summaryLabel, { color: colors.textSecondary }]}
              >
                Vencidas
              </Text>
              <Text style={[styles.summaryValue, { color: colors.danger }]}>
                {formatCurrency(totalOverdue)}
              </Text>
            </View>
          </View>

          {/* Filtros */}
          <View style={styles.filterContainer}>
            {["all", "pending", "overdue", "paid"].map((f) => (
              <TouchableOpacity
                key={f}
                style={[
                  styles.filterButton,
                  { backgroundColor: colors.card, borderColor: colors.border },
                  filter === f && {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                ]}
                onPress={() => setFilter(f as any)}
              >
                <Text
                  numberOfLines={2}
                  ellipsizeMode="tail"
                  style={[
                    styles.filterButtonText,
                    { color: colors.text },
                    filter === f && { color: "#fff" },
                  ]}
                >
                  {f === "all"
                    ? "Todas"
                    : f === "pending"
                      ? "Pendentes"
                      : f === "overdue"
                        ? "Vencidas"
                        : "Pagas"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Lista de Contas */}
          {filteredBills.length === 0 ? (
            <View
              style={[
                styles.emptyContainer,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Ionicons
                name="receipt-outline"
                size={64}
                color={colors.textSecondary}
              />
              <Text style={[styles.emptyText, { color: colors.text }]}>
                Nenhuma conta{" "}
                {filter !== "all"
                  ? getStatusLabel(filter).toLowerCase()
                  : "cadastrada"}
              </Text>
            </View>
          ) : (
            filteredBills.map((bill) => (
              <View
                key={bill.id}
                style={[
                  styles.billCard,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <View style={styles.billHeader}>
                  <View style={styles.billInfo}>
                    <View
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 8,
                      }}
                    >
                      <Text style={[styles.billTitle, { color: colors.text }]}>
                        {bill.title}
                      </Text>
                      {(bill as any)._isExpectedExpense && (
                        <View
                          style={{
                            backgroundColor: "#B900FF40",
                            paddingHorizontal: 8,
                            paddingVertical: 2,
                            borderRadius: 4,
                          }}
                        >
                          <Text
                            style={{
                              color: "#B900FF",
                              fontSize: 11,
                              fontWeight: "600",
                            }}
                          >
                            Esperado
                          </Text>
                        </View>
                      )}
                    </View>
                    {bill.description && (
                      <Text
                        style={[
                          styles.billDescription,
                          { color: colors.textSecondary },
                        ]}
                      >
                        {bill.description}
                      </Text>
                    )}
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      { backgroundColor: `${getStatusColor(bill.status, bill.dueDate)}20` },
                    ]}
                  >
                    <Text
                      style={[
                        styles.statusText,
                        { color: getStatusColor(bill.status, bill.dueDate) },
                      ]}
                    >
                      {getStatusLabel(bill.status, bill.dueDate)}
                    </Text>
                  </View>
                  {isConsultorManagingClient && (bill as any).markedOverdue ? (
                    <Text style={{ color: "#b45309", fontWeight: "700" }}>
                      Já vencida
                    </Text>
                  ) : null}
                  {isConsultorManagingClient && (bill as any).inactive ? (
                    <Text style={{ color: colors.textSecondary, fontWeight: "700" }}>
                      Inativa
                    </Text>
                  ) : null}
                </View>

                <View style={styles.billDetails}>
                  <View style={styles.billDetailItem}>
                    <Ionicons
                      name="cash-outline"
                      size={16}
                      color={colors.textSecondary}
                    />
                    <Text style={[styles.billAmount, { color: colors.text }]}>
                      {formatCurrency(bill.amount)}
                    </Text>
                  </View>
                  <View style={styles.billDetailItem}>
                    <Ionicons
                      name="calendar-outline"
                      size={16}
                      color={colors.textSecondary}
                    />
                    <Text
                      style={[styles.billDate, { color: colors.textSecondary }]}
                    >
                      {bill.dueDate
                        ? `Vence ${formatDate(bill.dueDate)}`
                        : "Sem vencimento"}
                    </Text>
                  </View>
                  <View style={styles.billDetailItem}>
                    <Ionicons
                      name={getPaymentMethodDisplay(bill.paymentMethod).icon}
                      size={16}
                      color={colors.textSecondary}
                    />
                    <Text
                      style={[styles.billDate, { color: colors.textSecondary }]}
                    >
                      {getPaymentMethodDisplay(bill.paymentMethod).label}
                    </Text>
                  </View>
                </View>

                {isConsultorManagingClient && isPlanningSource && !(bill as any)._isExpectedExpense ? (
                  <View style={styles.billActions}>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: "#b45309" }]}
                      onPress={() =>
                        planningServices
                          .updateBill(user!.id, billsOwnerId, bill.id, {
                            markedOverdue: !(bill as any).markedOverdue,
                          } as any)
                          .then(() => loadBills())
                          .catch(() =>
                            Alert.alert("Erro", "Não foi possível atualizar a marcação"),
                          )
                      }
                    >
                      <Text style={styles.actionButtonText}>
                        {(bill as any).markedOverdue
                          ? "Retirar já vencida"
                          : "Já vencida"}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.actionButton, { backgroundColor: colors.primary }]}
                      onPress={() =>
                        planningServices
                          .updateBill(user!.id, billsOwnerId, bill.id, {
                            inactive: !(bill as any).inactive,
                          } as any)
                          .then(() => loadBills())
                          .catch(() =>
                            Alert.alert("Erro", "Não foi possível atualizar a conta"),
                          )
                      }
                    >
                      <Text style={styles.actionButtonText}>
                        {(bill as any).inactive ? "Reativar" : "Desativar"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : null}

                {(bill.status === "pending" || bill.status === "overdue") &&
                !(bill as any).inactive ? (
                  <View style={styles.billActions}>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        { backgroundColor: colors.success },
                      ]}
                      onPress={() => handleMarkAsPaid(bill)}
                    >
                      <Ionicons name="checkmark" size={20} color="#fff" />
                      <Text style={styles.actionButtonText}>Paga</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        { backgroundColor: colors.danger },
                      ]}
                      onPress={() => handleDeleteBill(bill)}
                    >
                      <Ionicons name="trash" size={20} color="#fff" />
                      <Text style={styles.actionButtonText}>Excluir</Text>
                    </TouchableOpacity>
                  </View>
                ) : bill.status === "paid" && !(bill as any).inactive ? (
                  <View style={styles.billActions}>
                    <TouchableOpacity
                      style={[
                        styles.actionButton,
                        { backgroundColor: colors.warning, flex: 1 },
                      ]}
                      onPress={() => handleMarkAsUnpaid(bill)}
                    >
                      <Ionicons name="refresh-outline" size={20} color="#fff" />
                      <Text style={styles.actionButtonText}>Não pago</Text>
                    </TouchableOpacity>
                  </View>
                ) : null}
              </View>
            ))
          )}
        </Animated.View>
      </ScrollView>

      {/* Botão Adicionar (acima da tab bar) */}
      <TouchableOpacity
        style={[
          styles.fab,
          {
            backgroundColor: colors.primary,
            bottom:
              QUICK_ACTION_DOCK_HEIGHT + Math.max(insets.bottom, 8) + 18,
          },
        ]}
        onPress={() => setIsModalVisible(true)}
      >
        <Ionicons name="add" size={22} color="#fff" />
      </TouchableOpacity>

      {/* Modal Adicionar Conta */}
      <Modal
        visible={isModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setIsModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          keyboardVerticalOffset={Platform.OS === "ios" ? 24 : 0}
          style={styles.modalOverlay}
        >
          {/* Backdrop irmão (não pai) do card: evita fechar ao tocar chips/opções no Android/web */}
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setIsModalVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
          />
          <View
            style={[styles.modalContent, { backgroundColor: colors.card }]}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Nova Conta
              </Text>
              <TouchableOpacity onPress={() => setIsModalVisible(false)}>
                <Ionicons
                  name="close"
                  size={24}
                  color={colors.textSecondary}
                />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              scrollEnabled={!desktopWeb}
            >
              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Título *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={title}
                  onChangeText={setTitle}
                  placeholder="Ex: Conta de Luz"
                  placeholderTextColor={colors.placeholder}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Descrição
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={description}
                  onChangeText={setDescription}
                  placeholder="Detalhes opcionais"
                  placeholderTextColor={colors.placeholder}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Valor *
                </Text>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={amount}
                  onChangeText={(text) => setAmount(sanitizeDecimalInput(text))}
                  placeholder="Ex: 150,00"
                  placeholderTextColor={colors.placeholder}
                  keyboardType={DECIMAL_INPUT_KEYBOARD}
                />
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Forma de pagamento *
                </Text>
                <View style={styles.paymentMethodsRow}>
                  {(
                    [
                      { id: "cash", label: "Dinheiro" },
                      { id: "pix", label: "PIX" },
                      { id: "debit_card", label: "Débito" },
                      { id: "credit_card", label: "Crédito" },
                    ] as const
                  ).map((method) => {
                    const active = formPaymentMethod === method.id;
                    return (
                      <TouchableOpacity
                        key={method.id}
                        style={[
                          styles.paymentMethodChip,
                          {
                            backgroundColor: colors.inputBackground,
                            borderColor: colors.border,
                          },
                          active && {
                            backgroundColor: colors.primary,
                            borderColor: colors.primary,
                          },
                        ]}
                        onPress={() => setFormPaymentMethod(method.id)}
                      >
                        <Text
                          style={[
                            styles.paymentMethodChipText,
                            { color: colors.text },
                            active && { color: "#fff" },
                          ]}
                        >
                          {method.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={styles.inputGroup}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Data de Vencimento
                </Text>
                <TouchableOpacity
                  style={{ marginBottom: 8 }}
                  onPress={() => setBillRecurring((current) => !current)}
                >
                  <Text style={{ color: colors.text }}>
                    {billRecurring ? "Recorrente: sim" : "Recorrente: não"}
                  </Text>
                </TouchableOpacity>
                <TextInput
                  style={[
                    styles.input,
                    {
                      backgroundColor: colors.inputBackground,
                      borderColor: colors.border,
                      color: colors.text,
                    },
                  ]}
                  value={dueDate}
                  onChangeText={handleDateChange}
                  placeholder="Dia ou DD/MM/YYYY"
                  placeholderTextColor={colors.placeholder}
                  keyboardType="numeric"
                  maxLength={10}
                />
              </View>

              <TouchableOpacity
                style={[
                  styles.saveButton,
                  { backgroundColor: colors.primary },
                ]}
                onPress={handleCreateBill}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.saveButtonText}>Cadastrar Conta</Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={isPayModalVisible}
        transparent
        animationType="fade"
        onRequestClose={closePayModal}
      >
        <View style={styles.payModalBackdrop}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={closePayModal}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
          />
          <View
            style={[styles.payModalCard, { backgroundColor: colors.card, zIndex: 1 }]}
          >
            <Text style={[styles.payModalTitle, { color: colors.text }]}>
              Como essa conta foi paga?
            </Text>
            <Text
              style={[styles.payModalMessage, { color: colors.textSecondary }]}
            >
              Essa conta foi prevista para pagar no{" "}
              {getPlannedPayGroupLabel(billToPay?.paymentMethod)}. Como ela foi
              paga?
            </Text>

            <View style={styles.payOptionsRow}>
              <TouchableOpacity
                style={[
                  styles.payOption,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                  },
                  payHow === "cash" && {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                ]}
                onPress={() => setPayHow("cash")}
              >
                <Text style={styles.payOptionEmoji}>💵</Text>
                <Text
                  style={[
                    styles.payOptionLabel,
                    { color: colors.text },
                    payHow === "cash" && { color: "#fff" },
                  ]}
                >
                  Dinheiro
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.payOption,
                  {
                    backgroundColor: colors.inputBackground,
                    borderColor: colors.border,
                  },
                  payHow === "credit_card" && {
                    backgroundColor: colors.primary,
                    borderColor: colors.primary,
                  },
                ]}
                onPress={() => setPayHow("credit_card")}
              >
                <Text style={styles.payOptionEmoji}>💳</Text>
                <Text
                  style={[
                    styles.payOptionLabel,
                    { color: colors.text },
                    payHow === "credit_card" && { color: "#fff" },
                  ]}
                >
                  Cartão
                </Text>
              </TouchableOpacity>
            </View>

            {payHow === "credit_card" ? (
              <View style={{ width: "100%", marginBottom: 16 }}>
                <Text style={[styles.inputLabel, { color: colors.text }]}>
                  Qual cartão?
                </Text>
                {payCards.length === 0 ? (
                  <Text
                    style={[
                      styles.payModalMessage,
                      { color: colors.danger, marginBottom: 0 },
                    ]}
                  >
                    Nenhum cartão cadastrado. Cadastre um cartão ou pague em
                    dinheiro.
                  </Text>
                ) : (
                  <View style={styles.paymentMethodsRow}>
                    {payCards.map((card) => {
                      const active = payCardId === card.id;
                      return (
                        <TouchableOpacity
                          key={card.id}
                          style={[
                            styles.paymentMethodChip,
                            {
                              backgroundColor: colors.inputBackground,
                              borderColor: colors.border,
                            },
                            active && {
                              backgroundColor: colors.primary,
                              borderColor: colors.primary,
                            },
                          ]}
                          onPress={() => setPayCardId(card.id)}
                        >
                          <Text
                            style={[
                              styles.paymentMethodChipText,
                              { color: colors.text },
                              active && { color: "#fff" },
                            ]}
                          >
                            {card.bank} ••••{card.last4}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </View>
            ) : null}

            <View style={styles.payActionsRow}>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  { backgroundColor: colors.inputBackground },
                ]}
                onPress={closePayModal}
                disabled={paying}
              >
                <Text style={[styles.payActionText, { color: colors.text }]}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  { backgroundColor: colors.success },
                ]}
                onPress={confirmPayBill}
                disabled={paying}
              >
                {paying ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={[styles.payActionText, { color: "#fff" }]}>
                    Confirmar
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Confirmação de Exclusão */}
      <ConfirmDeleteModal
        visible={isDeleteModalVisible}
        title="Excluir Conta"
        message={
          billToDelete
            ? `Excluir "${billToDelete.title}"? Esta ação não pode ser desfeita.`
            : undefined
        }
        confirmLabel="Excluir"
        cancelLabel="Cancelar"
        onConfirm={confirmDelete}
        onCancel={cancelDelete}
      />

      <Modal
        visible={!!expectedPayBill}
        transparent
        animationType="fade"
        onRequestClose={closeExpectedPayModal}
      >
        <View style={styles.payModalBackdrop}>
          <View
            style={[styles.payModalCard, { backgroundColor: colors.card }]}
          >
            <Text style={[styles.payModalTitle, { color: colors.text }]}>
              Gasto esperado
            </Text>
            <Text
              style={[styles.payModalMessage, { color: colors.textSecondary }]}
            >
              "{expectedPayBill?.title}" é um gasto esperado do planejamento.
              Registre o pagamento em Adicionar Gasto &gt; Conta.
            </Text>
            <View style={styles.payActionsRow}>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  {
                    backgroundColor: colors.inputBackground,
                    borderWidth: 1,
                    borderColor: colors.border,
                  },
                ]}
                onPress={closeExpectedPayModal}
              >
                <Text style={[styles.payActionText, { color: colors.text }]}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  { backgroundColor: colors.success },
                ]}
                onPress={goToExpectedExpensePayment}
              >
                <Text style={[styles.payActionText, { color: "#fff" }]}>
                  Ir para pagamento
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={!!unpaidConfirmBill}
        transparent
        animationType="fade"
        onRequestClose={closeUnpaidConfirmModal}
      >
        <View style={styles.payModalBackdrop}>
          <View
            style={[styles.payModalCard, { backgroundColor: colors.card }]}
          >
            <Text style={[styles.payModalTitle, { color: colors.text }]}>
              Confirmar ajuste
            </Text>
            <Text
              style={[styles.payModalMessage, { color: colors.textSecondary }]}
            >
              Marcar "{unpaidConfirmBill?.title}" como não paga?
            </Text>
            <View style={styles.payActionsRow}>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  {
                    backgroundColor: colors.inputBackground,
                    borderWidth: 1,
                    borderColor: colors.border,
                  },
                ]}
                onPress={closeUnpaidConfirmModal}
              >
                <Text style={[styles.payActionText, { color: colors.text }]}>
                  Cancelar
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.payActionButton,
                  { backgroundColor: colors.warning },
                ]}
                onPress={confirmMarkAsUnpaid}
              >
                <Text style={[styles.payActionText, { color: "#fff" }]}>
                  Confirmar
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
          </DesktopPageCanvas>
</Layout>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 16,
    fontSize: 16,
  },
  content: {
    padding: 20,
    paddingBottom: 100,
  },
  summaryContainer: {
    flexDirection: "row",
    gap: 12,
    marginBottom: 20,
  },
  summaryCard: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
    gap: 8,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "bold",
  },
  filterContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
    marginBottom: 20,
  },
  filterButton: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: "center",
    width: "48%",
    marginBottom: 8,
  },
  filterButtonText: {
    fontSize: 12,
    fontWeight: "600",
    textAlign: "center",
  },
  emptyContainer: {
    padding: 40,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: "center",
    gap: 16,
  },
  emptyText: {
    fontSize: 16,
    textAlign: "center",
  },
  billCard: {
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 12,
    gap: 12,
  },
  billHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  billInfo: {
    flex: 1,
    marginRight: 12,
  },
  billTitle: {
    fontSize: 16,
    fontWeight: "bold",
    marginBottom: 4,
  },
  billDescription: {
    fontSize: 14,
  },
  statusBadge: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 12,
  },
  statusText: {
    fontSize: 12,
    fontWeight: "600",
  },
  billDetails: {
    gap: 8,
  },
  billDetailItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  billAmount: {
    fontSize: 18,
    fontWeight: "bold",
  },
  billDate: {
    fontSize: 14,
  },
  billActions: {
    flexDirection: "row",
    gap: 8,
  },
  actionButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    padding: 12,
    borderRadius: 8,
    gap: 6,
  },
  actionButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  fab: {
    position: "absolute",
    right: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    justifyContent: "center",
    alignItems: "center",
    elevation: 6,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.28,
    shadowRadius: 6,
    zIndex: 30,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalContent: {
    width: "96%",
    maxWidth: 700,
    borderRadius: 16,
    padding: 20,
    maxHeight: "92%",
    minWidth: 320,
    zIndex: 1,
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: "bold",
  },
  inputGroup: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },
  input: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
  },
  paymentMethodsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  paymentMethodChip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
  },
  paymentMethodChipText: {
    fontSize: 13,
    fontWeight: "600",
  },
  saveButton: {
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 8,
  },
  saveButtonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "600",
  },
  payModalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  payModalCard: {
    width: "100%",
    maxWidth: 420,
    borderRadius: 16,
    padding: 20,
  },
  payModalTitle: {
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 8,
    textAlign: "center",
  },
  payModalMessage: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: "center",
    marginBottom: 16,
  },
  payOptionsRow: {
    flexDirection: "row",
    marginBottom: 16,
  },
  payOption: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 16,
    alignItems: "center",
    marginHorizontal: 4,
  },
  payOptionEmoji: {
    fontSize: 32,
    marginBottom: 8,
  },
  payOptionLabel: {
    fontSize: 14,
    fontWeight: "700",
  },
  payActionsRow: {
    flexDirection: "row",
  },
  payActionButton: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    marginHorizontal: 4,
  },
  payActionText: {
    fontSize: 14,
    fontWeight: "600",
  },
});

export default BillsScreen;
