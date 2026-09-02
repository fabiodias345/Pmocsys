const token = localStorage.getItem('pmocsys_token');
const user = JSON.parse(localStorage.getItem('pmocsys_user') || 'null');

if (!token || !user) window.location.replace('./');
else document.querySelector('#user-name').textContent = user.full_name || 'usuário';

document.querySelector('#logout').addEventListener('click', () => {
  localStorage.removeItem('pmocsys_token');
  localStorage.removeItem('pmocsys_user');
  window.location.replace('./');
});
