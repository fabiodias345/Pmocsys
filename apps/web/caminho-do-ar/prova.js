const journey = document.querySelector('.journey');
const stage = document.querySelector('.stage');
const video = document.querySelector('#fancoil');
const filterCard = document.querySelector('#filtros');
const scrollHint = document.querySelector('.intro-hint');
const fallbackCopy = document.querySelector('.fallback-copy');
const sceneKicker = document.querySelector('#scene-kicker');
const sceneTitle = document.querySelector('#scene-title');
const sceneCaption = document.querySelector('.scene-caption');
const recordTitle = document.querySelector('#record-title');
const recordDetail = document.querySelector('#record-detail');
const embedded = document.documentElement.classList.contains('login-embed');
const progressFill = document.querySelector('#progress-fill');
const chapters = [...document.querySelectorAll('.chapters a')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

const scenes = [
  { start: 0, kicker: 'CENTRAL', title: 'Unidade de tratamento de ar', caption: 'A jornada começa na central que prepara o ar para os ambientes do hospital.', record: 'Equipamento identificado', detail: 'Plano, histórico e serviços em um só lugar.' },
  { start: 4.5, kicker: 'FILTRAGEM', title: 'Filtros', caption: 'Os filtros retêm partículas. A inspeção e a troca precisam ficar registradas.', record: 'Limpeza ou substituição', detail: 'Serviço, data e evidências anexadas.' },
  { start: 13.5, kicker: 'INSPEÇÃO', title: 'Por dentro dos dutos', caption: 'Um robô percorre o interior do duto para apoiar a inspeção e a limpeza.', record: 'Inspeção de dutos', detail: 'Relatório e imagens vinculados ao equipamento.' },
  { start: 20, kicker: 'DISTRIBUIÇÃO', title: 'Ventilador e rede de dutos', caption: 'O ar segue pelo ventilador, pela condensadora e avança pela rede até os ambientes.', record: 'Componentes em operação', detail: 'Acompanhamento e histórico da manutenção.' },
  { start: 32.5, kicker: 'DESTINO', title: 'Sala cirúrgica', caption: 'O percurso termina em um ambiente crítico, onde o tratamento do ar e o controle precisam ser acompanhados.', record: 'Rotina documentada', detail: 'Registros ajudam a equipe a acompanhar o plano de manutenção.' }
];

const shortCaptions = [
  'A central prepara o ar para os ambientes do hospital.',
  'Os filtros retêm partículas do ar.',
  'Um robô ajuda a inspecionar e limpar os dutos.',
  'O ar segue pela rede de dutos até os ambientes.',
  'O tratamento do ar exige controle contínuo.'
];

let renderFrame = 0;
let targetTime = 0;
let activeScene = -1;
let ready = false;

function setChapter(active) {
  chapters.forEach((chapter, index) => {
    if (index === active) chapter.setAttribute('aria-current', 'location');
    else chapter.removeAttribute('aria-current');
  });
}

function setScene(index) {
  if (index === activeScene) return;
  activeScene = index;
  journey.classList.toggle('past-intro', index > 0);
  const scene = scenes[index];
  sceneKicker.innerHTML = `ETAPA ${String(index + 1).padStart(2, '0')} / 05 <span>·</span> ${scene.kicker}`;
  sceneTitle.textContent = scene.title;
  sceneCaption.textContent = embedded ? shortCaptions[index] : scene.caption;
  recordTitle.textContent = scene.record;
  recordDetail.textContent = scene.detail;
  filterCard.hidden = false;
  setChapter(index);
}

function useStaticView() {
  ready = false;
  journey.classList.remove('is-animated');
  video.hidden = true;
  filterCard.hidden = false;
  scrollHint.hidden = true;
  fallbackCopy.hidden = false;
  setChapter(0);
}

function seekVideo() {
  if (video.hidden || video.seeking || !Number.isFinite(video.duration)) return;
  if (Math.abs(video.currentTime - targetTime) >= 0.04) {
    video.currentTime = targetTime;
  }
}

function render() {
  renderFrame = 0;
  if (!ready || video.hidden || !Number.isFinite(video.duration)) return;

  const distance = Math.max(1, journey.offsetHeight - stage.offsetHeight);
  const progress = Math.max(0, Math.min(0.999999, -journey.getBoundingClientRect().top / distance));
  progressFill.style.transform = `scaleX(${progress})`;
  const scaled = progress * scenes.length;
  const sceneIndex = Math.min(scenes.length - 1, Math.floor(scaled));
  setScene(sceneIndex);

  const localProgress = scaled - sceneIndex;
  const lastFrame = Math.max(0, video.duration - 1 / 24);
  const startTime = Math.min(scenes[sceneIndex].start, lastFrame);
  const endTime = Math.min(scenes[sceneIndex + 1]?.start ?? lastFrame, lastFrame);
  targetTime = startTime + localProgress * (endTime - startTime);
  seekVideo();
}

function scheduleRender() {
  if (!renderFrame) renderFrame = requestAnimationFrame(render);
}

function activate() {
  if (reducedMotion.matches) return useStaticView();
  ready = true;
  journey.classList.add('is-animated');
  video.hidden = false;
  filterCard.hidden = false;
  scrollHint.hidden = false;
  fallbackCopy.hidden = true;
  scheduleRender();
}

function goToChapter(index) {
  const distance = Math.max(1, journey.offsetHeight - stage.offsetHeight);
  window.scrollTo({ top: distance * (index / scenes.length), behavior: 'smooth' });
}

function startPlayback() {
  video.hidden = false;
  video.removeAttribute('aria-hidden');
  video.setAttribute('aria-label', 'Vídeo Caminho do Ar');
  video.poster = './01-fancoil-fechado.png';
  video.controls = true;
  video.preload = 'metadata';
  video.autoplay = !reducedMotion.matches;
  setScene(0);

  const syncPlayback = () => {
    const index = scenes.findLastIndex((scene) => scene.start <= video.currentTime);
    setScene(Math.max(0, index));
    if (Number.isFinite(video.duration) && video.duration > 0) {
      progressFill.style.transform = `scaleX(${video.currentTime / video.duration})`;
    }
  };

  video.addEventListener('timeupdate', syncPlayback);
  video.addEventListener('loadedmetadata', syncPlayback);
  chapters.forEach((chapter, index) => {
    chapter.addEventListener('click', (event) => {
      event.preventDefault();
      if (Number.isFinite(video.duration)) video.currentTime = scenes[index].start;
    });
  });
  video.load();
}

function startScrollJourney() {
  chapters.forEach((chapter, index) => {
    chapter.addEventListener('click', (event) => {
      if (!ready) { setChapter(index); return; }
      event.preventDefault();
      goToChapter(index);
    });
  });

  window.addEventListener('scroll', scheduleRender, { passive: true });
  window.addEventListener('resize', scheduleRender);
  video.addEventListener('loadedmetadata', () => { if (ready) scheduleRender(); });
  video.addEventListener('loadeddata', activate, { once: true });
  video.addEventListener('seeked', scheduleRender);
  video.addEventListener('error', useStaticView);
  reducedMotion.addEventListener('change', () => reducedMotion.matches ? useStaticView() : activate());

  video.preload = 'auto';
  video.load();
}

video.muted = true;
if (embedded) startPlayback();
else startScrollJourney();
