(() => {
  'use strict';
  const M = window.AtenosSimulation;
  const V = window.AtenosVireon;
  const CF = window.AtenosCounterfactual;
  let setupCaseId = null;
  const STORAGE_KEY = 'atenos-strategic-simulation-v1';
  const $ = (selector, parent = document) => parent.querySelector(selector);
  const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  let scenario = loadScenario();
  let selectedResponse = null;
  let toastTimer;

  function loadScenario() {
    try { const value = JSON.parse(localStorage.getItem(STORAGE_KEY)); if (M.validateScenario(value)) { value.mode = value.mode || 'demo'; value.status = value.status || 'ready'; return value; } } catch (_) { /* A fresh demo is safer than malformed saved state. */ }
    return M.createScenario();
  }
  function save() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(scenario)); } catch (_) { showToast('Browser storage is unavailable. This rehearsal will last for this session.'); } }
  function showToast(message) { const node = $('#toast'); node.textContent = message; node.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 2800); }
  async function callApi(endpoint, payload) {
    const response = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
    let result;
    try { result = await response.json(); } catch { throw new Error('The local backend returned an unreadable response.'); }
    if (!response.ok || !result.ok) throw new Error(result.error?.message || `The local backend returned HTTP ${response.status}.`);
    return result.result;
  }
  function renderModeLabel() { $('#mode-label').textContent = scenario.mode === 'ai' ? 'AI REHEARSAL' : 'DEMO MODE'; }
  function showModelStatus(node, { loading = false, message = '', retryId = '' } = {}) {
    if (!message) { node.hidden = true; node.innerHTML = ''; return; }
    node.hidden = false;
    node.innerHTML = `<span class="ai-status-mark">${loading ? '◌' : '!'}</span><span>${escapeHtml(message)}</span>${retryId ? `<button type="button" class="button button-secondary button-small" id="${retryId}">Retry</button>` : ''}`;
    node.classList.toggle('loading', loading);
    node.classList.toggle('error', !loading);
  }
  function go(view, options = {}) {
    if (view === 'room' && !scenario.rounds.length) { if (!options.allowEmpty) { showToast('Set up a move and actors before starting a rehearsal.'); go('setup'); return; } }
    if (view === 'compare' && scenario.rounds.length < 2) { showToast('Complete at least two rounds to compare paths.'); go(scenario.rounds.length ? 'room' : 'setup'); return; }
    if (view === 'brief' && !scenario.rounds.length) { showToast('Run a round before building a decision brief.'); go('setup'); return; }
    $$('.view').forEach(item => item.classList.toggle('active', item.id === `view-${view}`));
    $$('.nav-link').forEach(item => item.classList.toggle('active', item.dataset.view === view));
    const names = { home: 'Overview', setup: 'New simulation', room: 'Simulation room', compare: 'Compare paths', brief: 'Decision brief' };
    $('#crumb-current').textContent = names[view] || 'Overview';
    renderModeLabel();
    if (view === 'room') renderRoom(); if (view === 'compare') renderCompare(); if (view === 'brief') renderBrief();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function renderActorEditor(actors = M.DEFAULT_ACTORS) {
    $('#actor-editor').innerHTML = actors.map((actor, index) => `<div class="actor-edit-row" data-actor-id="${escapeHtml(actor.id)}"><div class="edit-actor-index ${actor.side === 'internal' ? 'internal' : ''}">${String(index + 1).padStart(2, '0')}</div><div class="edit-actor-fields"><div class="actor-field-top"><input class="actor-name-input" aria-label="Actor name" maxlength="48" value="${escapeHtml(actor.name)}"><select class="actor-side-input" aria-label="Actor location"><option value="external" ${actor.side === 'external' ? 'selected' : ''}>Outside</option><option value="internal" ${actor.side === 'internal' ? 'selected' : ''}>Inside</option></select><button type="button" class="remove-actor" aria-label="Remove ${escapeHtml(actor.name)}" title="Remove actor">×</button></div><input class="actor-interest-input" aria-label="Actor interest" maxlength="160" value="${escapeHtml(actor.interest)}" placeholder="What matters to this actor?"></div></div>`).join('');
  }
  function readActors() {
    return $$('.actor-edit-row', $('#actor-editor')).map((row, i) => ({ id: row.dataset.actorId || `actor-${Date.now()}-${i}`, name: $('.actor-name-input', row).value.trim(), side: $('.actor-side-input', row).value, category: $('.actor-name-input', row).value.trim(), interest: $('.actor-interest-input', row).value.trim() })).filter(actor => actor.name);
  }
  function renderHome() {
    $('#home-scenario-title').textContent = scenario.move || 'Enter a new regional market';
    $('#home-scenario-sub').textContent = scenario.context ? scenario.context.slice(0, 100) + (scenario.context.length > 100 ? '…' : '') : 'A scenario ready for your team';
    $('#round-nav-count').textContent = scenario.rounds.length ? `${scenario.rounds.length}/${scenario.totalRounds}` : '—';
    $('#home-round-count').textContent = `${scenario.totalRounds} rounds`;
    $('#home-card-status').textContent = scenario.status === 'complete' ? 'REHEARSAL COMPLETE' : scenario.rounds.length ? 'IN PROGRESS' : 'READY TO EXPLORE';
    const isSample = scenario.kind === 'sample' || (!scenario.kind && scenario.move === 'Enter a new regional market' && scenario.context.toLowerCase().includes('fictional industrial equipment'));
    $('#home-card-kind').textContent = isSample ? 'SAMPLE SCENARIO' : 'YOUR SCENARIO';
    $('#last-saved').textContent = scenario.status === 'complete' ? 'SAVED IN THIS BROWSER' : scenario.rounds.length ? `${scenario.rounds.length} ROUND${scenario.rounds.length > 1 ? 'S' : ''} PLAYED · SAVED IN THIS BROWSER` : 'DEMO DATA · NO COMPANY FACTS ASSUMED';
    const previewActors = scenario.actors.slice(0, 5);
    $('.mini-actors', $('#recent-card')).innerHTML = `<span>Outside</span><i>•</i>${previewActors.filter(a => a.side === 'external').slice(0, 2).map(a => `<span>${escapeHtml(a.name)}</span>`).join('')}<i>•</i><span>Inside</span>${previewActors.filter(a => a.side === 'internal').slice(0, 2).map(a => `<span>${escapeHtml(a.name)}</span>`).join('')}`;
  }
  function startVireon() {
    scenario = M.createScenario({ caseId: 'vireon' });
    scenario.mode = 'demo'; scenario.rounds.push(M.generateRound(scenario, 0)); scenario.status = 'running'; selectedResponse = null; save(); renderHome(); go('room');
  }
  function fillSetup(value) {
    setupCaseId = value.caseId || null;
    $('#scenario-preset').value = setupCaseId || 'custom';
    $('#preview-case').hidden = setupCaseId !== 'vireon';
    $('#move-title').value = value.move; $('#company-context').value = value.context || ''; $('#objective').value = value.objective || ''; $('#horizon').value = value.horizon || 'Next 12 months'; $('#round-count').value = String(value.totalRounds || 3);
    renderActorEditor(value.actors);
  }
  function renderCaseEvidence() {
    const node = $('#case-evidence'); node.hidden = scenario.caseId !== 'vireon';
    if (node.hidden) { node.innerHTML = ''; return; }
    node.innerHTML = `<div class="section-heading"><div><div class="eyebrow muted">FICTIONAL CASE · AS OF ${escapeHtml(V.CASE.asOf)}</div><h2>Vireon decision evidence</h2></div></div><div class="case-observations">${V.observations().map(o => `<article><b>${escapeHtml(o.label)}</b><strong>${escapeHtml(o.value)} ${escapeHtml(o.unit)}</strong><span>${escapeHtml(o.period)} · ${escapeHtml(o.basis)}</span><span>Assumption: ${escapeHtml(o.assumptionStatus)} · Revisit ${escapeHtml(o.operator)} ${o.threshold} ${escapeHtml(o.unit)}</span><b class="${o.triggered ? 'case-warning' : ''}">${o.triggered ? 'REVIEW TRIGGERED' : 'GATE NOT TRIGGERED'}</b><small>${escapeHtml(o.history)}</small><small>Source: ${escapeHtml(o.source)}</small></article>`).join('')}</div>`;
  }
  function startSample() {
    scenario = M.createScenario({ kind: 'sample', move: 'Enter a new regional market', context: 'Vireon is a fictional industrial equipment maker. No additional company facts provided.', objective: 'Test whether a measured market entry can build durable customer demand.', horizon: 'Next 12 months', totalRounds: 3, actors: M.DEFAULT_ACTORS });
    scenario.mode = 'demo'; scenario.rounds.push(M.generateRound(scenario, 0)); scenario.status = 'running'; selectedResponse = null; save(); renderHome(); go('room');
  }
  async function setupToRoom(event) {
    event.preventDefault();
    const actors = readActors();
    if (actors.length < 2) { showToast('Keep at least two actors to make the scenario useful.'); return; }
    const move = $('#move-title').value.trim(); if (!move) { showToast('Add a strategic move to test.'); $('#move-title').focus(); return; }
    scenario = M.createScenario({ ...(setupCaseId === 'vireon' ? { caseId: 'vireon' } : {}), move, context: $('#company-context').value, objective: $('#objective').value, horizon: $('#horizon').value, totalRounds: Number($('#round-count').value), actors });
    scenario.mode = 'ai'; scenario.status = 'generating'; scenario.lastError = ''; scenario.assumptions = [...(setupCaseId === 'vireon' ? V.CASE.assumptions : []),
      'Reactions are model-generated hypotheses based only on the scenario information provided.',
      setupCaseId === 'vireon' ? 'Grounded in the fictional Vireon case snapshot of 23 November 2026; no live research or new observations are added.' : 'No external research or verified company facts are added by this prototype.',
      'Qualitative uncertainty is not a probability; validate important claims before acting.'
    ]; selectedResponse = null; save(); renderHome(); go('room', { allowEmpty: true });
    await generateRoundFromModel(0);
  }
  const keySignalName = key => ({ customerConfidence: 'CUSTOMER CONFIDENCE', competitivePressure: 'COMPETITIVE PRESSURE', deliveryReadiness: 'DELIVERY READINESS', regulatoryClarity: 'REGULATORY CLARITY' })[key] || key;
  function renderRoom() {
    renderModeLabel(); renderCaseEvidence();
    $('#room-scenario-label').textContent = scenario.horizon.toUpperCase(); $('#room-title').textContent = scenario.move;
    $('#room-context').textContent = `${scenario.totalRounds} rounds · ${scenario.horizon} · ${scenario.mode === 'ai' ? 'AI-generated scenario hypotheses' : 'Synthetic demo outcomes'}`;
    const index = scenario.rounds.length - 1;
    const loading = scenario.status === 'generating' || scenario.status === 'generatingNext';
    showModelStatus($('#ai-status'), { loading, message: loading ? (index < 0 ? 'AI actor perspectives are analyzing the move and its context…' : `Generating round ${String(index + 2).padStart(2, '0')} from the selected response…`) : scenario.status === 'error' ? scenario.lastError || 'AI generation failed.' : '', retryId: scenario.status === 'error' ? 'retry-generation' : '' });
    $('#round-progress').innerHTML = Array.from({ length: scenario.totalRounds }, (_, i) => `<div class="progress-step ${i < scenario.rounds.length ? 'done' : ''} ${i === index ? 'current' : ''}"><span>${i < scenario.rounds.length ? '✓' : String(i + 1).padStart(2, '0')}</span><b>ROUND ${String(i + 1).padStart(2, '0')}</b></div>${i < scenario.totalRounds - 1 ? '<div class="progress-connector"></div>' : ''}`).join('');
    if (!scenario.rounds.length) { $('#room-layout').hidden = true; selectedResponse = null; $('#round-nav-count').textContent = `0/${scenario.totalRounds}`; return; }
    $('#room-layout').hidden = false;
    const round = scenario.rounds[index]; selectedResponse = round.responseId;
    $('#round-kicker').textContent = `ROUND ${String(round.round).padStart(2, '0')} · ${(round.title || 'THE RESPONSE').toUpperCase()}`; $('#round-title').textContent = round.round === 1 ? 'The move meets the world.' : 'One response changes the next.'; $('#round-stage').textContent = round.round === 1 ? 'FIRST-ORDER REACTIONS' : 'SECOND-ORDER EFFECTS';
    $('#round-intro').innerHTML = `<span class="intro-mark">✳</span><span>Your move — <b>${escapeHtml(scenario.move)}</b> — is being considered against <b>${escapeHtml(scenario.actors.length)} actor perspectives</b>. These are hypotheses generated by the ${scenario.mode === 'ai' ? 'configured model' : 'demo logic'}.</span>`;
    $('#actor-reactions').innerHTML = round.reactions.map((reaction, i) => `<article class="reaction-card ${reaction.side}"><div class="reaction-card-top"><span class="actor-avatar ${reaction.side}">${escapeHtml(reaction.actorName.split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase())}</span><div class="reaction-actor"><b>${escapeHtml(reaction.actorName)}</b><span>${escapeHtml(reaction.category)} <i>·</i> ${reaction.side === 'external' ? 'Outside' : 'Inside'}</span></div><span class="uncertainty-tag">UNCERTAINTY: ${reaction.uncertainty.toUpperCase()}</span></div><p class="reaction-copy">${escapeHtml(reaction.reaction)}</p><div class="reaction-detail"><span class="detail-icon">↳</span><span><b>Why this could happen</b>${escapeHtml(reaction.rationale)}</span></div><div class="reaction-footer"><span class="hypothesis-pill">◈ ${scenario.mode === 'ai' ? 'AI-GENERATED HYPOTHESIS' : 'SYNTHETIC HYPOTHESIS'}</span><button class="why-button" data-reaction="${i}">Details <span>⌄</span></button></div><div class="reaction-extra" hidden>Interest: ${escapeHtml(reaction.interest || 'Not specified')}<br>Alternative: ${escapeHtml(reaction.alternativeReaction || 'No alternative generated.')}<br>Impacts: ${escapeHtml((reaction.impacts || []).map(item => `${item.area} (${item.direction})`).join('; ') || reaction.impact || 'Not specified')}<br>Uncertainty is ${escapeHtml(reaction.uncertainty.toLowerCase())}; validate with relevant evidence.</div></article>`).join('');
    $('#chain-flow').innerHTML = round.chain.map((node, i) => `<div class="chain-node"><span class="chain-node-number">${String(i + 1).padStart(2, '0')}</span><b>${escapeHtml(node.actor)}</b><p>${escapeHtml(node.event)}</p></div>${i < round.chain.length - 1 ? '<span class="chain-arrow">→</span>' : ''}`).join('');
    $('#world-update-title').textContent = `Round ${round.round}: ${round.title}.`; $('#world-update-copy').textContent = round.worldUpdate;
    $('#response-options').innerHTML = round.responseOptions.map(option => `<button type="button" class="response-option ${option.tone} ${selectedResponse === option.id ? 'selected' : ''}" data-response="${option.id}" aria-pressed="${selectedResponse === option.id}"><span class="response-radio">${selectedResponse === option.id ? '✓' : ''}</span><span class="response-option-copy"><b>${escapeHtml(option.title)}</b><small>${escapeHtml(option.description)}</small></span><span class="response-chevron">→</span></button>`).join('');
    const finalRound = index === scenario.totalRounds - 1; $('#advance-round').disabled = !selectedResponse || loading || scenario.status === 'error'; $('#advance-round').innerHTML = finalRound ? 'Finish and compare paths <span class="button-arrow">→</span>' : `Carry this response into round ${String(round.round + 1).padStart(2, '0')} <span class="button-arrow">→</span>`;
    const state = round.worldState || scenario.currentWorld;
    $('#world-state-list').innerHTML = Object.entries(state).map(([key, value]) => `<div class="state-item"><span class="state-indicator ${/unexamined|unverified|needs|untested/i.test(value) ? 'amber' : 'green'}"></span><span>${keySignalName(key)}</span><b>${escapeHtml(value)}</b></div>`).join('');
    $('#assumptions-list').innerHTML = scenario.assumptions.slice(0, 3).map((item, i) => `<div class="assumption-line"><span>${String(i + 1).padStart(2, '0')}</span><p>${escapeHtml(item)}</p></div>`).join('');
    $('#round-nav-count').textContent = `${scenario.rounds.length}/${scenario.totalRounds}`;
  }
  function handleResponse(event) { const button = event.target.closest('[data-response]'); if (!button || scenario.status === 'generating' || scenario.status === 'generatingNext' || scenario.status === 'error') return; const round = scenario.rounds[scenario.rounds.length - 1]; M.selectResponse(round, button.dataset.response); selectedResponse = button.dataset.response; scenario.status = 'running'; save(); renderRoom(); }
  async function generateRoundFromModel(roundIndex) {
    scenario.status = roundIndex === 0 ? 'generating' : 'generatingNext'; scenario.lastError = ''; save(); renderRoom();
    try {
      const round = await callApi('/api/simulation/round', { scenario, roundIndex });
      scenario.rounds.push(round); scenario.currentWorld = round.worldState; scenario.status = 'running'; scenario.lastError = ''; save(); renderHome(); renderRoom();
    } catch (error) {
      scenario.status = 'error'; scenario.lastError = error.message; save(); renderRoom();
    }
  }
  async function advanceRound() {
    const index = scenario.rounds.length - 1; const round = scenario.rounds[index]; if (!round.responseId) { showToast('Choose a company response first.'); return; }
    if (index === scenario.totalRounds - 1) { scenario.status = 'complete'; save(); renderHome(); go('compare'); return; }
    if (scenario.mode === 'ai') { await generateRoundFromModel(scenario.rounds.length); window.scrollTo({ top: 0, behavior: 'smooth' }); }
    else { M.advance(scenario); save(); renderRoom(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
  }
  const DIMENSIONS = ['Objective', 'Customer response', 'Financial pressure', 'Operational load', 'Regulatory exposure', 'Execution complexity', 'Key uncertainty'];
  async function renderCompare() {
    renderCounterfactual();
    const status = $('#compare-status');
    ['A','B','C'].forEach((path, i) => { $(`#path-label-${path}`).textContent = scenario.caseId === 'vireon' ? V.comparisonLabels[i] : ['Proceed as proposed', 'Stage a guarded pilot', 'Wait and learn first'][i]; });
    if (scenario.mode === 'ai') {
      if (!scenario.comparison) {
        $('#compare-body').innerHTML = '';
        showModelStatus(status, { loading: true, message: 'Comparing alternatives against the same actors, assumptions, and round history…' });
        try { scenario.comparison = await callApi('/api/simulation/compare', { scenario }); save(); }
        catch (error) { showModelStatus(status, { message: error.message, retryId: 'retry-comparison' }); return; }
      }
      showModelStatus(status);
      $('#compare-body').innerHTML = scenario.comparison.rows.map(row => `<tr><th>${escapeHtml(row.dimension)}</th><td>${escapeHtml(row.A)}</td><td>${escapeHtml(row.B)}</td><td>${escapeHtml(row.C)}</td></tr>`).join('');
      $('#compare-question').textContent = scenario.comparison.question;
      $('#compare-rationale').textContent = scenario.comparison.rationale;
      renderCounterfactual(); return;
    }
    showModelStatus(status);
    $('#compare-body').innerHTML = DIMENSIONS.map(dimension => `<tr><th>${escapeHtml(dimension)}</th>${['A', 'B', 'C'].map(path => `<td>${escapeHtml(scenario.caseId === 'vireon' ? V.comparisonValue(path, dimension) : M.qualitativeFor(path, dimension, scenario.rounds))}</td>`).join('')}</tr>`).join('');
    const chosen = scenario.rounds.map(round => round.responseTitle).filter(Boolean);
    if (scenario.caseId === 'vireon') { $('#compare-question').textContent = 'What evidence would justify the full €6M SEA commitment rather than a gated rollout or US alternative?'; $('#compare-rationale').textContent = `Path rehearsed: ${chosen.join(' → ')}. Capital allocation and immediate US recovery are separate decisions; no assembly cost or guaranteed tariff relief is assumed.`; return; }
    $('#compare-question').textContent = chosen.includes('Pause and learn first') ? 'Which unknown is valuable enough to justify waiting?' : chosen.includes('Commit to the full move') ? 'What evidence would justify this level of commitment?' : 'What pilot result would justify scaling or stopping?';
    $('#compare-rationale').textContent = `The rehearsal explored ${chosen.length ? chosen.join(' → ').toLowerCase() : 'several company response options'}. Use the three paths to test where the team wants a learning gate, where it can accept exposure, and what evidence would change its pace.`;
  }
  async function renderBrief() {
    const status = $('#brief-status');
    let aiBrief = null;
    if (scenario.mode === 'ai') {
      if (!scenario.aiBrief) {
        $('#brief-document').innerHTML = '';
        showModelStatus(status, { loading: true, message: 'Preparing the brief from the generated rounds…' });
        try { scenario.aiBrief = await callApi('/api/simulation/brief', { scenario }); save(); }
        catch (error) { showModelStatus(status, { message: error.message, retryId: 'retry-brief' }); return; }
      }
      aiBrief = scenario.aiBrief; showModelStatus(status);
    } else showModelStatus(status);
    const brief = M.buildBrief(scenario);
    if (aiBrief) Object.assign(brief, aiBrief, { caveat: 'Model-generated scenario analysis based only on the information entered and this rehearsal. No external research was used; validate assumptions before acting.' });
    if (scenario.caseId === 'vireon') { const grounded = V.caseBrief(scenario); brief.signals = grounded.signals; brief.caveat = grounded.caveat; }
    const list = items => `<ul>${items.map(item => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
    $('#brief-document').innerHTML = `<div class="document-top"><span class="document-brand"><span class="brand-mark small">a</span> ATENOS / DECISION BRIEF · ${scenario.mode === 'ai' ? 'MODEL-GENERATED' : 'DEMO'}</span><span class="document-date">${new Intl.DateTimeFormat(undefined, { dateStyle: 'long' }).format(new Date())}</span></div><div class="document-title"><div class="eyebrow muted">STRATEGIC RESPONSE SIMULATION · ${brief.completedRounds} ROUNDS</div><h2>${escapeHtml(brief.title)}</h2><div class="document-meta"><span>OBJECTIVE</span><b>${escapeHtml(brief.objective)}</b><span>HORIZON</span><b>${escapeHtml(brief.horizon)}</b></div></div><div class="document-callout"><span>✳</span><div><b>Decision to strengthen</b><p>${escapeHtml(brief.summary || 'Rehearse how the world around the company — and the company itself — might respond before committing to the move.')}</p></div></div><div class="brief-section-grid"><section class="brief-section"><div class="brief-section-label"><span>01</span> RESPONSE PATH REHEARSED</div>${list(brief.selectedResponses.length ? brief.selectedResponses : ['No company response selected yet.'])}</section><section class="brief-section"><div class="brief-section-label"><span>02</span> KEY RISKS</div>${list(brief.risks)}</section><section class="brief-section"><div class="brief-section-label"><span>03</span> OPPORTUNITIES</div>${list(brief.opportunities)}</section><section class="brief-section"><div class="brief-section-label"><span>04</span> CONTINGENCIES</div>${list(brief.contingencies)}</section><section class="brief-section"><div class="brief-section-label"><span>05</span> DECISION POINTS</div>${list(brief.decisionPoints)}</section><section class="brief-section"><div class="brief-section-label"><span>06</span> SIGNALS TO WATCH</div>${list(brief.signals)}</section></div><div class="brief-section assumptions-brief"><div class="brief-section-label"><span>◈</span> ASSUMPTIONS & LIMITS</div>${list(brief.assumptions)}<p class="brief-caveat">${escapeHtml(brief.caveat)}</p></div><div class="document-bottom"><span>ATENOS · SCENARIOS FOR BETTER QUESTIONS, NOT CERTAINTY</span><span>PREPARED FOR A LEADERSHIP WORKSHOP</span></div>`;
  }
  function renderCounterfactual() {
    const body = $('#counterfactual-body'); const cf = scenario.counterfactual;
    if (!cf) { body.innerHTML = ''; showModelStatus($('#cf-status')); return; }
    body.innerHTML = CF.renderComparison(CF.compareBranches(cf.branches));
  }
  async function runCounterfactual() {
    if (scenario.rounds.length < 1) { showToast('Run the primary rehearsal first.'); return; }
    const status = $('#cf-status'); const base = { ...scenario, initialWorld: scenario.caseId === 'vireon' ? V.createCaseScenario().currentWorld : { customerConfidence: 'Unexamined', competitivePressure: 'Unexamined', deliveryReadiness: 'Unexamined', regulatoryClarity: 'Unexamined' } };
    const branches = CF.createBranches(base);
    scenario.counterfactual = { branches, createdAt: new Date().toISOString() }; renderCounterfactual();
    const gen = scenario.mode === 'ai' ? (s, i) => callApi('/api/simulation/round', { scenario: s, roundIndex: i }) : (s, i) => M.generateRound(s, i);
    showModelStatus(status, { loading: true, message: scenario.mode === 'ai' ? 'Simulating three independent branches with the model…' : 'Simulating three independent branches…' });
    await Promise.all(branches.map(b => CF.runBranch(b, gen)));
    const failed = branches.filter(b => b.status === 'error');
    showModelStatus(status, failed.length ? { message: `${failed.length} branch(es) failed. Run again to retry.` } : {});
    save(); renderCounterfactual();
  }
  async function retryComparison() { scenario.comparison = null; scenario.status = 'complete'; save(); await renderCompare(); }
  async function retryBrief() { scenario.aiBrief = null; await renderBrief(); }
  async function restart() {
    const confirmed = window.confirm('Restart this rehearsal from round one? Your current round choices will be cleared.'); if (!confirmed) return;
    scenario.rounds = []; scenario.comparison = null; scenario.counterfactual = null; scenario.aiBrief = null; scenario.status = scenario.mode === 'ai' ? 'generating' : 'running';
    scenario.currentWorld = { customerConfidence: 'Unexamined', competitivePressure: 'Unexamined', deliveryReadiness: 'Unexamined', regulatoryClarity: 'Unexamined' };
    selectedResponse = null; save();
    if (scenario.mode === 'ai') await generateRoundFromModel(0);
    else { scenario.rounds = [M.generateRound(scenario, 0)]; save(); renderRoom(); }
    showToast('Rehearsal restarted from round one.');
  }

  document.addEventListener('click', event => {
    const nav = event.target.closest('[data-view]'); if (nav) { go(nav.dataset.view); return; }
    const destination = event.target.closest('[data-go]'); if (destination) { go(destination.dataset.go); return; }
    if (event.target.closest('#start-vireon') || event.target.closest('#preview-case')) { startVireon(); return; }
    if (event.target.closest('#start-sample') || event.target.closest('#open-sample')) { startSample(); return; }
    if (event.target.closest('#add-actor')) { const current = readActors(); current.push({ id: `actor-${Date.now()}`, name: '', side: 'external', category: 'Stakeholder', interest: '' }); renderActorEditor(current); const inputs = $$('.actor-name-input', $('#actor-editor')); inputs[inputs.length - 1].focus(); return; }
    const remove = event.target.closest('.remove-actor'); if (remove) { const current = readActors(); if (current.length <= 2) { showToast('A simulation needs at least two actors.'); return; } const row = remove.closest('.actor-edit-row'); renderActorEditor(current.filter(a => a.id !== row.dataset.actorId)); return; }
    if (event.target.closest('#advance-round')) { advanceRound(); return; }
    if (event.target.closest('#retry-generation')) { generateRoundFromModel(scenario.rounds.length); return; }
    if (event.target.closest('#run-counterfactual')) { runCounterfactual(); return; }
    if (event.target.closest('#retry-comparison')) { retryComparison(); return; }
    if (event.target.closest('#retry-brief')) { retryBrief(); return; }
    if (event.target.closest('#restart-simulation')) { restart(); return; }
    if (event.target.closest('#print-brief')) { window.print(); return; }
    const why = event.target.closest('.why-button'); if (why) { const card = why.closest('.reaction-card'); const detail = $('.reaction-extra', card); detail.hidden = !detail.hidden; why.innerHTML = detail.hidden ? 'Details <span>⌄</span>' : 'Hide details <span>⌃</span>'; return; }
    const response = event.target.closest('[data-response]'); if (response) handleResponse(event);
  });
  $('#scenario-form').addEventListener('submit', setupToRoom);
  document.addEventListener('change', event => { if (event.target.matches('#scenario-preset')) { fillSetup(event.target.value === 'vireon' ? V.createCaseScenario() : M.createScenario()); return; } if (event.target.matches('.actor-side-input')) { const actors = readActors(); renderActorEditor(actors); } });
  fillSetup(scenario); renderHome(); renderModeLabel();
})();
