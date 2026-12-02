import React, { useState } from 'react';
import {
  Printer,
  Wallet,
  Wrench,
  LogOut,
  Shield,
  Database,
  Code2,
  Eye,
  KeyRound,
  UserCheck,
} from 'lucide-react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReceptionModule } from './components/ReceptionModule';
import { FinancialModule } from './components/FinancialModule';
import { TechnicianModule } from './components/TechnicianModule';
import { FlutterArchitectureDrawer } from './components/FlutterArchitectureDrawer';

type ModuleTab = 'financiero' | 'tecnicos' | 'recepcion';

const WorkspaceShell: React.FC = () => {
  const {
    profile,
    actualRole,
    effectiveRole,
    previewAsTechnician,
    setPreviewAsTechnician,
    orders,
    transactions,
    teamMembers,
    loginWithSimpleCredentials,
    handleLogout,
    seedInitialWorkshopData,
  } = useAppState();

  // Priority #1: Open directly in Financial Control & Voice Entry ('financiero')
  const [activeTab, setActiveTab] = useState<ModuleTab>('financiero');
  const [isSeeding, setIsSeeding] = useState(false);
  const [showFlutterDrawer, setShowFlutterDrawer] = useState(false);

  // Simple Username + Password Form States (No Email Required!)
  const [usernameInput, setUsernameInput] = useState('admin');
  const [passwordInput, setPasswordInput] = useState('1234');
  const [loginError, setLoginError] = useState<string | null>(null);

  const handleSimpleLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    const res = loginWithSimpleCredentials(usernameInput, passwordInput);
    if (!res.ok) {
      setLoginError(res.error || 'Usuario o contraseña incorrectos');
    }
  };

  const handleQuickAccountSelect = (uName: string, pass: string) => {
    setUsernameInput(uName);
    setPasswordInput(pass);
    setLoginError(null);
    loginWithSimpleCredentials(uName, pass);
  };

  const handleSeed = async () => {
    setIsSeeding(true);
    try {
      await seedInitialWorkshopData();
    } finally {
      setIsSeeding(false);
    }
  };

  // SIMPLE LOGIN SCREEN (NO GOOGLE EMAIL REQUIRED, WORKS 100% ON GITHUB)
  if (!profile) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        {/* Top Bar Contract: 3 zones */}
        <header className="flex items-center justify-between gap-8 px-6 py-4 bg-white border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            TechFix Pro
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#acceso" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Ingreso Directo
            </a>
            <a href="#acceso" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Control Financiero
            </a>
            <a href="#acceso" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Dictado por Voz
            </a>
            <a href="#acceso" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              100% Compatible GitHub
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                const adminUser = teamMembers.find((u) => u.role === 'admin') || teamMembers[0];
                if (adminUser) {
                  handleQuickAccountSelect(adminUser.username, adminUser.passwordPin);
                }
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Entrar Ahora
            </button>
          </div>
        </header>

        {/* Simple Username + Password Center Container */}
        <main
          id="acceso"
          className="max-w-4xl mx-auto w-full px-6 py-10 grid grid-cols-1 md:grid-cols-12 gap-8 items-center"
        >
          {/* Left 6 cols: Direct Username & Password Box */}
          <div className="md:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2 text-blue-600 mb-1">
                <KeyRound className="w-5 h-5" />
                <span className="text-xs font-bold uppercase tracking-wide">
                  Ingreso Libre Sin Correo
                </span>
              </div>
              <h1 className="text-xl font-bold text-slate-900">
                Iniciar Sesión en el Taller
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Ingresa con tu usuario simple (ej. <code className="font-mono font-bold">admin</code>) y tu contraseña editable. No requiere cuenta de Google.
              </p>
            </div>

            <form onSubmit={handleSimpleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Usuario
                </label>
                <input
                  type="text"
                  required
                  value={usernameInput}
                  onChange={(e) => setUsernameInput(e.target.value)}
                  placeholder="admin o tecnico1"
                  className="w-full h-11 px-3.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Contraseña
                </label>
                <input
                  type="password"
                  required
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="••••"
                  className="w-full h-11 px-3.5 text-sm font-mono bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 focus:outline-none"
                />
              </div>

              {loginError && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs text-red-700 font-medium">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                className="w-full h-12 bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm rounded-lg transition-colors cursor-pointer"
              >
                Ingresar al Sistema
              </button>
            </form>

            {/* 1-Touch Quick Login Buttons for Workshop Users */}
            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-500">
                Ingreso Rápido en 1 Toque (Usuarios Configurados):
              </p>
              <div className="grid grid-cols-1 gap-2">
                {teamMembers.map((member) => (
                  <button
                    key={member.uid}
                    type="button"
                    onClick={() =>
                      handleQuickAccountSelect(member.username, member.passwordPin)
                    }
                    className="w-full px-3.5 py-2.5 text-xs bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg flex items-center justify-between transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <UserCheck className="w-4 h-4 text-blue-600" />
                      <strong className="text-slate-900">{member.name}</strong>
                    </span>
                    <span className="font-mono text-slate-600">
                      usuario: <strong>{member.username}</strong> · clave:{' '}
                      <strong>{member.passwordPin}</strong>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Right 6 cols: Feature Summary */}
          <div className="md:col-span-6 space-y-5">
            <h2 className="text-2xl font-bold text-slate-900 tracking-tight leading-snug">
              Control Financiero Prioritario + Dictado por Voz (100% Libre para GitHub)
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Diseñado para funcionar sin trabas ni correos obligatorios en celulares, tablets, PCs o al exportarlo a GitHub:
            </p>
            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                <p className="font-bold text-slate-900">
                  1. Usuario y Contraseña Editables (Sin Correo)
                </p>
                <p className="text-slate-600 mt-1">
                  Entra como <code className="font-mono font-bold">admin</code> (clave <code className="font-mono font-bold">1234</code>). En la pestaña <strong>2. Control de Técnicos y Usuarios</strong> puedes cambiar tu contraseña y crear o editar las claves de todos tus técnicos.
                </p>
              </div>
              <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                <p className="font-bold text-slate-900">
                  2. Prioridad Financiera Sin Orden Previa + Botón de Voz
                </p>
                <p className="text-slate-600 mt-1">
                  Abre directo en Caja para anotar ingresos o egresos sin orden de recepción. Habla al micrófono diciendo qué servicio hiciste y el costo al final (ej: <em>"Mantenimiento laptop Lenovo 80 soles yape"</em>).
                </p>
              </div>
              <div className="p-3.5 bg-white border border-slate-200 rounded-xl">
                <p className="font-bold text-slate-900">
                  3. Exportación Libre a Excel / CSV y Google Sheets
                </p>
                <p className="text-slate-600 mt-1">
                  Descarga tus reportes financieros en Excel/CSV o cópialos a Google Sheets sin depender de ningún servicio de pago de Google.
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="px-6 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between">
          <span>TechFix Pro — Control Financiero y Servicio Técnico</span>
          <span>Ingreso Libre por Usuario y Contraseña</span>
        </footer>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex items-center justify-between gap-8 px-6 py-3.5 bg-white border-b border-slate-200 sticky top-0 z-30">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('financiero');
          }}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          TechFix Pro
        </a>

        {/* Zone 2: Concise single-line navigation links (Financial Control First!) */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
          <button
            type="button"
            onClick={() => setActiveTab('financiero')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'financiero'
                ? 'text-blue-600 font-bold underline underline-offset-8'
                : 'hover:text-slate-900'
            }`}
          >
            1. Caja y Finanzas (Voz)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tecnicos')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'tecnicos'
                ? 'text-blue-600 font-bold underline underline-offset-8'
                : 'hover:text-slate-900'
            }`}
          >
            2. Técnicos y Contraseñas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recepcion')}
            className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'recepcion'
                ? 'text-blue-600 font-bold underline underline-offset-8'
                : 'hover:text-slate-900'
            }`}
          >
            3. Recepción PDF (Opcional)
          </button>
          <button
            type="button"
            onClick={() => setShowFlutterDrawer(true)}
            className="py-1 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Código Flutter
          </button>
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleLogout}
            className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Cambiar Usuario
          </button>
        </div>
      </header>

      {/* Workspace Sub-Toolbar: User Info, Quick Password Edit Shortcut, Role Preview Toggle, and Sample Data Seeder */}
      <div className="bg-white border-b border-slate-200 px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Shield className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-semibold text-slate-900">{profile.name}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">usuario: {profile.username}</span>
            <span aria-hidden="true">·</span>
            <span>
              Nivel:{' '}
              <strong className="text-slate-900 uppercase">
                {effectiveRole === 'admin'
                  ? 'Administrador (Acceso Total)'
                  : 'Técnico (Solo Día Actual)'}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {actualRole === 'admin' && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewAsTechnician(false);
                    setActiveTab('tecnicos');
                  }}
                  className="h-9 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Editar Usuarios y Contraseñas
                </button>

                <button
                  type="button"
                  onClick={() => setPreviewAsTechnician(!previewAsTechnician)}
                  className={`h-9 px-3 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    previewAsTechnician
                      ? 'bg-amber-600 text-white border-amber-600'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  {previewAsTechnician
                    ? 'Vista Técnico Activa (Volver a Admin)'
                    : 'Simular Vista Restringida de Técnico'}
                </button>
              </>
            )}

            {orders.length === 0 && transactions.length === 0 && (
              <button
                type="button"
                disabled={isSeeding}
                onClick={handleSeed}
                className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {isSeeding ? 'Cargando Datos...' : 'Cargar Ejemplos'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowFlutterDrawer(true)}
              className="md:hidden h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              Flutter
            </button>
          </div>
        </div>

        {/* Touch-friendly Mobile/Tablet Segmented Module Bar (Financial Control #1) */}
        <div className="md:hidden grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg mt-3">
          <button
            type="button"
            onClick={() => setActiveTab('financiero')}
            className={`h-10 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 ${
              activeTab === 'financiero'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            1. Caja (Voz)
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('tecnicos')}
            className={`h-10 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 ${
              activeTab === 'tecnicos'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" />
            2. Técnicos/Claves
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('recepcion')}
            className={`h-10 text-xs font-semibold rounded-md flex items-center justify-center gap-1.5 ${
              activeTab === 'recepcion'
                ? 'bg-white text-blue-600 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            <Printer className="w-3.5 h-3.5" />
            3. Recepción
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <main className="max-w-7xl mx-auto w-full flex-1 px-4 sm:px-6 py-8">
        {activeTab === 'financiero' && <FinancialModule />}
        {activeTab === 'tecnicos' && <TechnicianModule />}
        {activeTab === 'recepcion' && <ReceptionModule />}
      </main>

      {/* Flutter + Firebase Dart Code Inspector Modal */}
      <FlutterArchitectureDrawer
        isOpen={showFlutterDrawer}
        onClose={() => setShowFlutterDrawer(false)}
      />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppStateProvider>
        <WorkspaceShell />
      </AppStateProvider>
    </ErrorBoundary>
  );
}
