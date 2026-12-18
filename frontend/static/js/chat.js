(function () {
  let activeChatId = null, chatMode = KHStore.load().settings.defaultChatMode || 'knowledge', selectedDocIds = [], busy = false;
  const chatList = document.getElementById('chatList'), chatMessages = document.getElementById('chatMessages'), chatInput = document.getElementById('chatInput');
  function renderAnswer(text) {
    const inline = value => escapeHtml(value).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/__(.+?)__/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const html = []; let list = '';
    const close = () => { if (list) { html.push(`</${list}>`); list = ''; } };
    String(text || '').replace(/\r/g, '').split('\n').forEach(raw => {
      const line = raw.trim(); if (!line) { close(); return; }
      const heading = line.match(/^#{1,3}\s+(.+)$/);
      if (heading) { close(); html.push(`<h4>${inline(heading[1])}</h4>`); return; }
      const bullet = line.match(/^[-*•]\s+(.+)$/), numbered = line.match(/^\d+[.)]\s+(.+)$/);
      if (bullet || numbered) {
        const kind = bullet ? 'ul' : 'ol'; if (list !== kind) { close(); list = kind; html.push(`<${kind}>`); }
        html.push(`<li>${inline((bullet || numbered)[1])}</li>`); return;
      }
      close(); html.push(`<p>${inline(line)}</p>`);
    });
    close(); return `<div class="chat-markdown">${html.join('')}</div>`;
  }
  function hasRelevantSources(message) {
    if (!Array.isArray(message.sources) || !message.sources.length) return false;
    return !/not found in (?:your selected documents|the workspace sources|workspace sources|the provided sources|provided sources)/i.test(message.text || '');
  }
  function setMode(mode) {
    chatMode = mode;
    document.querySelectorAll('#chatModes .mode-pill').forEach(button => button.classList.toggle('active', button.dataset.mode === mode));
    const descriptions = { knowledge: 'Grounded answers from your processed documents', general: 'General answers across a wide range of topics', research: 'Research focused answers with workspace sources' };
    const description = document.getElementById('chatModeDescription');
    if (description) description.textContent = descriptions[mode] || descriptions.knowledge;
  }
  setMode(chatMode);
  function renderSidebar(filter = '') {
    const list = KHStore.load().conversations.filter(c => (c.title || '').toLowerCase().includes(filter.toLowerCase()));
    chatList.innerHTML = list.length ? list.map(c => `<div class="chat-item ${c.id === activeChatId ? 'active' : ''}" data-chat-id="${escapeHtml(c.id)}"><span class="chat-item-title"><i class="bi bi-chat-dots me-2"></i>${escapeHtml(c.title)}</span><div class="chat-item-btns"><button type="button" data-rename-chat="${escapeHtml(c.id)}" aria-label="Rename chat"><i class="bi bi-pencil"></i></button><button type="button" data-del-chat="${escapeHtml(c.id)}" aria-label="Delete chat"><i class="bi bi-trash"></i></button></div></div>`).join('') : `<div class="text-center text-muted small py-4">No conversations yet.</div>`;
  }
  async function selectedSources(ids = selectedDocIds) {
    const ready = KHStore.getReadyDocuments();
    const docs = ids.length ? ready.filter(doc => ids.includes(doc.id)) : ready;
    const foundIds = new Set(docs.map(doc => doc.id));
    const missing = ids.filter(id => !foundIds.has(id));
    if (missing.length) throw new Error('A selected document is no longer in this browser’s library. Select it again or re-upload it.');
    return Promise.all(docs.map(async doc => {
      // Browser storage survives serverless invocations; the server upload folder may not.
      let content = typeof doc.content === 'string' ? doc.content : '';
      if (!content.trim() && doc.serverStored) {
        try {
          const response = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/text`);
          const text = await response.text();
          let result = {};
          try { result = text ? JSON.parse(text) : {}; } catch (_) { /* Use the specific fallback error below. */ }
          if (response.ok) content = typeof result.content === 'string' ? result.content : '';
        } catch (_) { /* Report a source-specific error after the fallback attempt. */ }
      }
      if (!content.trim()) throw new Error(`“${doc.name}” has no saved extracted text. Re-upload the document to use it in Knowledge Chat.`);
      return { id: doc.id, name: doc.name, content };
    }));
  }
  function renderSelectedDocs() {
    const ready = KHStore.getReadyDocuments();
    selectedDocIds = selectedDocIds.filter(id => ready.some(doc => doc.id === id));
    const notesCount = KHStore.load().notes.length;
    document.getElementById('selectedDocsStrip').innerHTML = selectedDocIds.length ? selectedDocIds.map(id => { const doc = ready.find(item => item.id === id); return `<span class="doc-chip">${escapeHtml(doc.name)}</span>`; }).join('') + (notesCount ? `<small class="text-muted ms-2">${notesCount} personal note${notesCount === 1 ? '' : 's'} also in scope</small>` : '') : `<small class="text-muted">${ready.length ? 'All ready documents' : 'No processed documents'}${notesCount ? ` · ${notesCount} personal note${notesCount === 1 ? '' : 's'} in scope` : ''}</small>`;
  }
  function renderMessages() {
    const conv = KHStore.load().conversations.find(c => c.id === activeChatId);
    if (!conv || !conv.messages.length) {
      document.getElementById('activeChatTitle').textContent = 'Knowledge Chat';
      chatMessages.innerHTML = `<div class="chat-welcome"><span class="pill mb-2"><i class="bi bi-stars"></i> Intelligent Knowledge Assistant</span><h2>Ask your Knowledge.</h2><p>Select processed documents from your library or ask questions across your personal notes.</p><div class="prompt-grid"><button type="button" class="prompt-card" data-prompt="Explain JavaScript Promises from my notes.">Explain JavaScript Promises from my notes.</button><button type="button" class="prompt-card" data-prompt="What have I learned about RAG?">What have I learned about RAG?</button><button type="button" class="prompt-card" data-prompt="Summarize my uploaded documents.">Summarize my uploaded documents.</button><button type="button" class="prompt-card" data-prompt="Find information about embeddings.">Find information about embeddings.</button></div></div>`;
      return;
    }
    document.getElementById('activeChatTitle').textContent = conv.title;
    chatMessages.innerHTML = conv.messages.map((message, index) => message.role === 'user'
      ? `<div class="msg-row user"><div class="msg-bubble">${escapeHtml(message.text)}</div></div>`
      : message.pending
        ? `<div class="msg-row ai"><div class="msg-bubble ai-thinking"><span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>Reading your sources and preparing an answer…</div></div>`
        : message.error
          ? `<div class="msg-row ai"><div class="msg-bubble chat-error"><i class="bi bi-exclamation-circle me-2"></i>${escapeHtml(message.text)}</div><div class="msg-actions"><button type="button" class="msg-act-btn" data-msg-act="regen" data-idx="${index}"><i class="bi bi-arrow-clockwise me-1"></i>Retry</button></div></div>`
        : `<div class="msg-row ai"><div class="msg-bubble">${renderAnswer(message.text)}${hasRelevantSources(message) ? `<div class="msg-sources">Sources: ${message.sources.map(escapeHtml).join(' · ')}</div>` : ''}</div><div class="msg-actions"><button type="button" class="msg-act-btn" data-msg-act="copy" data-idx="${index}">Copy</button><button type="button" class="msg-act-btn" data-msg-act="regen" data-idx="${index}">Regenerate</button><button type="button" class="msg-act-btn" data-msg-act="savenote" data-idx="${index}">Save as Note</button><button type="button" class="msg-act-btn" data-msg-act="summarize" data-idx="${index}">Summarize</button><button type="button" class="msg-act-btn" data-msg-act="simplify" data-idx="${index}">Explain Simply</button></div></div>`).join('');
    chatMessages.scrollTop = chatMessages.scrollHeight;
  }
  async function replyFor(prompt, mode, docs, history) {
    const notes = KHStore.load().notes.map(note => ({ id: `note:${note.id}`, name: `Note: ${note.title || 'Untitled Note'}`, content: note.body || '' }));
    const response = await fetch('/api/ai/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt, mode, documents: docs, selectedDocumentIds: docs.map(doc => doc.id), notes, history }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'AI request failed.');
    return result;
  }
  async function sendMessage(raw) {
    const prompt = raw.trim(); if (!prompt || busy) return;
    const st = KHStore.load();
    let conv = st.conversations.find(c => c.id === activeChatId);
    if (!conv) { conv = { id: KHStore.uid('chat'), title: prompt.slice(0, 42), messages: [], updatedAt: KHStore.nowISO() }; st.conversations.unshift(conv); activeChatId = conv.id; }
    const mode = chatMode, sourceIds = [...selectedDocIds];
    conv.messages.push({ role: 'user', text: prompt, mode, sourceIds });
    const pendingIndex = conv.messages.push({ role: 'ai', text: '', pending: true, mode, sourceIds }) - 1;
    const history = conv.messages.slice(0, -2).slice(-12).map(message => ({ role: message.role, text: message.text }));
    conv.updatedAt = KHStore.nowISO(); KHStore.save(st);
    busy = true; document.getElementById('chatForm').querySelector('[type="submit"]').disabled = true; chatInput.value = ''; renderSidebar(); renderMessages();
    try {
      const docs = await selectedSources(sourceIds);
      const result = await replyFor(prompt, mode, docs, history);
      conv.messages[pendingIndex] = { role: 'ai', text: result.answer, sources: result.sources || [], mode, sourceIds };
      conv.updatedAt = KHStore.nowISO(); KHStore.save(st);
      KHStore.logActivity('chat', `Asked AI: ${prompt.slice(0, 40)}`, `Mode: ${mode}`, '/chat', conv.id);
      renderSidebar(); renderMessages();
    } catch (error) {
      conv.messages[pendingIndex] = { role: 'ai', text: error.message, error: true, sources: [], mode, sourceIds };
      conv.updatedAt = KHStore.nowISO(); KHStore.save(st); renderMessages();
    } finally {
      busy = false; document.getElementById('chatForm').querySelector('[type="submit"]').disabled = false;
    }
  }
  document.getElementById('chatForm').addEventListener('submit', event => { event.preventDefault(); sendMessage(chatInput.value); });
  chatInput.addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); sendMessage(chatInput.value); } });
  document.getElementById('newChatBtn').addEventListener('click', () => { activeChatId = null; renderSidebar(); renderMessages(); });
  document.getElementById('chatSearchInput').addEventListener('input', event => renderSidebar(event.target.value));
  document.getElementById('toggleChatListBtn').addEventListener('click', () => document.getElementById('chatSidebar').classList.toggle('show'));
  document.querySelectorAll('#chatModes .mode-pill').forEach(button => button.addEventListener('click', () => setMode(button.dataset.mode)));
  chatMessages.addEventListener('click', async event => {
    const prompt = event.target.closest('[data-prompt]'); if (prompt) return sendMessage(prompt.dataset.prompt);
    const button = event.target.closest('[data-msg-act]'); if (!button || busy) return;
    const st = KHStore.load(), conv = st.conversations.find(c => c.id === activeChatId), index = Number(button.dataset.idx), message = conv?.messages[index];
    if (!message) return;
    if (button.dataset.msgAct === 'copy') { navigator.clipboard?.writeText(message.text); showToast('Copied.', 'success'); return; }
    if (button.dataset.msgAct === 'savenote') { st.notes.unshift({ id: KHStore.uid('note'), title: `Chat: ${conv.title}`, body: message.text, tags: ['chat'], collection: st.settings.defaultCollection || 'General', pinned: false, createdAt: KHStore.nowISO(), updatedAt: KHStore.nowISO() }); KHStore.save(st); showToast('Saved to My Notes!', 'success'); return; }
    busy = true;
    try {
      if (button.dataset.msgAct === 'regen') {
        const previous = conv.messages[index - 1]; if (!previous || previous.role !== 'user') return;
        const ids = previous.sourceIds || [], docs = await selectedSources(ids), result = await replyFor(previous.text, previous.mode || message.mode || chatMode, docs, conv.messages.slice(0, index - 1).slice(-12).map(m => ({ role: m.role, text: m.text })));
        conv.messages[index] = { ...message, text: result.answer, sources: result.sources || [], error: false };
      } else {
        const operation = button.dataset.msgAct === 'summarize' ? 'summarize' : 'simplify';
        const response = await fetch('/api/ai/transform', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ operation, text: message.text }) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error || 'AI request failed.');
        conv.messages.splice(index + 1, 0, { role: 'ai', text: result.answer, sources: message.sources || [], mode: message.mode || chatMode, sourceIds: message.sourceIds || [] });
      }
      conv.updatedAt = KHStore.nowISO(); KHStore.save(st); renderMessages();
    } catch (error) { showToast(error.message, 'error'); }
    finally { busy = false; }
  });
  chatList.addEventListener('click', event => {
    const rename = event.target.closest('[data-rename-chat]'), remove = event.target.closest('[data-del-chat]'), item = event.target.closest('[data-chat-id]');
    const st = KHStore.load();
    if (rename) { event.stopPropagation(); const conv = st.conversations.find(c => c.id === rename.dataset.renameChat); const value = prompt('Rename:', conv?.title || ''); if (conv && value?.trim()) { conv.title = value.trim(); KHStore.save(st); renderSidebar(); renderMessages(); } }
    else if (remove) { event.stopPropagation(); st.conversations = st.conversations.filter(c => c.id !== remove.dataset.delChat); if (activeChatId === remove.dataset.delChat) activeChatId = null; KHStore.save(st); renderSidebar(); renderMessages(); }
    else if (item) { activeChatId = item.dataset.chatId; renderSidebar(); renderMessages(); }
  });
  document.getElementById('selectDocsBtn').addEventListener('click', () => {
    const allDocs = KHStore.load().documents, readyIds = new Set(KHStore.getReadyDocuments().map(doc => doc.id));
    document.getElementById('docChecklist').innerHTML = allDocs.length ? allDocs.map(doc => {
      const usable = readyIds.has(doc.id);
      const label = usable ? 'Ready' : (doc.status === 'Ready' ? 'Re-upload to extract text' : doc.status);
      return `<label class="d-flex align-items-center gap-2 py-2 border-bottom ${usable ? '' : 'text-muted'}"><input type="checkbox" value="${escapeHtml(doc.id)}" ${selectedDocIds.includes(doc.id) ? 'checked' : ''} ${usable ? '' : 'disabled'}><span class="flex-grow-1">${escapeHtml(doc.name)}</span><small>${escapeHtml(label)}</small></label>`;
    }).join('') : `<p class="text-muted mb-0">No documents uploaded yet.</p>`;
    document.getElementById('docChecklist').querySelectorAll('input[type=checkbox]').forEach(checkbox => checkbox.addEventListener('change', () => { selectedDocIds = checkbox.checked ? [...selectedDocIds, checkbox.value] : selectedDocIds.filter(id => id !== checkbox.value); renderSelectedDocs(); }));
    new bootstrap.Modal(document.getElementById('docSelectModal')).show();
  });
  renderSidebar(); renderSelectedDocs(); renderMessages();
})();
