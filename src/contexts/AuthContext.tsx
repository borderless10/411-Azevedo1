import React, {
  createContext,
  useState,
  useEffect,
  useContext,
  useMemo,
  useRef,
  ReactNode,
} from "react";
import { authServices } from "../services/authServices";
import { perfMark, perfMeasure } from "../utils/perfMarks";
import { userService } from "../services/userServices";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppState, Platform } from "react-native";
import { setWatchdogUser } from "../services/sessionWatchdog";
import { invalidateUserLiteCache } from "../services/userServices";
import { rankingCacheKey } from "../utils/rankingCache";
import { updateOverdueBills } from "../services/billServices";
import { User, LoginCredentials, RegisterCredentials, CoupleMember } from "../types/auth";
import {
  clearStoredCoupleMember,
  getStoredCoupleMember,
  isCoupleAccount,
  persistCoupleMember,
} from "../utils/coupleAccount";
import { setAppCurrency } from "../utils/currencyUtils";

/**
 * Interface do contexto de autenticação
 */
interface AuthContextData {
  user: User | null;
  loading: boolean;
  signIn: (credentials: LoginCredentials) => Promise<void>;
  signUp: (credentials: RegisterCredentials) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
  isAuthenticated: boolean;
  activeCoupleMember: CoupleMember | null;
  setActiveCoupleMember: (member: CoupleMember) => Promise<void>;
  clearActiveCoupleMember: () => Promise<void>;
  needsCoupleSelection: boolean;
}

/**
 * Contexto de autenticação
 */
export const AuthContext = createContext<AuthContextData>(
  {} as AuthContextData,
);

const PENDING_REAUTH_KEY = "@visao/pending-reauth";

/**
 * Props do Provider de autenticação
 */
interface AuthProviderProps {
  children: ReactNode;
}

/**
 * Provider de autenticação
 */
export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [activeCoupleMember, setActiveCoupleMemberState] =
    useState<CoupleMember | null>(null);
  const [coupleMemberHydrated, setCoupleMemberHydrated] = useState(false);
  const skipRestoreCoupleMemberRef = React.useRef(false);

  useEffect(() => {
    setAppCurrency(user?.currency || "BRL");
  }, [user?.currency]);

  const hydrateCoupleMember = async (
    nextUser: User | null,
    options?: { forcePicker?: boolean },
  ) => {
    if (!nextUser || !isCoupleAccount(nextUser)) {
      setActiveCoupleMemberState(null);
      setCoupleMemberHydrated(true);
      return;
    }

    if (options?.forcePicker) {
      await clearStoredCoupleMember(nextUser.id);
      setActiveCoupleMemberState(null);
      setCoupleMemberHydrated(true);
      return;
    }

    const stored = await getStoredCoupleMember(nextUser.id);
    setActiveCoupleMemberState(stored);
    setCoupleMemberHydrated(true);
  };

  const setActiveCoupleMember = async (member: CoupleMember) => {
    if (!user?.id) {
      setActiveCoupleMemberState(member);
      return;
    }
    await persistCoupleMember(user.id, member);
    setActiveCoupleMemberState(member);
  };

  const clearActiveCoupleMember = async () => {
    if (user?.id) {
      await clearStoredCoupleMember(user.id);
    }
    setActiveCoupleMemberState(null);
  };

  useEffect(() => {
    setWatchdogUser(user?.id || null);
  }, [user?.id]);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const subscription = AppState.addEventListener("change", (nextState) => {
      if (nextState === "background" || nextState === "inactive") {
        void AsyncStorage.setItem(PENDING_REAUTH_KEY, "1");
        return;
      }
      if (nextState === "active") {
        void AsyncStorage.setItem(PENDING_REAUTH_KEY, "0");
      }
    });

    return () => subscription.remove();
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    const startAuthListener = () => {
      perfMark("auth.start");
      unsubscribe = authServices.onAuthStateChange(async (firebaseUser) => {
      let resolvedUser = firebaseUser;
      if (firebaseUser) {
        try {
          const fullUserData = await userService.getUserById(firebaseUser.id);

          if (fullUserData) {
            if (fullUserData.isActive === false) {
              console.warn(
                "⚠️ Conta desativada detectada no onAuthStateChange, efetuando logout.",
              );
              try {
                await authServices.logout();
              } catch (e) {
                if (__DEV__)
                  console.log("Erro ao deslogar conta desativada:", e);
              }
              setUser(null);
              setLoading(false);
              return;
            }

            resolvedUser = { ...firebaseUser, ...fullUserData };
            setUser(resolvedUser);
          } else {
            // Fallback: procurar documento pelo email
            try {
              if (firebaseUser.email) {
                const byEmail = await userService.getUserByEmail(
                  firebaseUser.email,
                );
                if (byEmail) {
                  if (byEmail.isActive === false) {
                    console.warn(
                      "⚠️ Conta desativada encontrada por email no onAuthStateChange, efetuando logout.",
                    );
                    try {
                      await authServices.logout();
                    } catch (e) {
                      if (__DEV__)
                        console.log("Erro ao deslogar conta desativada:", e);
                    }
                    setUser(null);
                    setLoading(false);
                    return;
                  }

                  resolvedUser = { ...firebaseUser, ...byEmail };
                  setUser(resolvedUser);
                } else {
                  // Criar documento padrão
                  await userService.createUserDocument(firebaseUser.id, {
                    name: firebaseUser.name || "",
                    email: firebaseUser.email || "",
                  });
                  const newUserData = await userService.getUserById(
                    firebaseUser.id,
                  );
                  if (newUserData) {
                    resolvedUser = { ...firebaseUser, ...newUserData };
                    setUser(resolvedUser);
                  } else setUser(firebaseUser);
                }
              } else {
                // Sem email, criar documento padrão
                await userService.createUserDocument(firebaseUser.id, {
                  name: firebaseUser.name || "",
                  email: firebaseUser.email || "",
                });
                const newUserData = await userService.getUserById(
                  firebaseUser.id,
                );
                if (newUserData) {
                  resolvedUser = { ...firebaseUser, ...newUserData };
                  setUser(resolvedUser);
                } else setUser(firebaseUser);
              }
            } catch (emailErr) {
              if (__DEV__)
                console.log(
                  "Erro ao buscar usuário por email no onAuthStateChange:",
                  emailErr,
                );
              setUser(firebaseUser);
            }
          }
        } catch (error) {
          if (__DEV__) {
            console.log("Erro ao buscar dados do usuário:", error);
          }
          setUser(firebaseUser);
        }
      } else {
        setUser(null);
      }

      if (firebaseUser) {
        await hydrateCoupleMember(resolvedUser, {
          forcePicker: skipRestoreCoupleMemberRef.current,
        });
        skipRestoreCoupleMemberRef.current = false;
      } else {
        setActiveCoupleMemberState(null);
        setCoupleMemberHydrated(true);
      }

      // Disparar atualização de contas vencidas no cliente (não bloqueante)
      try {
        if (firebaseUser) {
          void updateOverdueBills(firebaseUser.id).catch((e) => {
            if (__DEV__) console.log("Erro ao atualizar contas vencidas:", e);
          });
        }
      } catch (err) {
        if (__DEV__) console.log("Erro ao disparar updateOverdueBills:", err);
      }

      setLoading(false);
      perfMeasure("auth.ready", "auth.start");
      });
    };

    const bootstrapAuth = async () => {
      if (Platform.OS !== "web") {
        try {
          const pendingReauth = await AsyncStorage.getItem(PENDING_REAUTH_KEY);
          if (pendingReauth === "1") {
            await AsyncStorage.setItem(PENDING_REAUTH_KEY, "0");
            try {
              await authServices.logout();
            } catch (error) {
              if (__DEV__) {
                console.log("Erro ao encerrar sessão pendente:", error);
              }
            }
          }
        } catch (error) {
          if (__DEV__) {
            console.log("Erro ao ler flag de reautenticação:", error);
          }
        }
      }

      startAuthListener();
    };

    void bootstrapAuth();

  return () => {
      unsubscribe?.();
    };
  }, []);

  /**
   * Função de login
   */
  const signIn = async (credentials: LoginCredentials): Promise<void> => {
    if (__DEV__) console.log("🟢 [AUTH CONTEXT] signIn chamado");
    if (__DEV__)
      console.log("🟢 [AUTH CONTEXT] Credentials:", {
        email: credentials.email,
        passwordLength: credentials.password.length,
      });
    try {
      skipRestoreCoupleMemberRef.current = true;
      // NOTA: não definir `loading` global aqui para evitar que o `Router`
      // volte a `null` enquanto a UI local está controlando o estado de carregamento.
      if (__DEV__)
        console.log("🟢 [AUTH CONTEXT] Chamando authServices.login...");
      const userData = await authServices.login(credentials);
      if (__DEV__)
        console.log("🟢 [AUTH CONTEXT] Login bem-sucedido, user:", userData);

      // Buscar dados completos do Firestore
      try {
        const fullUserData = await userService.getUserById(userData.id);
        if (fullUserData) {
          // Bloquear login se conta estiver desativada
          if (fullUserData.isActive === false) {
            // Desloga localmente e propaga erro para a UI
            try {
              await authServices.logout();
            } catch (e) {
              if (__DEV__) console.log("Erro ao deslogar conta desativada:", e);
            }
            throw { code: "auth/user-disabled", message: "Conta desativada" };
          }

          setUser({
            ...userData,
            ...fullUserData,
          });
        } else {
          // Fallback: procurar pelo email caso o documento não exista sob o uid
          try {
            if (userData.email) {
              const byEmail = await userService.getUserByEmail(userData.email);
              if (byEmail) {
                if (byEmail.isActive === false) {
                  try {
                    await authServices.logout();
                  } catch (e) {
                    if (__DEV__)
                      console.log(
                        "Erro ao deslogar conta desativada (fallback):",
                        e,
                      );
                  }
                  throw {
                    code: "auth/user-disabled",
                    message: "Conta desativada",
                  };
                }

                setUser({
                  ...userData,
                  ...byEmail,
                });
              } else {
                setUser(userData);
              }
            } else {
              setUser(userData);
            }
          } catch (fallbackErr) {
            if (__DEV__)
              console.log(
                "Erro ao executar fallback por email no signIn:",
                fallbackErr,
              );
            setUser(userData);
          }
        }
      } catch (error) {
        if (__DEV__) {
          console.log("Erro ao buscar dados do usuário no signIn:", error);
        }
        // Se houver erro ao buscar pelo ID (por exemplo permissões ou falha de rede),
        // tentar fallback por email. Se o fallback também falhar por exceção,
        // não permitir login silencioso — propagar o erro para a UI.
        try {
          if (userData.email) {
            const byEmail = await userService.getUserByEmail(userData.email);
            if (byEmail) {
              if (byEmail.isActive === false) {
                try {
                  await authServices.logout();
                } catch (e) {
                  if (__DEV__)
                    console.log(
                      "Erro ao deslogar conta desativada (fallback signIn):",
                      e,
                    );
                }
                throw {
                  code: "auth/user-disabled",
                  message: "Conta desativada",
                };
              }

              setUser({
                ...userData,
                ...byEmail,
              });
              // fallback succeeded, continuar
            } else {
              // Sem documento por email — não conseguimos confirmar status;
              // por segurança, bloquear login até que a leitura seja possível.
              throw {
                code: "auth/user-data-unavailable",
                message:
                  "Não foi possível verificar o status da conta. Tente novamente mais tarde.",
              };
            }
          } else {
            // Sem email disponível para fallback — bloquear login
            throw {
              code: "auth/user-data-unavailable",
              message:
                "Não foi possível verificar o status da conta. Tente novamente mais tarde.",
            };
          }
        } catch (fallbackErr) {
          if (__DEV__) {
            console.log("Erro no fallback por email no signIn:", fallbackErr);
          }
          throw fallbackErr;
        }
      }

      if (__DEV__)
        console.log("🟢 [AUTH CONTEXT] Estado do usuário atualizado");
      // Disparar atualização de contas vencidas no cliente após login (não bloqueante)
      try {
        if (userData && userData.id) {
          void updateOverdueBills(userData.id).catch((e) => {
            if (__DEV__)
              console.log("Erro ao atualizar contas vencidas (signIn):", e);
          });
        }
      } catch (err) {
        if (__DEV__)
          console.log("Erro ao disparar updateOverdueBills (signIn):", err);
      }
    } catch (error: any) {
      if (__DEV__) {
        console.log("❌ [AUTH CONTEXT] Erro ao fazer login:", {
          error,
          code: error?.code,
          message: error?.message,
        });
      }
      skipRestoreCoupleMemberRef.current = false;
      throw error;
    }
  };

  /**
   * Função de registro
   */
  const signUp = async (credentials: RegisterCredentials): Promise<void> => {
    try {
      setLoading(true);
      const userData = await authServices.register(credentials);

      // Criar documento no Firestore como usuário normal (não admin)
      try {
        await userService.createUserDocument(userData.id, {
          name: credentials.name || userData.name || "",
          email: userData.email || "",
        });
      } catch (error) {
        if (__DEV__) {
          console.log(
            "Erro ao criar documento do usuário no Firestore:",
            error,
          );
        }
        // Continuar mesmo se houver erro ao criar o documento
      }

      // Buscar dados completos do Firestore após criar o documento
      try {
        const fullUserData = await userService.getUserById(userData.id);
        if (fullUserData) {
          setUser({
            ...userData,
            ...fullUserData,
          });
        } else {
          setUser(userData);
        }
      } catch (error) {
        if (__DEV__) {
          console.log("Erro ao buscar dados do usuário após registro:", error);
        }
        setUser(userData);
      }
    } catch (error: any) {
      if (__DEV__) {
        console.log("Erro ao registrar:", error);
      }
      throw error;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Função de logout
   */
  const signOut = async (): Promise<void> => {
    try {
      const userId = user?.id;
      setActiveCoupleMemberState(null);
      await clearStoredCoupleMember(userId);
      invalidateUserLiteCache();
      await AsyncStorage.multiRemove([
        rankingCacheKey("individual"),
        rankingCacheKey("couple"),
      ]).catch(() => undefined);
      await authServices.logout();
      setUser(null);
    } catch (error: any) {
      if (__DEV__) {
        console.log("Erro ao fazer logout:", error);
      }
      throw error;
    } finally {
      setLoading(false);
    }
  };

  /**
   * Recarregar dados do usuário do Firestore
   */
  const refreshUser = async (): Promise<void> => {
    const currentUser = authServices.getCurrentUser();
    if (currentUser) {
      try {
        const fullUserData = await userService.getUserById(currentUser.id);
        if (fullUserData) {
          setUser({
            ...currentUser,
            ...fullUserData,
          });
        }
      } catch (error) {
        if (__DEV__) {
          console.log("Erro ao recarregar dados do usuário:", error);
        }
      }
    }
  };

  const actionsRef = useRef({
    signIn,
    signUp,
    signOut,
    refreshUser,
    setActiveCoupleMember,
    clearActiveCoupleMember,
  });
  actionsRef.current = {
    signIn,
    signUp,
    signOut,
    refreshUser,
    setActiveCoupleMember,
    clearActiveCoupleMember,
  };
  const stableActions = useMemo(
    () => ({
      signIn: (credentials: LoginCredentials) =>
        actionsRef.current.signIn(credentials),
      signUp: (credentials: RegisterCredentials) =>
        actionsRef.current.signUp(credentials),
      signOut: () => actionsRef.current.signOut(),
      refreshUser: () => actionsRef.current.refreshUser(),
      setActiveCoupleMember: (member: CoupleMember) =>
        actionsRef.current.setActiveCoupleMember(member),
      clearActiveCoupleMember: () => actionsRef.current.clearActiveCoupleMember(),
    }),
    [],
  );
  const value = useMemo(
    () => ({
      user,
      loading,
      ...stableActions,
      isAuthenticated: !!user,
      activeCoupleMember,
      needsCoupleSelection:
        !!user &&
        isCoupleAccount(user) &&
        !activeCoupleMember &&
        coupleMemberHydrated,
    }),
    [activeCoupleMember, coupleMemberHydrated, loading, stableActions, user],
  );

  return (
    <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
  );
};

/**
 * Hook para usar o contexto de autenticação
 */
export const useAuth = (): AuthContextData => {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth deve ser usado dentro de um AuthProvider");
  }

  return context;
};

export default AuthContext;
