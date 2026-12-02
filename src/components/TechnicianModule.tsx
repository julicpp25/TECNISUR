import React, { useState, useMemo } from 'react';
import {
  Wrench,
  Plus,
  ShieldCheck,
  UserCheck,
  Lock,
  ChevronDown,
  ChevronUp,
  Edit3,
  Trash2,
  KeyRound,
  Check,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import {
  ServiceType,
  WorkPaymentMethod,
  WorkStatus,
  UserRole,
  UserProfile,
  formatCurrency,
  formatTimestamp,
} from '../types/models';
import { VoiceDictationBar } from './VoiceDictationBar';
import { ParsedVoiceEntry } from '../services/voiceParser';

const SERVICE_TYPES: ServiceType[] = [
  'Mantenimiento Preventivo',
  'Reparación Hardware',
  'Formateo / Software',
  'Reparación Impresora / Cabezal',
  'Recarga / Sistema Continuo',
  'Venta Directa / Repuesto',
];

const WORK_STATUSES: WorkStatus[] = ['En Proceso', 'Completado', 'Entregado'];

const WORK_PAYMENT_METHODS: WorkPaymentMethod[] = ['Efectivo', 'Yape', 'Pendiente'];

export const TechnicianModule: React.FC = () => {
  const {
    profile,
    orders,
    workLogs,
    teamMembers,
    effectiveRole,
    actualRole,
    todayKey,
    createWorkLog,
    updateWorkLogStatus,
    createOrUpdateWorkshopUser,
    deleteWorkshopUser,
  } = useAppState();

  const [showOptionalOrderLink, setShowOptionalOrderLink] = useState(false);
  const [selectedOrderNumber, setSelectedOrderNumber] = useState('');
  const [deviceSummary, setDeviceSummary] = useState('');
  const [serviceType, setServiceType] = useState<ServiceType>('Mantenimiento Preventivo');
  const [actionTaken, setActionTaken] = useState('');
  const [partsUsed, setPartsUsed] = useState('');
  const [amountCharged, setAmountCharged] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<WorkPaymentMethod>('Efectivo');
  const [status, setStatus] = useState<WorkStatus>('Completado');
  const [alsoRegisterIncome, setAlsoRegisterIncome] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Admin filter on technician logs
  const [onlyTodayAdminFilter, setOnlyTodayAdminFilter] = useState(false);

  // User & Password Editor States (Admin only: create/edit simple usernames and passwords)
  const [editingUid, setEditingUid] = useState<string | undefined>(undefined);
  const [formUsername, setFormUsername] = useState('');
  const [formPasswordPin, setFormPasswordPin] = useState('');
  const [formName, setFormName] = useState('');
  const [formRole, setFormRole] = useState<UserRole>('tecnico');
  const [userFormMsg, setUserFormMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSelectOrder = (orderNum: string) => {
    setSelectedOrderNumber(orderNum);
    const found = orders.find((o) => o.orderNumber === orderNum);
    if (found) {
      setDeviceSummary(`${found.deviceType} ${found.brandModel}`);
      if (!amountCharged && found.estimatedCost > 0) {
        setAmountCharged(String(found.estimatedCost));
      }
    }
  };

  // Voice Dictation Handler for Technicians
  const handleVoiceParsed = (parsed: ParsedVoiceEntry) => {
    if (parsed.description) {
      setActionTaken(parsed.description);
    }
    if (parsed.deviceSummary) {
      setDeviceSummary(parsed.deviceSummary);
    }
    setServiceType(parsed.serviceType);
    if (parsed.amount !== null && parsed.amount > 0) {
      setAmountCharged(String(parsed.amount));
    }
    if (parsed.paymentMethod) {
      setPaymentMethod(parsed.paymentMethod);
    }
  };

  // 1-Tap Quick Save directly from Voice Dictation (No intake order required!)
  const handleVoiceQuickSave = async (parsed: ParsedVoiceEntry) => {
    if (!parsed.description) return;
    await createWorkLog({
      orderNumber: '',
      deviceSummary: parsed.deviceSummary || 'Servicio Directo',
      actionTaken: parsed.description,
      serviceType: parsed.serviceType,
      partsUsed: '',
      amountCharged: parsed.amount || 0,
      paymentMethod: parsed.paymentMethod || paymentMethod,
      status: 'Completado',
      alsoRegisterIncome: true,
    });
    setDeviceSummary('');
    setActionTaken('');
    setAmountCharged('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTaken.trim()) return;

    setIsSaving(true);
    try {
      await createWorkLog({
        orderNumber: showOptionalOrderLink ? selectedOrderNumber : '',
        deviceSummary: deviceSummary.trim() || 'Servicio Técnico Directo',
        actionTaken,
        serviceType,
        partsUsed,
        amountCharged: parseFloat(amountCharged) || 0,
        paymentMethod,
        status,
        alsoRegisterIncome,
      });

      setSelectedOrderNumber('');
      setDeviceSummary('');
      setActionTaken('');
      setPartsUsed('');
      setAmountCharged('');
    } finally {
      setIsSaving(false);
    }
  };

  const handleStartEditUser = (member: UserProfile) => {
    setEditingUid(member.uid);
    setFormUsername(member.username);
    setFormPasswordPin(member.passwordPin);
    setFormName(member.name);
    setFormRole(member.role);
    setUserFormMsg(null);
  };

  const handleResetUserForm = () => {
    setEditingUid(undefined);
    setFormUsername('');
    setFormPasswordPin('');
    setFormName('');
    setFormRole('tecnico');
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setUserFormMsg(null);
    const res = await createOrUpdateWorkshopUser({
      uid: editingUid,
      username: formUsername,
      passwordPin: formPasswordPin,
      name: formName,
      role: formRole,
    });
    if (!res.ok) {
      setUserFormMsg({ type: 'err', text: res.error || 'Error al guardar usuario' });
    } else {
      setUserFormMsg({
        type: 'ok',
        text: editingUid
          ? `Usuario "${formUsername}" y su contraseña actualizados.`
          : `Nuevo usuario "${formUsername}" creado con éxito.`,
      });
      handleResetUserForm();
    }
  };

  // Technician sees strictly TODAY's own logs; Admin can toggle today vs all
  const displayedLogs = useMemo(() => {
    if (effectiveRole !== 'admin') {
      return workLogs.filter((w) => w.techUid === profile?.uid && w.dayKey === todayKey);
    }
    if (onlyTodayAdminFilter) {
      return workLogs.filter((w) => w.dayKey === todayKey);
    }
    return workLogs;
  }, [workLogs, effectiveRole, profile, todayKey, onlyTodayAdminFilter]);

  const todayStats = useMemo(() => {
    const todayLogs = workLogs.filter(
      (w) =>
        w.dayKey === todayKey &&
        (effectiveRole === 'admin' || w.techUid === profile?.uid)
    );
    const totalAmount = todayLogs.reduce((acc, w) => acc + (w.amountCharged || 0), 0);
    const completedCount = todayLogs.filter(
      (w) => w.status === 'Completado' || w.status === 'Entregado'
    ).length;
    return {
      count: todayLogs.length,
      completedCount,
      totalAmount,
    };
  }, [workLogs, todayKey, effectiveRole, profile]);

  return (
    <div className="space-y-8">
      {/* Privacy & Role Scope Banner */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3">
          {effectiveRole === 'admin' ? (
            <ShieldCheck className="w-5 h-5 text-blue-600 shrink-0 mt-0.5 sm:mt-0" />
          ) : (
            <Lock className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
          )}
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {effectiveRole === 'admin'
                ? 'Control Operativo de Técnicos y Contraseñas — Vista Administrador'
                : `Panel Rápido por Voz del Técnico — ${profile?.name || 'Técnico'} (${todayKey})`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {effectiveRole === 'admin'
                ? 'Supervisa todos los servicios ejecutados y edita libremente los usuarios y contraseñas (sin requerir correos).'
                : 'Sin orden de ingreso obligatoria: Pulsa el micrófono, dicta qué hiciste y di el costo al final. El historial general está oculto.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-6 shrink-0">
          <div>
            <p className="text-xs text-slate-500">Servicios Hoy</p>
            <p className="text-xl font-bold text-slate-900 font-mono tabular-nums">
              {todayStats.count} ({todayStats.completedCount} listos)
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Producción Hoy</p>
            <p className="text-xl font-bold text-emerald-600 font-mono tabular-nums">
              {formatCurrency(todayStats.totalAmount)}
            </p>
          </div>
        </div>
      </div>

      {/* Main Split: Daily Work Log Form with Voice Button (Left 5 cols) + Daily Logs & Team Password Management (Right 7 cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 5 cols: Technician Daily Work Registration Form */}
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="border-b border-slate-100 pb-4">
            <h3 className="text-lg font-bold text-slate-900">
              01. Anotar Servicio del Día por Voz (Sin Orden Previa)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Dicta con el botón de voz qué trabajo realizaste y el costo al final para anotar tu servicio y su ingreso en caja al instante.
            </p>
          </div>

          {/* VOICE DICTATION BAR FOR TECHNICIANS */}
          <VoiceDictationBar
            onParsedResult={handleVoiceParsed}
            onQuickSave={handleVoiceQuickSave}
            allowExpenseExamples={false}
            helperLabel='Pulsa el micrófono, di qué hiciste y el costo al final (ej: "Formateo Windows 11 laptop HP y limpieza 70 soles yape")'
          />

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Technical Action Taken (Primary Field filled by Voice) */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Descripción de lo que se hizo *
              </label>
              <textarea
                rows={3}
                required
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                placeholder="Se genera automáticamente al hablar por micrófono o escribe aquí lo que hiciste..."
                className="w-full p-3 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            {/* Amount & Payment Method */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Costo Final (S/) *
                </label>
                <input
                  type="number"
                  step="0.50"
                  min="0"
                  value={amountCharged}
                  onChange={(e) => setAmountCharged(e.target.value)}
                  placeholder="0.00"
                  className="w-full h-11 px-3.5 text-base font-mono tabular-nums font-bold bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Método de Pago
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {WORK_PAYMENT_METHODS.map((pm) => (
                    <button
                      key={pm}
                      type="button"
                      onClick={() => setPaymentMethod(pm)}
                      className={`h-11 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                        paymentMethod === pm
                          ? pm === 'Yape'
                            ? 'bg-purple-700 text-white border-purple-700'
                            : pm === 'Efectivo'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-800 text-white border-slate-800'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {pm}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Service Type Grid */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tipo de Servicio (Autodetectado por Voz)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {SERVICE_TYPES.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setServiceType(st)}
                    className={`h-10 px-3 text-xs font-semibold rounded-lg border text-left truncate transition-colors cursor-pointer ${
                      serviceType === st
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Device intervened & Spare parts */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Equipo o Producto (Autodetectado)
                </label>
                <input
                  type="text"
                  value={deviceSummary}
                  onChange={(e) => setDeviceSummary(e.target.value)}
                  placeholder="Ej. Epson L3250 / Laptop HP"
                  className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Repuestos Usados (Opcional)
                </label>
                <input
                  type="text"
                  value={partsUsed}
                  onChange={(e) => setPartsUsed(e.target.value)}
                  placeholder="Ninguno / SSD / Dampers"
                  className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Optional Order Link (Omitted by default!) */}
            <div>
              <button
                type="button"
                onClick={() => setShowOptionalOrderLink(!showOptionalOrderLink)}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
              >
                {showOptionalOrderLink ? (
                  <>
                    <ChevronUp className="w-3.5 h-3.5" />
                    Omitir orden de ingreso (Atención directa)
                  </>
                ) : (
                  <>
                    <ChevronDown className="w-3.5 h-3.5" />
                    + Vincular a una Orden de Ingreso existente (Opcional)
                  </>
                )}
              </button>

              {showOptionalOrderLink && (
                <div className="mt-2">
                  <select
                    value={selectedOrderNumber}
                    onChange={(e) => handleSelectOrder(e.target.value)}
                    className="w-full h-10 px-3 text-xs bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    <option value="">-- Sin Orden Previa (Directo) --</option>
                    {orders.map((o) => (
                      <option key={o.id} value={o.orderNumber}>
                        {o.orderNumber} ({o.turnNumber}) — {o.brandModel} · {o.clientName}
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            {/* Work Status & Auto-Sync with Finance Checkbox */}
            <div className="space-y-3 pt-1">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Estado del Trabajo
                </label>
                <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-lg">
                  {WORK_STATUSES.map((ws) => (
                    <button
                      key={ws}
                      type="button"
                      onClick={() => setStatus(ws)}
                      className={`h-9 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                        status === ws
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {ws}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMethod !== 'Pendiente' && (
                <label className="flex items-center gap-2.5 text-xs text-slate-700 bg-slate-50 p-3 rounded-lg border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoRegisterIncome}
                    onChange={(e) => setAlsoRegisterIncome(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <span>
                    Sumar automáticamente este cobro ({paymentMethod}) a la{' '}
                    <strong>Caja Financiera del día</strong>
                  </span>
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={isSaving}
              className="w-full h-12 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold text-sm rounded-lg flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {isSaving ? 'Anotando Servicio...' : 'Anotar Servicio Directo (Sin Orden)'}
            </button>
          </form>
        </section>

        {/* Right 7 cols: Daily Work Logs List + Admin Simple User & Password Management */}
        <div className="lg:col-span-7 space-y-6">
          {/* Admin Only: Simple Username & Password Management (Edit Admin password + Create/Edit Technicians) */}
          {actualRole === 'admin' && effectiveRole === 'admin' && (
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-3">
                <UserCheck className="w-5 h-5 text-blue-600 shrink-0" />
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    02. Usuarios Simples y Contraseñas Editables (Admin y Técnicos)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Edita la contraseña del usuario <strong>admin</strong> o crea y cambia la contraseña de tus técnicos sin usar correos electrónicos.
                  </p>
                </div>
              </div>

              {/* Form to Create or Edit User & Password */}
              <form
                onSubmit={handleSaveUser}
                className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-blue-600" />
                    {editingUid
                      ? `Editando Usuario / Contraseña (${formUsername})`
                      : 'Crear Nuevo Técnico o Administrador'}
                  </span>
                  {editingUid && (
                    <button
                      type="button"
                      onClick={handleResetUserForm}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                    >
                      Cancelar edición
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Usuario Simple *
                    </label>
                    <input
                      type="text"
                      required
                      value={formUsername}
                      onChange={(e) => setFormUsername(e.target.value)}
                      placeholder="ej. admin o tecnico3"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Contraseña *
                    </label>
                    <input
                      type="text"
                      required
                      value={formPasswordPin}
                      onChange={(e) => setFormPasswordPin(e.target.value)}
                      placeholder="ej. 1234"
                      className="w-full h-9 px-2.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Nombre Visible *
                    </label>
                    <input
                      type="text"
                      required
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="ej. Juan Técnico"
                      className="w-full h-9 px-2.5 text-xs bg-white border border-slate-200 rounded-lg focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Rol de Acceso *
                    </label>
                    <select
                      value={formRole}
                      onChange={(e) => setFormRole(e.target.value as UserRole)}
                      className="w-full h-9 px-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                    >
                      <option value="tecnico">Técnico (Solo Día)</option>
                      <option value="admin">Admin (Total)</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3 pt-1">
                  {userFormMsg ? (
                    <span
                      className={`text-xs font-semibold flex items-center gap-1 ${
                        userFormMsg.type === 'ok' ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {userFormMsg.type === 'ok' && <Check className="w-3.5 h-3.5" />}
                      {userFormMsg.text}
                    </span>
                  ) : (
                    <span className="text-[11px] text-slate-500">
                      Toca "Editar Contraseña" en la tabla de abajo para cambiar la clave de cualquier usuario.
                    </span>
                  )}

                  <button
                    type="submit"
                    className="h-9 px-4 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap cursor-pointer"
                  >
                    {editingUid ? 'Guardar Cambios y Contraseña' : '+ Agregar Usuario'}
                  </button>
                </div>
              </form>

              {/* Users Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">Nombre</th>
                      <th className="py-2.5 px-3">Usuario</th>
                      <th className="py-2.5 px-3">Contraseña Actual</th>
                      <th className="py-2.5 px-3">Rol</th>
                      <th className="py-2.5 pl-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {teamMembers.map((member) => (
                      <tr key={member.uid} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {member.name}
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold text-blue-700">
                          {member.username}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700">
                          {member.passwordPin}
                        </td>
                        <td className="py-2.5 px-3 capitalize text-slate-600">
                          {member.role === 'admin' ? 'Administrador' : 'Técnico'}
                        </td>
                        <td className="py-2.5 pl-3 text-right whitespace-nowrap space-x-2">
                          <button
                            type="button"
                            onClick={() => handleStartEditUser(member)}
                            className="px-2.5 py-1 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-md inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3" />
                            Editar Contraseña
                          </button>
                          {member.uid !== 'usr_admin' && member.uid !== profile?.uid && (
                            <button
                              type="button"
                              onClick={() => deleteWorkshopUser(member.uid)}
                              className="p-1 text-slate-400 hover:text-red-600 rounded-md inline-flex items-center cursor-pointer"
                              title="Eliminar usuario"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Work Logs Section */}
          <section className="bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4 mb-5">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  {effectiveRole === 'admin'
                    ? '03. Bitácora de Trabajos Técnicos'
                    : `02. Mis Servicios Anotados Hoy (${todayKey})`}
                </h3>
                <p className="text-xs text-slate-500">
                  {effectiveRole === 'admin'
                    ? 'Supervisión completa de actividades técnicas.'
                    : 'Solo se muestran tus intervenciones del turno actual.'}
                </p>
              </div>

              {effectiveRole === 'admin' && (
                <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setOnlyTodayAdminFilter(true)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      onlyTodayAdminFilter
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Solo Hoy
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyTodayAdminFilter(false)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                      !onlyTodayAdminFilter
                        ? 'bg-white text-slate-900 shadow-xs font-semibold'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Historial Completo
                  </button>
                </div>
              )}
            </div>

            {displayedLogs.length === 0 ? (
              <div className="text-center py-12 border border-dashed border-slate-200 rounded-xl">
                <Wrench className="w-8 h-8 text-slate-400 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  Aún no hay trabajos registrados en este turno
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Pulsa el botón "Hablar por Micrófono" a la izquierda para dictar qué hiciste y su costo al final.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-200">
                {displayedLogs.map((log) => (
                  <div key={log.id} className="py-4 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-900">
                          {log.techName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{log.serviceType}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-blue-600 font-semibold">
                          {log.orderNumber ? log.orderNumber : 'Directo (Sin Orden)'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatTimestamp(log.createdAt)}</span>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-xs text-slate-500">
                          {log.paymentMethod}
                        </span>
                        <span className="font-mono tabular-nums text-sm font-bold text-slate-900">
                          {formatCurrency(log.amountCharged)}
                        </span>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-slate-900">
                      {log.actionTaken}
                    </h4>
                    <p className="text-xs text-slate-600">
                      Equipo / Referencia: <strong>{log.deviceSummary}</strong>
                    </p>
                    {log.partsUsed && (
                      <p className="text-xs text-slate-500">
                        <strong className="text-slate-700">Repuestos usados:</strong>{' '}
                        {log.partsUsed}
                      </p>
                    )}

                    <div className="flex items-center justify-between pt-1">
                      <span className="text-xs text-slate-500">
                        Fecha: <span className="font-mono">{log.dayKey}</span>
                      </span>

                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-slate-600">
                          Estado:
                        </label>
                        <select
                          value={log.status}
                          disabled={log.status === 'Entregado' && effectiveRole !== 'admin'}
                          onChange={(e) =>
                            updateWorkLogStatus(log.id, e.target.value as WorkStatus)
                          }
                          className="h-8 px-2.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg text-slate-900"
                        >
                          {WORK_STATUSES.map((ws) => (
                            <option key={ws} value={ws}>
                              {ws}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
