const form = document.querySelector('#login-form');
const message = document.querySelector('#form-message');
const panel = document.querySelector('.login-panel');

form.addEventListener('submit', (event) => {
  event.preventDefault();
  message.className = 'form-message';
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  const password = String(data.get('password') || '');

  if (!email || !email.includes('@') || password.length < 8) {
    message.textContent = 'Informe um usuário válido e uma senha com 8 caracteres.';
    return;
  }

  message.className = 'form-message success';
  message.textContent = 'Dados preenchidos. A conexão com a API será ativada na próxima etapa.';
});
