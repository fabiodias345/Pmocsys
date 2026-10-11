function imageBuffer(value) {
  const source = typeof value === 'string' ? value : value?.data || value?.base64 || value?.uri;
  if (!source) return null;
  try { return Buffer.from(source.replace(/^data:[^;]+;base64,/, ''), 'base64'); } catch { return null; }
}

function answerText(value) {
  if (value === true) return 'Sim';
  if (value === false) return 'Não';
  if (value == null || value === '') return '-';
  if (typeof value !== 'string') return JSON.stringify(value).includes('base64') ? 'Foto/evidência anexada' : JSON.stringify(value);
  const imageData = value.startsWith('data:image/') || /^(?:\/9j\/|iVBORw0KGgo|R0lGOD|UklGR)[A-Za-z0-9+/=]+$/.test(value);
  return imageData ? 'Foto/evid\u00eancia anexada' : value;
}

function dateTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleString('pt-BR');
}

function drawMachineSheet(doc, machine, group, establishmentCode, period, fieldMap, demo, serviceLabels, partialLabel = '') {
  const width = 515;
  const measure = (value, size, textWidth) => {
    doc.font('PmocSans').fontSize(size);
    return doc.heightOfString(String(value ?? '-'), { width: textWidth });
  };
  const records = machine.records.map((record) => {
    const details = record.details || {};
    const responsible = typeof details.responsible === 'object' && details.responsible ? details.responsible : { name: details.responsible };
    const gps = details.gps || {};
    const answers = (Array.isArray(details.checklistAnswers) ? details.checklistAnswers : Array.isArray(details.checklist) ? details.checklist : []).map((answer) => {
      const item = answer.label || fieldMap.get(Number(answer.fieldId)) || `Campo ${answer.fieldId || '-'}`;
      const observation = answer.nonConformity?.description || answer.description;
      const response = observation ? `${answerText(answer.value)} · ${observation}` : answerText(answer.value);
      const height = Math.max(12, measure(item, 8, 305) + 4, measure(response, 8, 180) + 4);
      return { item, response, height };
    });
    return { record, details, responsible, gps, answers, photos: Array.isArray(details.photos) ? details.photos : [] };
  });

  // Compute the page scale before drawing so every service, checklist answer and photo remains on this machine's page.
  let contentHeight = 139;
  for (const entry of records) {
    const checklistHeight = 31 + (entry.answers.length ? entry.answers.reduce((sum, answer) => sum + answer.height, 0) : 16);
    const photosHeight = 16 + (entry.photos.length ? Math.ceil(entry.photos.length / 2) * 130 : 16);
    contentHeight += 88 + checklistHeight + 57 + photosHeight + 96;
  }
  if (!records.length) contentHeight += 40;
  const scale = Math.min(1, 745 / contentHeight);
  const left = (595 - width * scale) / 2;
  const X = (value) => left + value * scale;
  const Y = (value) => 28 + value * scale;
  const S = (value) => value * scale;
  const text = (value, x, y, w, h, size = 8, color = '#19382d', bold = false) => {
    doc.font(bold ? 'PmocSans-Bold' : 'PmocSans').fontSize(S(size)).fillColor(color)
      .text(String(value ?? '-'), X(x), Y(y), { width: S(w), height: S(h), lineBreak: true });
  };
  const heading = (value, y) => {
    text(value, 0, y, width, 14, 10, '#145f4b', true);
    doc.moveTo(X(0), Y(y + 15)).lineTo(X(width), Y(y + 15)).lineWidth(S(0.6)).strokeColor('#d7e5de').stroke();
  };
  const cell = (label, value, x, y, w, h = 24) => {
    doc.roundedRect(X(x), Y(y), S(w), S(h), S(3)).fill('#f5f8f6');
    doc.rect(X(x), Y(y), S(2), S(h)).fill('#d8ece4');
    text(label, x + 5, y + 2, w - 10, 9, 7, '#60766b', true);
    text(value || '-', x + 5, y + 11, w - 10, h - 12, 8);
  };
  const image = (source, x, y, w, h) => {
    const buffer = imageBuffer(source);
    if (!buffer) return;
    try {
      const metadata = doc.openImage(buffer);
      const factor = Math.min(w / metadata.width, h / metadata.height);
      const imageWidth = metadata.width * factor;
      const imageHeight = metadata.height * factor;
      doc.image(metadata, X(x + (w - imageWidth) / 2), Y(y + (h - imageHeight) / 2), { width: S(imageWidth), height: S(imageHeight) });
    } catch { /* The evidence label remains visible if the stored image is invalid. */ }
  };

  const title = `${machine.model || machine.equipment_name || 'Equipamento'} · ${machine.tag || machine.equipment_id}`;
  text('FICHA INDIVIDUAL DE MANUTENÇÃO', 0, 0, width, 12, 9, '#c28b00', true);
  text(title, 0, 15, width, 28, 17, '#163f33', true);
  doc.moveTo(X(0), Y(44)).lineTo(X(width), Y(44)).lineWidth(S(1.5)).strokeColor('#145f4b').stroke();
  if (demo) text('DEMONSTRAÇÃO - NÃO OFICIAL', 0, 49, width, 11, 8, '#9a4d00', true);
  if (partialLabel) text(`PMOC PARCIAL - ${partialLabel}`, 0, 49, width, 11, 8, '#145f4b', true);
  let y = 59;
  cell('Estabelecimento', establishmentCode, 0, y, 254);
  cell('Setor / local', `${group.sector} · ${group.location}`, 261, y, 254);
  y += 28;
  cell('FUEL / QR Code', `${machine.tag || '-'} / ${machine.qr_code || '-'}`, 0, y, 254);
  cell('Competência', period, 261, y, 254);
  y += 28;
  text(`Marca: ${machine.manufacturer || '-'}   Série: ${machine.serial_number || '-'}   Capacidade: ${machine.capacity_label || '-'}   Criticidade: ${machine.criticality || '-'}`, 0, y, width, 18, 8);
  y += 23;

  if (!records.length) text('Nenhum serviço registrado para esta máquina na competência.', 0, y, width, 30, 9);
  for (const entry of records) {
    const { record, details, responsible, gps, answers, photos } = entry;
    cell('Data e hora de início', dateTime(details.startedAt || record.performed_at), 0, y, 254);
    cell('Data e hora de fim', dateTime(details.completedAt || record.performed_at), 261, y, 254);
    y += 28;
    cell('Técnico', details.technician_name || record.performed_by || '-', 0, y, 254);
    cell('Equipe', details.team_name || '-', 261, y, 254);
    y += 28;
    cell('Serviço / status', serviceLabels[record.record_type] || record.record_type || '-', 0, y, 254);
    cell('Responsável que assinou', `${responsible.name || '-'} · identificação ${responsible.badge || '-'}`, 261, y, 254);
    y += 32;

    heading('Respostas do checklist', y); y += 16;
    if (answers.length) {
      doc.rect(X(0), Y(y), S(width), S(15)).fill('#0d5960');
      text('Item', 4, y + 3, 305, 10, 8, '#fff', true);
      text('Resposta', 318, y + 3, 190, 10, 8, '#fff', true);
      y += 15;
      answers.forEach((answer, index) => {
        doc.rect(X(0), Y(y), S(width), S(answer.height)).lineWidth(S(0.4)).fillAndStroke(index % 2 ? '#f5f8f6' : '#fff', '#d7e5de');
        text(answer.item, 4, y + 2, 305, answer.height - 3, 8);
        text(answer.response, 318, y + 2, 190, answer.height - 3, 8);
        y += answer.height;
      });
    } else { text('Não há respostas de checklist gravadas.', 0, y, width, 16, 8); y += 16; }

    y += 5;
    cell('GPS', `${gps.latitude ?? gps.lat ?? '-'} / ${gps.longitude ?? gps.lng ?? '-'} · precisão ${gps.accuracyMeters ?? gps.accuracy ?? '-'} m`, 0, y, 254);
    cell('Status da assinatura', responsible.status || (details.signature ? 'Assinatura registrada' : '-'), 261, y, 254);
    y += 28;
    cell('Observações', details.notes || '-', 0, y, width);
    y += 29;

    heading('Fotos', y); y += 16;
    if (photos.length) {
      photos.forEach((photo, index) => {
        const x = (index % 2) * 261;
        const photoY = y + Math.floor(index / 2) * 130;
        doc.roundedRect(X(x), Y(photoY), S(254), S(112), S(4)).lineWidth(S(0.6)).strokeColor('#d7e5de').stroke();
        image(photo, x + 4, photoY + 4, 246, 104);
        text(`Foto ${index + 1}${photo?.kind ? ` · ${photo.kind}` : ''}`, x, photoY + 114, 254, 13, 8, '#60766b');
      });
      y += Math.ceil(photos.length / 2) * 130;
    } else { text('Nenhuma foto gravada.', 0, y, width, 16, 8); y += 16; }

    heading('Assinatura do encarregado', y); y += 16;
    image(details.signature, 0, y, 220, 42);
    y += 46;
    text('Encarregado responsável', 0, y, width, 12, 9, '#145f4b', true); y += 14;
    text(`Nome: ${responsible.name || '-'}   Chapa: ${responsible.badge || '-'}`, 0, y, width, 14, 8);
    y += 20;
  }
}

module.exports = { drawMachineSheet };
