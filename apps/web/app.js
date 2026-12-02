const form = document.querySelector('#login-form');
const message = document.querySelector('#form-message');
const panel = document.querySelector('.login-panel');
const apiUrl = window.PMOC_API_BASE_URL || 'http://localhost:3003';
const forgotLink = document.querySelector('.forgot-link');

forgotLink.addEventListener('click', (event) => {
  event.preventDefault();
  message.className = 'form-message success';
  message.textContent = 'Para recuperar o acesso, solicite a redefinição à supervisão técnica.';
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  message.className = 'form-message';
  message.textContent = '';
  panel.classList.remove('shake');
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  const password = String(data.get('password') || '');

  if (!email || !email.includes('@') || password.length < 8) {
    showError('Informe um usuário válido e uma senha com 8 caracteres.');
    return;
  }

  const button = form.querySelector('button');
  button.disabled = true;
  button.textContent = 'Entrando...';
  try {
    const response = await fetch(`${apiUrl}/auth/web-login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const result = await response.json();
    if (!response.ok) {
      showError(response.status === 401 ? 'Usuário ou senha incorretos.' : 'Não foi possível acessar agora.');
      return;
    }
    localStorage.setItem('pmocsys_token', result.token);
    localStorage.setItem('pmocsys_user', JSON.stringify(result.user));
    localStorage.setItem('pmocsys_last_activity', String(Date.now()));
    window.location.href = './dashboard.html';
  } catch {
    showError('API indisponível. Inicie o backend e tente novamente.');
  } finally {
    button.disabled = false;
    button.innerHTML = 'Entrar <span aria-hidden="true">→</span>';
  }
});

function showError(text) {
  message.textContent = text;
  void panel.offsetWidth;
  panel.classList.add('shake');
}

const loginVideo = document.querySelector('#login-background-video');
const skipLoginVideo = document.querySelector('#skip-login-video');
const allowLoginMotion = window.matchMedia('(width > 700px) and (prefers-reduced-motion: no-preference)');
if (loginVideo && skipLoginVideo && allowLoginMotion.matches) {
  const showLoginPoster = () => {
    if (document.activeElement === skipLoginVideo) form.elements.email.focus();
    loginVideo.pause();
    loginVideo.hidden = true;
    skipLoginVideo.hidden = true;
  };
  allowLoginMotion.addEventListener('change', showLoginPoster, { once: true });
  skipLoginVideo.addEventListener('click', showLoginPoster);
  loginVideo.addEventListener('playing', () => {
    loginVideo.hidden = false;
    skipLoginVideo.hidden = false;
  }, { once: true });
  loginVideo.addEventListener('ended', showLoginPoster, { once: true });
  loginVideo.addEventListener('error', showLoginPoster, { once: true });
  loginVideo.src = loginVideo.dataset.src;
  loginVideo.play().catch(showLoginPoster);
}

const snowCanvas = document.querySelector('#login-snow');
if (snowCanvas) {
  const canvasContext = snowCanvas.getContext('2d');
  let canvasWidth = 0;
  let canvasHeight = 0;
  let canvasTime = 0;

  function resizeCanvas() {
    canvasWidth = snowCanvas.width = window.innerWidth * devicePixelRatio;
    canvasHeight = snowCanvas.height = window.innerHeight * devicePixelRatio;
    snowCanvas.style.width = `${window.innerWidth}px`;
    snowCanvas.style.height = `${window.innerHeight}px`;
    canvasContext.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    canvasWidth = window.innerWidth;
    canvasHeight = window.innerHeight;
  }

  function animateCanvas() {
    canvasTime += .004;
    canvasContext.clearRect(0, 0, canvasWidth, canvasHeight);
    canvasContext.strokeStyle = 'rgba(117, 224, 218, .20)';
    canvasContext.lineWidth = 1;
    for (let index = 0; index < 4; index += 1) {
      const radius = Math.min(canvasWidth, canvasHeight) * (.48 + index * .075);
      const drift = Math.sin(canvasTime + index) * 18;
      canvasContext.beginPath();
      canvasContext.arc(canvasWidth * .08 + drift, canvasHeight * 1.04, radius, Math.PI * 1.1, Math.PI * 1.68);
      canvasContext.stroke();
    }
    requestAnimationFrame(animateCanvas);
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();
  animateCanvas();
}
