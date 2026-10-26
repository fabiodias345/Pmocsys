function imageBuffer(value) {
  const source = typeof value === 'string' ? value : value?.data || value?.base64 || value?.uri;
  if (!source) return null;
  try { return Buffer.from(source.replace(/^data:[^;]+;base64,/, ''), 'base64'); } catch { return null; }
}

function answerText(value) {
  if (value === true) return 'Sim';
  if (value === false) return 'N\u00e3o';
  if (value == null || value === '') return '-';
  if (typeof value !== 'string') return JSON.stringify(value).includes('base64') ? 'Foto/evid\u00eancia anexada' : JSON.stringify(value);
  return value.startsWith('data:image/') || /^(?:\/9j\/|iVBORw0KGgo|R0lGOD|UklGR)[A-Za-z0-9+/=]+$/.test(value) ? 'Foto/evid\u00eancia anexada' : value;
}

function dateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR');
}

function drawMachineSheet(doc, machine, group, establishmentCode, period, fieldMap, demo, serviceLabels, partialLabel = '') {
  const width = 515;
  const left = 40;
  const bottom = 744;
  let y = 0;
  const records = machine.records.map((record) => {
    const details = record.details || {};
    const responsible = typeof details.responsible === 'object' && details.responsible ? details.responsible : { name: details.responsible };
    const gps = details.gps || {};
    const answers = (Array.isArray(details.checklistAnswers) ? details.checklistAnswers : Array.isArray(details.checklist) ? details.checklist : []).map((answer) => ({
      item: answer.label || fieldMap.get(Number(answer.fieldId)) || `Campo ${answer.fieldId || '-'}`,
      response: answer.nonConformity?.description ? `${answerText(answer.value)} \u00b7 ${answer.nonConformity.description}` : answer.description ? `${answerText(answer.value)} \u00b7 ${answer.description}` : answerText(answer.value),
    }));
    return { record, details, responsible, gps, answers, photos: Array.isArray(details.photos) ? details.photos : [], snapshot: details.executionTeamSnapshot || null, ppe: details.ppe || null };
  });
  let currentEntry = null;
  let measuring = false;

  const text = (value, x, top, w, h, size = 8, color = '#19382d', bold = false) => {
    if (measuring) return;
    doc.font(bold ? 'PmocSans-Bold' : 'PmocSans').fontSize(size).fillColor(color)
      .text(String(value ?? '-'), x, top, { width: w, height: h, lineBreak: true });
  };
  const cell = (label, value, x, top, w, h = 24) => {
    if (measuring) return;
    doc.roundedRect(x, top, w, h, 3).fill('#f5f8f6');
    doc.rect(x, top, 2, h).fill('#d8ece4');
    text(label, x + 5, top + 2, w - 10, 9, 7, '#60766b', true);
    text(value || '-', x + 5, top + 11, w - 10, h - 12, 8);
  };
  const image = (source, x, top, w, h) => {
    if (measuring) return false;
    const buffer = imageBuffer(source);
    if (!buffer) return false;
    try {
      const metadata = doc.openImage(buffer);
      const factor = Math.min(w / metadata.width, h / metadata.height);
      doc.image(metadata, x + (w - metadata.width * factor) / 2, top + (h - metadata.height * factor) / 2, { width: metadata.width * factor, height: metadata.height * factor });
      return true;
    } catch { return false; }
  };
  const machineTitle = `${machine.model || machine.equipment_name || 'Equipamento'} \u00b7 ${machine.tag || machine.equipment_id}`;
  const drawPageHeader = () => {
    if (measuring) { y = 229; return; }
    text('FICHA INDIVIDUAL DE MANUTEN\u00c7\u00c3O', left, 26, width, 12, 9, '#c28b00', true);
    text(machineTitle, left, 43, width, 25, 16, '#163f33', true);
    doc.moveTo(left, 72).lineTo(left + width, 72).lineWidth(1.5).strokeColor('#145f4b').stroke();
    text(demo ? 'DEMONSTRA\u00c7\u00c3O - N\u00c3O OFICIAL' : partialLabel ? `PMOC PARCIAL - ${partialLabel}` : '', left, 77, width, 12, 8, demo ? '#9a4d00' : '#145f4b', true);
    cell('Estabelecimento', establishmentCode, left, 94, 254);
    cell('Setor / local', `${group.sector} \u00b7 ${group.location}`, left + 261, 94, 254);
    cell('FUEL / QR Code', `${machine.tag || '-'} / ${machine.qr_code || '-'}`, left, 122, 254);
    cell('Compet\u00eancia', period, left + 261, 122, 254);
    text(`Marca: ${machine.manufacturer || '-'}   S\u00e9rie: ${machine.serial_number || '-'}   Capacidade: ${machine.capacity_label || '-'}   Criticidade: ${machine.criticality || '-'}`, left, 152, width, 17, 8);

    const snapshot = currentEntry?.snapshot || null;
    const drawPerson = (label, name, photo, x) => {
      doc.roundedRect(x, 174, 254, 46, 4).fill('#f5f8f6');
      image(photo, x + 6, 180, 34, 34);
      text(label, x + 45, 181, 201, 10, 7, '#60766b', true);
      text(name || 'N\u00e3o informado', x + 45, 194, 201, 22, 8, '#19382d', true);
      if (!photo) text('Foto n\u00e3o cadastrada', x + 45, 209, 201, 9, 7, '#60766b');
    };
    drawPerson('T\u00c9CNICO', snapshot?.technicianName || currentEntry?.details.technician_name || currentEntry?.record.performed_by, snapshot?.technicianPhoto, left);
    drawPerson('AUXILIAR', snapshot?.assistantName, snapshot?.assistantPhoto, left + 261);
    y = 229;
  };
  const heading = (value) => {
    text(value, left, y, width, 11, 9, '#145f4b', true);
    if (!measuring) doc.moveTo(left, y + 12).lineTo(left + width, y + 12).lineWidth(0.6).strokeColor('#d7e5de').stroke();
    y += 15;
  };

  const drawService = (entry) => {
    currentEntry = entry;
    drawPageHeader();
    const { record, details, responsible, gps, answers, photos, ppe } = entry;
    cell('Data e hora de in\u00edcio', dateTime(details.startedAt || record.performed_at), left, y, 254);
    cell('Data e hora de fim', dateTime(details.completedAt || record.performed_at), left + 261, y, 254);
    y += 28;
    cell('Servi\u00e7o / status', serviceLabels[record.record_type] || record.record_type || '-', left, y, 254);
    cell('Respons\u00e1vel que assinou', `${responsible.name || '-'} \u00b7 identifica\u00e7\u00e3o ${responsible.badge || '-'}`, left + 261, y, 254);
    y += 31;

    heading('EPIs registrados');
    const epiList = Array.isArray(ppe?.confirmed) ? ppe.confirmed.join(', ') : '-';
    const epiText = `Trabalho em altura: ${ppe?.workAtHeight === true ? 'Sim' : ppe?.workAtHeight === false ? 'N\u00e3o' : 'N\u00e3o informado'}  |  EPIs confirmados: ${epiList || 'Nenhum'}  |  Registro: ${dateTime(ppe?.confirmedAt)}`;
    doc.font('PmocSans').fontSize(8);
    const epiHeight = Math.max(19, doc.heightOfString(epiText, { width: width - 12 }) + 6);
    if (!measuring) doc.roundedRect(left, y, width, epiHeight, 3).fill('#eff7f4');
    text(epiText, left + 6, y + 4, width - 12, epiHeight - 6, 8);
    y += epiHeight + 4;

    heading('Respostas do checklist');
    if (!answers.length) { text('N\u00e3o h\u00e1 respostas de checklist gravadas.', left, y, width, 16, 8); y += 16; }
    for (let index = 0; index < answers.length; index += 1) {
      const answer = answers[index];
      doc.font('PmocSans').fontSize(8);
      const height = Math.max(13, doc.heightOfString(answer.item, { width: 305 }) + 3, doc.heightOfString(answer.response, { width: 180 }) + 3);
      if (!measuring) doc.rect(left, y, width, height).lineWidth(0.4).fillAndStroke(index % 2 ? '#f5f8f6' : '#fff', '#d7e5de');
      text(answer.item, left + 4, y + 2, 305, height - 3, 8);
      text(answer.response, left + 318, y + 2, 190, height - 3, 8);
      y += height;
    }

    y += 5;
    cell('GPS', `${gps.latitude ?? gps.lat ?? '-'} / ${gps.longitude ?? gps.lng ?? '-'} \u00b7 precis\u00e3o ${gps.accuracyMeters ?? gps.accuracy ?? '-'} m`, left, y, 254);
    cell('Status da assinatura', responsible.status || (details.signature ? 'Assinatura registrada' : '-'), left + 261, y, 254);
    y += 28;
    doc.font('PmocSans').fontSize(8);
    const notesHeight = Math.max(24, doc.heightOfString(details.notes || '-', { width: width - 10 }) + 14);
    cell('Observa\u00e7\u00f5es', details.notes || '-', left, y, width, notesHeight);
    y += notesHeight + 5;

    heading('Fotos');
    if (!photos.length) { text('Nenhuma foto gravada.', left, y, width, 16, 8); y += 16; }
    photos.forEach((photo, index) => {
      const x = left + (index % 2) * 261;
      if (index % 2 === 0) y += 1;
      if (!measuring) doc.roundedRect(x, y, 254, 80, 4).lineWidth(0.6).strokeColor('#d7e5de').stroke();
      image(photo, x + 4, y + 4, 246, 72);
      text(`Foto ${index + 1}${photo?.kind ? ` \u00b7 ${photo.kind}` : ''}`, x, y + 81, 254, 11, 7, '#60766b');
      if (index % 2 === 1 || index === photos.length - 1) y += 96;
    });

    heading('Assinatura do encarregado');
    image(details.signature, left, y, 140, 28);
    y += 30;
    text(`Encarregado respons\u00e1vel: ${responsible.name || '-'}   Chapa: ${responsible.badge || '-'}`, left, y, width, 12, 8, '#145f4b');
    y += 15;
  };

  if (!records.length) {
    drawPageHeader();
    text('Nenhum servi\u00e7o registrado para esta m\u00e1quina na compet\u00eancia.', left, y, width, 30, 9);
  }
  records.forEach((entry, index) => {
    if (index) doc.addPage({ margin: 0, size: 'A4' });
    measuring = true;
    drawService(entry);
    const scale = Math.min(1, (bottom - 26) / (y - 26));
    measuring = false;
    // Fit the complete service, including photos and signature, on its own A4 page.
    doc.save().translate(doc.page.width / 2 * (1 - scale), 26 * (1 - scale)).scale(scale);
    drawService(entry);
    doc.restore();
  });
}

module.exports = { drawMachineSheet };
