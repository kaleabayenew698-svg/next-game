// Clean lightweight app used while fixing original app.js
(function(){
  console.log('app.clean.js loaded');
  // Minimal UI wiring to allow confirm button to work
  const infoEl = document.getElementById('info');
  const resultEl = document.getElementById('result');
  const confirmBtn = document.getElementById('confirm');
  if (infoEl) infoEl.innerText = 'Clean app loaded — waiting for full app.';
  if (confirmBtn) confirmBtn.addEventListener('click', async () => {
    resultEl.textContent = 'Processing (clean stub)...';
    try {
      const res = await fetch('/confirm', { method: 'POST', headers: {'Content-Type':'application/json'}, body: JSON.stringify({ chatId: 'stub', stake: 1, externalId: `clean-${Date.now()}` }) });
      const json = await res.json();
      resultEl.textContent = JSON.stringify(json, null, 2);
    } catch (err) {
      resultEl.textContent = 'Error: ' + (err.message || err);
    }
  });
})();
