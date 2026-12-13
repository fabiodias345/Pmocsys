const api = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const params = new URLSearchParams(location.search);
const code = params.get('code') || '';
const fileId = params.get('file');
const maxFileBytes = 50 * 1024 * 1024;
const maxVideoSeconds = 45;
const input = document.querySelector('#files'); const send = document.querySelector('#send'); const list = document.querySelector('#selected'); const status = document.querySelector('#status'); const progress = document.querySelector('#progress'); const summary = document.querySelector('#file-summary'); const clearFiles = document.querySelector('#clear-files'); const dropzone = document.querySelector('.dropzone');
let files = [];
function isVideo(file) { return file.type.startsWith('video/') || /\.mp4$/i.test(file.name); }
function isImage(file) { return file.type.startsWith('image/'); }
function formatBytes(size) { return size >= 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`; }
function escapeHtml(value) { return String(value).replace(/[&<>'"]/g, (char) => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', "'":'&#39;', '"':'&quot;' })[char]); }
function describeFileIssue(item) { if (!item.file.size) return 'arquivo vazio'; if (!isImage(item.file) && !isVideo(item.file)) return 'selecione uma foto ou vídeo MP4'; if (item.file.size > maxFileBytes) return isVideo(item.file) ? 'video_too_large: máximo de 50 MB' : 'foto_too_large: máximo de 50 MB'; if (isVideo(item.file) && item.duration === 'pending') return 'verificando duração do vídeo'; if (isVideo(item.file) && item.duration === 'unavailable') return 'não foi possível ler a duração do MP4'; if (isVideo(item.file) && Number(item.duration) > maxVideoSeconds) return 'video_too_long: máximo de 45 segundos'; return ''; }
function message(text, state = '') { status.textContent = text; status.className = `form-status${state ? ` is-${state}` : ''}`; }
function validItems() { return files.filter((item) => !describeFileIssue(item)); }
function render() { const valid = validItems(); const photos = valid.filter((item) => isImage(item.file)).length; const videos = valid.filter((item) => isVideo(item.file)).length; summary.textContent = files.length ? `${photos} foto(s) e ${videos} vídeo(s) prontos para envio.` : 'Nenhum arquivo selecionado.'; list.innerHTML = files.map((item, index) => { const issue = describeFileIssue(item); const kind = isVideo(item.file) ? 'MP4' : 'FOTO'; const detail = issue || `${formatBytes(item.file.size)}${isVideo(item.file) && Number(item.duration) ? ` · ${Math.ceil(item.duration)} segundos` : ''}`; return `<li class="file-row${issue ? ' has-issue' : ''}" style="animation-delay:${Math.min(index * 40, 160)}ms"><span class="file-kind">${kind}</span><div class="file-info"><p class="file-name" title="${escapeHtml(item.file.name)}">${escapeHtml(item.file.name)}</p><p class="file-meta">${detail}</p></div><button class="remove-file" type="button" data-index="${index}" aria-label="Remover ${escapeHtml(item.file.name)}">×</button></li>`; }).join(''); clearFiles.hidden = !files.length; send.disabled = !valid.length || valid.length !== files.length; }
function removeFile(index) { files.splice(index, 1); render(); message(files.length ? 'Seleção atualizada.' : 'Seleção limpa.'); }
function inspectVideo(item) { const video = document.createElement('video'); video.preload = 'metadata'; video.onloadedmetadata = () => { item.duration = video.duration; URL.revokeObjectURL(video.src); render(); }; video.onerror = () => { item.duration = 'unavailable'; URL.revokeObjectURL(video.src); render(); }; video.src = URL.createObjectURL(item.file); }
function setFiles(selected) { files = selected.map((file) => ({ file, duration: isVideo(file) ? 'pending' : null })); files.filter((item) => isVideo(item.file)).forEach(inspectVideo); render(); message(files.length ? 'Revise os arquivos antes de enviar.' : ''); }
async function load() { if (!code) return message('Código da sessão ausente.', 'error'); try { const response = await fetch(`${api}/app/robot-evidence/${encodeURIComponent(code)}`); const data = await response.json(); if (!response.ok) throw Error('Sessão não encontrada.'); document.querySelector('#context').textContent = `Sessão ${data.code} · ${data.status}`; } catch (error) { message(error.message, 'error'); } }
function upload() { const invalid = files.find((item) => describeFileIssue(item)); if (invalid) return message(`Revise ${invalid.file.name}: ${describeFileIssue(invalid)}.`, 'error'); const form = new FormData(); files.forEach((item) => form.append('files', item.file, item.file.name)); const xhr = new XMLHttpRequest(); send.disabled = true; send.classList.add('is-sending'); send.textContent = 'Enviando evidências...'; progress.hidden = false; progress.value = 0; xhr.open('POST', `${api}/evidence-upload/${encodeURIComponent(code)}`); xhr.upload.onprogress = (event) => { if (event.lengthComputable) progress.value = event.loaded / event.total * 100; }; xhr.onload = () => { send.classList.remove('is-sending'); try { const data = JSON.parse(xhr.responseText); if (xhr.status >= 300) throw Error(data.error || 'Falha no envio.'); message(`${data.received} arquivo(s) recebido(s). Status: ${data.status}.`, 'success'); send.textContent = 'Evidências enviadas'; files = []; input.value = ''; render(); } catch (error) { send.textContent = 'Enviar evidências'; render(); message(error.message, 'error'); } }; xhr.onerror = () => { send.classList.remove('is-sending'); send.textContent = 'Enviar evidências'; render(); message('Não foi possível alcançar a API. Verifique a conexão e tente novamente.', 'error'); }; xhr.send(form); }
input.addEventListener('change', () => setFiles([...input.files])); clearFiles.addEventListener('click', () => { files = []; input.value = ''; render(); message('Seleção limpa.'); }); list.addEventListener('click', (event) => { const button = event.target.closest('.remove-file'); if (button) removeFile(Number(button.dataset.index)); }); ['dragenter', 'dragover'].forEach((type) => dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.add('is-dragging'); })); ['dragleave', 'drop'].forEach((type) => dropzone.addEventListener(type, (event) => { event.preventDefault(); dropzone.classList.remove('is-dragging'); })); dropzone.addEventListener('drop', (event) => setFiles([...event.dataTransfer.files])); send.addEventListener('click', upload);
if (fileId === null) load();
else downloadEvidence();
async function downloadEvidence() {
  document.querySelector('#page-title').textContent = 'Baixar evidência do robô';
  const intro = document.querySelector('.intro');
  document.querySelectorAll('.step').forEach((step) => { step.hidden = true; });
  const context = document.querySelector('#context');
  const token = localStorage.getItem('pmocsys_token');
  intro.textContent = 'O arquivo está disponível para administradores autorizados.';
  if (!token) {
    context.textContent = 'Entre no PMOCSYS pela web e abra este link novamente.';
    return;
  }
  if (!/^[A-Z2-9]{8}$/.test(code) || !/^\d+$/.test(fileId)) {
    context.textContent = 'Link de evidência inválido.';
    return;
  }
  context.textContent = 'Carregando arquivo…';
  try {
    const response = await fetch(`${api}/evidence-files/${code}/${fileId}`, { headers: { authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error();
    const name = response.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] || `evidencia-${fileId}`;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await response.blob());
    link.download = name;
    context.textContent = '';
    link.textContent = 'Baixar arquivo';
    context.append(link);
    link.click();
    window.addEventListener('pagehide', () => URL.revokeObjectURL(link.href), { once: true });
  } catch {
    context.textContent = 'Arquivo indisponível para esta sessão. Entre novamente ou confira sua permissão.';
  }
}
