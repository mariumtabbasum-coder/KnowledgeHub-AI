(function () {
  let scope = 'all';
  const input = document.getElementById('smartSearchInput'), clearBtn = document.getElementById('clearSearchBtn'), resultsArea = document.getElementById('searchResultsArea'), colSelect = document.getElementById('searchColSelect');
  const STOP_WORDS = new Set('a an and are as at be by for from has have how i in is it of on or that the this to was what when where which who why with your my did about into across'.split(' '));
  function initCollections() { colSelect.innerHTML = `<option value="all">All Collections</option>` + KHStore.load().collections.map(collection => `<option value="${escapeHtml(collection)}">${escapeHtml(collection)}</option>`).join(''); }
  function renderRecent() { const list = KHStore.load().searchHistory; document.getElementById('recentSearchesList').innerHTML = list.length ? list.slice(0, 6).map(query => `<button type="button" class="suggest-chip" data-suggest="${escapeHtml(query)}">${escapeHtml(query)}</button>`).join('') : `<small class="text-muted">No recent searches yet.</small>`; }
  function tokenize(text) { return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).filter(term => term.length > 1 && !STOP_WORDS.has(term)); }
  function highlight(text, terms) {
    const safe = escapeHtml(text);
    if (!terms.length) return safe;
    const expression = terms.map(term => term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    return safe.replace(new RegExp(`(${expression})`, 'gi'), '<mark>$1</mark>');
  }
  async function runSearch(raw) {
    const query = raw.trim(); clearBtn.classList.toggle('d-none', !query);
    if (!query) { resultsArea.innerHTML = ''; return; }
    const state = KHStore.load(), terms = [...new Set(tokenize(query))];
    if (!state.searchHistory.includes(query)) { state.searchHistory.unshift(query); KHStore.save(state); renderRecent(); }
    KHStore.logActivity('search', `Searched: "${query}"`, scope, '/search');
    resultsArea.innerHTML = '<div class="small text-muted py-3">Searching documents and notes…</div>';
    try {
      const searchDocuments = state.documents
        .filter(doc => !/^Extracted text from .+ ready for Knowledge Chat and Smart Search\.$/i.test(doc.extractedText || doc.content || ''))
        .map(doc => ({ id: doc.id, name: doc.name, type: doc.type, collection: doc.collection, extractedText: doc.extractedText || doc.content || '' }));
      const response = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, scope, collection: colSelect.value, doc_type: document.getElementById('searchDocTypeSelect').value, documents: searchDocuments, notes: state.notes, collections: state.collections }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Search request failed.');
      if (data.ignored_common_words) {
        resultsArea.innerHTML = `<div class="panel p-4"><div class="empty-state"><i class="bi bi-search"></i><h3>Use more specific words</h3><p>Common words like “and” or “the” are ignored. Add a topic or keyword to search your documents and notes.</p></div></div>`;
        return;
      }
      const matches = data.results || [];
      resultsArea.innerHTML = matches.length ? matches.map(result => `<article class="result-card"><div><h3 class="h6 fw-bold mb-1">${highlight(result.title, terms)}</h3><p class="small text-muted mb-1">${highlight(result.snippet, terms)}</p><small class="text-muted">${escapeHtml(result.type)} · ${escapeHtml(result.collection)}</small></div><a href="${result.href}" class="btn btn-ghost btn-sm">Open / View</a></article>`).join('') : `<div class="panel p-4"><div class="empty-state"><i class="bi bi-search"></i><h3>No results found</h3><p>No matching keywords found for “${escapeHtml(query)}”.</p></div></div>`;
    } catch (error) { resultsArea.innerHTML = `<div class="panel p-3 text-danger">${escapeHtml(error.message)}</div>`; }
  }
  document.getElementById('smartSearchForm').addEventListener('submit', event => { event.preventDefault(); runSearch(input.value); });
  clearBtn.addEventListener('click', () => { input.value = ''; clearBtn.classList.add('d-none'); resultsArea.innerHTML = ''; });
  document.querySelectorAll('#searchScopePills .filter-pill').forEach(button => button.addEventListener('click', () => { document.querySelectorAll('#searchScopePills .filter-pill').forEach(item => item.classList.remove('active')); button.classList.add('active'); scope = button.dataset.scope; if (input.value.trim()) runSearch(input.value); }));
  document.addEventListener('click', event => { const suggested = event.target.closest('[data-suggest]'); if (suggested) { input.value = suggested.dataset.suggest; runSearch(input.value); } });
  document.getElementById('clearRecentSearchesBtn').addEventListener('click', () => { const state = KHStore.load(); state.searchHistory = []; KHStore.save(state); renderRecent(); });
  initCollections(); renderRecent();
  const query = new URLSearchParams(location.search).get('q'); if (query) { input.value = query; runSearch(query); }
})();
