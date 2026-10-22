const teamHeaderActions = document.querySelector('.head-actions');
if (teamHeaderActions && typeof request === 'function') {
  const demoButton = document.createElement('button'); demoButton.className = 'secondary'; demoButton.type = 'button'; demoButton.textContent = 'Preencher equipes vazias'; teamHeaderActions.prepend(demoButton);
  demoButton.onclick = async () => { if (!confirm('Criar técnicos e auxiliares fictícios apenas nas equipes sem integrantes? As NRs serão marcadas como DEMO.')) return; try { const result = await request('/team-rotation/seed-demo', { method: 'POST', body: '{}' }); alert(`${result.created.technicians.length} técnico(s) e ${result.created.assistants.length} auxiliar(es) DEMO criados.`); await load(); } catch (error) { alert(error.message); } };
}
