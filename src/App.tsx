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
} from 'lucide-react';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ReceptionModule } from './components/ReceptionModule';
import { FinancialModule } from './components/FinancialModule';
import { TechnicianModule } from './components/TechnicianModule';
import { FlutterArchitectureDrawer } from './components/FlutterArchitectureDrawer';

type ModuleTab = 'financiero' | 'tecnicos' | 'recepcion';

const GoogleSignInButton: React.FC<{ onClick: () => void; disabled: boolean }> = ({
  onClick,
  disabled,
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled}
    className="gsi-material-button"
  >
    <div className="gsi-material-button-state"></div>
    <div className="gsi-material-button-content-wrapper">
      <div className="gsi-material-button-icon">
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          style={{ display: 'block' }}
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          ></path>
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          ></path>
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          ></path>
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          ></path>
          <path fill="none" d="M0 0h48v48H0z"></path>
        </svg>
      </div>
      <span className="gsi-material-button-contents">
        {disabled ? 'Conectando...' : 'Sign in with Google'}
      </span>
      <span style={{ display: 'none' }}>Sign in with Google</span>
    </div>
  </button>
);

const WorkspaceShell: React.FC = () => {
  const {
    user,
    profile,
    authReady,
    isLoggingIn,
    actualRole,
    effectiveRole,
    previewAsTechnician,
    setPreviewAsTechnician,
    orders,
    transactions,
    handleLogin,
    handleLogout,
    seedInitialWorkshopData,
  } = useAppState();

  // Priority #1: Open directly in Financial Control & Voice Entry ('financiero')
  const [activeTab, setActiveTab] = useState<ModuleTab>('financiero');
  const [isSeeding, setIsSeeding] = useState(false);
  const [showFlutterDrawer, setShowFlutterDrawer] = useState(false);

  const handleSeed = async () => {
    setIsSeeding(true);
    try {
      await seedInitialWorkshopData();
    } finally {
      setIsSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-2 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs font-semibold text-slate-600">
            Sincronizando con Firebase Cloud Firestore...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-between">
        {/* Top Bar Contract: 3 zones */}
        <header className="flex items-center justify-between gap-8 px-6 py-4 bg-white border-b border-slate-200">
          <span className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            TechFix Pro
          </span>
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#modulos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Caja y Dictado por Voz
            </a>
            <a href="#modulos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Control Técnicos
            </a>
            <a href="#modulos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Recepción PDF (Opcional)
            </a>
            <a href="#modulos" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
              Google Sheets Sync
            </a>
          </nav>
          <div className="flex items-center gap-3 shrink-0">
            <GoogleSignInButton onClick={handleLogin} disabled={isLoggingIn} />
          </div>
        </header>

        {/* Login & Architecture Hero */}
        <main className="max-w-5xl mx-auto w-full px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-xs font-semibold text-blue-600">
              Prioridad en Control Financiero · Dictado por Voz + Firebase + Google Sheets
            </p>
            <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 tracking-tight leading-tight">
              Control Financiero y Registro por Voz para Servicio Técnico de Computadoras e Impresoras
            </h1>
            <p className="text-base text-slate-600 leading-relaxed">
              Anota ingresos (servicios y ventas) o egresos directamente sin exigir una orden de ingreso previa. Habla con el botón de voz describiendo qué se hizo y diciendo el costo al final para registrar cobros en Efectivo o Yape en segundos.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <GoogleSignInButton onClick={handleLogin} disabled={isLoggingIn} />
            </div>

            <div id="modulos" className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4 border-t border-slate-200">
              <div>
                <h3 className="text-sm font-bold text-slate-900">01. Control Financiero por Voz</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Anota ingresos y egresos sin orden previa. Dicta el servicio y el precio al final, con arqueo Efectivo/Yape y totales semanales/mensuales.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">02. Técnicos con Botón de Voz</h3>
                <p className="text-xs text-slate-600 mt-1">
                  El técnico dicta qué trabajo realizó y el costo final para anotar su producción del día sin acceder al historial financiero general.
                </p>
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">03. Recepción PDF (Opcional)</h3>
                <p className="text-xs text-slate-600 mt-1">
                  Para equipos que quedan internados: genera orden en PDF de doble talón y etiqueta adhesiva térmica de 62×42mm.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">
              Flujo Ágil por Voz y Roles (RBAC)
            </h2>
            <div className="space-y-3 text-xs text-slate-600">
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">
                  Dictado con Precio al Final
                </p>
                <p className="mt-1">
                  Di por ejemplo: <em>"Limpieza de cabezal impresora Epson L3250 90 soles yape"</em>. El sistema escribe la descripción y coloca S/ 90.00 en Yape automáticamente.
                </p>
              </div>
              <div className="p-3.5 bg-slate-50 rounded-lg border border-slate-200">
                <p className="font-bold text-slate-900">
                  Administrador vs. Técnico
                </p>
                <p className="mt-1">
                  El Administrador ve reportes semanales, mensuales, egresos, ingresos por usuario y exporta a Google Sheets. El Técnico solo anota sus servicios y ventas del día.
                </p>
              </div>
            </div>
          </div>
        </main>

        <footer className="px-6 py-4 border-t border-slate-200 bg-white text-xs text-slate-500 flex items-center justify-between">
          <span>TechFix Pro — Control Financiero y Servicio Técnico</span>
          <span>Sincronización en Tiempo Real con Firebase</span>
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
            2. Control de Técnicos (Voz)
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
            Cerrar Sesión
          </button>
        </div>
      </header>

      {/* Workspace Sub-Toolbar: User Info, Role Preview Toggle (for Admin), Mobile Module Selector, and Sample Data Seeder */}
      <div className="bg-white border-b border-slate-200 px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
            <Shield className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="font-semibold text-slate-900">{profile?.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              Rol Activo:{' '}
              <strong className="text-slate-900 uppercase">
                {effectiveRole === 'admin'
                  ? 'Administrador (Acceso Total)'
                  : 'Técnico (Solo Día Actual)'}
              </strong>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {actualRole === 'admin' && (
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
            )}

            {orders.length === 0 && transactions.length === 0 && (
              <button
                type="button"
                disabled={isSeeding}
                onClick={handleSeed}
                className="h-9 px-3 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                {isSeeding ? 'Cargando Datos...' : 'Cargar Datos de Prueba del Taller'}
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
            2. Técnicos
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
