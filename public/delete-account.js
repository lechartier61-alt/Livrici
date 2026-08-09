(() => {
  const form = document.getElementById('deletion-form');
  const notice = document.getElementById('form-notice');
  const button = document.getElementById('submit-button');
  if (!form || !notice || !button) return;
  const show = (message, type) => { notice.textContent = message; notice.className = `notice is-visible is-${type}`; };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim();
    if (!email || !document.getElementById('confirm')?.checked) return show('Renseignez l’e-mail du compte et confirmez la demande.', 'error');
    button.disabled = true; button.textContent = 'Envoi…'; notice.className = 'notice';
    try {
      const response = await fetch('/api/auth/account-deletion-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: data.get('name'), email, role: data.get('role'), details: data.get('details'), website: data.get('website') }) });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Demande impossible.');
      form.reset(); show('Votre demande a été enregistrée. Livrici vous contactera si une vérification est nécessaire.', 'success');
    } catch (error) { show(error.message || 'Service momentanément indisponible.', 'error'); }
    finally { button.disabled = false; button.textContent = 'Envoyer ma demande'; }
  });
})();
