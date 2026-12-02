import React, { useState, useMemo } from 'react';
import {
  Printer,
  FileText,
  Tag,
  Plus,
  Search,
  CheckCircle2,
  Eye,
  X,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  DeviceType,
  OrderPriority,
  OrderStatus,
  ServiceOrder,
  formatCurrency,
  formatTimestamp,
} from '../types/models';
import {
  downloadIntakeOrderPDF,
  downloadAdhesiveLabelPDF,
} from '../services/pdfGenerator';

const DEVICE_TYPES: DeviceType[] = [
  'Laptop',
  'PC Escritorio',
  'Impresora Tinta',
  'Impresora Láser',
  'Impresora Matricial',
  'Monitor / Periférico',
  'Otro',
];

const PRIORITIES: OrderPriority[] = ['Normal', 'Alta', 'Urgente'];

const ORDER_STATUSES: OrderStatus[] = [
  'En Cola',
  'En Diagnóstico',
  'En Reparación',
  'Listo para Entrega',
  'Entregado',
];

const COMPONENT_PRESETS = [
  'Cargador original',
  'Cable de poder',
  'Cable USB',
  'Sistema continuo / Tintas',
  'Bandeja de papel',
  'Maletín / Funda',
];

const PHYSICAL_PRESETS = [
  'Buen estado estético',
  'Desgaste normal de uso',
  'Rayaduras en tapa/carcasa',
  'Bisagra rígida o fisurada',
  'Almohadillas saturadas',
  'Sin tornillos inferiores',
];

export const ReceptionModule: React.FC = () => {
  const {
    orders,
    effectiveRole,
    createServiceOrder,
    updateServiceOrderStatus,
    deleteServiceOrder,
  } = useAppState();

  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientDocument, setClientDocument] = useState('');
  const [deviceType, setDeviceType] = useState<DeviceType>('Laptop');
  const [brandModel, setBrandModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [physicalState, setPhysicalState] = useState('Buen estado estético');
  const [components, setComponents] = useState('Cargador original');
  const [preDiagnosis, setPreDiagnosis] = useState('');
  const [priority, setPriority] = useState<OrderPriority>('Normal');
  const [estimatedCost, setEstimatedCost] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'Todos'>('Todos');
  const [priorityFilter, setPriorityFilter] = useState<OrderPriority | 'Todas'>('Todas');

  // Preview Modal for Order PDF & Thermal Label
  const [previewOrder, setPreviewOrder] = useState<ServiceOrder | null>(null);
  const [deleteConfirmOrder, setDeleteConfirmOrder] = useState<ServiceOrder | null>(null);

  const handleAppendComponent = (preset: string) => {
    setComponents((prev) => {
      if (!prev.trim()) return preset;
      if (prev.toLowerCase().includes(preset.toLowerCase())) return prev;
      return `${prev}, ${preset}`;
    });
  };

  const handleAppendPhysical = (preset: string) => {
    setPhysicalState((prev) => {
      if (!prev.trim()) return preset;
      if (prev.toLowerCase().includes(preset.toLowerCase())) return prev;
      return `${prev}, ${preset}`;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim() || !clientPhone.trim() || !brandModel.trim() || !preDiagnosis.trim()) {
      return;
    }
    setIsSubmitting(true);
    try {
      const created = await createServiceOrder({
        clientName,
        clientPhone,
        clientDocument,
        deviceType,
        brandModel,
        serialNumber,
        physicalState,
        components,
        preDiagnosis,
        priority,
        estimatedCost: parseFloat(estimatedCost) || 0,
      });

      setClientName('');
      setClientPhone('');
      setClientDocument('');
      setBrandModel('');
      setSerialNumber('');
      setPreDiagnosis('');
      setEstimatedCost('');
      setPreviewOrder(created);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const matchesStatus = statusFilter === 'Todos' || o.status === statusFilter;
      const matchesPriority = priorityFilter === 'Todas' || o.priority === priorityFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        o.orderNumber.toLowerCase().includes(q) ||
        o.turnNumber.toLowerCase().includes(q) ||
        o.clientName.toLowerCase().includes(q) ||
        o.brandModel.toLowerCase().includes(q) ||
        o.serialNumber.toLowerCase().includes(q);
      return matchesStatus && matchesPriority && matchesQuery;
    });
  }, [orders, statusFilter, priorityFilter, searchQuery]);

  const queueCounts = useMemo(() => {
    return {
      total: orders.length,
      enCola: orders.filter((o) => o.status === 'En Cola').length,
      enProceso: orders.filter(
        (o) => o.status === 'En Diagnóstico' || o.status === 'En Reparación'
      ).length,
      listos: orders.filter((o) => o.status === 'Listo para Entrega').length,
      urgentes: orders.filter((o) => o.priority === 'Urgente' && o.status !== 'Entregado').length,
    };
  }, [orders]);

  return (
    <div className="space-y-8">
      {/* Operational KPI Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Turnos Activos Visible</p>
          <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {queueCounts.total}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">En Cola de Espera</p>
          <p className="text-2xl font-bold text-amber-600 font-mono tabular-nums mt-1">
            {queueCounts.enCola}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">En Diagnóstico / Taller</p>
          <p className="text-2xl font-bold text-blue-600 font-mono tabular-nums mt-1">
            {queueCounts.enProceso}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <p className="text-xs text-slate-500">Listos para Entrega</p>
          <p className="text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1">
            {queueCounts.listos}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
          <p className="text-xs text-slate-500">Prioridad Urgente</p>
          <p className="text-2xl font-bold text-red-600 font-mono tabular-nums mt-1">
            {queueCounts.urgentes}
          </p>
        </div>
      </div>

      {/* Main Split: Fast Touch Reception Form (Left 5 cols) + Active Queue & Labels Table (Right 7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Column: Touch Intake Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6">
          <div className="border-b border-slate-100 pb-4 mb-5">
            <h2 className="text-lg font-bold text-slate-900">
              01. Registro Rápido de Recepción
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Genera automáticamente número de turno, orden en PDF y etiqueta adhesiva para el equipo.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Client Data */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nombre del Cliente o Empresa *
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Ej. Juan Carlos Paredes / Estudio Contable"
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Teléfono / WhatsApp *
                </label>
                <input
                  type="tel"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="987 654 321"
                  className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  DNI / RUC (Opcional)
                </label>
                <input
                  type="text"
                  value={clientDocument}
                  onChange={(e) => setClientDocument(e.target.value)}
                  placeholder="45891203"
                  className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Device Category Selector (Touch Buttons) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tipo de Equipo Recibido *
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {DEVICE_TYPES.map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDeviceType(type)}
                    className={`h-10 px-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap truncate ${
                      deviceType === type
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Brand, Model & Serial */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Marca y Modelo *
                </label>
                <input
                  type="text"
                  required
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="Ej. Epson L3250 / HP Victus 15"
                  className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  N° de Serie (S/N)
                </label>
                <input
                  type="text"
                  value={serialNumber}
                  onChange={(e) => setSerialNumber(e.target.value)}
                  placeholder="X7K9021"
                  className="w-full h-11 px-3.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Physical Condition with Quick Touch Presets */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Estado Físico del Equipo *
                </label>
                <span className="text-xs text-slate-400">Toque rápido para añadir</span>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PHYSICAL_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAppendPhysical(preset)}
                    className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                required
                value={physicalState}
                onChange={(e) => setPhysicalState(e.target.value)}
                placeholder="Describe rayaduras, golpes, estado de pantalla o bandejas..."
                className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Components & Accessories Left */}
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Componentes y Accesorios Recibidos
                </label>
                <span className="text-xs text-slate-400">Toque rápido para añadir</span>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {COMPONENT_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAppendComponent(preset)}
                    className="px-2.5 py-1 text-xs bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md transition-colors whitespace-nowrap"
                  >
                    + {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={components}
                onChange={(e) => setComponents(e.target.value)}
                placeholder="Cargador, cable de poder, bandeja de salida..."
                className="w-full h-11 px-3.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Prediagnosis */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Falla Reportada y Prediagnóstico Inicial *
              </label>
              <textarea
                rows={3}
                required
                value={preDiagnosis}
                onChange={(e) => setPreDiagnosis(e.target.value)}
                placeholder="Describe el problema reportado por el cliente y las pruebas preliminares..."
                className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Priority & Estimated Budget */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Prioridad del Turno
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={`h-9 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                        priority === p
                          ? p === 'Urgente'
                            ? 'bg-red-600 text-white'
                            : p === 'Alta'
                            ? 'bg-amber-600 text-white'
                            : 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Presupuesto Estimado (S/)
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  value={estimatedCost}
                  onChange={(e) => setEstimatedCost(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 text-sm font-mono tabular-nums bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full h-12 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isSubmitting
                ? 'Generando Orden y Turno...'
                : 'Registrar Ingreso y Generar Orden PDF / Etiqueta'}
            </button>
          </form>
        </section>

        {/* Right Column: Turn Queue & PDF / Label Actions */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4 mb-5">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                02. Control de Turnos, Estados y Etiquetas
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Actualiza el estado del equipo en tiempo real e imprime la orden o etiqueta adhesiva térmica.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar orden, turno, cliente, serie..."
                className="w-full h-10 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Interactive Status & Priority Segmented Filter Bars */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Todos', ...ORDER_STATUSES] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['Todas', ...PRIORITIES] as const).map((pr) => (
                <button
                  key={pr}
                  type="button"
                  onClick={() => setPriorityFilter(pr)}
                  className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    priorityFilter === pr
                      ? 'bg-white text-slate-900 shadow-xs font-semibold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {pr === 'Todas' ? 'Prioridad: Todas' : pr}
                </button>
              ))}
            </div>
          </div>

          {/* Orders List */}
          {filteredOrders.length === 0 ? (
            <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl">
              <Printer className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-700">
                No hay órdenes de recepción en esta vista
              </p>
              <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
                Completa el formulario de la izquierda para registrar el ingreso de una computadora o impresora y generar su PDF.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200">
              {filteredOrders.map((order) => (
                <div
                  key={order.id}
                  className="py-4 first:pt-0 last:pb-0 flex flex-col gap-3"
                >
                  {/* Top metadata row: Zero-pill clean unboxed metadata with typographic separators */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-bold text-slate-900">
                        {order.orderNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono font-semibold text-blue-600">
                        Turno {order.turnNumber}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`font-semibold ${
                          order.priority === 'Urgente'
                            ? 'text-red-600'
                            : order.priority === 'Alta'
                            ? 'text-amber-600'
                            : 'text-slate-600'
                        }`}
                      >
                        Prioridad {order.priority}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(order.createdAt)}</span>
                    </div>

                    <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                      {formatCurrency(order.estimatedCost)}
                    </span>
                  </div>

                  {/* Primary Device & Client Title */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {order.deviceType}: {order.brandModel}
                      </h3>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Cliente: <strong className="text-slate-800">{order.clientName}</strong> · Tel:{' '}
                        <span className="font-mono">{order.clientPhone}</span> · S/N:{' '}
                        <span className="font-mono">{order.serialNumber || 'S/N'}</span>
                      </p>
                    </div>
                  </div>

                  {/* Physical State, Components & Prediagnosis summary */}
                  <div className="text-xs text-slate-600 space-y-1 bg-slate-50 p-3 rounded-lg border border-slate-100">
                    <p>
                      <span className="font-semibold text-slate-800">Prediagnóstico:</span>{' '}
                      {order.preDiagnosis}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-800">Estado Físico:</span>{' '}
                      {order.physicalState} ·{' '}
                      <span className="font-semibold text-slate-800">Componentes:</span>{' '}
                      {order.components}
                    </p>
                  </div>

                  {/* Interactive Status Workflow & PDF / Adhesive Label Controls */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    {/* Turn Status Selector */}
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-semibold text-slate-600">
                        Estado:
                      </label>
                      <select
                        value={order.status}
                        disabled={order.status === 'Entregado' && effectiveRole !== 'admin'}
                        onChange={(e) =>
                          updateServiceOrderStatus(order.id, e.target.value as OrderStatus)
                        }
                        className="h-9 px-3 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* PDF & Label Action Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPreviewOrder(order)}
                        className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Vista Previa
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadIntakeOrderPDF(order)}
                        className="h-9 px-3 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        PDF Orden
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadAdhesiveLabelPDF(order)}
                        className="h-9 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Tag className="w-3.5 h-3.5" />
                        PDF Etiqueta
                      </button>
                      {effectiveRole === 'admin' && (
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmOrder(order)}
                          className="h-9 px-2.5 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-lg inline-flex items-center transition-colors cursor-pointer"
                          title="Eliminar orden"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Modal: Preview Order & Thermal Sticker Label */}
      {previewOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-2xl w-full p-6 space-y-6">
            <div className="flex items-center justify-between border-b border-slate-200 pb-4">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Orden de Ingreso y Etiqueta Adhesiva Lista
                  </h3>
                  <p className="text-xs text-slate-500">
                    {previewOrder.orderNumber} · Turno {previewOrder.turnNumber} · Prioridad{' '}
                    {previewOrder.priority}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOrder(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Simulated Thermal Adhesive Sticker Preview (62mm x 42mm aspect) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Vista Previa: Etiqueta Adhesiva para Equipo (62×42 mm)
                </p>
                <div className="border-2 border-slate-900 rounded-lg overflow-hidden bg-white">
                  <div className="bg-slate-900 text-white px-3 py-2 flex items-center justify-between">
                    <span className="font-mono text-xs font-bold">
                      {previewOrder.orderNumber}
                    </span>
                    <span className="font-mono text-xs font-semibold">
                      {previewOrder.turnNumber} · {previewOrder.priority.toUpperCase()}
                    </span>
                  </div>
                  <div className="p-3 space-y-1 text-xs">
                    <p className="font-bold text-slate-900 truncate">
                      {previewOrder.deviceType}: {previewOrder.brandModel}
                    </p>
                    <p className="text-slate-600 font-mono text-[11px]">
                      S/N: {previewOrder.serialNumber || 'S/N'} · Ingreso: {previewOrder.dayKey}
                    </p>
                    <p className="text-slate-700 truncate">
                      Cliente: <strong>{previewOrder.clientName}</strong> ({previewOrder.clientPhone})
                    </p>
                    <p className="text-slate-800 font-medium line-clamp-2">
                      Falla: {previewOrder.preDiagnosis}
                    </p>
                    {/* Visual barcode lines */}
                    <div className="pt-2 flex items-center justify-center gap-[2px] h-7">
                      {Array.from({ length: 36 }).map((_, idx) => (
                        <span
                          key={idx}
                          className={`inline-block h-full bg-slate-900 ${
                            idx % 3 === 0 ? 'w-1' : 'w-0.5'
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              {/* Order Summary Details */}
              <div className="space-y-3 text-xs text-slate-700 bg-slate-50 p-4 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900 text-sm">
                  Resumen de Orden de Ingreso (A4 / Media Carta)
                </p>
                <p>
                  <span className="text-slate-500">Cliente:</span>{' '}
                  <strong>{previewOrder.clientName}</strong>
                </p>
                <p>
                  <span className="text-slate-500">Equipo:</span> {previewOrder.deviceType} —{' '}
                  {previewOrder.brandModel}
                </p>
                <p>
                  <span className="text-slate-500">Estado Físico:</span>{' '}
                  {previewOrder.physicalState}
                </p>
                <p>
                  <span className="text-slate-500">Componentes Dejados:</span>{' '}
                  {previewOrder.components}
                </p>
                <p>
                  <span className="text-slate-500">Presupuesto Estimado:</span>{' '}
                  <strong className="font-mono text-blue-600">
                    {formatCurrency(previewOrder.estimatedCost)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => downloadAdhesiveLabelPDF(previewOrder)}
                className="px-4 py-2.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <Tag className="w-4 h-4" />
                Descargar PDF Etiqueta Adhesiva (62×42mm)
              </button>
              <button
                type="button"
                onClick={() => downloadIntakeOrderPDF(previewOrder)}
                className="px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-2 cursor-pointer"
              >
                <FileText className="w-4 h-4" />
                Descargar PDF Orden de Ingreso (Doble Talón)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialog for Deleting an Order */}
      {deleteConfirmOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">
              ¿Eliminar Orden de Recepción {deleteConfirmOrder.orderNumber}?
            </h3>
            <p className="text-xs text-slate-600">
              Se eliminará permanentemente la orden del equipo{' '}
              <strong>{deleteConfirmOrder.brandModel}</strong> perteneciente a{' '}
              <strong>{deleteConfirmOrder.clientName}</strong>. Esta acción no se puede deshacer.
            </p>
            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => setDeleteConfirmOrder(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteServiceOrder(deleteConfirmOrder.id);
                  setDeleteConfirmOrder(null);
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
