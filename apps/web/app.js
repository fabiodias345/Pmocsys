const form = document.querySelector('#login-form');
const message = document.querySelector('#form-message');
const panel = document.querySelector('.login-panel');
const apiUrl = 'http://localhost:3003';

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
  button.textContent = 'ENTRANDO...';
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
    window.location.href = './dashboard.html';
  } catch {
    showError('API indisponível. Inicie o backend e tente novamente.');
  } finally {
    button.disabled = false;
    button.textContent = 'ACESSAR';
  }
});

function showError(text) {
  message.textContent = text;
  void panel.offsetWidth;
  panel.classList.add('shake');
}
