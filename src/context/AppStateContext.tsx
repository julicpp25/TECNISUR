import React, { createContext, useContext, useEffect, useState, useMemo } from 'react';
import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import {
  db,
  initAuth,
  googleSignIn,
  logout,
  handleFirestoreError,
  OperationType,
} from '../services/firebase';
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

const OWNER_EMAIL = 'juliocporrasp1985@gmail.com';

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

interface AppStateContextValue {
  user: User | null;
  profile: UserProfile | null;
  authReady: boolean;
  isLoggingIn: boolean;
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
  handleLogin: () => Promise<void>;
  handleLogout: () => Promise<void>;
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
  updateTeamMemberRole: (targetUid: string, newRole: UserRole) => Promise<void>;
  seedInitialWorkshopData: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(undefined);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [previewAsTechnician, setPreviewAsTechnician] = useState(false);

  const [orders, setOrders] = useState<ServiceOrder[]>([]);
  const [transactions, setTransactions] = useState<FinancialTransaction[]>([]);
  const [workLogs, setWorkLogs] = useState<TechnicianWorkLog[]>([]);
  const [teamMembers, setTeamMembers] = useState<UserProfile[]>([]);

  const todayKey = useMemo(() => getTodayKey(), []);
  const currentWeekKey = useMemo(() => getISOWeekKey(), []);
  const currentMonthKey = useMemo(() => getMonthKey(), []);

  // 1. Auth Initialization & UserProfile Bootstrapping
  useEffect(() => {
    const unsubscribe = initAuth(
      async (firebaseUser) => {
        setUser(firebaseUser);
        try {
          const userRef = doc(db, 'users', firebaseUser.uid);
          const snap = await getDoc(userRef);
          const isOwnerEmail =
            firebaseUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase() &&
            firebaseUser.emailVerified;

          if (snap.exists()) {
            const data = snap.data() as UserProfile;
            setProfile({
              ...data,
              uid: firebaseUser.uid,
              role: isOwnerEmail ? 'admin' : data.role,
            });
          } else {
            const initialRole: UserRole = isOwnerEmail ? 'admin' : 'tecnico';
            const newProfilePayload = {
              uid: sanitizeString(firebaseUser.uid, BLUEPRINT_LIMITS.ID_MAX),
              name: sanitizeString(
                firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Usuario Técnico',
                BLUEPRINT_LIMITS.NAME_MAX
              ),
              email: sanitizeString(
                firebaseUser.email || 'usuario@techfix.pe',
                BLUEPRINT_LIMITS.EMAIL_MAX
              ),
              role: initialRole,
              active: true,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            };
            await setDoc(userRef, newProfilePayload);
            setProfile({
              uid: newProfilePayload.uid,
              name: newProfilePayload.name,
              email: newProfilePayload.email,
              role: initialRole,
              active: true,
            });
          }
        } catch (error) {
          handleFirestoreError(error, OperationType.GET, `users/${firebaseUser.uid}`);
        } finally {
          setAuthReady(true);
        }
      },
      () => {
        setUser(null);
        setProfile(null);
        setOrders([]);
        setTransactions([]);
        setWorkLogs([]);
        setTeamMembers([]);
        setAuthReady(true);
      }
    );

    return () => unsubscribe();
  }, []);

  const actualRole: UserRole = useMemo(() => {
    if (!user) return 'tecnico';
    if (user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase() && user.emailVerified) {
      return 'admin';
    }
    return profile?.role || 'tecnico';
  }, [user, profile]);

  const effectiveRole: UserRole = useMemo(() => {
    if (actualRole === 'admin' && previewAsTechnician) {
      return 'tecnico';
    }
    return actualRole;
  }, [actualRole, previewAsTechnician]);

  // 2. Real-time Firestore Subscriptions (Strictly scoped by role & security rules)
  useEffect(() => {
    if (!authReady || !user || !profile) return;

    const isBootstrappedAdmin =
      user.email?.toLowerCase() === OWNER_EMAIL.toLowerCase() && user.emailVerified;

    // A. Service Orders Subscription
    const ordersQuery = isBootstrappedAdmin
      ? collection(db, 'serviceOrders')
      : query(collection(db, 'serviceOrders'), where('createdByUid', '==', user.uid));

    const unsubOrders = onSnapshot(
      ordersQuery,
      (snap) => {
        const list: ServiceOrder[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ServiceOrder, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'serviceOrders')
    );

    // B. Financial Transactions Subscription
    const txQuery = isBootstrappedAdmin
      ? collection(db, 'transactions')
      : query(collection(db, 'transactions'), where('createdByUid', '==', user.uid));

    const unsubTx = onSnapshot(
      txQuery,
      (snap) => {
        const list: FinancialTransaction[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<FinancialTransaction, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setTransactions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'transactions')
    );

    // C. Technician Work Logs Subscription
    const logsQuery = isBootstrappedAdmin
      ? collection(db, 'workLogs')
      : query(collection(db, 'workLogs'), where('techUid', '==', user.uid));

    const unsubLogs = onSnapshot(
      logsQuery,
      (snap) => {
        const list: TechnicianWorkLog[] = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<TechnicianWorkLog, 'id'>),
        }));
        list.sort((a, b) => {
          const tA = a.createdAt && 'toMillis' in a.createdAt ? a.createdAt.toMillis() : 0;
          const tB = b.createdAt && 'toMillis' in b.createdAt ? b.createdAt.toMillis() : 0;
          return tB - tA;
        });
        setWorkLogs(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'workLogs')
    );

    // D. Team Members Subscription (Bootstrapped Owner sees all users; technicians see only their own profile)
    const usersQuery = isBootstrappedAdmin
      ? collection(db, 'users')
      : query(collection(db, 'users'), where('uid', '==', user.uid));

    const unsubUsers = onSnapshot(
      usersQuery,
      (snap) => {
        const list: UserProfile[] = snap.docs.map((d) => d.data() as UserProfile);
        setTeamMembers(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'users')
    );

    return () => {
      unsubOrders();
      unsubTx();
      unsubLogs();
      unsubUsers();
    };
  }, [authReady, user, profile]);

  // Role-filtered views: When effectiveRole === 'tecnico', hide general history and only expose TODAY's own entries!
  const visibleTransactions = useMemo(() => {
    if (effectiveRole === 'admin') {
      return transactions;
    }
    return transactions.filter(
      (t) => t.createdByUid === user?.uid && t.dayKey === todayKey && t.type === 'ingreso'
    );
  }, [transactions, effectiveRole, user, todayKey]);

  const visibleWorkLogs = useMemo(() => {
    if (effectiveRole === 'admin') {
      return workLogs;
    }
    return workLogs.filter((w) => w.techUid === user?.uid && w.dayKey === todayKey);
  }, [workLogs, effectiveRole, user, todayKey]);

  const visibleOrders = useMemo(() => {
    if (effectiveRole === 'admin') {
      return orders;
    }
    return orders.filter(
      (o) =>
        (o.createdByUid === user?.uid || o.assignedTechUid === user?.uid) &&
        (o.dayKey === todayKey || o.status !== 'Entregado')
    );
  }, [orders, effectiveRole, user, todayKey]);

  const handleLogin = async () => {
    setIsLoggingIn(true);
    try {
      await googleSignIn();
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  // CRUD: Create Service Order
  const createServiceOrder = async (input: CreateOrderInput): Promise<ServiceOrder> => {
    if (!user || !profile) throw new Error('Usuario no autenticado');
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

    const payload = {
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
      createdByUid: user.uid,
      createdByName: sanitizeString(profile.name, BLUEPRINT_LIMITS.NAME_MAX),
      assignedTechUid: sanitizeString(input.assignedTechUid || user.uid, BLUEPRINT_LIMITS.ID_MAX),
      assignedTechName: sanitizeString(
        input.assignedTechName || profile.name,
        BLUEPRINT_LIMITS.NAME_MAX
      ),
      dayKey: todayKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'serviceOrders', orderId), payload);
      return {
        id: orderId,
        ...payload,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `serviceOrders/${orderId}`);
    }
  };

  // CRUD: Update Service Order Status
  const updateServiceOrderStatus = async (
    orderId: string,
    status: OrderStatus,
    preDiagnosis?: string,
    estimatedCost?: number
  ) => {
    const existingOrder = orders.find((o) => o.id === orderId);
    if (!existingOrder) return;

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
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `serviceOrders/${orderId}`);
    }
  };

  const deleteServiceOrder = async (orderId: string) => {
    try {
      await deleteDoc(doc(db, 'serviceOrders', orderId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `serviceOrders/${orderId}`);
    }
  };

  // CRUD: Create Financial Transaction (Ingreso / Egreso)
  const createTransaction = async (input: CreateTransactionInput) => {
    if (!user || !profile) throw new Error('Usuario no autenticado');
    const txId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const payload = {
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
      createdByUid: user.uid,
      createdByName: sanitizeString(profile.name, BLUEPRINT_LIMITS.NAME_MAX),
      createdByRole: actualRole,
      dayKey: todayKey,
      weekKey: currentWeekKey,
      monthKey: currentMonthKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'transactions', txId), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `transactions/${txId}`);
    }
  };

  const deleteTransaction = async (txId: string) => {
    try {
      await deleteDoc(doc(db, 'transactions', txId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `transactions/${txId}`);
    }
  };

  // CRUD: Create Technician Work Log (+ optional automatic daily income entry)
  const createWorkLog = async (input: CreateWorkLogInput) => {
    if (!user || !profile) throw new Error('Usuario no autenticado');
    const logId = `log_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const payload = {
      techUid: user.uid,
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
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(doc(db, 'workLogs', logId), payload);

      // If payment was collected (Efectivo or Yape) and amount > 0, optionally sync with financial transactions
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
          concept: `${input.serviceType}: ${input.deviceSummary} (${input.actionTaken})`,
          amount: input.amountCharged,
          paymentMethod: input.paymentMethod,
          relatedOrderId: input.orderNumber || logId,
          clientOrSupplier: input.orderNumber ? `Orden ${input.orderNumber}` : 'Atención Directa',
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `workLogs/${logId}`);
    }
  };

  const updateWorkLogStatus = async (logId: string, status: WorkStatus) => {
    try {
      await updateDoc(doc(db, 'workLogs', logId), {
        status,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `workLogs/${logId}`);
    }
  };

  const updateTeamMemberRole = async (targetUid: string, newRole: UserRole) => {
    try {
      await updateDoc(doc(db, 'users', targetUid), {
        role: newRole,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${targetUid}`);
    }
  };

  // Seed realistic computer & printer workshop data so the owner can test PDFs, Yape/Cash totals, and Google Sheets right away
  const seedInitialWorkshopData = async () => {
    if (!user || !profile) return;

    const sampleOrder1 = await createServiceOrder({
      clientName: 'María Elena Quispe Vargas',
      clientPhone: '987 654 321',
      clientDocument: '45892103',
      deviceType: 'Impresora Tinta',
      brandModel: 'Epson EcoTank L3250 Wi-Fi',
      serialNumber: 'X7K9021845',
      physicalState: 'Carcasa en buen estado, niveles de tinta al 60%, almohadillas saturadas.',
      components: 'Cable de poder original y cable USB.',
      preDiagnosis:
        'Luces de papel y tinta parpadean simultáneamente (bloqueo por contador de almohadillas) + limpieza ultrasónica de cabezal Negro/Color.',
      priority: 'Urgente',
      estimatedCost: 120,
    });

    const sampleOrder2 = await createServiceOrder({
      clientName: 'Estudio Contable Mendoza & Asociados S.A.C.',
      clientPhone: '945 112 890',
      clientDocument: '20601948271',
      deviceType: 'Laptop',
      brandModel: 'Lenovo ThinkPad E15 Gen 3 (Core i7)',
      serialNumber: 'PF-39X8L1',
      physicalState: 'Desgaste leve en teclado, bisagra izquierda rígida, pantalla sin rayaduras.',
      components: 'Cargador original Lenovo USB-C 65W.',
      preDiagnosis:
        'Sobrecalentamiento crítico y apagado repentino. Requiere mantenimiento preventivo integral, pasta térmica Arctic MX-6, upgrade SSD NVMe 1TB y reparación de bisagra.',
      priority: 'Alta',
      estimatedCost: 290,
    });

    await createWorkLog({
      orderNumber: sampleOrder1.orderNumber,
      deviceSummary: 'Epson EcoTank L3250 Wi-Fi',
      actionTaken:
        'Reseteo de EEPROM de almohadillas al 0%, lavado de esponjas absorbentes y purgado de dampers.',
      serviceType: 'Reparación Impresora / Cabezal',
      partsUsed: 'Juego de esponjas absorbentes L3250 + 2 dampers',
      amountCharged: 120,
      paymentMethod: 'Yape',
      status: 'Completado',
      alsoRegisterIncome: true,
    });

    await createWorkLog({
      orderNumber: sampleOrder2.orderNumber,
      deviceSummary: 'Lenovo ThinkPad E15 Gen 3',
      actionTaken:
        'Instalación SSD NVMe Kingston 1TB, clonación de sistema Windows 11 Pro y mantenimiento térmico.',
      serviceType: 'Reparación Hardware',
      partsUsed: 'SSD Kingston NV2 1TB PCIe 4.0 + Pasta térmica MX-6',
      amountCharged: 290,
      paymentMethod: 'Efectivo',
      status: 'En Proceso',
      alsoRegisterIncome: true,
    });

    await createTransaction({
      type: 'ingreso',
      category: 'Venta de Repuestos / Productos',
      concept: 'Kit 4 Botellas Tinta Original Epson T544 (Negro, Cian, Magenta, Amarillo)',
      amount: 165,
      paymentMethod: 'Yape',
      clientOrSupplier: 'Cliente Mostrador — Carlos Huamán',
    });

    if (actualRole === 'admin') {
      await createTransaction({
        type: 'egreso',
        category: 'Insumos y Repuestos',
        concept: 'Compra lote 5 unidades SSD NVMe 1TB y repuestos de cabezal Epson L3210/L3250',
        amount: 210,
        paymentMethod: 'Efectivo',
        clientOrSupplier: 'Distribuidora CompuParts Lima',
      });
    }
  };

  return (
    <AppStateContext.Provider
      value={{
        user,
        profile,
        authReady,
        isLoggingIn,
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
        handleLogin,
        handleLogout,
        createServiceOrder,
        updateServiceOrderStatus,
        deleteServiceOrder,
        createTransaction,
        deleteTransaction,
        createWorkLog,
        updateWorkLogStatus,
        updateTeamMemberRole,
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
