/**
 * Phase 0: Security Rules Verification Spec (Dirty Dozen Payloads)
 * Verifies all 12 adversarial payloads against the Firestore security rules invariants.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  auth: {
    uid: string;
    email: string;
    email_verified: boolean;
  } | null;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Privilege Escalation on User Registration',
    collection: '/users/tech_1',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      uid: 'tech_1',
      name: 'Carlos Técnico',
      email: 'tech1@example.com',
      role: 'admin',
      active: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on ServiceOrder',
    collection: '/serviceOrders/ord_1',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      orderNumber: 'ORD-001',
      isVerifiedGhostField: true,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Identity Spoofing on FinancialTransaction',
    collection: '/transactions/tx_1',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      type: 'ingreso',
      createdByUid: 'admin_99',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Unverified Email Spoofing',
    collection: '/transactions/tx_1',
    operation: 'get',
    auth: { uid: 'spoof_admin', email: 'juliocporrasp1985@gmail.com', email_verified: false },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'PII Blanket Leak on Users',
    collection: '/users/tech_2',
    operation: 'get',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Unauthorized Egreso Creation by Technician',
    collection: '/transactions/tx_2',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      type: 'egreso',
      category: 'Herramientas',
      concept: 'Compra no autorizada',
      amount: 250,
      paymentMethod: 'Efectivo',
      createdByUid: 'tech_1',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Terminal State Bypass on ServiceOrder (status == Entregado)',
    collection: '/serviceOrders/ord_delivered',
    operation: 'update',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      status: 'En Reparación',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Value Poisoning on Update (oversized string)',
    collection: '/workLogs/log_1',
    operation: 'update',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      actionTaken: 'A'.repeat(5000),
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Path Variable ID Poisoning',
    collection: '/serviceOrders/invalid$id!poison',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {},
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Timestamp Forgery (createdAt != request.time)',
    collection: '/workLogs/log_2',
    operation: 'create',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      createdAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Immutable Field Mutation on Update (createdByUid changed)',
    collection: '/serviceOrders/ord_1',
    operation: 'update',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    payload: {
      createdByUid: 'other_user',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized General History Scraping (list transactions of other users)',
    collection: '/transactions',
    operation: 'list',
    auth: { uid: 'tech_1', email: 'tech1@example.com', email_verified: true },
    expectedResult: 'PERMISSION_DENIED',
  },
];
