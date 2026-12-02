import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  serverTimestamp,
} from 'firebase/firestore';
import { db } from '../services/firebase';
import {
  UserProfile,
  UserRole,
  ServiceOrder,
  FinancialTransaction,
  TechnicianWorkLog,
  BLUEPRINT_LIMITS,
  sanitizeString,
  getTodayKey,
  getISOWeekKey,
  getMonthKey,
  DeviceType,
  OrderPriority,
  OrderStatus,
  PaymentMethod,
  WorkPaymentMethod,
  TransactionType,
  TransactionCategory,
  ServiceType,
  WorkStatus,
} from '../types/models';

const STORAGE_KEYS = {
  SESSION_USER: 'techfix_active_session_v2',
  USERS: 'techfix_users_v2',
  ORDERS: 'techfix_orders_v2',
  TRANSACTIONS: 'techfix_transactions_v2',
  WORKLOGS: 'techfix_worklogs_v2',
};

const DEFAULT_USERS: UserProfile[] = [
  {
    uid: 'usr_admin',
    username: 'admin',
    passwordPin: '1234',
    name: 'Administrador (Dueño)',
    role: 'admin',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'usr_tecnico1',
    username: 'tecnico1',
    passwordPin: '1234',
    name: 'Carlos (Técnico 1)',
    role: 'tecnico',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    uid: 'usr_tecnico2',
    username: 'tecnico2',
    passwordPin: '1234',
    name: 'Miguel (Técnico 2)',
    role: 'tecnico',
    active: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function loadLocal<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveLocal<T>(key: string, data: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

interface CreateOrderInput {
  clientName: string;
  clientPhone: string;
  clientDocument: string;
  deviceType: DeviceType;
  brandModel: string;
  serialNumber: string;
  physicalState: string;
  components: string;
  preDiagnosis: string;
  priority: OrderPriority;
  estimatedCost: number;
  assignedTechUid?: string;
  assignedTechName?: string;
}

interface CreateTransactionInput {
  type: TransactionType;
  category: TransactionCategory;
  concept: string;
  amount: number;
  paymentMethod: PaymentMethod;
  relatedOrderId?: string;
  clientOrSupplier?: string;
}

interface CreateWorkLogInput {
  orderNumber: string;
  deviceSummary: string;
  actionTaken: string;
  serviceType: ServiceType;
  partsUsed: string;
  amountCharged: number;
  paymentMethod: WorkPaymentMethod;
  status: WorkStatus;
  alsoRegisterIncome?: boolean;
}

interface SaveUserInput {
  uid?: string;
  username: string;
  passwordPin: string;
  name: string;
  role: UserRole;
}

interface AppStateContextValue {
  profile: UserProfile | null;
  authReady: boolean;
  actualRole: UserRole;
  effectiveRole: UserRole;
  previewAsTechnician: boolean;
  setPreviewAsTechnician: (val: boolean) => void;
  orders: ServiceOrder[];
  transactions: FinancialTransaction[];
  workLogs: TechnicianWorkLog[];
  teamMembers: UserProfile[];
  todayKey: string;
  currentWeekKey: string;
  currentMonthKey: string;
  loginWithSimpleCredentials: (username: string, passwordPin: string) => { ok: boolean; error?: string };
  handleLogout: () => void;
  createServiceOrder: (input: CreateOrderInput) => Promise<ServiceOrder>;
  updateServiceOrderStatus: (
    orderId: string,
    status: OrderStatus,
    preDiagnosis?: string,
    estimatedCost?: number
  ) => Promise<void>;
  deleteServiceOrder: (orderId: string) => Promise<void>;
  createTransaction: (input: CreateTransactionInput) => Promise<void>;
  deleteTransaction: (txId: string) => Promise<void>;
  createWorkLog: (input: CreateWorkLogInput) => Promise<void>;
  updateWorkLogStatus: (logId: string, status: WorkStatus) => Promise<void>;
  createOrUpdateWorkshopUser: (input: SaveUserInput) => Promise<{ ok: boolean; error?: string }>;
  deleteWorkshopUser: (targetUid: string) => Promise<void>;
  seedInitialWorkshopData: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [teamMembers, setTeamMembers] = useState<UserProfile[]>(() =>
    loadLocal<UserProfile[]>(STORAGE_KEYS.USERS, DEFAULT_USERS)
  );
  const [profile, setProfile] = useState<UserProfile | null>(() =>
    loadLocal<UserProfile | null>(STORAGE_KEYS.SESSION_USER, null)
  );
  const [authReady] = useState(true);
  const [previewAsTechnician, setPreviewAsTechnician] = useState(false);

  const [orders, setOrders] = useState<ServiceOrder[]>(() =>
    loadLocal<ServiceOrder[]>(STORAGE_KEYS.ORDERS, [])
  );
  const [transactions, setTransactions] = useState<FinancialTransaction[]>(() =>
    loadLocal<FinancialTransaction[]>(STORAGE_KEYS.TRANSACTIONS, [])
  );
  const [workLogs, setWorkLogs] = useState<TechnicianWorkLog[]>(() =>
    loadLocal<TechnicianWorkLog[]>(STORAGE_KEYS.WORKLOGS, [])
  );

  const todayKey = useMemo(() => getTodayKey(), []);
  const currentWeekKey = useMemo(() => getISOWeekKey(), []);
  const currentMonthKey = useMemo(() => getMonthKey(), []);

  // Keep local storage synchronized for 100% standalone GitHub portability
  useEffect(() => {
    saveLocal(STORAGE_KEYS.USERS, teamMembers);
  }, [teamMembers]);

  useEffect(() => {
    saveLocal(STORAGE_KEYS.SESSION_USER, profile);
  }, [profile]);

  useEffect(() => {
    saveLocal(STORAGE_KEYS.ORDERS, orders);
  }, [orders]);

  useEffect(() => {
    saveLocal(STORAGE_KEYS.TRANSACTIONS, transactions);
  }, [transactions]);

  useEffect(() => {
    saveLocal(STORAGE_KEYS.WORKLOGS, workLogs);
  }, [workLogs]);

  // Seed default users to Firestore on startup and attach real-time listeners
  useEffect(() => {
    // Ensure default users exist in Firestore if cloud is reachable
    DEFAULT_USERS.forEach(async (u) => {
      try {
        await setDoc(
          doc(db, 'users', u.uid),
          {
            uid: u.uid,
            username: u.username,
            passwordPin: u.passwordPin,
            name: u.name,
            role: u.role,
            active: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } catch {
        // Offline or standalone GitHub deployment fallback
      }
    });

    const unsubUsers = onSnapshot(
      collection(db, 'users'),
      (snap) => {
        if (!snap.empty) {
          const list: UserProfile[] = snap.docs.map((d) => ({
            ...(d.data() as UserProfile),
            uid: d.id,
          }));
          setTeamMembers(list);
          // Sync active session profile if updated
          setProfile((prev) => {
            if (!prev) return null;
            const updated = list.find((u) => u.uid === prev.uid);
            return updated || prev;
          });
        }
      },
      () => {
        // Fallback to localStorage seamlessly
      }
    );

    const unsubOrders = onSnapshot(
      collection(db, 'serviceOrders'),
      (snap) => {
        if (!snap.empty || orders.length === 0) {
          const list: ServiceOrder[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ServiceOrder, 'id'>),
          }));
          list.sort((a, b) => {
            const tA =
              a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
                ? a.createdAt.toMillis()
                : 0;
            const tB =
              b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
                ? b.createdAt.toMillis()
                : 0;
            return tB - tA;
          });
          setOrders(list);
        }
      },
      () => {}
    );

    const unsubTx = onSnapshot(
      collection(db, 'transactions'),
      (snap) => {
        if (!snap.empty || transactions.length === 0) {
          const list: FinancialTransaction[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<FinancialTransaction, 'id'>),
          }));
          list.sort((a, b) => {
            const tA =
              a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
                ? a.createdAt.toMillis()
                : 0;
            const tB =
              b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
                ? b.createdAt.toMillis()
                : 0;
            return tB - tA;
          });
          setTransactions(list);
        }
      },
      () => {}
    );

    const unsubLogs = onSnapshot(
      collection(db, 'workLogs'),
      (snap) => {
        if (!snap.empty || workLogs.length === 0) {
          const list: TechnicianWorkLog[] = snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as Omit<TechnicianWorkLog, 'id'>),
          }));
          list.sort((a, b) => {
            const tA =
              a.createdAt && typeof a.createdAt === 'object' && 'toMillis' in a.createdAt
                ? a.createdAt.toMillis()
                : 0;
            const tB =
              b.createdAt && typeof b.createdAt === 'object' && 'toMillis' in b.createdAt
                ? b.createdAt.toMillis()
                : 0;
            return tB - tA;
          });
          setWorkLogs(list);
        }
      },
      () => {}
    );

    return () => {
      unsubUsers();
      unsubOrders();
      unsubTx();
      unsubLogs();
    };
  }, []);

  const actualRole: UserRole = useMemo(() => {
    return profile?.role || 'tecnico';
  }, [profile]);

  const effectiveRole: UserRole = useMemo(() => {
    if (actualRole === 'admin' && previewAsTechnician) {
      return 'tecnico';
    }
    return actualRole;
  }, [actualRole, previewAsTechnician]);

  // Role-filtered views: When effectiveRole === 'tecnico', hide general history and only expose TODAY's own entries!
  const visibleTransactions = useMemo(() => {
    if (effectiveRole === 'admin') {
      return transactions;
    }
    return transactions.filter(
      (t) => t.createdByUid === profile?.uid && t.dayKey === todayKey && t.type === 'ingreso'
    );
  }, [transactions, effectiveRole, profile, todayKey]);

  const visibleWorkLogs = useMemo(() => {
    if (effectiveRole === 'admin') {
      return workLogs;
    }
    return workLogs.filter((w) => w.techUid === profile?.uid && w.dayKey === todayKey);
  }, [workLogs, effectiveRole, profile, todayKey]);

  const visibleOrders = useMemo(() => {
    if (effectiveRole === 'admin') {
      return orders;
    }
    return orders.filter(
      (o) =>
        (o.createdByUid === profile?.uid || o.assignedTechUid === profile?.uid) &&
        (o.dayKey === todayKey || o.status !== 'Entregado')
    );
  }, [orders, effectiveRole, profile, todayKey]);

  // Simple Username + Password Login (No Email Required!)
  const loginWithSimpleCredentials = (
    usernameInput: string,
    passwordInput: string
  ): { ok: boolean; error?: string } => {
    const cleanUser = usernameInput.trim().toLowerCase();
    const cleanPass = passwordInput.trim();

    if (!cleanUser || !cleanPass) {
      return { ok: false, error: 'Ingresa tu usuario y contraseña.' };
    }

    const found = teamMembers.find(
      (u) =>
        u.username.toLowerCase() === cleanUser &&
        u.passwordPin === cleanPass &&
        u.active !== false
    );

    if (!found) {
      return {
        ok: false,
        error: 'Usuario o contraseña incorrectos. Verifica tus datos.',
      };
    }

    setProfile(found);
    setPreviewAsTechnician(false);
    return { ok: true };
  };

  const handleLogout = () => {
    setProfile(null);
    setPreviewAsTechnician(false);
  };

  // Create or Update Workshop User (Admin can edit own password or create/edit technicians)
  const createOrUpdateWorkshopUser = async (
    input: SaveUserInput
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanUsername = sanitizeString(
      input.username.toLowerCase().replace(/\s+/g, ''),
      BLUEPRINT_LIMITS.USERNAME_MAX
    );
    const cleanPassword = sanitizeString(input.passwordPin, BLUEPRINT_LIMITS.PASSWORD_MAX);
    const cleanName = sanitizeString(input.name, BLUEPRINT_LIMITS.NAME_MAX);

    if (!cleanUsername || !cleanPassword || !cleanName) {
      return { ok: false, error: 'Completa usuario, contraseña y nombre.' };
    }

    const duplicate = teamMembers.find(
      (u) => u.username.toLowerCase() === cleanUsername && u.uid !== input.uid
    );
    if (duplicate) {
      return { ok: false, error: `El usuario "${cleanUsername}" ya existe.` };
    }

    const targetUid =
      input.uid || `usr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    const updatedUser: UserProfile = {
      uid: targetUid,
      username: cleanUsername,
      passwordPin: cleanPassword,
      name: cleanName,
      role: input.role,
      active: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    // Update local state immediately
    setTeamMembers((prev) => {
      const exists = prev.some((u) => u.uid === targetUid);
      if (exists) {
        return prev.map((u) => (u.uid === targetUid ? updatedUser : u));
      }
      return [...prev, updatedUser];
    });

    if (profile?.uid === targetUid) {
      setProfile(updatedUser);
    }

    // Sync to Firestore in background
    try {
      const existsInList = teamMembers.some((u) => u.uid === targetUid);
      if (existsInList) {
        await updateDoc(doc(db, 'users', targetUid), {
          username: cleanUsername,
          passwordPin: cleanPassword,
          name: cleanName,
          role: input.role,
          active: true,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(doc(db, 'users', targetUid), {
          uid: targetUid,
          username: cleanUsername,
          passwordPin: cleanPassword,
          name: cleanName,
          role: input.role,
          active: true,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Saved locally if offline/GitHub
    }

    return { ok: true };
  };

  const deleteWorkshopUser = async (targetUid: string) => {
    if (targetUid === 'usr_admin' || targetUid === profile?.uid) return;
    setTeamMembers((prev) => prev.filter((u) => u.uid !== targetUid));
    try {
      await deleteDoc(doc(db, 'users', targetUid));
    } catch {
      // Saved locally
    }
  };

  // CRUD: Create Service Order
  const createServiceOrder = async (input: CreateOrderInput): Promise<ServiceOrder> => {
    if (!profile) throw new Error('Usuario no autenticado');
    const orderId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const seq = String(orders.length + 1).padStart(4, '0');
    const turnSeq = String(
      orders.filter((o) => o.dayKey === todayKey).length + 1
    ).padStart(3, '0');

    const orderNumber = sanitizeString(
      `ORD-${new Date().getFullYear()}-${seq}`,
      BLUEPRINT_LIMITS.ORDER_NUM_MAX
    );
    const turnNumber = sanitizeString(`T-${turnSeq}`, BLUEPRINT_LIMITS.TURN_NUM_MAX);

    const baseData = {
      orderNumber,
      turnNumber,
      clientName: sanitizeString(input.clientName, BLUEPRINT_LIMITS.CLIENT_NAME_MAX),
      clientPhone: sanitizeString(input.clientPhone, BLUEPRINT_LIMITS.PHONE_MAX),
      clientDocument: sanitizeString(input.clientDocument || '', BLUEPRINT_LIMITS.DOC_MAX),
      deviceType: input.deviceType,
      brandModel: sanitizeString(input.brandModel, BLUEPRINT_LIMITS.BRAND_MODEL_MAX),
      serialNumber: sanitizeString(input.serialNumber || 'S/N', BLUEPRINT_LIMITS.SERIAL_MAX),
      physicalState: sanitizeString(input.physicalState, BLUEPRINT_LIMITS.PHYSICAL_STATE_MAX),
      components: sanitizeString(input.components || 'Solo equipo', BLUEPRINT_LIMITS.COMPONENTS_MAX),
      preDiagnosis: sanitizeString(input.preDiagnosis, BLUEPRINT_LIMITS.PRE_DIAGNOSIS_MAX),
      priority: input.priority,
      status: 'En Cola' as OrderStatus,
      estimatedCost: Math.max(0, Math.min(Number(input.estimatedCost) || 0, BLUEPRINT_LIMITS.MAX_AMOUNT)),
      createdByUid: profile.uid,
      createdByName: sanitizeString(profile.name, BLUEPRINT_LIMITS.NAME_MAX),
      assignedTechUid: sanitizeString(input.assignedTechUid || profile.uid, BLUEPRINT_LIMITS.ID_MAX),
      assignedTechName: sanitizeString(
        input.assignedTechName || profile.name,
        BLUEPRINT_LIMITS.NAME_MAX
      ),
      dayKey: todayKey,
    };

    const newOrderLocal: ServiceOrder = {
      id: orderId,
      ...baseData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setOrders((prev) => [newOrderLocal, ...prev]);

    try {
      await setDoc(doc(db, 'serviceOrders', orderId), {
        ...baseData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Saved locally
    }

    return newOrderLocal;
  };

  // CRUD: Update Service Order Status
  const updateServiceOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    preDiagnosis?: string,
    estimatedCost?: number
  ) => {
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status,
              preDiagnosis:
                typeof preDiagnosis === 'string' && preDiagnosis.trim()
                  ? sanitizeString(preDiagnosis, BLUEPRINT_LIMITS.PRE_DIAGNOSIS_MAX)
                  : o.preDiagnosis,
              estimatedCost:
                typeof estimatedCost === 'number' && !Number.isNaN(estimatedCost)
                  ? estimatedCost
                  : o.estimatedCost,
              updatedAt: new Date().toISOString(),
            }
          : o
      )
    );

    const updatePayload: Record<string, unknown> = {
      status,
      updatedAt: serverTimestamp(),
    };
    if (typeof preDiagnosis === 'string' && preDiagnosis.trim().length > 0) {
      updatePayload.preDiagnosis = sanitizeString(
        preDiagnosis,
        BLUEPRINT_LIMITS.PRE_DIAGNOSIS_MAX
      );
    }
    if (typeof estimatedCost === 'number' && !Number.isNaN(estimatedCost)) {
      updatePayload.estimatedCost = Math.max(
        0,
        Math.min(estimatedCost, BLUEPRINT_LIMITS.MAX_AMOUNT)
      );
    }

    try {
      await updateDoc(doc(db, 'serviceOrders', orderId), updatePayload);
    } catch {
      // Saved locally
    }
  };

  const deleteServiceOrder = async (orderId: string) => {
    setOrders((prev) => prev.filter((o) => o.id !== orderId));
    try {
      await deleteDoc(doc(db, 'serviceOrders', orderId));
    } catch {
      // Saved locally
    }
  };

  // CRUD: Create Financial Transaction (Ingreso / Egreso)
  const createTransaction = async (input: CreateTransactionInput) => {
    if (!profile) throw new Error('Usuario no autenticado');
    const txId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const baseData = {
      type: actualRole === 'admin' ? input.type : ('ingreso' as TransactionType),
      category: input.category,
      concept: sanitizeString(input.concept, BLUEPRINT_LIMITS.CONCEPT_MAX),
      amount: Math.max(0.01, Math.min(Number(input.amount) || 0, BLUEPRINT_LIMITS.MAX_AMOUNT)),
      paymentMethod: input.paymentMethod,
      relatedOrderId: sanitizeString(input.relatedOrderId || '', BLUEPRINT_LIMITS.ID_MAX),
      clientOrSupplier: sanitizeString(
        input.clientOrSupplier || '',
        BLUEPRINT_LIMITS.CLIENT_NAME_MAX
      ),
      createdByUid: profile.uid,
      createdByName: sanitizeString(profile.name, BLUEPRINT_LIMITS.NAME_MAX),
      createdByRole: actualRole,
      dayKey: todayKey,
      weekKey: currentWeekKey,
      monthKey: currentMonthKey,
    };

    const localTx: FinancialTransaction = {
      id: txId,
      ...baseData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setTransactions((prev) => [localTx, ...prev]);

    try {
      await setDoc(doc(db, 'transactions', txId), {
        ...baseData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Saved locally
    }
  };

  const deleteTransaction = async (txId: string) => {
    setTransactions((prev) => prev.filter((t) => t.id !== txId));
    try {
      await deleteDoc(doc(db, 'transactions', txId));
    } catch {
      // Saved locally
    }
  };

  // CRUD: Create Technician Work Log (+ optional automatic daily income entry)
  const createWorkLog = async (input: CreateWorkLogInput) => {
    if (!profile) throw new Error('Usuario no autenticado');
    const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const baseData = {
      techUid: profile.uid,
      techName: sanitizeString(profile.name, BLUEPRINT_LIMITS.NAME_MAX),
      orderNumber: sanitizeString(input.orderNumber || '', BLUEPRINT_LIMITS.ORDER_NUM_MAX),
      deviceSummary: sanitizeString(input.deviceSummary, BLUEPRINT_LIMITS.DEVICE_SUMMARY_MAX),
      actionTaken: sanitizeString(input.actionTaken, BLUEPRINT_LIMITS.ACTION_TAKEN_MAX),
      serviceType: input.serviceType,
      partsUsed: sanitizeString(input.partsUsed || '', BLUEPRINT_LIMITS.PARTS_USED_MAX),
      amountCharged: Math.max(
        0,
        Math.min(Number(input.amountCharged) || 0, BLUEPRINT_LIMITS.MAX_AMOUNT)
      ),
      paymentMethod: input.paymentMethod,
      status: input.status,
      dayKey: todayKey,
    };

    const localLog: TechnicianWorkLog = {
      id: logId,
      ...baseData,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    setWorkLogs((prev) => [localLog, ...prev]);

    try {
      await setDoc(doc(db, 'workLogs', logId), {
        ...baseData,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Saved locally
    }

    if (
      input.alsoRegisterIncome &&
      input.amountCharged > 0 &&
      (input.paymentMethod === 'Efectivo' || input.paymentMethod === 'Yape')
    ) {
      const category: TransactionCategory =
        input.serviceType === 'Venta Directa / Repuesto'
          ? 'Venta de Repuestos / Productos'
          : 'Servicio Técnico';
      await createTransaction({
        type: 'ingreso',
        category,
        concept: `${input.actionTaken} (${input.deviceSummary})`,
        amount: input.amountCharged,
        paymentMethod: input.paymentMethod,
        relatedOrderId: input.orderNumber || '',
        clientOrSupplier: input.orderNumber ? `Orden ${input.orderNumber}` : 'Atención Directa',
      });
    }
  };

  const updateWorkLogStatus = async (logId: string, status: WorkStatus) => {
    setWorkLogs((prev) =>
      prev.map((w) =>
        w.id === logId ? { ...w, status, updatedAt: new Date().toISOString() } : w
      )
    );
    try {
      await updateDoc(doc(db, 'workLogs', logId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Saved locally
    }
  };

  const seedInitialWorkshopData = async () => {
    if (!profile) return;

    await createWorkLog({
      orderNumber: '',
      deviceSummary: 'Epson EcoTank L3250 Wi-Fi',
      actionTaken:
        'Reseteo de almohadillas al 0%, lavado de esponjas absorbentes y limpieza de cabezal',
      serviceType: 'Reparación Impresora / Cabezal',
      partsUsed: 'Esponjas absorbentes L3250',
      amountCharged: 95,
      paymentMethod: 'Yape',
      status: 'Completado',
      alsoRegisterIncome: true,
    });

    await createWorkLog({
      orderNumber: '',
      deviceSummary: 'Laptop Lenovo ThinkPad E15',
      actionTaken:
        'Instalación SSD NVMe Kingston 1TB, Windows 11 Pro y cambio de pasta térmica MX-6',
      serviceType: 'Reparación Hardware',
      partsUsed: 'SSD Kingston NV2 1TB',
      amountCharged: 260,
      paymentMethod: 'Efectivo',
      status: 'Completado',
      alsoRegisterIncome: true,
    });

    if (actualRole === 'admin') {
      await createTransaction({
        type: 'egreso',
        category: 'Insumos y Repuestos',
        concept: 'Compra de alcohol isopropílico, pasta térmica y lote de dampers Epson',
        amount: 85,
        paymentMethod: 'Efectivo',
        clientOrSupplier: 'CompuParts',
      });
    }
  };

  return (
    <AppStateContext.Provider
      value={{
        profile,
        authReady,
        actualRole,
        effectiveRole,
        previewAsTechnician,
        setPreviewAsTechnician,
        orders: visibleOrders,
        transactions: visibleTransactions,
        workLogs: visibleWorkLogs,
        teamMembers,
        todayKey,
        currentWeekKey,
        currentMonthKey,
        loginWithSimpleCredentials,
        handleLogout,
        createServiceOrder,
        updateServiceOrderStatus,
        deleteServiceOrder,
        createTransaction,
        deleteTransaction,
        createWorkLog,
        updateWorkLogStatus,
        createOrUpdateWorkshopUser,
        deleteWorkshopUser,
        seedInitialWorkshopData,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
};

export const useAppState = () => {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState debe usarse dentro de AppStateProvider');
  return ctx;
};
