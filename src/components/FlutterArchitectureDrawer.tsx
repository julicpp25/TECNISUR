import React, { useState } from 'react';
import { Code2, Copy, Check, X } from 'lucide-react';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

const FLUTTER_FILES: Record<string, { title: string; subtitle: string; code: string }> = {
  'lib/core/services/voice_cost_parser.dart': {
    title: 'lib/core/services/voice_cost_parser.dart — Dictado por Voz + Extracción de Costo Final',
    subtitle: 'Usa speech_to_text en español (es_PE) para generar la descripción del servicio y extraer el precio dicho al final sin requerir orden de ingreso.',
    code: `import 'package:speech_to_text/speech_to_text.dart';

class ParsedVoiceService {
  final String description;
  final double? amount;
  final String paymentMethod; // 'Efectivo' | 'Yape'
  final String type; // 'ingreso' | 'egreso'

  ParsedVoiceService({
    required this.description,
    required this.amount,
    required this.paymentMethod,
    required this.type,
  });
}

class VoiceCostParserService {
  final SpeechToText _speech = SpeechToText();

  Future<bool> startListening(void Function(ParsedVoiceService) onResult) async {
    final available = await _speech.initialize();
    if (!available) return false;

    await _speech.listen(
      localeId: 'es_PE',
      onResult: (result) {
        final parsed = parseTranscript(result.recognizedWords);
        onResult(parsed);
      },
    );
    return true;
  }

  Future<void> stopListening() => _speech.stop();

  /// Ejemplo: "Mantenimiento laptop Lenovo y cambio de pasta térmica 80 soles yape"
  /// -> description: "Mantenimiento laptop Lenovo y cambio de pasta térmica"
  /// -> amount: 80.0
  /// -> paymentMethod: "Yape"
  static ParsedVoiceService parseTranscript(String raw) {
    String working = raw.trim();
    final String payment = RegExp(r'\\b(yape|yapeo)\\b', caseSensitive: false).hasMatch(working)
        ? 'Yape'
        : 'Efectivo';

    working = working.replaceAll(
      RegExp(r'\\b(por|en|con)?\\s*(yape|efectivo)\\s*\$', caseSensitive: false),
      '',
    ).trim();

    double? amount;
    final costRegex = RegExp(
      r'(?:[\\s,.-]+(?:costo|por|a|s\\/|soles)?\\s*)(\\d+(?:[.,]\\d{1,2})?)\\s*(?:soles|s\\/)?\$',
      caseSensitive: false,
    );
    final match = costRegex.firstMatch(working);
    if (match != null) {
      amount = double.tryParse(match.group(1)!.replaceAll(',', '.'));
      working = working.substring(0, match.start).trim();
    }

    final isExpense = RegExp(r'^(gasto|egreso|compra|pago|insumos)', caseSensitive: false).hasMatch(raw);

    return ParsedVoiceService(
      description: working.isEmpty ? raw : working,
      amount: amount,
      paymentMethod: payment,
      type: isExpense ? 'egreso' : 'ingreso',
    );
  }
}`,
  },
  'lib/main.dart': {
    title: 'lib/main.dart — Arquitectura Modular con GetX & Prioridad Financiera',
    subtitle: 'Inicia directamente en el Módulo de Control Financiero y Registro por Voz (sin orden de ingreso obligatoria).',
    code: `import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:get/get.dart';
import 'core/controllers/auth_role_controller.dart';
import 'modules/finance/finance_controller.dart';
import 'modules/technician/technician_controller.dart';
import 'modules/reception/reception_controller.dart';
import 'modules/shell/main_workspace_view.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  await Firebase.initializeApp();

  Get.put(AuthRoleController(), permanent: true);
  Get.put(FinanceController(), permanent: true); // Prioridad #1: Control Financiero
  Get.lazyPut(() => TechnicianController(), fenix: true);
  Get.lazyPut(() => ReceptionController(), fenix: true);

  runApp(const TechFixProApp());
}

class TechFixProApp extends StatelessWidget {
  const TechFixProApp({super.key});

  @override
  Widget build(BuildContext context) {
    return GetMaterialApp(
      title: 'TechFix Pro — Control Financiero y Servicio Técnico',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF2563EB),
        fontFamily: 'Plus Jakarta Sans',
      ),
      home: const MainWorkspaceView(initialTab: 'financiero'),
    );
  }
}`,
  },
  'lib/modules/finance/finance_controller.dart': {
    title: 'lib/modules/finance/finance_controller.dart — Módulo Financiero Directo & Google Sheets',
    subtitle: 'Permite anotar ingresos y egresos sin orden de ingreso previa, calcula totales semanales/mensuales y sincroniza con Google Sheets.',
    code: `import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:get/get.dart';
import '../../core/controllers/auth_role_controller.dart';
import '../../core/services/voice_cost_parser.dart';

class FinanceController extends GetxController {
  final FirebaseFirestore _db = FirebaseFirestore.instance;
  final AuthRoleController _auth = Get.find<AuthRoleController>();

  final RxList<Map<String, dynamic>> transactions = <Map<String, dynamic>>[].obs;

  /// Anota un servicio, venta o egreso dictado por voz sin exigir orden de recepción
  Future<void> quickSaveFromVoice(ParsedVoiceService voiceEntry) async {
    if (voiceEntry.amount == null || voiceEntry.amount! <= 0) return;
    final user = _auth.currentUser.value!;

    await _db.collection('transactions').add({
      'type': _auth.isAdmin ? voiceEntry.type : 'ingreso',
      'category': voiceEntry.type == 'egreso' ? 'Insumos y Repuestos' : 'Servicio Técnico',
      'concept': voiceEntry.description,
      'amount': voiceEntry.amount,
      'paymentMethod': voiceEntry.paymentMethod,
      'relatedOrderId': '', // Omitido por defecto
      'clientOrSupplier': 'Directo (Sin Orden)',
      'createdByUid': user.uid,
      'createdByName': _auth.userProfile['name'],
      'createdByRole': _auth.isAdmin ? 'admin' : 'tecnico',
      'dayKey': _auth.todayKey,
      'weekKey': _auth.currentWeekKey,
      'monthKey': _auth.currentMonthKey,
      'createdAt': FieldValue.serverTimestamp(),
      'updatedAt': FieldValue.serverTimestamp(),
    });
  }
}`,
  },
  'lib/modules/reception/pdf_label_service.dart': {
    title: 'lib/modules/reception/pdf_label_service.dart — PDF Orden y Etiqueta Adhesiva (Opcional)',
    subtitle: 'Generación opcional de PDF A4 y etiqueta térmica 62x42mm cuando un equipo queda internado.',
    code: `import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:printing/printing.dart';

class PdfLabelService {
  static Future<void> printAdhesiveEquipmentLabel(Map<String, dynamic> order) async {
    final doc = pw.Document();
    const labelFormat = PdfPageFormat(62 * PdfPageFormat.mm, 42 * PdfPageFormat.mm, marginAll: 2 * PdfPageFormat.mm);

    doc.addPage(
      pw.Page(
        pageFormat: labelFormat,
        build: (context) => pw.Container(
          decoration: pw.BoxDecoration(border: pw.Border.all(width: 1)),
          padding: const pw.EdgeInsets.all(4),
          child: pw.Column(
            crossAxisAlignment: pw.CrossAxisAlignment.start,
            children: [
              pw.Text("\${order['orderNumber']} · \${order['turnNumber']}"),
              pw.Text("\${order['deviceType']}: \${order['brandModel']}"),
              pw.Text("Falla: \${order['preDiagnosis']}", maxLines: 2),
            ],
          ),
        ),
      ),
    );

    await Printing.layoutPdf(onLayout: (_) async => doc.save());
  }
}`,
  },
};

export const FlutterArchitectureDrawer: React.FC<Props> = ({ isOpen, onClose }) => {
  const [selectedFile, setSelectedFile] = useState<string>('lib/core/services/voice_cost_parser.dart');
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const current = FLUTTER_FILES[selectedFile];

  const handleCopy = () => {
    navigator.clipboard.writeText(current.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full p-6 space-y-5">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-5 h-5 text-blue-600" />
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Arquitectura Modular Flutter + Firebase + Dictado por Voz (Código Dart)
              </h3>
              <p className="text-xs text-slate-500">
                Incluye el servicio <code className="font-mono">speech_to_text</code> que extrae la descripción del servicio y el costo dicho al final sin exigir orden de ingreso.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* File Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-lg">
            {Object.keys(FLUTTER_FILES).map((fileKey) => (
              <button
                key={fileKey}
                type="button"
                onClick={() => setSelectedFile(fileKey)}
                className={`px-3 py-1.5 text-xs font-mono font-medium rounded-md transition-colors ${
                  selectedFile === fileKey
                    ? 'bg-white text-slate-900 shadow-xs font-semibold'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {fileKey}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleCopy}
            className="h-9 px-3 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600" />
                Copiado
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copiar Código Dart
              </>
            )}
          </button>
        </div>

        <div>
          <p className="text-xs font-bold text-slate-900">{current.title}</p>
          <p className="text-xs text-slate-500 mb-2">{current.subtitle}</p>
          <pre className="bg-slate-900 text-slate-100 p-4 rounded-xl text-xs font-mono overflow-x-auto max-h-[420px]">
            <code>{current.code}</code>
          </pre>
        </div>
      </div>
    </div>
  );
};
