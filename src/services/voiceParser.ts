import {
  PaymentMethod,
  ServiceType,
  TransactionCategory,
  TransactionType,
} from '../types/models';

export interface ParsedVoiceEntry {
  rawTranscript: string;
  description: string;
  amount: number | null;
  paymentMethod: PaymentMethod | null;
  txType: TransactionType;
  category: TransactionCategory;
  serviceType: ServiceType;
  deviceSummary: string;
}

const SPANISH_WORD_NUMBERS: Record<string, number> = {
  diez: 10,
  quince: 15,
  veinte: 20,
  veinticinco: 25,
  treinta: 30,
  treintaicinco: 35,
  cuarenta: 40,
  cuarentaicinco: 45,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  trescientos: 300,
  cuatrocientos: 400,
  quinientos: 500,
};

/**
 * Converts spoken Spanish number words at the end of a phrase into digits if needed,
 * then extracts the service description, the cost spoken at the end, and payment method.
 *
 * Example input:
 * "Mantenimiento completo laptop Lenovo cambio de pasta térmica y limpieza 85 soles yape"
 * -> description: "Mantenimiento completo laptop Lenovo cambio de pasta térmica y limpieza"
 * -> amount: 85
 * -> paymentMethod: "Yape"
 */
export function parseVoiceServiceEntry(rawInput: string): ParsedVoiceEntry {
  const rawTranscript = (rawInput || '').trim();
  let working = rawTranscript;

  // 1. Detect Payment Method (Efectivo / Yape) anywhere or at the end
  let paymentMethod: PaymentMethod | null = null;
  if (/\b(yape|yapeo|plin)\b/i.test(working)) {
    paymentMethod = 'Yape';
  } else if (/\b(efectivo|cash|contado)\b/i.test(working)) {
    paymentMethod = 'Efectivo';
  }

  // Strip trailing payment method expressions like "por yape", "en efectivo", "con yape"
  working = working
    .replace(/\b(pagado\s+)?(por|en|con|vía|via)?\s*(yape|yapeo|efectivo|cash|contado)\s*\.?$/i, '')
    .trim();

  // 2. Replace common Spanish number words at the tail if spoken as words
  // e.g. "ciento veinte soles" -> "120 soles"
  working = working.replace(
    /\b(ciento|doscientos|trescientos)\s+(diez|quince|veinte|veinticinco|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa)(\s+soles|\s+lucas)?\.?$/i,
    (_, hundreds: string, tens: string) => {
      const h = SPANISH_WORD_NUMBERS[hundreds.toLowerCase()] || 100;
      const t = SPANISH_WORD_NUMBERS[tens.toLowerCase()] || 0;
      return String(h + t);
    }
  );

  working = working.replace(
    /\b(diez|quince|veinte|veinticinco|treinta|cuarenta|cincuenta|sesenta|setenta|ochenta|noventa|cien|doscientos|trescientos|cuatrocientos|quinientos)(\s+soles|\s+lucas)?\.?$/i,
    (_, wordNum: string) => {
      const val = SPANISH_WORD_NUMBERS[wordNum.toLowerCase()];
      return val ? String(val) : wordNum;
    }
  );

  // 3. Extract the numeric cost spoken at the end of the phrase
  // Matches endings like: "80", "80 soles", "s/ 120.50", "a 90 soles", "costo 60", "por 150 soles"
  let amount: number | null = null;
  const trailingCostRegex =
    /(?:[\s,.\-]+(?:costo|precio|por|a|total|cobrado|son|de)?\s*(?:s\/\.?|soles)?\s*)(\d+(?:[.,]\d{1,2})?)\s*(?:soles|lucas|s\/\.?)?\s*(?:(?:por|en|con)\s+(?:yape|efectivo))?\s*\.?$/i;

  const match = working.match(trailingCostRegex);
  if (match && match[1]) {
    const parsed = parseFloat(match[1].replace(',', '.'));
    if (!Number.isNaN(parsed) && parsed > 0) {
      amount = parsed;
      working = working.slice(0, match.index).trim();
    }
  } else {
    // Fallback: check if there is any explicit "S/ 80" or "80 soles" anywhere near the end
    const anySolesMatch = working.match(
      /(?:s\/\.?\s*(\d+(?:[.,]\d{1,2})?)|(\d+(?:[.,]\d{1,2})?)\s*(?:soles|lucas))/i
    );
    if (anySolesMatch) {
      const numStr = anySolesMatch[1] || anySolesMatch[2];
      const parsed = parseFloat(numStr.replace(',', '.'));
      if (!Number.isNaN(parsed) && parsed > 0) {
        amount = parsed;
        working = working.replace(anySolesMatch[0], '').trim();
      }
    }
  }

  // Clean trailing connectors like "por", "a", "costo", "en", "con", commas
  working = working
    .replace(/[\s,.\-]+(por|a|de|costo|precio|total|en|con|yape|efectivo)$/i, '')
    .replace(/[.,;:\-]+$/, '')
    .trim();

  // Capitalize first letter of description
  const description = working
    ? working.charAt(0).toUpperCase() + working.slice(1)
    : rawTranscript;

  // 4. Detect whether it's an Ingreso or Egreso
  const lower = rawTranscript.toLowerCase();
  let txType: TransactionType = 'ingreso';
  if (
    /^(gasto|egreso|compra\s+de|pago\s+de|alquiler|recibo\s+de|movilidad|pasaje|insumos)/i.test(
      lower
    )
  ) {
    txType = 'egreso';
  }

  // 5. Infer Financial Category
  let category: TransactionCategory = 'Servicio Técnico';
  if (txType === 'egreso') {
    if (/\b(alquiler|luz|agua|internet|recibo)\b/i.test(lower)) {
      category = 'Servicios Básicos / Alquiler';
    } else if (/\b(herramienta|desarmador|cautin|estacion|multimetro)\b/i.test(lower)) {
      category = 'Herramientas';
    } else {
      category = 'Insumos y Repuestos';
    }
  } else if (
    /\b(venta|vendimos|repuesto|ssd|disco|memoria|ram|teclado|pantalla|bateria|cargador|tinta|botella|cartucho|cable|mouse|toner)\b/i.test(
      lower
    ) &&
    !/\b(mantenimiento|reparacion|reparación|formateo|limpieza|reseteo|instalacion|instalación)\b/i.test(
      lower
    )
  ) {
    category = 'Venta de Repuestos / Productos';
  }

  // 6. Infer Technician ServiceType
  let serviceType: ServiceType = 'Mantenimiento Preventivo';
  if (/\b(impresora|cabezal|almohadilla|reseteo|epson|canon|brother|damper|rodillo|atasco)\b/i.test(lower)) {
    serviceType = 'Reparación Impresora / Cabezal';
  } else if (/\b(recarga|sistema\s+continuo|tinta|toner|tóner)\b/i.test(lower)) {
    serviceType = 'Recarga / Sistema Continuo';
  } else if (/\b(formateo|windows|office|antivirus|sistema|driver|bios|software)\b/i.test(lower)) {
    serviceType = 'Formateo / Software';
  } else if (/\b(venta|vendio|vendió)\b/i.test(lower)) {
    serviceType = 'Venta Directa / Repuesto';
  } else if (/\b(cambio|reparacion|reparación|bisagra|pantalla|teclado|placa|soldadura|ssd|ram)\b/i.test(lower)) {
    serviceType = 'Reparación Hardware';
  }

  // 7. Extract a short Device Summary for Technician WorkLog
  let deviceSummary = 'Servicio en Mostrador';
  const deviceMatch = description.match(
    /\b((?:laptop|pc|computadora|impresora|monitor|equipo)\s+[a-zA-Z0-9\-]+(?:\s+[a-zA-Z0-9\-]+)?|\b(?:epson|canon|hp|lenovo|asus|acer|dell|brother|samsung)\s+[a-zA-Z0-9\-]+)/i
  );
  if (deviceMatch && deviceMatch[1]) {
    deviceSummary =
      deviceMatch[1].charAt(0).toUpperCase() + deviceMatch[1].slice(1);
  } else if (description.length > 0) {
    deviceSummary = description.split(' ').slice(0, 4).join(' ');
  }

  return {
    rawTranscript,
    description,
    amount,
    paymentMethod,
    txType,
    category,
    serviceType,
    deviceSummary,
  };
}
