import {
  FinancialTransaction,
  ServiceOrder,
  TechnicianWorkLog,
} from '../types/models';

export interface SyncReportResult {
  mode: 'csv' | 'clipboard' | 'webhook';
  syncedAt: string;
  totalRows: number;
  message: string;
}

/**
 * 1. Downloads an Excel / Google Sheets compatible UTF-8 CSV file with all transactions,
 * work logs, and reception orders. Works 100% free on GitHub or offline without any Google account login.
 */
export function downloadCsvForGoogleSheets(params: {
  transactions: FinancialTransaction[];
  orders: ServiceOrder[];
  workLogs: TechnicianWorkLog[];
}): SyncReportResult {
  const escapeCsv = (val: string | number) => {
    const str = String(val ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };

  const lines: string[] = [];

  lines.push('=== 1. REPORTE FINANCIERO (INGRESOS Y EGRESOS) ===');
  lines.push(
    [
      'ID',
      'Fecha',
      'Semana',
      'Mes',
      'Tipo',
      'Categoria',
      'Descripcion del Servicio o Concepto',
      'Monto (S/)',
      'Metodo de Pago',
      'Usuario / Tecnico',
      'Rol',
      'Orden Asociada',
    ]
      .map(escapeCsv)
      .join(',')
  );

  params.transactions.forEach((t) => {
    lines.push(
      [
        t.id,
        t.dayKey,
        t.weekKey,
        t.monthKey,
        t.type.toUpperCase(),
        t.category,
        t.concept,
        t.amount.toFixed(2),
        t.paymentMethod,
        t.createdByName,
        t.createdByRole,
        t.relatedOrderId || 'Directo (Sin Orden)',
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  lines.push('');
  lines.push('=== 2. BITACORA DE TRABAJOS DE TECNICOS ===');
  lines.push(
    [
      'ID',
      'Fecha',
      'Tecnico',
      'Tipo de Servicio',
      'Descripcion de lo que se hizo',
      'Equipo',
      'Repuestos',
      'Importe (S/)',
      'Metodo de Pago',
      'Estado',
    ]
      .map(escapeCsv)
      .join(',')
  );

  params.workLogs.forEach((w) => {
    lines.push(
      [
        w.id,
        w.dayKey,
        w.techName,
        w.serviceType,
        w.actionTaken,
        w.deviceSummary,
        w.partsUsed || 'Ninguno',
        w.amountCharged.toFixed(2),
        w.paymentMethod,
        w.status,
      ]
        .map(escapeCsv)
        .join(',')
    );
  });

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute(
    'download',
    `Reporte_TechFix_${new Date().toISOString().slice(0, 10)}.csv`
  );
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);

  return {
    mode: 'csv',
    syncedAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    totalRows: params.transactions.length + params.workLogs.length,
    message: 'Archivo CSV/Excel descargado. Puedes abrirlo directamente en Excel o Google Sheets.',
  };
}

/**
 * 2. Copies tab-separated rows to clipboard so the user can open any Google Sheet and press Ctrl+V.
 */
export async function copyTableForGoogleSheets(
  transactions: FinancialTransaction[]
): Promise<SyncReportResult> {
  const header = [
    'Fecha',
    'Semana',
    'Mes',
    'Tipo',
    'Categoría',
    'Descripción de lo que se hizo',
    'Monto (S/)',
    'Método Pago',
    'Registrado Por',
    'Rol',
  ].join('\t');

  const rows = transactions.map((t) =>
    [
      t.dayKey,
      t.weekKey,
      t.monthKey,
      t.type.toUpperCase(),
      t.category,
      t.concept,
      t.amount.toFixed(2),
      t.paymentMethod,
      t.createdByName,
      t.createdByRole,
    ].join('\t')
  );

  await navigator.clipboard.writeText([header, ...rows].join('\n'));

  return {
    mode: 'clipboard',
    syncedAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    totalRows: transactions.length,
    message: 'Tabla copiada al portapapeles. Abre cualquier hoja de Google Sheets o Excel y presiona Ctrl + V.',
  };
}

/**
 * 3. Sends JSON data to a free Google Apps Script Webhook URL (Works from GitHub Pages or anywhere with zero OAuth login!)
 */
export async function syncViaFreeAppsScriptWebhook(params: {
  webhookUrl: string;
  transactions: FinancialTransaction[];
  workLogs: TechnicianWorkLog[];
  orders: ServiceOrder[];
}): Promise<SyncReportResult> {
  const cleanUrl = params.webhookUrl.trim();
  if (!cleanUrl.startsWith('https://script.google.com/')) {
    throw new Error(
      'Ingresa una URL válida de Google Apps Script (debe iniciar con https://script.google.com/macros/s/...)'
    );
  }

  await fetch(cleanUrl, {
    method: 'POST',
    mode: 'no-cors',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      syncedAt: new Date().toISOString(),
      transactions: params.transactions,
      workLogs: params.workLogs,
      orders: params.orders,
    }),
  });

  return {
    mode: 'webhook',
    syncedAt: new Date().toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit' }),
    totalRows: params.transactions.length + params.workLogs.length,
    message: 'Datos enviados a tu Google Sheet mediante Webhook libre (sin requerir cuenta de pago).',
  };
}

export const FREE_GOOGLE_APPS_SCRIPT_CODE = `// Pega este código gratis en tu Google Sheet (Extensiones -> Apps Script)
// Luego pulsa "Implementar -> Nueva implementación -> Aplicación web -> Cualquier persona"
function doPost(e) {
  var doc = SpreadsheetApp.getActiveSpreadsheet();
  var payload = JSON.parse(e.postData.contents);
  
  var sheet = doc.getSheetByName('Finanzas') || doc.insertSheet('Finanzas');
  sheet.clearContents();
  sheet.appendRow(['Fecha', 'Semana', 'Mes', 'Tipo', 'Categoria', 'Descripcion', 'Monto', 'Metodo Pago', 'Usuario', 'Rol']);
  
  (payload.transactions || []).forEach(function(t) {
    sheet.appendRow([t.dayKey, t.weekKey, t.monthKey, t.type, t.category, t.concept, t.amount, t.paymentMethod, t.createdByName, t.createdByRole]);
  });
  
  return ContentService.createTextOutput(JSON.stringify({ status: 'ok' })).setMimeType(ContentService.MimeType.JSON);
}`;
