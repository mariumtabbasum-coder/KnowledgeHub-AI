(function () {
  let activeNoteId = null, searchQuery = '', colFilter = 'all', tagFilter = 'all', sortBy = 'updated', viewMode = 'grid', autoSaveTimer = null;
  const workspace = document.querySelector('.notes-workspace'), grid = document.getElementById('notesGrid'), editorPanel = document.getElementById('noteEditorPanel');
  const titleInput = document.getElementById('noteTitleInput'), bodyInput = document.getElementById('noteBodyInput'), tagsInput = document.getElementById('noteTagsInput'), colSelect = document.getElementById('noteColSelect'), saveStatus = document.getElementById('editorSaveStatus');

  function populateSelects() {
    const st = KHStore.load();
    document.getElementById('noteColFilter').innerHTML = `<option value="all">All Collections</option>` + st.collections.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    colSelect.innerHTML = st.collections.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    const tags = new Set(); st.notes.forEach(n => (n.tags || []).forEach(t => tags.add(t)));
    document.getElementById('noteTagFilter').innerHTML = `<option value="all">All Tags</option>` + [...tags].map(t => `<option value="${escapeHtml(t)}">#${escapeHtml(t)}</option>`).join('');
  }
  function renderNotes() {
    const st = KHStore.load(); let list = [...st.notes];
    if (colFilter !== 'all') list = list.filter(n => n.collection === colFilter);
    if (tagFilter !== 'all') list = list.filter(n => (n.tags || []).includes(tagFilter));
    if (searchQuery.trim()) { const q = searchQuery.toLowerCase(); list = list.filter(n => (n.title || '').toLowerCase().includes(q) || (n.body || '').toLowerCase().includes(q)); }
    list.sort((a, b) => a.pinned !== b.pinned ? (a.pinned ? -1 : 1) : (sortBy === 'created' ? new Date(b.createdAt) - new Date(a.createdAt) : new Date(b.updatedAt) - new Date(a.updatedAt)));
    grid.className = viewMode === 'list' ? 'notes-grid list-mode' : 'notes-grid';
    if (!list.length) {
      grid.innerHTML = `<div class="panel p-4 text-center" style="grid-column:1/-1"><div class="empty-state"><i class="bi bi-journal-text"></i><h3>No notes yet</h3><p>Create your first note or save helpful AI responses from Knowledge Chat.</p><button class="btn btn-brand btn-sm" id="emptyCreateNote"><i class="bi bi-plus-lg me-1"></i>Create Note</button></div></div>`;
      const b = document.getElementById('emptyCreateNote'); if (b) b.addEventListener('click', createNewNote);
      return;
    }
    grid.innerHTML = list.map(n => `<article class="note-card ${n.id === activeNoteId ? 'active' : ''}" data-note-id="${n.id}"><div class="note-card-head"><h3>${escapeHtml(n.title || 'Untitled Note')}</h3>${n.pinned ? '<i class="bi bi-pin-angle-fill pin-badge"></i>' : ''}</div><p class="note-preview">${escapeHtml(n.body || 'Empty note…')}</p>${(n.tags && n.tags.length) ? `<div class="note-tags">${n.tags.map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>` : ''}<div class="note-card-foot"><span>${escapeHtml(n.collection || 'General')}</span><span>Edited ${KHStore.formatDate(n.updatedAt)}</span></div></article>`).join('');
  }
  function openEditor(id) {
    const st = KHStore.load(); const note = st.notes.find(n => n.id === id); if (!note) return;
    activeNoteId = id; workspace.classList.add('editing'); editorPanel.classList.remove('d-none');
    titleInput.value = note.title || ''; bodyInput.value = note.body || ''; tagsInput.value = (note.tags || []).join(', '); colSelect.value = note.collection || 'General';
    updateWordCount(); saveStatus.textContent = 'Saved'; renderNotes();
  }
  function closeEditor() { activeNoteId = null; workspace.classList.remove('editing'); editorPanel.classList.add('d-none'); renderNotes(); }
  function createNewNote() {
    const st = KHStore.load();
    const note = { id: KHStore.uid('note'), title: '', body: '', tags: [], collection: st.settings.defaultCollection || 'General', pinned: false, createdAt: KHStore.nowISO(), updatedAt: KHStore.nowISO() };
    st.notes.unshift(note); KHStore.save(st); KHStore.logActivity('note', 'Created a new note', 'Personal note', '/notes');
    populateSelects(); openEditor(note.id); titleInput.focus();
  }
  function saveCurrentNote(silent = false) {
    if (!activeNoteId) return;
    const st = KHStore.load(); const note = st.notes.find(n => n.id === activeNoteId); if (!note) return;
    note.title = titleInput.value.trim() || 'Untitled Note'; note.body = bodyInput.value; note.collection = colSelect.value || 'General';
    note.tags = tagsInput.value.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean); note.updatedAt = KHStore.nowISO();
    KHStore.save(st); populateSelects(); renderNotes(); saveStatus.textContent = 'Saved';
    if (!silent) showToast('Note saved.', 'success');
  }
  function updateWordCount() { const w = bodyInput.value.trim().split(/\s+/).filter(Boolean).length; document.getElementById('noteWordCount').textContent = `${w} word${w === 1 ? '' : 's'}`; }
  document.querySelectorAll('[data-ai-note]').forEach(btn => btn.addEventListener('click', () => {
    const text = bodyInput.value.trim(); if (!text) return showToast('Write note content first.', 'error');
    const lines = text.split(/\n+/).filter(Boolean);
    if (btn.dataset.aiNote === 'improve') bodyInput.value = `### Refined Note\n\n${lines.join('\n\n')}`;
    else if (btn.dataset.aiNote === 'summarize') bodyInput.value += `\n\n### Summary\n${lines.slice(0, 2).join(' ')}`;
    else if (btn.dataset.aiNote === 'simplify') bodyInput.value += `\n\n### Simple Explanation\n${lines[0]}`;
    else bodyInput.value += `\n\n### Key Points\n` + lines.slice(0, 5).map(l => `- ${l}`).join('\n');
    saveCurrentNote(true); showToast('AI assist applied.', 'success');
  }));
  document.getElementById('createNoteBtn').addEventListener('click', createNewNote);
  document.getElementById('saveNoteBtn').addEventListener('click', () => saveCurrentNote(false));
  document.getElementById('closeEditorBtn').addEventListener('click', closeEditor);
  document.getElementById('pinNoteBtn').addEventListener('click', () => { const st = KHStore.load(); const n = st.notes.find(x => x.id === activeNoteId); if (!n) return; n.pinned = !n.pinned; KHStore.save(st); openEditor(n.id); });
  document.getElementById('deleteNoteBtn').addEventListener('click', () => { if (!activeNoteId || !confirm('Delete this note?')) return; const st = KHStore.load(); st.notes = st.notes.filter(x => x.id !== activeNoteId); KHStore.save(st); closeEditor(); populateSelects(); });
  [titleInput, bodyInput, tagsInput].forEach(el => el.addEventListener('input', () => { saveStatus.textContent = 'Saving…'; updateWordCount(); clearTimeout(autoSaveTimer); autoSaveTimer = setTimeout(() => saveCurrentNote(true), 450); }));
  colSelect.addEventListener('change', () => saveCurrentNote(true));
  grid.addEventListener('click', e => { const c = e.target.closest('[data-note-id]'); if (c) openEditor(c.dataset.noteId); });
  document.getElementById('notesSearch').addEventListener('input', e => { searchQuery = e.target.value; renderNotes(); });
  document.getElementById('noteColFilter').addEventListener('change', e => { colFilter = e.target.value; renderNotes(); });
  document.getElementById('noteTagFilter').addEventListener('change', e => { tagFilter = e.target.value; renderNotes(); });
  document.getElementById('noteSortSelect').addEventListener('change', e => { sortBy = e.target.value; renderNotes(); });
  document.getElementById('notesGridBtn').addEventListener('click', () => { viewMode = 'grid'; renderNotes(); });
  document.getElementById('notesListBtn').addEventListener('click', () => { viewMode = 'list'; renderNotes(); });
  populateSelects(); renderNotes();
  if (new URLSearchParams(location.search).get('action') === 'new') createNewNote();
})();
