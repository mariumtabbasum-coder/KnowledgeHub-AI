(function () {
  let typeFilter = 'all', searchQ = '', dateFilter = '';
  const panel = document.getElementById('historyListPanel');
  const ICONS = { chat: 'bi-chat-dots', ai_action: 'bi-lightning-charge', search: 'bi-search', study: 'bi-mortarboard', library: 'bi-folder2-open', note: 'bi-journal-text' };
  function render() {
    let items = [...KHStore.load().history];
    if (typeFilter !== 'all') items = items.filter(i => i.type === typeFilter);
    if (searchQ.trim()) { const q = searchQ.toLowerCase(); items = items.filter(i => (i.title || '').toLowerCase().includes(q) || (i.description || '').toLowerCase().includes(q)); }
    if (dateFilter) items = items.filter(i => (i.createdAt || '').startsWith(dateFilter));
    panel.innerHTML = items.length ? items.map(item => `<div class="hist-row"><div class="d-flex align-items-center gap-3 min-w-0 hist-info"><div class="hist-icon"><i class="bi ${ICONS[item.type] || 'bi-activity'}"></i></div><div class="min-w-0"><strong class="d-block">${escapeHtml(item.title)}</strong><small class="text-muted">${escapeHtml(item.description || '')} · ${KHStore.formatDateTime(item.createdAt)}</small></div></div><div class="hist-actions"><a href="${escapeHtml(item.targetUrl || '/dashboard')}" class="btn btn-ghost btn-sm">Open / View</a><button type="button" class="btn btn-ghost btn-sm text-danger" data-delete-history="${escapeHtml(item.id)}" aria-label="Delete activity: ${escapeHtml(item.title)}" title="Delete this activity"><i class="bi bi-trash"></i><span class="d-md-none ms-1">Delete</span></button></div></div>`).join('') : `<div class="empty-state"><i class="bi bi-clock-history"></i><h3>No activity yet</h3><p>Your real workspace actions will be logged here.</p></div>`;
  }
  document.querySelectorAll('#histTabs .filter-pill').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('#histTabs .filter-pill').forEach(x => x.classList.remove('active')); b.classList.add('active'); typeFilter = b.dataset.type; render(); }));
  document.getElementById('histSearch').addEventListener('input', e => { searchQ = e.target.value; render(); });
  document.getElementById('histDate').addEventListener('change', e => { dateFilter = e.target.value; render(); });
  document.getElementById('clearHistoryBtn').addEventListener('click', () => { if (!confirm('Clear history?')) return; const st = KHStore.load(); st.history = []; KHStore.save(st); render(); showToast('History cleared.', 'info'); });
  panel.addEventListener('click', e => {
    const button = e.target.closest('[data-delete-history]');
    if (!button) return;
    const item = KHStore.load().history.find(entry => entry.id === button.dataset.deleteHistory);
    if (!item || !confirm(`Delete this history item?\n\n${item.title}`)) return;
    const st = KHStore.load();
    st.history = st.history.filter(entry => entry.id !== button.dataset.deleteHistory);
    KHStore.save(st);
    render();
    showToast('History item deleted.', 'success');
  });
  render();
})();
