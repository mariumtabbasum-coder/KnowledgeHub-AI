(function () {
  const requestedTab = new URLSearchParams(location.search).get('tab');
  let activeTab = ['flashcards', 'quizzes', 'revision', 'resources'].includes(requestedTab) ? requestedTab : 'flashcards';
  const view = document.getElementById('studyMainView'), playerModal = new bootstrap.Modal(document.getElementById('studyPlayerModal'));
  function isLegacyFlashcardSet(deck) { return deck.cards?.some(card => /^What is key concept #\d+/.test(card.q || '') || /^Summary point #\d+/.test(card.a || '')); }
  function isLegacyQuiz(quiz) { return quiz.questions?.some(question => /^Q\d+ \(.+\): Core idea of /.test(question.q || '')); }
  function render() {
    const state = KHStore.load();
    if (activeTab === 'flashcards') {
      view.innerHTML = state.flashcardSets.length ? `<div class="study-grid">${state.flashcardSets.map(deck => `<article class="study-card"><h3>${escapeHtml(deck.title)}</h3><div class="small text-muted">${deck.cards.length} cards · Last studied ${KHStore.formatDate(deck.lastStudied)}</div>${isLegacyFlashcardSet(deck) ? `<p class="small text-warning-emphasis mb-0">This set contains old demo cards. Generate a new set from AI Action Center.</p><button class="btn btn-ghost btn-sm text-danger" data-delete-study-item="deck" data-id="${escapeHtml(deck.id)}">Remove demo set</button>` : `<button class="btn btn-brand btn-sm mt-auto" data-start-deck="${escapeHtml(deck.id)}">Open Flashcards</button>`}</article>`).join('')}</div>` : `<div class="panel p-4"><div class="empty-state"><i class="bi bi-card-list"></i><h3>No flashcard sets yet</h3><p>Create flashcards in AI Action Center.</p><a href="/actions?tool=flashcards" class="btn btn-brand btn-sm">Generate Flashcards</a></div></div>`;
    } else if (activeTab === 'quizzes') {
      view.innerHTML = state.quizzes.length ? `<div class="study-grid">${state.quizzes.map(quiz => `<article class="study-card"><h3>${escapeHtml(quiz.title)}</h3><div class="small text-muted">${quiz.questions.length} questions · ${escapeHtml(quiz.difficulty)}</div><div class="small fw-bold" style="color:var(--raspberry)">Score: ${quiz.bestScore !== null ? quiz.bestScore + '%' : 'Not attempted'}</div>${isLegacyQuiz(quiz) ? `<p class="small text-warning-emphasis mb-0">This quiz contains old demo questions.</p><button class="btn btn-ghost btn-sm text-danger" data-delete-study-item="quiz" data-id="${escapeHtml(quiz.id)}">Remove demo quiz</button>` : `<button class="btn btn-brand btn-sm mt-auto" data-start-quiz="${escapeHtml(quiz.id)}">${quiz.bestScore !== null ? 'Retake' : 'Start Quiz'}</button>`}</article>`).join('')}</div>` : `<div class="panel p-4"><div class="empty-state"><i class="bi bi-ui-checks"></i><h3>No quizzes yet</h3><p>Create quizzes in AI Action Center.</p><a href="/actions?tool=quiz" class="btn btn-brand btn-sm">Create Quiz</a></div></div>`;
    } else if (activeTab === 'revision') {
      const revisionItems = [];
      state.flashcardSets.forEach((deck, deckIndex) => deck.cards.forEach((card, cardIndex) => { if (card.needsRevision) revisionItems.push({ deck, deckIndex, card, cardIndex }); }));
      view.innerHTML = revisionItems.length ? `<div class="panel p-3">${revisionItems.map(item => `<div class="revision-row"><div><strong>${escapeHtml(item.card.q)}</strong><small>${escapeHtml(item.deck.title)}</small></div><div class="d-flex align-items-center gap-2"><button class="btn btn-brand btn-sm" data-review-deck="${item.deckIndex}" data-review-card="${item.cardIndex}">Review card</button><button class="btn btn-ghost btn-sm text-danger" data-remove-revision="${escapeHtml(item.card.id)}" aria-label="Remove card from Revision Area" title="Remove from Revision Area"><i class="bi bi-trash3 me-1"></i>Remove</button></div></div>`).join('')}</div>` : `<div class="panel p-4"><div class="empty-state"><i class="bi bi-arrow-repeat"></i><h3>No revision items</h3><p>Use “Needs Revision” on a flashcard to add it here.</p></div></div>`;
    } else if (activeTab === 'resources') {
      const resources = state.studyResources || [];
      view.innerHTML = resources.length ? `<div class="study-grid">${resources.map(resource => `<article class="study-card"><span class="resource-kind">${escapeHtml(resource.tool || 'AI resource')}</span><h3>${escapeHtml(resource.title)}</h3><div class="small text-muted">Saved ${KHStore.formatDate(resource.createdAt)}</div><details class="study-resource-details"><summary>Read resource</summary><div class="generated-prose">${escapeHtml(resource.body).replace(/\n/g, '<br>')}</div></details><button class="btn btn-ghost btn-sm text-danger mt-auto" data-delete-resource="${escapeHtml(resource.id)}">Delete</button></article>`).join('')}</div>` : `<div class="panel p-4"><div class="empty-state"><i class="bi bi-bookmark"></i><h3>No saved resources yet</h3><p>Save generated summaries, plans, concepts, and explanations from AI Action Center.</p><a href="/actions" class="btn btn-brand btn-sm">Open AI Action Center</a></div></div>`;
    }
  }
  function launchDeck(id, initialIndex = 0) {
    const state = KHStore.load(), deck = state.flashcardSets.find(item => item.id === id); if (!deck?.cards?.length) return;
    let index = Math.min(initialIndex, deck.cards.length - 1), flipped = false;
    document.getElementById('playerTitle').textContent = deck.title;
    function draw() {
      const card = deck.cards[index];
      document.getElementById('playerBody').innerHTML = `<div class="flashcard-progress">Card ${index + 1} of ${deck.cards.length}</div><button type="button" class="flashcard-stage ${flipped ? 'is-answer' : ''}" id="stCard" aria-label="Flip flashcard"><span class="flashcard-face-label">${flipped ? 'ANSWER' : 'QUESTION'}</span><h3>${escapeHtml(flipped ? card.a : card.q)}</h3><span class="flashcard-hint">${flipped ? 'Review the answer, then continue to the next card.' : 'Think of your answer, then select “Show Answer”.'}</span></button><div class="d-flex gap-2 flex-wrap"><button class="btn btn-ghost btn-sm" id="prevC" ${index === 0 ? 'disabled' : ''}>Previous</button><button class="btn btn-brand btn-sm" id="flipC">${flipped ? 'Show Question' : 'Show Answer'}</button><button class="btn btn-ghost btn-sm" id="nextC" ${index === deck.cards.length - 1 ? 'disabled' : ''}>Next Card</button><button class="btn btn-ghost btn-sm" id="shufC">Shuffle</button><button class="btn btn-ghost btn-sm" id="revC">Needs Review</button><button class="btn btn-brand btn-sm" id="lrnC">Mark Learned</button></div>`;
      document.getElementById('stCard').onclick = () => { flipped = !flipped; draw(); };
      document.getElementById('flipC').onclick = () => { flipped = !flipped; draw(); };
      document.getElementById('prevC').onclick = () => { index--; flipped = false; draw(); };
      document.getElementById('nextC').onclick = () => { index++; flipped = false; draw(); };
      document.getElementById('shufC').onclick = () => { deck.cards.sort(() => Math.random() - 0.5); index = 0; flipped = false; draw(); };
      document.getElementById('lrnC').onclick = () => { card.learned = true; card.needsRevision = false; KHStore.save(state); render(); showToast('Marked learned!', 'success'); draw(); };
      document.getElementById('revC').onclick = () => { card.needsRevision = true; KHStore.save(state); activeTab = 'revision'; document.querySelectorAll('#studyTabs .filter-pill').forEach(tab => tab.classList.toggle('active', tab.dataset.tab === 'revision')); render(); showToast('Added to Revision Area.', 'info'); };
    }
    draw(); playerModal.show();
  }
  function launchQuiz(id) {
    const state = KHStore.load(), quiz = state.quizzes.find(item => item.id === id); if (!quiz) return;
    document.getElementById('playerTitle').textContent = quiz.title;
    document.getElementById('playerBody').innerHTML = `<form id="qForm">${quiz.questions.map((question, index) => `<div class="quiz-q-box"><strong class="d-block mb-2">${escapeHtml(question.q)}</strong>${question.options.map((option, optionIndex) => `<label class="quiz-opt"><input type="radio" name="q${index}" value="${optionIndex}" required><span>${escapeHtml(option)}</span></label>`).join('')}</div>`).join('')}<button class="btn btn-brand w-100" type="submit">Submit Answers</button></form>`;
    document.getElementById('qForm').addEventListener('submit', event => {
      event.preventDefault(); let correct = 0;
      quiz.questions.forEach((question, index) => { if (Number(event.target.elements[`q${index}`].value) === question.answerIndex) correct++; });
      const score = Math.round(correct / quiz.questions.length * 100); quiz.bestScore = score; KHStore.save(state); KHStore.logActivity('study', `Completed quiz: ${quiz.title}`, `${score}%`, '/study-tools'); render();
      document.getElementById('playerBody').innerHTML = `<div class="text-center"><h4>Score: ${score}%</h4><p class="text-muted">${correct} of ${quiz.questions.length} correct.</p></div>${quiz.questions.map((question, index) => `<div class="quiz-q-box"><strong class="d-block">${index + 1}. ${escapeHtml(question.q)}</strong><div class="small text-success mt-1">Correct answer: ${escapeHtml(question.options[question.answerIndex] || '')}</div><div class="small text-muted mt-1">${escapeHtml(question.explanation || '')}</div></div>`).join('')}<button class="btn btn-brand btn-sm" id="retQ">Retake</button>`;
      document.getElementById('retQ').onclick = () => launchQuiz(id);
    });
    playerModal.show();
  }
  document.querySelectorAll('#studyTabs .filter-pill').forEach(button => {
    button.classList.toggle('active', button.dataset.tab === activeTab);
    button.addEventListener('click', () => { document.querySelectorAll('#studyTabs .filter-pill').forEach(item => item.classList.remove('active')); button.classList.add('active'); activeTab = button.dataset.tab; render(); });
  });
  view.addEventListener('click', event => {
    const deckButton = event.target.closest('[data-start-deck]'), quizButton = event.target.closest('[data-start-quiz]'), reviewButton = event.target.closest('[data-review-deck]'), removeRevision = event.target.closest('[data-remove-revision]'), deleteButton = event.target.closest('[data-delete-study-item]'), deleteResource = event.target.closest('[data-delete-resource]');
    if (deckButton) launchDeck(deckButton.dataset.startDeck);
    if (quizButton) launchQuiz(quizButton.dataset.startQuiz);
    if (reviewButton) { const deck = KHStore.load().flashcardSets[Number(reviewButton.dataset.reviewDeck)]; if (deck) launchDeck(deck.id, Number(reviewButton.dataset.reviewCard)); }
    if (removeRevision) { const current = KHStore.load(); let removed = false; current.flashcardSets.forEach(deck => deck.cards.forEach(card => { if (card.id === removeRevision.dataset.removeRevision) { card.needsRevision = false; removed = true; } })); if (removed) { KHStore.save(current); render(); showToast('Removed from Revision Area. The flashcard is still in your deck.', 'success'); } }
    if (deleteButton) { const current = KHStore.load(); if (deleteButton.dataset.deleteStudyItem === 'deck') current.flashcardSets = current.flashcardSets.filter(item => item.id !== deleteButton.dataset.id); else current.quizzes = current.quizzes.filter(item => item.id !== deleteButton.dataset.id); KHStore.save(current); render(); showToast('Old demo item removed.', 'success'); }
    if (deleteResource) { const current = KHStore.load(); current.studyResources = (current.studyResources || []).filter(item => item.id !== deleteResource.dataset.deleteResource); KHStore.save(current); render(); showToast('Saved resource deleted.', 'success'); }
  });
  render();
})();
