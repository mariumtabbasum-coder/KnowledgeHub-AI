(function () {
  const TOOLS = [
    { key: 'summary', title: 'Smart Summary', desc: 'Short, medium, detailed, and bullet-point summaries with takeaways.', icon: 'bi-card-text' },
    { key: 'flashcards', title: 'Flashcard Generator', desc: 'Generate Q&A flashcards and save them to Study Tools.', icon: 'bi-card-list' },
    { key: 'quiz', title: 'Quiz Generator', desc: 'Generate interactive MCQs by difficulty and question count.', icon: 'bi-ui-checks' },
    { key: 'plan', title: 'Study Plan Generator', desc: 'Organize selected documents or topics into a study schedule.', icon: 'bi-calendar-check' },
    { key: 'concepts', title: 'Key Concepts Extractor', desc: 'Extract important concepts, terms, definitions, and related topics.', icon: 'bi-lightbulb' },
    { key: 'improver', title: 'Notes Improver', desc: 'Improve, rewrite, and structure existing notes.', icon: 'bi-magic' },
    { key: 'questions', title: 'Question Generator', desc: 'Generate exam-style revision questions from your sources.', icon: 'bi-question-circle' },
    { key: 'simple', title: 'Simple Explanation', desc: 'Explain complex topics in simple English with examples.', icon: 'bi-chat-square-quote' }
  ];
  let activeToolKey = null, lastGeneratedText = '', lastOutputTitle = '', lastStudyTab = '';
  const toolsGrid = document.getElementById('toolsGrid'), workspace = document.getElementById('toolWorkspace'), controlsEl = document.getElementById('toolControls'), outputBox = document.getElementById('toolOutputBox');
  function renderCards() {
    toolsGrid.innerHTML = TOOLS.map(tool => `<article class="ai-tool-card ${activeToolKey === tool.key ? 'active' : ''}" data-tool-key="${tool.key}"><div class="ai-tool-card-icon"><i class="bi ${tool.icon}"></i></div><h3>${escapeHtml(tool.title)}</h3><p>${escapeHtml(tool.desc)}</p><span>Open Tool <i class="bi bi-arrow-right"></i></span></article>`).join('');
  }
  function inlineMarkdown(value) {
    return escapeHtml(value)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/__(.+?)__/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  }
  function renderTextOutput(text) {
    const lines = String(text).replace(/\r/g, '').split('\n'), html = [];
    let listType = '';
    const closeList = () => { if (listType) { html.push(`</${listType}>`); listType = ''; } };
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) { closeList(); continue; }
      const heading = line.match(/^#{1,3}\s+(.+)$/);
      if (heading) { closeList(); html.push(`<h3>${inlineMarkdown(heading[1])}</h3>`); continue; }
      const bullet = line.match(/^[-*•]\s+(.+)$/);
      if (bullet) {
        if (listType !== 'ul') { closeList(); html.push('<ul>'); listType = 'ul'; }
        html.push(`<li>${inlineMarkdown(bullet[1])}</li>`); continue;
      }
      const numbered = line.match(/^\d+[.)]\s+(.+)$/);
      if (numbered) {
        if (listType !== 'ol') { closeList(); html.push('<ol>'); listType = 'ol'; }
        html.push(`<li>${inlineMarkdown(numbered[1])}</li>`); continue;
      }
      closeList(); html.push(`<p>${inlineMarkdown(line)}</p>`);
    }
    closeList();
    return `<div class="generated-prose">${html.join('')}</div>`;
  }
  function plainTextOutput(text) {
    return String(text).replace(/\r/g, '').replace(/^#{1,6}\s+/gm, '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/__(.+?)__/g, '$1').replace(/\*(.+?)\*/g, '$1').replace(/^[-*]\s+/gm, '• ').trim();
  }
  function openTool(key) {
    const tool = TOOLS.find(item => item.key === key); if (!tool) return;
    activeToolKey = key; lastGeneratedText = ''; lastOutputTitle = ''; lastStudyTab = ''; renderCards(); workspace.classList.remove('d-none');
    document.getElementById('saveStudyToolBtn').textContent = 'Save to Study Tools';
    document.getElementById('wsToolIcon').innerHTML = `<i class="bi ${tool.icon}"></i>`;
    document.getElementById('wsToolTitle').textContent = tool.title; document.getElementById('wsToolDesc').textContent = tool.desc;
    const state = KHStore.load(), docs = KHStore.getReadyDocuments();
    const options = [...docs.map(doc => `<option value="doc:${escapeHtml(doc.id)}">Doc: ${escapeHtml(doc.name)}</option>`), ...state.notes.map(note => `<option value="note:${escapeHtml(note.id)}">Note: ${escapeHtml(note.title || 'Untitled')}</option>`)];
    let extra = '';
    if (key === 'summary') extra = `<div><label class="form-label small fw-bold">Summary Type</label><select id="optFormat" class="form-select form-select-sm"><option value="short">Short</option><option value="medium" selected>Medium</option><option value="detailed">Detailed</option><option value="bullets">Bullet Points</option></select></div>`;
    if (key === 'flashcards') extra = `<div><label class="form-label small fw-bold">Number of Cards</label><select id="optCount" class="form-select form-select-sm"><option value="5">5 Cards</option><option value="10">10 Cards</option></select></div>`;
    if (key === 'quiz') extra = `<div><label class="form-label small fw-bold">Difficulty</label><select id="optDiff" class="form-select form-select-sm"><option>Easy</option><option selected>Medium</option><option>Hard</option></select></div><div><label class="form-label small fw-bold">Questions</label><select id="optCount" class="form-select form-select-sm"><option value="5">5</option><option value="10">10</option></select></div>`;
    controlsEl.innerHTML = `<div><label class="form-label small fw-bold">Source Material</label><select id="toolSource" class="form-select form-select-sm">${options.length ? options.join('') : '<option value="custom">Custom Topic</option>'}</select></div><div><label class="form-label small fw-bold">Topic / Custom Text</label><textarea id="toolCustomText" rows="3" class="form-control form-control-sm" placeholder="Enter topic text or optional instructions"></textarea></div>${extra}<button type="button" class="btn btn-brand w-100" id="runToolBtn"><i class="bi bi-stars me-1"></i>Generate</button>`;
    outputBox.innerHTML = `<div class="empty-state py-4"><i class="bi ${tool.icon}"></i><h3>${escapeHtml(tool.title)} ready</h3><p>Click Generate to create output.</p></div>`;
    document.getElementById('runToolBtn').addEventListener('click', () => runTool(key).catch(error => showToast(error.message, 'error')));
  }
  async function runTool(key) {
    const state = KHStore.load(), sourceValue = document.getElementById('toolSource').value, custom = document.getElementById('toolCustomText').value.trim();
    let title = custom || 'Knowledge Topic', text = custom;
    if (sourceValue.startsWith('doc:')) { const doc = state.documents.find(item => item.id === sourceValue.slice(4)); if (doc) { title = doc.name; if (doc.serverStored) { const response = await fetch(`/api/documents/${encodeURIComponent(doc.id)}/text`), data = await response.json(); if (!response.ok) throw new Error(data.error || `Could not load ${doc.name}.`); text = data.content; } else text = doc.content || ''; text += custom ? `\n\nADDITIONAL INSTRUCTIONS:\n${custom}` : ''; } }
    else if (sourceValue.startsWith('note:')) { const note = state.notes.find(item => item.id === sourceValue.slice(5)); if (note) { title = note.title || 'Untitled Note'; text = (note.body || '') + (custom ? `\n\nADDITIONAL INSTRUCTIONS:\n${custom}` : ''); } }
    if (!text) return showToast('Select a source or enter topic text.', 'error');
    const button = document.getElementById('runToolBtn'); button.disabled = true; outputBox.textContent = 'Generating with Gemini…';
    const options = {};
    if (key === 'summary') options.format = document.getElementById('optFormat').value;
    if (key === 'quiz') { options.difficulty = document.getElementById('optDiff').value; options.count = Number(document.getElementById('optCount').value); }
    if (key === 'flashcards') options.count = Number(document.getElementById('optCount').value);
    try {
      const response = await fetch('/api/ai/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tool: key, title, text, options }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'AI generation failed.');
      const tool = TOOLS.find(item => item.key === key);
      let outputHtml = '', saveNotice = '';
      if (key === 'flashcards') {
        const cards = result.result.cards.map(card => ({ id: KHStore.uid('fc'), q: card.q, a: card.a, learned: false, needsRevision: false }));
        state.flashcardSets.unshift({ id: KHStore.uid('deck'), title: `${title} Deck`, cards, lastStudied: KHStore.nowISO() });
        lastGeneratedText = cards.map((card, index) => `Card ${index + 1}\nQ: ${card.q}\nA: ${card.a}`).join('\n\n');
        outputHtml = cards.map((card, index) => `<article class="generated-card"><strong>Card ${index + 1}</strong><p><b>Q:</b> ${escapeHtml(card.q)}</p><p><b>A:</b> ${escapeHtml(card.a)}</p></article>`).join('');
        saveNotice = `<div class="generated-save-notice"><i class="bi bi-check-circle-fill"></i>Saved to <a href="/study-tools?tab=flashcards">Study Tools → My Flashcards</a>.</div>`;
        KHStore.save(state); showToast('Flashcards saved to Study Tools!', 'success');
        lastStudyTab = 'flashcards';
      } else if (key === 'quiz') {
        state.quizzes.unshift({ id: KHStore.uid('quiz'), title: `${title} Quiz`, difficulty: options.difficulty, questions: result.result.questions, bestScore: null });
        lastGeneratedText = result.result.questions.map((question, index) => `Question ${index + 1}: ${question.q}\n${question.options.map((option, optionIndex) => `${String.fromCharCode(65 + optionIndex)}. ${option}${optionIndex === question.answerIndex ? ' (Correct)' : ''}`).join('\n')}\nExplanation: ${question.explanation}`).join('\n\n');
        outputHtml = result.result.questions.map((question, index) => `<article class="generated-card generated-question"><strong>Question ${index + 1}</strong><p>${escapeHtml(question.q)}</p><ol type="A">${question.options.map((option, optionIndex) => `<li class="${optionIndex === question.answerIndex ? 'correct-option' : ''}">${escapeHtml(option)}${optionIndex === question.answerIndex ? ' <b>(Correct)</b>' : ''}</li>`).join('')}</ol><p class="generated-explanation"><b>Why:</b> ${escapeHtml(question.explanation)}</p></article>`).join('');
        saveNotice = `<div class="generated-save-notice"><i class="bi bi-check-circle-fill"></i>Saved to <a href="/study-tools?tab=quizzes">Study Tools → My Quizzes</a>.</div>`;
        KHStore.save(state); showToast('Quiz saved to Study Tools!', 'success');
        lastStudyTab = 'quizzes';
      } else {
        lastGeneratedText = plainTextOutput(result.text);
        outputHtml = renderTextOutput(result.text);
      }
      lastOutputTitle = `${title} — ${tool.title}`;
      if (lastStudyTab) document.getElementById('saveStudyToolBtn').textContent = 'Open in Study Tools';
      outputBox.innerHTML = saveNotice + outputHtml;
      KHStore.logActivity('ai_action', `Generated ${tool.title}`, title, '/actions');
    } catch (error) {
      outputBox.textContent = error.message;
      showToast(error.message, 'error');
    } finally { button.disabled = false; }
  }
  toolsGrid.addEventListener('click', event => { const card = event.target.closest('[data-tool-key]'); if (card) openTool(card.dataset.toolKey); });
  document.getElementById('closeToolWsBtn').addEventListener('click', () => { activeToolKey = null; workspace.classList.add('d-none'); renderCards(); });
  document.getElementById('copyOutputBtn').addEventListener('click', () => { if (!lastGeneratedText) return; navigator.clipboard?.writeText(lastGeneratedText); showToast('Copied!', 'success'); });
  document.getElementById('saveOutputNoteBtn').addEventListener('click', () => { if (!lastGeneratedText) return; const state = KHStore.load(); state.notes.unshift({ id: KHStore.uid('note'), title: 'AI Action Output', body: lastGeneratedText, tags: ['ai-action'], collection: state.settings.defaultCollection || 'General', pinned: false, createdAt: KHStore.nowISO(), updatedAt: KHStore.nowISO() }); KHStore.save(state); showToast('Saved to My Notes!', 'success'); });
  document.getElementById('saveStudyToolBtn').addEventListener('click', () => {
    if (!lastGeneratedText) return;
    if (lastStudyTab) { location.href = `/study-tools?tab=${lastStudyTab}`; return; }
    const state = KHStore.load();
    state.studyResources = state.studyResources || [];
    state.studyResources.unshift({ id: KHStore.uid('resource'), title: lastOutputTitle || 'AI Study Resource', tool: activeToolKey || 'ai', body: lastGeneratedText, createdAt: KHStore.nowISO() });
    KHStore.save(state); showToast('Saved to Study Tools → Saved Resources!', 'success');
  });
  renderCards();
  const tool = new URLSearchParams(location.search).get('tool'); if (tool) openTool(tool);
})();
