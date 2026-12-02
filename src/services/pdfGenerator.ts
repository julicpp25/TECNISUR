import { jsPDF } from 'jspdf';
import { ServiceOrder, formatCurrency, formatTimestamp } from '../types/models';

/**
 * Generates an A4 / Half-Letter PDF Intake Order ("Orden de Ingreso y Recepción Técnica")
 * with customer copy and workshop copy, barcode strip, physical condition, components, and prediagnosis.
 */
export function downloadIntakeOrderPDF(order: ServiceOrder) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const drawOrderHalf = (offsetY: number, copyLabel: string) => {
    // Outer frame
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.4);
    doc.rect(12, offsetY, 186, 128);

    // Header band
    doc.setFillColor(15, 23, 42);
    doc.rect(12, offsetY, 186, 20, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('TECHFIX PRO — SERVICIO TÉCNICO DE COMPUTADORAS E IMPRESORAS', 16, offsetY + 8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text('Especialistas en Laptops, PCs, Impresoras Epson / Canon / HP / Brother y Redes', 16, offsetY + 14);

    // Order badge right
    doc.setFillColor(37, 99, 235);
    doc.rect(146, offsetY + 3, 48, 14, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.text(order.orderNumber, 170, offsetY + 9, { align: 'center' });
    doc.setFontSize(7.5);
    doc.text(`TURNO: ${order.turnNumber} · ${order.priority.toUpperCase()}`, 170, offsetY + 14, {
      align: 'center',
    });

    // Subheader metadata
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(`FECHA DE INGRESO: ${formatTimestamp(order.createdAt)}`, 16, offsetY + 26);
    doc.text(`ESTADO: ${order.status.toUpperCase()}`, 95, offsetY + 26);
    doc.text(copyLabel, 194, offsetY + 26, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.line(16, offsetY + 28.5, 194, offsetY + 28.5);

    // Section 1: Client & Equipment Grid
    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('1. DATOS DEL CLIENTE', 16, offsetY + 34);
    doc.text('2. IDENTIFICACIÓN DEL EQUIPO', 105, offsetY + 34);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.text(`Cliente: ${order.clientName}`, 16, offsetY + 40);
    doc.text(`Teléfono / WhatsApp: ${order.clientPhone}`, 16, offsetY + 45);
    doc.text(`DNI / RUC: ${order.clientDocument || 'No especificado'}`, 16, offsetY + 50);
    doc.text(`Recepcionado por: ${order.createdByName}`, 16, offsetY + 55);

    doc.text(`Tipo de Equipo: ${order.deviceType}`, 105, offsetY + 40);
    doc.text(`Marca y Modelo: ${order.brandModel}`, 105, offsetY + 45);
    doc.text(`N° de Serie (S/N): ${order.serialNumber || 'S/N'}`, 105, offsetY + 50);
    doc.text(`Técnico Asignado: ${order.assignedTechName}`, 105, offsetY + 55);

    doc.line(16, offsetY + 58, 194, offsetY + 58);

    // Section 2: Physical Condition & Components
    doc.setFont('helvetica', 'bold');
    doc.text('3. ESTADO FÍSICO Y ACCESORIOS / COMPONENTES RECIBIDOS', 16, offsetY + 63);
    doc.setFont('helvetica', 'normal');
    const physicalLines = doc.splitTextToSize(`Estado Físico: ${order.physicalState}`, 176);
    doc.text(physicalLines.slice(0, 2), 16, offsetY + 68);

    const compLines = doc.splitTextToSize(
      `Componentes / Accesorios: ${order.components || 'Solo equipo principal (sin cargador ni cables)'}`,
      176
    );
    doc.text(compLines.slice(0, 2), 16, offsetY + 76);

    // Section 3: Prediagnosis & Budget
    doc.setFont('helvetica', 'bold');
    doc.text('4. FALLA REPORTADA Y PREDIAGNÓSTICO TÉCNICO', 16, offsetY + 85);
    doc.setFont('helvetica', 'normal');
    const diagLines = doc.splitTextToSize(order.preDiagnosis, 132);
    doc.text(diagLines.slice(0, 3), 16, offsetY + 90);

    // Cost box
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.rect(152, offsetY + 84, 42, 18, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text('PRESUPUESTO ESTIMADO', 173, offsetY + 89.5, { align: 'center' });
    doc.setFontSize(12);
    doc.setTextColor(37, 99, 235);
    doc.text(formatCurrency(order.estimatedCost), 173, offsetY + 98, { align: 'center' });
    doc.setTextColor(15, 23, 42);

    // Terms & Signatures
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'CONDICIONES: 1) Todo diagnóstico tiene vigencia de 15 días. 2) Pasados 30 días de notificado listo el equipo, se cobrará S/ 2.00 diarios por almacenaje.',
      16,
      offsetY + 107
    );
    doc.text(
      '3) La empresa no se responsabiliza por pérdida de información si el cliente no solicitó respaldo previo. 4) Imprescindible presentar esta orden para el retiro.',
      16,
      offsetY + 110.5
    );

    // Signature lines
    doc.setTextColor(15, 23, 42);
    doc.setDrawColor(148, 163, 184);
    doc.line(28, offsetY + 121, 86, offsetY + 121);
    doc.line(124, offsetY + 121, 182, offsetY + 121);
    doc.setFontSize(7.5);
    doc.text('FIRMA CONFORMIDAD CLIENTE', 57, offsetY + 125, { align: 'center' });
    doc.text('RECEPCIÓN / SERVICIO TÉCNICO', 153, offsetY + 125, { align: 'center' });
  };

  // Draw Original (Client) and Copy (Workshop)
  drawOrderHalf(10, 'COPIA CLIENTE');

  // Cut line between copies
  doc.setDrawColor(148, 163, 184);
  doc.setLineDashPattern([2, 2], 0);
  doc.line(10, 146, 200, 146);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(7);
  doc.setTextColor(100, 116, 139);
  doc.text('✂ CORTAR AQUÍ — TALÓN DE CONTROL INTERNO DEL TALLER', 105, 144.5, { align: 'center' });

  drawOrderHalf(152, 'COPIA TALLER / CONTROL');

  doc.save(`${order.orderNumber}_Orden_Recepcion.pdf`);
}

/**
 * Generates an Adhesive Equipment Thermal Label PDF (62mm x 42mm standard thermal sticker size)
 * to stick onto the received computer, laptop, or printer.
 */
export function downloadAdhesiveLabelPDF(order: ServiceOrder) {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [62, 42],
  });

  // Border frame
  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.rect(1.5, 1.5, 59, 39);

  // Header strip
  doc.setFillColor(15, 23, 42);
  doc.rect(1.5, 1.5, 59, 8.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(order.orderNumber, 3.5, 7);

  doc.setFontSize(7.5);
  doc.text(`${order.turnNumber} · ${order.priority.toUpperCase()}`, 58.5, 7, { align: 'right' });

  // Body content
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(`${order.deviceType}: ${order.brandModel}`.slice(0, 34), 3.5, 14);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.text(`S/N: ${order.serialNumber || 'S/N'} · Fecha: ${order.dayKey}`, 3.5, 18);
  doc.text(`Cliente: ${order.clientName}`.slice(0, 36), 3.5, 22);
  doc.text(`Tel: ${order.clientPhone} · Téc: ${order.assignedTechName}`.slice(0, 38), 3.5, 25.8);

  // Prediagnosis summary
  doc.setFont('helvetica', 'bold');
  const faultSummary = doc.splitTextToSize(`Falla: ${order.preDiagnosis}`, 55);
  doc.text(faultSummary.slice(0, 2), 3.5, 30);

  // Simulated high-contrast barcode bars at bottom for scanner/visual ID
  doc.setFillColor(15, 23, 42);
  let barX = 4;
  const seed = order.orderNumber + order.turnNumber;
  for (let i = 0; i < 34; i++) {
    const code = seed.charCodeAt(i % seed.length) + i;
    const width = code % 3 === 0 ? 1.1 : 0.55;
    doc.rect(barX, 35.2, width, 3.8, 'F');
    barX += width + (code % 2 === 0 ? 0.6 : 0.9);
    if (barX > 56) break;
  }

  doc.save(`${order.orderNumber}_Etiqueta_Adhesiva.pdf`);
}
