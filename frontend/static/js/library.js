(function () {
  let activeFilter = 'all', activeCollection = 'all', sortBy = 'newest', searchQuery = '', viewMode = 'grid';
  const docContainer = document.getElementById('docContainer');
  const fileInput = document.getElementById('fileInput');
  const dropzone = document.getElementById('dropzone');
  const colFilter = document.getElementById('collectionFilter');

  function formatBytes(bytes) {
    if (!bytes) return '12 KB';
    const k = 1024, sizes = ['B', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }
  function detectType(name) {
    const ext = (name.split('.').pop() || '').toLowerCase();
    if (ext === 'pdf') return 'PDF';
    if (ext === 'docx' || ext === 'doc') return 'DOCX';
    if (ext === 'txt' || ext === 'md') return 'TXT';
    return null;
  }
  function renderCollections() {
    const state = KHStore.load();
    colFilter.innerHTML = `<option value="all">All Collections</option>` + state.collections.map(c => `<option value="${escapeHtml(c)}" ${activeCollection === c ? 'selected' : ''}>${escapeHtml(c)}</option>`).join('');
  }
  function renderDocs() {
    const state = KHStore.load();
    let list = [...state.documents];
    if (activeFilter !== 'all') {
      if (['PDF', 'DOCX', 'TXT'].includes(activeFilter)) list = list.filter(d => d.type === activeFilter);
      else list = list.filter(d => d.status === activeFilter);
    }
    if (activeCollection !== 'all') list = list.filter(d => d.collection === activeCollection);
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      list = list.filter(d => d.name.toLowerCase().includes(q) || (d.content || '').toLowerCase().includes(q));
    }
    list.sort((a, b) => sortBy === 'name' ? a.name.localeCompare(b.name) : sortBy === 'size' ? (b.sizeBytes || 0) - (a.sizeBytes || 0) : sortBy === 'oldest' ? new Date(a.uploadedAt) - new Date(b.uploadedAt) : new Date(b.uploadedAt) - new Date(a.uploadedAt));
    docContainer.className = viewMode === 'list' ? 'doc-grid list-mode' : 'doc-grid';
    if (!list.length) {
      docContainer.innerHTML = `<div class="panel p-4 text-center" style="grid-column:1/-1"><div class="empty-state"><i class="bi bi-folder2-open"></i><h3>No documents found</h3><p>Upload PDF, DOCX, or TXT files to start building your indexed knowledge base.</p><button class="btn btn-brand btn-sm" onclick="document.getElementById('fileInput').click()"><i class="bi bi-cloud-arrow-up me-1"></i>Upload Document</button></div></div>`;
      return;
    }
    docContainer.innerHTML = list.map(doc => {
      const icon = doc.type === 'PDF' ? 'bi-file-earmark-pdf' : doc.type === 'DOCX' ? 'bi-file-earmark-word' : 'bi-file-earmark-text';
      return `<article class="doc-card"><div class="doc-top"><div class="d-flex align-items-center gap-3 min-w-0"><div class="doc-type-icon"><i class="bi ${icon}"></i></div><div class="min-w-0"><h3 class="doc-title">${escapeHtml(doc.name)}</h3><div class="doc-meta"><span>${escapeHtml(doc.type)}</span><span>•</span><span>${escapeHtml(doc.size)}</span><span>•</span><span>${KHStore.formatDate(doc.uploadedAt)}</span></div></div></div><div class="dropdown"><button class="icon-btn" data-bs-toggle="dropdown"><i class="bi bi-three-dots-vertical"></i></button><ul class="dropdown-menu dropdown-menu-end"><li><button class="dropdown-item" data-doc-act="preview" data-id="${doc.id}"><i class="bi bi-eye me-2"></i>Preview</button></li><li><button class="dropdown-item" data-doc-act="rename" data-id="${doc.id}"><i class="bi bi-pencil me-2"></i>Rename</button></li><li><button class="dropdown-item" data-doc-act="move" data-id="${doc.id}"><i class="bi bi-folder-symlink me-2"></i>Move to Collection</button></li><li><hr class="dropdown-divider"></li><li><button class="dropdown-item text-danger" data-doc-act="delete" data-id="${doc.id}"><i class="bi bi-trash me-2"></i>Delete</button></li></ul></div></div><div class="doc-badges"><span class="col-badge"><i class="bi bi-folder me-1"></i>${escapeHtml(doc.collection)}</span><span class="status-badge status-${escapeHtml(doc.status)}">${escapeHtml(doc.status)}</span></div></article>`;
    }).join('');
  }
  async function handleFiles(files) {
    const valid = [];
    for (const file of files) {
      const type = detectType(file.name);
      if (!type) { showToast(`Unsupported format: ${file.name}. Use PDF, DOCX, or TXT.`, 'error'); continue; }
      if (file.size > 20 * 1024 * 1024) { showToast(`${file.name} exceeds 20 MB.`, 'error'); continue; }
      valid.push({ file, type });
    }
    if (!valid.length) return;
    const wrap = document.getElementById('uploadProgressWrap'), bar = document.getElementById('uploadProgressBar'), txt = document.getElementById('uploadProgressText');
    wrap.classList.remove('d-none');
    const state = KHStore.load(), defaultCol = state.settings.defaultCollection || 'General', uploadedNames = [];
    for (let index = 0; index < valid.length; index++) {
      const { file, type } = valid[index];
      txt.textContent = `Extracting ${index + 1} of ${valid.length}: ${file.name}`;
      bar.style.width = `${Math.round((index / valid.length) * 100)}%`;
      const form = new FormData(); form.append('file', file);
      try {
        const response = await fetch('/api/documents/upload', { method: 'POST', body: form });
        const text = await response.text();
        let data = {};
        try { data = text ? JSON.parse(text) : {}; } catch (_) { /* Keep the server's plain-text error below. */ }
        if (!response.ok) throw new Error(data.error || text || 'Document extraction failed.');
        if (!data || typeof data !== 'object' || typeof data.content !== 'string') throw new Error('The server returned an invalid upload response.');
        state.documents.unshift({ id: data.id, name: data.name, type: data.type || type, size: formatBytes(file.size), sizeBytes: file.size, uploadedAt: KHStore.nowISO(), collection: defaultCol, status: 'Ready', serverStored: true, pages: type === 'PDF' ? Math.max(1, Math.ceil(file.size / 15000)) : 1, content: data.content.slice(0, 20000) });
        uploadedNames.push(data.name);
        KHStore.save(state); renderDocs();
      } catch (error) {
        showToast(`${file.name}: ${error.message}`, 'error');
      }
    }
    bar.style.width = '100%'; txt.textContent = uploadedNames.length ? 'Extraction complete!' : 'No files were processed.';
    setTimeout(() => { wrap.classList.add('d-none'); bar.style.width = '0%'; }, 1200);
    if (uploadedNames.length) {
      KHStore.logActivity('library', `Uploaded ${uploadedNames.length} document(s)`, uploadedNames.join(', '), '/library');
      showToast(`${uploadedNames.length} document(s) extracted and ready!`, 'success');
    }
  }
  document.getElementById('openUploadBtn').addEventListener('click', () => fileInput.click());
  document.getElementById('browseFilesBtn').addEventListener('click', e => { e.stopPropagation(); fileInput.click(); });
  dropzone.addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', e => { handleFiles(e.target.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.add('dragover'); }));
  ['dragleave', 'drop'].forEach(ev => dropzone.addEventListener(ev, e => { e.preventDefault(); dropzone.classList.remove('dragover'); }));
  dropzone.addEventListener('drop', e => handleFiles(e.dataTransfer.files));
  document.getElementById('libSearch').addEventListener('input', e => { searchQuery = e.target.value; renderDocs(); });
  colFilter.addEventListener('change', e => { activeCollection = e.target.value; renderDocs(); });
  document.getElementById('sortSelect').addEventListener('change', e => { sortBy = e.target.value; renderDocs(); });
  document.querySelectorAll('#typeFilters .filter-pill').forEach(btn => btn.addEventListener('click', () => { document.querySelectorAll('#typeFilters .filter-pill').forEach(b => b.classList.remove('active')); btn.classList.add('active'); activeFilter = btn.dataset.filter; renderDocs(); }));
  document.getElementById('gridViewBtn').addEventListener('click', () => { viewMode = 'grid'; document.getElementById('gridViewBtn').classList.add('active'); document.getElementById('listViewBtn').classList.remove('active'); renderDocs(); });
  document.getElementById('listViewBtn').addEventListener('click', () => { viewMode = 'list'; document.getElementById('listViewBtn').classList.add('active'); document.getElementById('gridViewBtn').classList.remove('active'); renderDocs(); });

  const actionModal = new bootstrap.Modal(document.getElementById('actionModal'));
  let modalHandler = null;
  document.getElementById('newColBtn').addEventListener('click', () => {
    document.getElementById('actionModalTitle').textContent = 'New Collection';
    document.getElementById('actionModalBody').innerHTML = `<input type="text" id="modalInput" class="form-control" placeholder="Collection name">`;
    modalHandler = () => { const v = document.getElementById('modalInput').value.trim(); if (!v) return; const st = KHStore.load(); if (!st.collections.includes(v)) st.collections.push(v); KHStore.save(st); renderCollections(); actionModal.hide(); showToast('Collection created.', 'success'); };
    actionModal.show();
  });
  document.getElementById('actionModalConfirm').addEventListener('click', () => { if (modalHandler) modalHandler(); });

  docContainer.addEventListener('click', async e => {
    const btn = e.target.closest('[data-doc-act]');
    if (!btn) return;
    const st = KHStore.load(); const doc = st.documents.find(d => d.id === btn.dataset.id); if (!doc) return;
    if (btn.dataset.docAct === 'preview') {
      document.getElementById('previewTitle').textContent = doc.name;
      document.getElementById('previewMeta').textContent = `${doc.type} · ${doc.size} · ${doc.collection} · ${doc.status}`;
      document.getElementById('previewText').textContent = 'Loading extracted text…';
      new bootstrap.Modal(document.getElementById('previewModal')).show();
      if (doc.serverStored) {
        try {
          const response = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/text`), data = await response.json();
          document.getElementById('previewText').textContent = response.ok ? data.content : (data.error || 'Could not load extracted text.');
        } catch (error) { document.getElementById('previewText').textContent = error.message; }
      } else document.getElementById('previewText').textContent = doc.content || '';
    } else if (btn.dataset.docAct === 'rename') {
      document.getElementById('actionModalTitle').textContent = 'Rename Document';
      document.getElementById('actionModalBody').innerHTML = `<input type="text" id="modalInput" class="form-control" value="${escapeHtml(doc.name)}">`;
      modalHandler = () => { const v = document.getElementById('modalInput').value.trim(); if (v) { doc.name = v; KHStore.save(st); renderDocs(); actionModal.hide(); showToast('Renamed.', 'success'); } };
      actionModal.show();
    } else if (btn.dataset.docAct === 'move') {
      document.getElementById('actionModalTitle').textContent = 'Move to Collection';
      document.getElementById('actionModalBody').innerHTML = `<select id="modalSelect" class="form-select">${st.collections.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('')}</select>`;
      modalHandler = () => { doc.collection = document.getElementById('modalSelect').value; KHStore.save(st); renderDocs(); actionModal.hide(); showToast('Moved.', 'success'); };
      actionModal.show();
    } else if (btn.dataset.docAct === 'delete') {
      if (!confirm(`Delete "${doc.name}"?`)) return;
      if (doc.serverStored) {
        const response = await fetch(`/api/documents/${encodeURIComponent(doc.id)}`, { method: 'DELETE' });
        const responseText = await response.text();
        let result = {};
        try { result = responseText ? JSON.parse(responseText) : {}; } catch (_) { /* Keep the plain-text server error. */ }
        if (response.status === 404) {
          st.documents = st.documents.filter(d => d.id !== doc.id);
          KHStore.save(st); renderDocs();
          showToast('This document was already missing from storage, so its stale library entry was removed.', 'info');
          return;
        }
        if (!response.ok) { showToast(result.error || responseText || 'Could not delete document.', 'error'); return; }
      }
      st.documents = st.documents.filter(d => d.id !== doc.id); KHStore.save(st); renderDocs(); showToast('Deleted.', 'info');
    }
  });
  renderCollections(); renderDocs();
  (async () => {
    try {
      const response = await fetch('/api/documents');
      const responseText = await response.text();
      let result = {};
      try { result = responseText ? JSON.parse(responseText) : {}; } catch (_) { /* Report the server's response. */ }
      if (!response.ok) throw new Error(result.error || responseText || 'Could not sync documents from persistent storage.');
      const state = KHStore.load(), localById = new Map(state.documents.map(doc => [doc.id, doc]));
      const serverDocuments = (result.documents || []).map(doc => {
        const cached = localById.get(doc.id) || {};
        localById.delete(doc.id);
        return { ...cached, ...doc, serverStored: true, status: 'Ready', content: cached.content || '' };
      });
      state.documents = [...serverDocuments, ...state.documents.filter(doc => !doc.serverStored)];
      KHStore.save(state); renderDocs();
    } catch (error) { showToast(error.message, 'error'); }
  })();
  if (new URLSearchParams(location.search).get('action') === 'upload') setTimeout(() => fileInput.click(), 200);
})();
