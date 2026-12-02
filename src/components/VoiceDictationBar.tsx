import React, { useState, useRef, useEffect } from 'react';
import { Mic, MicOff, Check, Sparkles, Volume2 } from 'lucide-react';
import {
  parseVoiceServiceEntry,
  ParsedVoiceEntry,
} from '../services/voiceParser';
import { formatCurrency } from '../types/models';

interface Props {
  onParsedResult: (parsed: ParsedVoiceEntry) => void;
  onQuickSave?: (parsed: ParsedVoiceEntry) => Promise<void>;
  allowExpenseExamples?: boolean;
  helperLabel?: string;
}

const VOICE_EXAMPLES_INCOME = [
  'Mantenimiento preventivo de laptop Lenovo y cambio de pasta térmica 80 soles yape',
  'Reseteo de almohadillas y limpieza de cabezal impresora Epson L3250 90 soles efectivo',
  'Formateo con Windows 11 y paquete Office completo 60 soles yape',
  'Venta de disco sólido SSD Kingston de 1 tera instalado 220 soles efectivo',
];

const VOICE_EXAMPLES_ADMIN = [
  ...VOICE_EXAMPLES_INCOME,
  'Compra de repuestos dampers y alcohol isopropílico para taller 45 soles efectivo',
];

export const VoiceDictationBar: React.FC<Props> = ({
  onParsedResult,
  onQuickSave,
  allowExpenseExamples = false,
  helperLabel = 'Dicta qué servicio o venta se hizo y di el costo al final (ej: "Limpieza de cabezal Epson L3250 85 soles yape")',
}) => {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [lastParsed, setLastParsed] = useState<ParsedVoiceEntry | null>(null);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [isQuickSaving, setIsQuickSaving] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore cleanup error
        }
      }
    };
  }, []);

  const processTranscriptText = (text: string) => {
    setTranscript(text);
    if (!text.trim()) {
      setLastParsed(null);
      return;
    }
    const parsed = parseVoiceServiceEntry(text);
    setLastParsed(parsed);
    onParsedResult(parsed);
  };

  const toggleVoiceRecording = () => {
    setSpeechError(null);

    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
      setIsListening(false);
      return;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const SpeechRecognitionAPI = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognitionAPI) {
      setSpeechError(
        'Tu navegador actual no soporta micrófono directo o está bloqueado. Puedes escribir o tocar un ejemplo de dictado abajo.'
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionAPI();
      recognition.lang = 'es-PE';
      recognition.continuous = false;
      recognition.interimResults = true;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onresult = (event: any) => {
        let currentText = '';
        for (let i = 0; i < event.results.length; i++) {
          currentText += event.results[i][0].transcript;
        }
        processTranscriptText(currentText);
      };

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      recognition.onerror = (event: any) => {
        setIsListening(false);
        if (event.error === 'not-allowed') {
          setSpeechError(
            'Permiso de micrófono denegado en el navegador. Habilita el micrófono o usa el cuadro de dictado rápido abajo.'
          );
        } else if (event.error !== 'aborted') {
          setSpeechError(`No se detectó audio claro (${event.error}). Intenta de nuevo o toca un ejemplo.`);
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch (err) {
      setIsListening(false);
      setSpeechError(
        err instanceof Error ? err.message : 'No se pudo iniciar el micrófono.'
      );
    }
  };

  const handleTriggerQuickSave = async () => {
    if (!onQuickSave || !lastParsed || !lastParsed.amount || lastParsed.amount <= 0) {
      return;
    }
    setIsQuickSaving(true);
    try {
      await onQuickSave(lastParsed);
      setTranscript('');
      setLastParsed(null);
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 2500);
    } finally {
      setIsQuickSaving(false);
    }
  };

  const examples = allowExpenseExamples ? VOICE_EXAMPLES_ADMIN : VOICE_EXAMPLES_INCOME;

  return (
    <div className="bg-slate-900 text-white rounded-xl p-4 space-y-3.5 border border-slate-800">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-blue-400 shrink-0" />
            <h3 className="text-sm font-bold text-white">
              Anote Rápido por Voz (Descripción + Costo al Final)
            </h3>
          </div>
          <p className="text-xs text-slate-300">{helperLabel}</p>
        </div>

        {/* Primary Voice Button */}
        <button
          type="button"
          onClick={toggleVoiceRecording}
          className={`h-12 px-5 rounded-xl font-bold text-xs inline-flex items-center justify-center gap-2.5 transition-transform active:scale-95 shrink-0 cursor-pointer ${
            isListening
              ? 'bg-red-600 hover:bg-red-700 text-white ring-4 ring-red-500/30'
              : 'bg-blue-600 hover:bg-blue-500 text-white'
          }`}
        >
          {isListening ? (
            <>
              <MicOff className="w-4 h-4 animate-bounce" />
              Escuchando... (Toca para terminar)
            </>
          ) : (
            <>
              <Mic className="w-4 h-4" />
              Hablar por Micrófono
            </>
          )}
        </button>
      </div>

      {/* Live Voice Transcript / Editable Dictation Input */}
      <div className="space-y-2">
        <input
          type="text"
          value={transcript}
          onChange={(e) => processTranscriptText(e.target.value)}
          placeholder='Habla al micrófono o escribe aquí: ej. "Cambio de teclado laptop HP y limpieza 110 soles yape"'
          className="w-full h-11 px-3.5 text-xs bg-slate-800 border border-slate-700 rounded-lg text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
        />

        {/* Quick 1-Tap Voice Simulation Chips for instant testing */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[11px] text-slate-400 mr-1">
            Probar dictado:
          </span>
          {examples.map((ex, i) => (
            <button
              key={i}
              type="button"
              onClick={() => processTranscriptText(ex)}
              className="px-2 py-1 text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-md transition-colors truncate max-w-[240px] cursor-pointer"
              title={ex}
            >
              "{ex}"
            </button>
          ))}
        </div>
      </div>

      {speechError && (
        <p className="text-xs text-amber-300 bg-amber-950/60 border border-amber-800/60 px-3 py-2 rounded-lg">
          {speechError}
        </p>
      )}

      {savedFlash && (
        <div className="p-2.5 bg-emerald-900/70 border border-emerald-700 rounded-lg text-xs text-emerald-200 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>
            ¡Movimiento anotado directamente en Firebase sin necesidad de orden de ingreso!
          </span>
        </div>
      )}

      {/* Real-time Extraction Preview Box */}
      {lastParsed && lastParsed.description && (
        <div className="bg-slate-800/90 border border-slate-700 rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-2 text-slate-300">
              <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
              <span>
                Tipo:{' '}
                <strong
                  className={
                    lastParsed.txType === 'ingreso'
                      ? 'text-emerald-400 uppercase'
                      : 'text-red-400 uppercase'
                  }
                >
                  {lastParsed.txType}
                </strong>
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Categoría: <strong className="text-white">{lastParsed.category}</strong>
              </span>
              {lastParsed.paymentMethod && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Pago:{' '}
                    <strong className="text-purple-300">
                      {lastParsed.paymentMethod}
                    </strong>
                  </span>
                </>
              )}
            </div>
            <p className="text-white font-semibold">
              Descripción: "{lastParsed.description}"
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Costo Detectado al Final</p>
              <p className="text-lg font-bold font-mono tabular-nums text-emerald-400">
                {lastParsed.amount ? formatCurrency(lastParsed.amount) : 'Falta monto'}
              </p>
            </div>

            {onQuickSave && lastParsed.amount && lastParsed.amount > 0 && (
              <button
                type="button"
                disabled={isQuickSaving}
                onClick={handleTriggerQuickSave}
                className="h-10 px-4 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-4 h-4" />
                {isQuickSaving ? 'Anotando...' : 'Anotar Ahora'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
