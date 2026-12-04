function emptyState(icon, title, text, ctaLabel = '', ctaHref = '') {
  const btn = ctaLabel ? `<a href="${ctaHref}" class="btn btn-ghost btn-sm">${escapeHtml(ctaLabel)}</a>` : '';
  return `<div class="empty-state"><i class="bi ${icon}"></i><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>${btn}</div>`;
}
function skeletonRows() { return '<div class="skeleton sk-row"></div>'.repeat(3); }
function renderRows(items) {
  return items.map(item => `
    <a href="${escapeHtml(item.href)}" class="list-row">
      <div class="list-row-left"><i class="bi ${item.icon}"></i><span>${escapeHtml(item.title)}</span></div>
      <small>${escapeHtml(item.meta)}</small>
    </a>
  `).join('');
}
function initDashboard() {
  const docsEl = document.getElementById('recentDocs');
  const notesEl = document.getElementById('recentNotes');
  const chatsEl = document.getElementById('recentChats');
  const actEl = document.getElementById('recentActivity');
  [docsEl, notesEl, chatsEl, actEl].forEach(el => el.innerHTML = skeletonRows());
  setTimeout(() => {
    const state = KHStore.load();
    const customCollections = state.collections.filter(name => name !== 'General').length;
    const generalInUse = state.documents.some(doc => doc.collection === 'General') || state.notes.some(note => note.collection === 'General');
    [['statDocs', state.documents.length], ['statNotes', state.notes.length], ['statCols', customCollections + (generalInUse ? 1 : 0)], ['statChats', state.conversations.length]].forEach(([id, val]) => {
      const el = document.getElementById(id);
      el.classList.remove('skeleton');
      el.textContent = val;
    });
    docsEl.innerHTML = state.documents.length
      ? renderRows(state.documents.slice(0, 4).map(d => ({ title: d.name, meta: d.status + ' · ' + KHStore.formatDate(d.uploadedAt), icon: 'bi-file-earmark-text', href: '/library' })))
      : emptyState('bi-cloud-arrow-up', 'No documents yet', 'Upload PDF, DOCX, or TXT files to build your library.', 'Upload Document', '/library?action=upload');
    notesEl.innerHTML = state.notes.length
      ? renderRows(state.notes.slice(0, 4).map(n => ({ title: n.title || 'Untitled Note', meta: KHStore.formatDate(n.updatedAt), icon: n.pinned ? 'bi-pin-angle-fill' : 'bi-journal-text', href: '/notes' })))
      : emptyState('bi-journal-plus', 'No notes yet', 'Capture ideas or save AI responses as personal notes.', 'Create Note', '/notes?action=new');
    chatsEl.innerHTML = state.conversations.length
      ? renderRows(state.conversations.slice(0, 4).map(c => ({ title: c.title || 'New Conversation', meta: KHStore.formatDate(c.updatedAt), icon: 'bi-chat-dots', href: '/chat' })))
      : emptyState('bi-chat-dots', 'No conversations yet', 'Start asking questions grounded in your personal knowledge.', 'Ask Knowledge AI', '/chat');
    actEl.innerHTML = state.history.length
      ? renderRows(state.history.slice(0, 4).map(a => ({ title: a.title, meta: KHStore.formatDateTime(a.createdAt), icon: 'bi-activity', href: a.targetUrl || '/history' })))
      : emptyState('bi-activity', 'No recent activity', 'Your uploads, notes, searches, and study sessions will appear here.');
  }, 150);
}
initDashboard();
