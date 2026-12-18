(function () {
  const sidebar = document.getElementById('sidebar');
  const overlay = document.getElementById('overlay');
  const menuBtn = document.getElementById('menuBtn');

  function setDrawer(open) {
    if (!sidebar) return;
    sidebar.classList.toggle('open', open);
    if (overlay) overlay.classList.toggle('show', open);
    if (menuBtn) menuBtn.setAttribute('aria-expanded', String(open));
    document.body.style.overflow = open ? 'hidden' : '';
  }
  if (menuBtn) menuBtn.addEventListener('click', () => setDrawer(!sidebar.classList.contains('open')));
  if (overlay) overlay.addEventListener('click', () => setDrawer(false));
  document.addEventListener('keydown', e => { if (e.key === 'Escape') setDrawer(false); });
  window.addEventListener('resize', () => { if (window.innerWidth >= 992) setDrawer(false); });
  document.querySelectorAll('.nav-link-item').forEach(a => a.addEventListener('click', () => setDrawer(false)));
})();

function showToast(message, type = 'info') {
  const wrap = document.getElementById('toastWrap');
  if (!wrap) return;
  const el = document.createElement('div');
  el.className = 'toast-item ' + type;
  el.textContent = message;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3200);
}
window.showToast = showToast;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
window.escapeHtml = escapeHtml;

const KHStore = (function () {
  const KEY = 'knowledgehub_workspace_v1';
  const defaultState = {
    documents: [],
    collections: ['General'],
    notes: [],
    conversations: [],
    flashcardSets: [],
    quizzes: [],
    studySessions: [],
    studyResources: [],
    history: [],
    searchHistory: [],
    settings: {
      name: '',
      email: '',
      defaultChatMode: 'knowledge',
      responseStyle: 'balanced',
      defaultSummaryFormat: 'medium',
      defaultCollection: 'General'
    }
  };

  function load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return JSON.parse(JSON.stringify(defaultState));
      const parsed = JSON.parse(raw);
      return {
        ...JSON.parse(JSON.stringify(defaultState)),
        ...parsed,
        settings: { ...defaultState.settings, ...(parsed.settings || {}) }
      };
    } catch {
      return JSON.parse(JSON.stringify(defaultState));
    }
  }

  function save(state) {
    localStorage.setItem(KEY, JSON.stringify(state));
  }

  function uid(prefix = 'id') {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function nowISO() {
    return new Date().toISOString();
  }

  function formatDate(iso) {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
  }

  function formatDateTime(iso) {
    if (!iso) return 'Just now';
    const d = new Date(iso);
    return isNaN(d.getTime()) ? iso : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  function logActivity(type, title, description, targetUrl = '/dashboard', related = '') {
    const state = load();
    state.history.unshift({
      id: uid('act'),
      type,
      title,
      description,
      related,
      targetUrl,
      createdAt: nowISO()
    });
    if (state.history.length > 200) state.history.length = 200;
    save(state);
  }

  function getReadyDocuments() {
    return load().documents.filter(d => d.status === 'Ready' && !/^Extracted text from .+ ready for Knowledge Chat and Smart Search\.$/i.test(d.extractedText || d.content || ''));
  }

  function clearAll() {
    localStorage.removeItem(KEY);
  }

  document.addEventListener('DOMContentLoaded', () => {
    const s = load().settings;
    const av = document.getElementById('topbarAvatar');
    if (av && s.name && s.name.trim()) {
      const parts = s.name.trim().split(/\s+/);
      av.textContent = (parts[0][0] + (parts[1]?.[0] || '')).toUpperCase();
    }
  });

  return { load, save, uid, nowISO, formatDate, formatDateTime, logActivity, getReadyDocuments, clearAll };
})();
window.KHStore = KHStore;

(function initNotifications() {
  const button = document.getElementById('notificationsBtn');
  const panel = document.getElementById('notificationsPanel');
  const list = document.getElementById('notificationList');
  if (!button || !panel || !list) return;
  const recent = KHStore.load().history.slice(0, 5);
  list.innerHTML = recent.length ? recent.map(item => `<a class="notification-item" href="${escapeHtml(item.targetUrl || '/history')}"><strong>${escapeHtml(item.title || 'Activity')}</strong><span>${escapeHtml(item.description || '')}</span><small>${escapeHtml(KHStore.formatDateTime(item.createdAt))}</small></a>`).join('') : '<p class="notification-empty">No recent activity yet.</p>';
  function close() { panel.hidden = true; button.setAttribute('aria-expanded', 'false'); }
  button.addEventListener('click', () => {
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('click', event => { if (!panel.contains(event.target) && !button.contains(event.target)) close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') close(); });
})();
