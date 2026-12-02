import { Timestamp } from 'firebase/firestore';

export type UserRole = 'admin' | 'tecnico';

export type DeviceType =
  | 'Laptop'
  | 'PC Escritorio'
  | 'Impresora Tinta'
  | 'Impresora Láser'
  | 'Impresora Matricial'
  | 'Monitor / Periférico'
  | 'Otro';

export type OrderPriority = 'Normal' | 'Alta' | 'Urgente';

export type OrderStatus =
  | 'En Cola'
  | 'En Diagnóstico'
  | 'En Reparación'
  | 'Listo para Entrega'
  | 'Entregado';

export type PaymentMethod = 'Efectivo' | 'Yape';

export type WorkPaymentMethod = 'Efectivo' | 'Yape' | 'Pendiente';

export type TransactionType = 'ingreso' | 'egreso';

export type TransactionCategory =
  | 'Servicio Técnico'
  | 'Venta de Repuestos / Productos'
  | 'Insumos y Repuestos'
  | 'Servicios Básicos / Alquiler'
  | 'Herramientas'
  | 'Otros';

export type ServiceType =
  | 'Mantenimiento Preventivo'
  | 'Reparación Hardware'
  | 'Formateo / Software'
  | 'Reparación Impresora / Cabezal'
  | 'Recarga / Sistema Continuo'
  | 'Venta Directa / Repuesto';

export type WorkStatus = 'En Proceso' | 'Completado' | 'Entregado';

export interface UserProfile {
  uid: string;
  username: string;
  passwordPin: string;
  name: string;
  role: UserRole;
  active: boolean;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface ServiceOrder {
  id: string;
  orderNumber: string;
  turnNumber: string;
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
  status: OrderStatus;
  estimatedCost: number;
  createdByUid: string;
  createdByName: string;
  assignedTechUid: string;
  assignedTechName: string;
  dayKey: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface FinancialTransaction {
  id: string;
  type: TransactionType;
  category: TransactionCategory;
  concept: string;
  amount: number;
  paymentMethod: PaymentMethod;
  relatedOrderId: string;
  clientOrSupplier: string;
  createdByUid: string;
  createdByName: string;
  createdByRole: UserRole;
  dayKey: string;
  weekKey: string;
  monthKey: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

export interface TechnicianWorkLog {
  id: string;
  techUid: string;
  techName: string;
  orderNumber: string;
  deviceSummary: string;
  actionTaken: string;
  serviceType: ServiceType;
  partsUsed: string;
  amountCharged: number;
  paymentMethod: WorkPaymentMethod;
  status: WorkStatus;
  dayKey: string;
  createdAt?: Timestamp | Date | string | null;
  updatedAt?: Timestamp | Date | string | null;
}

// Blueprint Validation Constants (Synchronized with firebase-blueprint.json & firestore.rules)
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_REGEX: /^[a-zA-Z0-9_\-]+$/,
  USERNAME_MAX: 50,
  PASSWORD_MAX: 50,
  NAME_MAX: 100,
  ORDER_NUM_MAX: 30,
  TURN_NUM_MAX: 20,
  CLIENT_NAME_MAX: 120,
  PHONE_MAX: 30,
  DOC_MAX: 30,
  BRAND_MODEL_MAX: 120,
  SERIAL_MAX: 80,
  PHYSICAL_STATE_MAX: 500,
  COMPONENTS_MAX: 500,
  PRE_DIAGNOSIS_MAX: 1000,
  CONCEPT_MAX: 300,
  DEVICE_SUMMARY_MAX: 150,
  ACTION_TAKEN_MAX: 600,
  PARTS_USED_MAX: 300,
  MAX_AMOUNT: 1000000,
};

export function sanitizeString(val: string, maxLength: number): string {
  return (val || '').trim().slice(0, maxLength);
}

export function getTodayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getMonthKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export function getISOWeekKey(date: Date = new Date()): string {
  const temp = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = temp.getUTCDay() || 7;
  temp.setUTCDate(temp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(temp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((temp.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${temp.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function formatCurrency(amount: number): string {
  return `S/ ${Number(amount || 0).toLocaleString('es-PE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatTimestamp(ts?: Timestamp | Date | string | null): string {
  if (!ts) return 'Justo ahora';
  let date: Date;
  if (ts instanceof Timestamp) {
    date = ts.toDate();
  } else if (ts instanceof Date) {
    date = ts;
  } else if (typeof ts === 'string') {
    date = new Date(ts);
  } else if (typeof ts === 'object' && 'seconds' in ts && typeof (ts as { seconds: number }).seconds === 'number') {
    date = new Date((ts as { seconds: number }).seconds * 1000);
  } else {
    date = new Date();
  }
  if (Number.isNaN(date.getTime())) return 'Justo ahora';
  return date.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
