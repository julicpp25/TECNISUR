import {
  FinancialTransaction,
  ServiceOrder,
  TechnicianWorkLog,
} from '../types/models';
import { requestSheetsToken } from './firebase';

export interface SyncReportResult {
  spreadsheetId: string;
  spreadsheetUrl: string;
  syncedAt: string;
  totalRows: number;
}

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

/**
 * Creates a new Google Sheet or updates an existing one with 3 structured tabs:
 * 1. Finanzas_Ingresos_Egresos
 * 2. Ordenes_Recepcion
 * 3. Control_Tecnicos
 */
export async function syncReportsToGoogleSheets(params: {
  existingSpreadsheetId?: string;
  transactions: FinancialTransaction[];
  orders: ServiceOrder[];
  workLogs: TechnicianWorkLog[];
}): Promise<SyncReportResult> {
  const token = await requestSheetsToken();
  let spreadsheetId = params.existingSpreadsheetId?.trim() || '';
  let spreadsheetUrl = '';

  // 1. If no existing spreadsheetId is provided, create a new spreadsheet with our 3 report sheets
  if (!spreadsheetId) {
    const createRes = await fetch(SHEETS_API_BASE, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        properties: {
          title: `TechFix Pro — Reporte Financiero y Operativo (${new Date().toLocaleDateString('es-PE')})`,
        },
        sheets: [
          { properties: { title: 'Finanzas' } },
          { properties: { title: 'Recepcion' } },
          { properties: { title: 'Tecnicos' } },
        ],
      }),
    });

    if (!createRes.ok) {
      const errBody = await createRes.text();
      throw new Error(`Error al crear Google Sheet (${createRes.status}): ${errBody}`);
    }

    const createdData = await createRes.json();
    spreadsheetId = createdData.spreadsheetId;
    spreadsheetUrl =
      createdData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
  } else {
    // Inspect existing spreadsheet metadata to verify access and get actual sheet tab names
    const metaRes = await fetch(`${SHEETS_API_BASE}/${spreadsheetId}`, {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });

    if (!metaRes.ok) {
      const errBody = await metaRes.text();
      throw new Error(
        `No se pudo acceder al Google Sheet indicado (${metaRes.status}). Verifica el ID o permisos: ${errBody}`
      );
    }

    const metaData = await metaRes.json();
    spreadsheetUrl =
      metaData.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
    const existingTitles: string[] = (metaData.sheets || []).map(
      (s: { properties?: { title?: string } }) => s.properties?.title || ''
    );

    const requiredTabs = ['Finanzas', 'Recepcion', 'Tecnicos'];
    const missingTabs = requiredTabs.filter((t) => !existingTitles.includes(t));

    if (missingTabs.length > 0) {
      await fetch(`${SHEETS_API_BASE}/${spreadsheetId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missingTabs.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      });
    }
  }

  // 2. Build tabular matrix for Finanzas
  const financeRows: (string | number)[][] = [
    [
      'ID Transacción',
      'Fecha (Día)',
      'Semana ISO',
      'Mes',
      'Tipo',
      'Categoría',
      'Concepto / Detalle',
      'Monto (S/)',
      'Método de Pago',
      'Orden Asociada',
      'Cliente / Proveedor',
      'Registrado Por',
      'Rol Usuario',
    ],
    ...params.transactions.map((t) => [
      t.id,
      t.dayKey,
      t.weekKey,
      t.monthKey,
      t.type.toUpperCase(),
      t.category,
      t.concept,
      Number(t.amount.toFixed(2)),
      t.paymentMethod,
      t.relatedOrderId || '-',
      t.clientOrSupplier || '-',
      t.createdByName,
      t.createdByRole,
    ]),
  ];

  // 3. Build tabular matrix for Recepcion
  const receptionRows: (string | number)[][] = [
    [
      'N° Orden',
      'Turno',
      'Prioridad',
      'Estado',
      'Fecha Ingreso',
      'Cliente',
      'Teléfono',
      'DNI / RUC',
      'Tipo Equipo',
      'Marca y Modelo',
      'N° Serie',
      'Estado Físico',
      'Componentes Dejados',
      'Prediagnóstico',
      'Costo Estimado (S/)',
      'Técnico Asignado',
    ],
    ...params.orders.map((o) => [
      o.orderNumber,
      o.turnNumber,
      o.priority,
      o.status,
      o.dayKey,
      o.clientName,
      o.clientPhone,
      o.clientDocument || '-',
      o.deviceType,
      o.brandModel,
      o.serialNumber || 'S/N',
      o.physicalState,
      o.components || 'Solo equipo',
      o.preDiagnosis,
      Number(o.estimatedCost.toFixed(2)),
      o.assignedTechName,
    ]),
  ];

  // 4. Build tabular matrix for Tecnicos
  const techRows: (string | number)[][] = [
    [
      'ID Registro',
      'Fecha',
      'Técnico',
      'N° Orden',
      'Equipo Intervenido',
      'Tipo de Servicio',
      'Acción Realizada',
      'Repuestos Usados',
      'Importe (S/)',
      'Método Pago',
      'Estado',
    ],
    ...params.workLogs.map((w) => [
      w.id,
      w.dayKey,
      w.techName,
      w.orderNumber || '-',
      w.deviceSummary,
      w.serviceType,
      w.actionTaken,
      w.partsUsed || 'Ninguno',
      Number(w.amountCharged.toFixed(2)),
      w.paymentMethod,
      w.status,
    ]),
  ];

  // 5. Write values via batchUpdate
  const updateRes = await fetch(
    `${SHEETS_API_BASE}/${spreadsheetId}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: 'Finanzas!A1', values: financeRows },
          { range: 'Recepcion!A1', values: receptionRows },
          { range: 'Tecnicos!A1', values: techRows },
        ],
      }),
    }
  );

  if (!updateRes.ok) {
    const errBody = await updateRes.text();
    throw new Error(`Error al escribir reportes en Google Sheets (${updateRes.status}): ${errBody}`);
  }

  return {
    spreadsheetId,
    spreadsheetUrl,
    syncedAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    totalRows:
      params.transactions.length + params.orders.length + params.workLogs.length,
  };
}
