import React, { useState, useMemo } from 'react';
import {
  ArrowUpRight,
  ArrowDownRight,
  FileSpreadsheet,
  Plus,
  Trash2,
  Lock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Copy,
  Code2,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  PaymentMethod,
  TransactionCategory,
  TransactionType,
  FinancialTransaction,
  formatCurrency,
  formatTimestamp,
} from '../types/models';
import {
  downloadCsvForGoogleSheets,
  copyTableForGoogleSheets,
  syncViaFreeAppsScriptWebhook,
  FREE_GOOGLE_APPS_SCRIPT_CODE,
  SyncReportResult,
} from '../services/googleSheetsService';
import { VoiceDictationBar } from './VoiceDictationBar';
import { ParsedVoiceEntry } from '../services/voiceParser';

const INCOME_CATEGORIES: TransactionCategory[] = [
  'Servicio Técnico',
  'Venta de Repuestos / Productos',
];

const EXPENSE_CATEGORIES: TransactionCategory[] = [
  'Insumos y Repuestos',
  'Servicios Básicos / Alquiler',
  'Herramientas',
  'Otros',
];

const QUICK_INCOME_PRESETS = [
  {
    label: 'Mantenimiento Laptop / PC y cambio de pasta térmica',
    amount: 80,
    category: 'Servicio Técnico' as TransactionCategory,
  },
  {
    label: 'Formateo Windows 11 + Office y programas básicos',
    amount: 60,
    category: 'Servicio Técnico' as TransactionCategory,
  },
  {
    label: 'Reseteo de almohadillas y limpieza cabezal impresora',
    amount: 90,
    category: 'Servicio Técnico' as TransactionCategory,
  },
  {
    label: 'Recarga de sistema continuo / tintas impresora',
    amount: 45,
    category: 'Servicio Técnico' as TransactionCategory,
  },
  {
    label: 'Venta e instalación SSD NVMe 500GB / 1TB',
    amount: 185,
    category: 'Venta de Repuestos / Productos' as TransactionCategory,
  },
  {
    label: 'Kit 4 Tintas Originales Epson T544',
    amount: 160,
    category: 'Venta de Repuestos / Productos' as TransactionCategory,
  },
];

export const FinancialModule: React.FC = () => {
  const {
    transactions,
    orders,
    workLogs,
    effectiveRole,
    actualRole,
    todayKey,
    currentWeekKey,
    currentMonthKey,
    createTransaction,
    deleteTransaction,
  } = useAppState();

  // Form states (Order is omitted by default for rapid counter financial entry)
  const [txType, setTxType] = useState<TransactionType>('ingreso');
  const [category, setCategory] = useState<TransactionCategory>('Servicio Técnico');
  const [concept, setConcept] = useState('');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Efectivo');
  const [showOptionalOrderLink, setShowOptionalOrderLink] = useState(false);
  const [relatedOrderId, setRelatedOrderId] = useState('');
  const [clientOrSupplier, setClientOrSupplier] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Filters (Admin only)
  const [periodFilter, setPeriodFilter] = useState<'hoy' | 'semana' | 'mes' | 'todo'>('mes');
  const [methodFilter, setMethodFilter] = useState<'Todos' | PaymentMethod>('Todos');
  const [userFilter, setUserFilter] = useState<string>('Todos');

  // Free Export / Google Sheets States (No Google OAuth required)
  const [webhookUrl, setWebhookUrl] = useState(() => {
    try {
      return localStorage.getItem('techfix_sheets_webhook_url') || '';
    } catch {
      return '';
    }
  });
  const [isSyncingWebhook, setIsSyncingWebhook] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncReportResult | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [showAppsScriptModal, setShowAppsScriptModal] = useState(false);
  const [deleteConfirmTx, setDeleteConfirmTx] = useState<FinancialTransaction | null>(null);

  const handleTypeSwitch = (newType: TransactionType) => {
    if (effectiveRole !== 'admin' && newType === 'egreso') return;
    setTxType(newType);
    setCategory(
      newType === 'ingreso' ? 'Servicio Técnico' : 'Insumos y Repuestos'
    );
  };

  const handleApplyPreset = (preset: {
    label: string;
    amount: number;
    category: TransactionCategory;
  }) => {
    setTxType('ingreso');
    setCategory(preset.category);
    setConcept(preset.label);
    setAmount(String(preset.amount));
  };

  // Voice Dictation Handler
  const handleVoiceParsed = (parsed: ParsedVoiceEntry) => {
    if (effectiveRole === 'admin') {
      setTxType(parsed.txType);
      setCategory(parsed.category);
    } else {
      setTxType('ingreso');
      setCategory(
        parsed.category === 'Venta de Repuestos / Productos'
          ? 'Venta de Repuestos / Productos'
          : 'Servicio Técnico'
      );
    }
    if (parsed.description) {
      setConcept(parsed.description);
    }
    if (parsed.amount !== null && parsed.amount > 0) {
      setAmount(String(parsed.amount));
    }
    if (parsed.paymentMethod) {
      setPaymentMethod(parsed.paymentMethod);
    }
  };

  // 1-Tap Save directly from the Voice Dictation Bar (Without needing any intake order)
  const handleVoiceQuickSave = async (parsed: ParsedVoiceEntry) => {
    if (!parsed.description || !parsed.amount || parsed.amount <= 0) return;
    const finalType: TransactionType =
      effectiveRole === 'admin' ? parsed.txType : 'ingreso';
    const finalCategory: TransactionCategory =
      finalType === 'ingreso' &&
      parsed.category !== 'Servicio Técnico' &&
      parsed.category !== 'Venta de Repuestos / Productos'
        ? 'Servicio Técnico'
        : parsed.category;

    await createTransaction({
      type: finalType,
      category: finalCategory,
      concept: parsed.description,
      amount: parsed.amount,
      paymentMethod: parsed.paymentMethod || paymentMethod,
      relatedOrderId: '',
      clientOrSupplier: 'Directo (Sin Orden)',
    });

    setConcept('');
    setAmount('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseFloat(amount);
    if (!concept.trim() || Number.isNaN(numericAmount) || numericAmount <= 0) return;

    setIsSaving(true);
    try {
      await createTransaction({
        type: effectiveRole === 'admin' ? txType : 'ingreso',
        category,
        concept,
        amount: numericAmount,
        paymentMethod,
        relatedOrderId: showOptionalOrderLink ? relatedOrderId : '',
        clientOrSupplier: clientOrSupplier.trim() || 'Directo (Sin Orden)',
      });
      setConcept('');
      setAmount('');
      setRelatedOrderId('');
      setClientOrSupplier('');
    } finally {
      setIsSaving(false);
    }
  };

  // Financial Metrics Computation
  const metrics = useMemo(() => {
    let dayIncome = 0;
    let dayExpense = 0;
    let weekIncome = 0;
    let weekExpense = 0;
    let monthIncome = 0;
    let monthExpense = 0;
    let totalEfectivoIncome = 0;
    let totalYapeIncome = 0;

    const byUserMap = new Map<
      string,
      {
        uid: string;
        name: string;
        role: string;
        efectivo: number;
        yape: number;
        totalIncome: number;
        count: number;
      }
    >();

    transactions.forEach((t) => {
      const isIncome = t.type === 'ingreso';
      if (t.dayKey === todayKey) {
        if (isIncome) dayIncome += t.amount;
        else dayExpense += t.amount;
      }
      if (t.weekKey === currentWeekKey) {
        if (isIncome) weekIncome += t.amount;
        else weekExpense += t.amount;
      }
      if (t.monthKey === currentMonthKey) {
        if (isIncome) monthIncome += t.amount;
        else monthExpense += t.amount;
      }

      if (isIncome) {
        if (t.paymentMethod === 'Efectivo') totalEfectivoIncome += t.amount;
        if (t.paymentMethod === 'Yape') totalYapeIncome += t.amount;

        const existing = byUserMap.get(t.createdByUid) || {
          uid: t.createdByUid,
          name: t.createdByName,
          role: t.createdByRole,
          efectivo: 0,
          yape: 0,
          totalIncome: 0,
          count: 0,
        };
        if (t.paymentMethod === 'Efectivo') existing.efectivo += t.amount;
        if (t.paymentMethod === 'Yape') existing.yape += t.amount;
        existing.totalIncome += t.amount;
        existing.count += 1;
        byUserMap.set(t.createdByUid, existing);
      }
    });

    return {
      dayIncome,
      dayExpense,
      weekIncome,
      weekExpense,
      weekNet: weekIncome - weekExpense,
      monthIncome,
      monthExpense,
      monthNet: monthIncome - monthExpense,
      totalEfectivoIncome,
      totalYapeIncome,
      byUserList: Array.from(byUserMap.values()).sort(
        (a, b) => b.totalIncome - a.totalIncome
      ),
    };
  }, [transactions, todayKey, currentWeekKey, currentMonthKey]);

  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      if (effectiveRole !== 'admin') {
        return t.dayKey === todayKey && t.type === 'ingreso';
      }
      const matchesPeriod =
        periodFilter === 'todo' ||
        (periodFilter === 'hoy' && t.dayKey === todayKey) ||
        (periodFilter === 'semana' && t.weekKey === currentWeekKey) ||
        (periodFilter === 'mes' && t.monthKey === currentMonthKey);
      const matchesMethod =
        methodFilter === 'Todos' || t.paymentMethod === methodFilter;
      const matchesUser =
        userFilter === 'Todos' || t.createdByUid === userFilter;
      return matchesPeriod && matchesMethod && matchesUser;
    });
  }, [
    transactions,
    effectiveRole,
    periodFilter,
    methodFilter,
    userFilter,
    todayKey,
    currentWeekKey,
    currentMonthKey,
  ]);

  const handleDownloadCsv = () => {
    setSyncError(null);
    const res = downloadCsvForGoogleSheets({ transactions, orders, workLogs });
    setSyncResult(res);
  };

  const handleCopyClipboard = async () => {
    setSyncError(null);
    try {
      const res = await copyTableForGoogleSheets(transactions);
      setSyncResult(res);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleWebhookSync = async () => {
    setSyncError(null);
    setIsSyncingWebhook(true);
    try {
      localStorage.setItem('techfix_sheets_webhook_url', webhookUrl.trim());
      const res = await syncViaFreeAppsScriptWebhook({
        webhookUrl,
        transactions,
        workLogs,
        orders,
      });
      setSyncResult(res);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : String(err));
    } finally {
      setIsSyncingWebhook(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Admin vs Technician Financial Visibility Header */}
      {effectiveRole === 'admin' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">
              Ingresos Hoy ({todayKey})
            </p>
            <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {formatCurrency(metrics.dayIncome)}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Egresos Hoy: {formatCurrency(metrics.dayExpense)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">
              Total Semanal ({currentWeekKey})
            </p>
            <p className="text-2xl font-bold text-blue-600 font-mono tabular-nums mt-1">
              {formatCurrency(metrics.weekIncome)}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Neto Semana: {formatCurrency(metrics.weekNet)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">
              Total Mensual ({currentMonthKey})
            </p>
            <p className="text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1">
              {formatCurrency(metrics.monthIncome)}
            </p>
            <p className="text-xs text-slate-500 mt-1 font-mono tabular-nums">
              Egresos Mes: {formatCurrency(metrics.monthExpense)} · Neto:{' '}
              {formatCurrency(metrics.monthNet)}
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs text-slate-500">
              Arqueo por Canal (Efectivo vs Yape)
            </p>
            <div className="mt-1.5 space-y-1 font-mono tabular-nums">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-600">Efectivo Caja:</span>
                <strong className="text-slate-900">
                  {formatCurrency(metrics.totalEfectivoIncome)}
                </strong>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-purple-700 font-semibold">Yape Digital:</span>
                <strong className="text-purple-700">
                  {formatCurrency(metrics.totalYapeIncome)}
                </strong>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Lock className="w-5 h-5 text-amber-600 shrink-0" />
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Modo Técnico — Anote Directo por Voz de Servicios y Ventas del Día ({todayKey})
              </h3>
              <p className="text-xs text-slate-500">
                Sin orden de ingreso obligatoria: Usa el botón de voz para describir qué hiciste y decir el precio al final. El historial general está reservado para Administración.
              </p>
            </div>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-xs text-slate-500">Tus Ingresos Anotados Hoy</p>
            <p className="text-xl font-bold text-blue-600 font-mono tabular-nums">
              {formatCurrency(metrics.dayIncome)}
            </p>
          </div>
        </div>
      )}

      {/* Main Split: Voice + Order-Free Agile Registration Form (Left 5 cols) + Ledger & Breakdown (Right 7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 5 cols: Agile Financial Entry Form (NO ORDER REQUIRED) */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-lg font-bold text-slate-900">
              01. Anotar Ingreso o Egreso (Sin Orden de Ingreso)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Prioridad financiera: Registra directo con el botón de voz diciendo lo que se hizo y el costo al final, o usa un toque rápido.
            </p>
          </div>

          {/* VOICE DICTATION BAR WITH FINAL COST EXTRACTION */}
          <VoiceDictationBar
            onParsedResult={handleVoiceParsed}
            onQuickSave={handleVoiceQuickSave}
            allowExpenseExamples={effectiveRole === 'admin'}
            helperLabel='Pulsa "Hablar por Micrófono", describe el servicio o gasto y di el costo al final (ej: "Limpieza de cabezal Epson L3250 90 soles yape")'
          />

          {/* Type Selector: Ingreso vs Egreso (Egreso enabled for Admin) */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => handleTypeSwitch('ingreso')}
              className={`h-10 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                txType === 'ingreso'
                  ? 'bg-white text-emerald-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              Ingreso (Servicio / Venta)
            </button>
            <button
              type="button"
              disabled={effectiveRole !== 'admin'}
              onClick={() => handleTypeSwitch('egreso')}
              className={`h-10 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 transition-colors ${
                effectiveRole !== 'admin'
                  ? 'opacity-40 cursor-not-allowed text-slate-400'
                  : txType === 'egreso'
                  ? 'bg-white text-red-600 shadow-xs cursor-pointer'
                  : 'text-slate-600 hover:text-slate-900 cursor-pointer'
              }`}
            >
              <ArrowDownRight className="w-4 h-4" />
              Egreso / Gasto {effectiveRole !== 'admin' && '(Solo Admin)'}
            </button>
          </div>

          {/* Quick Touch Presets for Common Workshop Services/Parts */}
          {txType === 'ingreso' && (
            <div>
              <p className="text-xs font-semibold text-slate-600 mb-1.5">
                Servicios Frecuentes en 1 Toque (Sin Orden):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {QUICK_INCOME_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => handleApplyPreset(preset)}
                    className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-md transition-colors text-left cursor-pointer"
                  >
                    {preset.label} ·{' '}
                    <span className="font-mono font-bold text-blue-700">
                      S/ {preset.amount}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Category Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Categoría del Movimiento *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(txType === 'ingreso' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(
                  (cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`h-10 px-3 text-xs font-semibold rounded-lg border text-left truncate transition-colors cursor-pointer ${
                        category === cat
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {cat}
                    </button>
                  )
                )}
              </div>
            </div>

            {/* Concept & Description of What Was Done */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descripción de lo que se hizo / Concepto *
              </label>
              <textarea
                rows={2}
                required
                value={concept}
                onChange={(e) => setConcept(e.target.value)}
                placeholder={
                  txType === 'ingreso'
                    ? 'Se autocompleta con el botón de voz o escribe aquí qué servicio o venta se realizó...'
                    : 'Se autocompleta con el botón de voz o escribe el detalle del gasto/egreso...'
                }
                className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Amount & Payment Method (Efectivo / Yape) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Costo / Monto Final (S/) *
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0.50"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 text-base font-bold font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Método de Pago *
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Efectivo')}
                    className={`h-11 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                      paymentMethod === 'Efectivo'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Efectivo
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('Yape')}
                    className={`h-11 text-xs font-bold rounded-lg border transition-colors cursor-pointer ${
                      paymentMethod === 'Yape'
                        ? 'bg-purple-700 text-white border-purple-700'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    Yape
                  </button>
                </div>
              </div>
            </div>

            {/* Collapsible Optional Order / Client Link (Omitted by default!) */}
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowOptionalOrderLink(!showOptionalOrderLink)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                {showOptionalOrderLink ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Ocultar cliente u orden (se registrará directo sin orden)
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    + Añadir nombre de cliente o vincular orden (Opcional — Omitido por defecto)
                  </>
                )}
              </button>

              {showOptionalOrderLink && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3 p-3 bg-slate-50 border border-slate-200 rounded-lg">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {txType === 'ingreso' ? 'Cliente (Opcional)' : 'Proveedor (Opcional)'}
                    </label>
                    <input
                      type="text"
                      value={clientOrSupplier}
                      onChange={(e) => setClientOrSupplier(e.target.value)}
                      placeholder="Mostrador / Directo"
                      className="w-full h-10 px-3 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Orden de Ingreso (Opcional)
                    </label>
                    <select
                      value={relatedOrderId}
                      onChange={(e) => setRelatedOrderId(e.target.value)}
                      className="w-full h-10 px-2.5 text-xs bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="">-- Sin Orden de Ingreso --</option>
                      {orders.map((o) => (
                        <option key={o.id} value={o.orderNumber}>
                          {o.orderNumber} — {o.brandModel}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className={`w-full h-12 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                txType === 'ingreso'
                  ? 'bg-emerald-600 hover:bg-emerald-700'
                  : 'bg-red-600 hover:bg-red-700'
              }`}
            >
              <Plus className="w-4 h-4" />
              {isSaving
                ? 'Anotando...'
                : txType === 'ingreso'
                ? `Anotar Ingreso Directo en ${paymentMethod}`
                : `Anotar Egreso Directo en ${paymentMethod}`}
            </button>
          </form>
        </section>

        {/* Right 7 cols: Per-User Breakdown, Free Export / Sheets Sync & Transactions Table */}
        <div className="lg:col-span-7 space-y-6">
          {effectiveRole === 'admin' && (
            <>
              {/* Revenue Differentiation By User / Technician */}
              <section className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      02. Ingresos Diferenciados por Usuario / Técnico
                    </h2>
                    <p className="text-xs text-slate-500">
                      Control de productividad y recaudación en Efectivo y Yape por cada usuario simple.
                    </p>
                  </div>
                </div>

                {metrics.byUserList.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4">
                    Aún no se registran ingresos para desglosar por usuario.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-4">Usuario / Técnico</th>
                          <th className="py-2.5 px-3">Rol</th>
                          <th className="py-2.5 px-3 text-right">Servicios/Ventas</th>
                          <th className="py-2.5 px-3 text-right">Efectivo</th>
                          <th className="py-2.5 px-3 text-right">Yape</th>
                          <th className="py-2.5 pl-3 text-right">Total Recaudado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {metrics.byUserList.map((u) => (
                          <tr key={u.uid} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-4 font-semibold text-slate-900">
                              {u.name}
                            </td>
                            <td className="py-2.5 px-3 text-slate-600 capitalize">
                              {u.role}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {u.count}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                              {formatCurrency(u.efectivo)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums text-purple-700 font-semibold">
                              {formatCurrency(u.yape)}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono tabular-nums font-bold text-emerald-700">
                              {formatCurrency(u.totalIncome)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Free GitHub-Portable Google Sheets & Excel Export (Zero Google OAuth required!) */}
              <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">
                      03. Reportes para Google Sheets y Excel (100% Libre — Funciona en GitHub)
                    </h2>
                    <p className="text-xs text-slate-500">
                      Sin bloqueos de correo ni cuentas de pago: descarga en Excel/CSV, copia directo o usa un Webhook libre.
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="h-10 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    Descargar Excel / CSV
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyClipboard}
                    className="h-10 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 transition-colors cursor-pointer"
                  >
                    <Copy className="w-4 h-4" />
                    Copiar Tabla para Pegar en Google Sheets
                  </button>

                  <button
                    type="button"
                    onClick={() => setShowAppsScriptModal(true)}
                    className="h-10 px-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Code2 className="w-4 h-4" />
                    Configurar Webhook Gratis
                  </button>
                </div>

                {/* Optional Free Apps Script Webhook input */}
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={webhookUrl}
                    onChange={(e) => setWebhookUrl(e.target.value)}
                    placeholder="Opcional: Pega URL de tu Google Apps Script (https://script.google.com/macros/s/.../exec)"
                    className="flex-1 h-9 px-3 text-xs font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                  />
                  {webhookUrl.trim() && (
                    <button
                      type="button"
                      disabled={isSyncingWebhook}
                      onClick={handleWebhookSync}
                      className="h-9 px-4 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      {isSyncingWebhook ? 'Enviando...' : 'Enviar a Google Sheet'}
                    </button>
                  )}
                </div>

                {syncError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700">
                    {syncError}
                  </div>
                )}

                {syncResult && (
                  <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg flex items-center gap-2.5 text-xs text-emerald-900">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      {syncResult.message} ({syncResult.totalRows} registros ·{' '}
                      <strong className="font-mono">{syncResult.syncedAt}</strong>)
                    </span>
                  </div>
                )}
              </section>
            </>
          )}

          {/* Transactions Ledger Table */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {effectiveRole === 'admin'
                    ? '04. Libro de Ingresos y Egresos'
                    : `Tus Servicios y Ventas Anotados Hoy (${todayKey})`}
                </h2>
                <p className="text-xs text-slate-500">
                  {effectiveRole === 'admin'
                    ? 'Filtra por período (Hoy, Semana, Mes), canal de pago o usuario.'
                    : 'Vista restringida al día actual: sin acceso al historial financiero general.'}
                </p>
              </div>

              {effectiveRole === 'admin' && (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                    {(
                      [
                        { id: 'hoy', label: 'Hoy' },
                        { id: 'semana', label: 'Semana' },
                        { id: 'mes', label: 'Mes' },
                        { id: 'todo', label: 'Todo' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setPeriodFilter(p.id)}
                        className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors ${
                          periodFilter === p.id
                            ? 'bg-white text-slate-900 shadow-xs font-semibold'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>

                  <select
                    value={methodFilter}
                    onChange={(e) => setMethodFilter(e.target.value as 'Todos' | PaymentMethod)}
                    className="h-8 px-2.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                  >
                    <option value="Todos">Pago: Todos</option>
                    <option value="Efectivo">Solo Efectivo</option>
                    <option value="Yape">Solo Yape</option>
                  </select>

                  <select
                    value={userFilter}
                    onChange={(e) => setUserFilter(e.target.value)}
                    className="h-8 px-2.5 text-xs bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                  >
                    <option value="Todos">Usuario: Todos</option>
                    {metrics.byUserList.map((u) => (
                      <option key={u.uid} value={u.uid}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {filteredTransactions.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-slate-200 rounded-xl">
                <p className="text-sm font-semibold text-slate-700">
                  Sin movimientos financieros en este filtro
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Pulsa el botón "Hablar por Micrófono" a la izquierda para anotar un servicio o gasto diciendo el costo al final.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Fecha / Usuario</th>
                      <th className="py-2.5 px-3">Descripción del Servicio / Concepto</th>
                      <th className="py-2.5 px-3">Canal</th>
                      <th className="py-2.5 pl-3 text-right">Importe</th>
                      {actualRole === 'admin' && <th className="py-2.5 pl-2 text-right">Acción</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {filteredTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-3 pr-3 whitespace-nowrap">
                          <p className="font-mono text-slate-800">{tx.dayKey}</p>
                          <p className="text-slate-500">
                            {tx.createdByName} · {formatTimestamp(tx.createdAt).split(',')[1] || ''}
                          </p>
                        </td>
                        <td className="py-3 px-3">
                          <p className="font-semibold text-slate-900">{tx.concept}</p>
                          <p className="text-slate-500">
                            {tx.category}
                            {tx.relatedOrderId
                              ? ` · Orden ${tx.relatedOrderId}`
                              : ' · Directo (Sin Orden)'}
                          </p>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              tx.paymentMethod === 'Yape'
                                ? 'text-purple-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {tx.paymentMethod}
                          </span>
                        </td>
                        <td
                          className={`py-3 pl-3 text-right font-mono tabular-nums font-bold whitespace-nowrap ${
                            tx.type === 'ingreso' ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {tx.type === 'ingreso' ? '+' : '-'} {formatCurrency(tx.amount)}
                        </td>
                        {actualRole === 'admin' && (
                          <td className="py-3 pl-2 text-right">
                            <button
                              type="button"
                              onClick={() => setDeleteConfirmTx(tx)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-md transition-colors cursor-pointer"
                              title="Eliminar transacción"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Modal: Free Google Apps Script Webhook Instructions */}
      {showAppsScriptModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                Conexión Libre con Google Sheets (Sin OAuth ni Servicios de Pago)
              </h3>
              <button
                type="button"
                onClick={() => setShowAppsScriptModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-600">
              Para conectar cualquier hoja de Google Sheets gratis incluso cuando subas la app a GitHub: abre tu Google Sheet, ve a <strong>Extensiones → Apps Script</strong>, pega este código y publícalo como <strong>Aplicación web (Cualquier persona)</strong>.
            </p>
            <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto">
              <code>{FREE_GOOGLE_APPS_SCRIPT_CODE}</code>
            </pre>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(FREE_GOOGLE_APPS_SCRIPT_CODE);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
              >
                Copiar Código Apps Script
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal before deleting a transaction */}
      {deleteConfirmTx && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              ¿Eliminar movimiento financiero?
            </h3>
            <p className="text-xs text-slate-600">
              Se eliminará permanentemente el registro{' '}
              <strong>{deleteConfirmTx.concept}</strong> por{' '}
              <strong className="font-mono">{formatCurrency(deleteConfirmTx.amount)}</strong>.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmTx(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteTransaction(deleteConfirmTx.id);
                  setDeleteConfirmTx(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg"
              >
                Confirmar Eliminación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
