const STORAGE_KEY = 'memorytrail-v18-tours';
const DRAFT_KEY = 'memorytrail-v18-draft';
const DEFAULT_CENTER = [60.39299, 5.32415];

const state = {
  screen: 'home',
  editorMap: null,
  playerMap: null,
  editorMarkers: [],
  previewMarker: null,
  previewCircle: null,
  selectedLatLng: null,
  stops: [],
  editingTourId: null,
  currentMedia: null,
  playingTour: null,
  playingIndex: 0,
  arrived: false,
  playerStopMarker: null,
  playerCircle: null,
  playerUserMarker: null,
};

const $ = (id) => document.getElementById(id);
document.addEventListener('DOMContentLoaded', init);

function init() {
  bindHome();
  bindEditor();
  bindLibrary();
  bindPlayer();
  renderCountdown();
  renderDraftButton();
  renderContentFields();
  renderUnlockFields();
  renderLibrary();
}

function bindHome() {
  $('newTourBtn').addEventListener('click', startNewTour);
  $('generateBtn').addEventListener('click', () => alert('Neste steg: AI-generert tur.'));
  $('libraryBtn').addEventListener('click', () => showScreen('library'));
  $('resumeDraftBtn').addEventListener('click', resumeDraft);
}

function bindEditor() {
  $('backHomeBtn').addEventListener('click', () => showScreen('home'));
  $('saveTourBtn').addEventListener('click', saveCurrentTour);
  $('openLibraryBtn').addEventListener('click', () => showScreen('library'));
  $('tourTitle').addEventListener('input', autoSaveDraft);

  $('contentType').addEventListener('change', renderContentFields);
  $('unlockType').addEventListener('change', renderUnlockFields);
  $('stopRadius').addEventListener('change', drawPreviewSelection);

  $('closeModalBtn').addEventListener('click', closeStopModal);
  $('cancelStopBtn').addEventListener('click', closeStopModal);
  $('saveStopBtn').addEventListener('click', saveStopFromModal);
}

function bindLibrary() {
  $('backFromLibraryBtn').addEventListener('click', () => showScreen('home'));
  $('copyShareBtn').addEventListener('click', async () => {
    const text = $('shareText').value.trim();
    if (!text) return alert('Ingen delingsdata å kopiere ennå.');
    try {
      await navigator.clipboard.writeText(text);
      alert('Kopiert.');
    } catch {
      $('shareText').select();
      document.execCommand('copy');
      alert('Kopiert.');
    }
  });
  $('downloadShareBtn').addEventListener('click', downloadShareFile);
  $('importTextBtn').addEventListener('click', () => importSharedTour($('shareText').value.trim()));
  $('importFileInput').addEventListener('change', handleImportFile);
}

function bindPlayer() {
  $('backFromPlayerBtn').addEventListener('click', () => showScreen('library'));
  $('locateBtn').addEventListener('click', locateUser);
  $('simulateBtn').addEventListener('click', () => arriveAtCurrentStop(true));
  $('playAgainBtn').addEventListener('click', restartCurrentTour);
}

function showScreen(screen) {
  state.screen = screen;
  document.querySelectorAll('.screen').forEach(el => el.classList.remove('active'));
  $(`screen-${screen}`).classList.add('active');
  if (screen === 'editor') initEditorMap();
  if (screen === 'library') renderLibrary();
  if (screen === 'player') initPlayerMap();
}

function renderCountdown() {
  const target = new Date();
  target.setMonth(4);
  target.setDate(15);
  const now = new Date();
  if (target < now) target.setFullYear(target.getFullYear() + 1);
  const diff = Math.ceil((target - now) / 86400000);
  $('countdownText').textContent = `Bursdag Madeleine - ${diff} dager`;
}

function renderDraftButton() {
  $('resumeDraftBtn').classList.toggle('hidden', !loadDraft());
}

function startNewTour() {
  state.stops = [];
  state.editingTourId = null;
  state.currentMedia = null;
  $('tourTitle').value = '';
  $('stopCount').textContent = '0';
  setSaveState('Ikke lagret');
  saveDraft();
  showScreen('editor');
  redrawEditorStops();
}

function resumeDraft() {
  const draft = loadDraft();
  if (!draft) return;
  loadTourIntoEditor(draft, true);
}

function initEditorMap() {
  if (!state.editorMap) {
    state.editorMap = L.map('editorMap').setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.editorMap);
    state.editorMap.on('click', (e) => {
      state.selectedLatLng = e.latlng;
      drawPreviewSelection();
      openStopModal();
    });
  }
  setTimeout(() => state.editorMap.invalidateSize(), 80);
  redrawEditorStops();
}

function drawPreviewSelection() {
  clearPreview();
  if (!state.selectedLatLng || !state.editorMap) return;
  const radius = Number($('stopRadius').value || 40);
  state.previewMarker = L.marker(state.selectedLatLng).addTo(state.editorMap);
  state.previewCircle = L.circle(state.selectedLatLng, {
    radius,
    color: '#f07b18',
    fillColor: '#f07b18',
    fillOpacity: 0.15
  }).addTo(state.editorMap);
}

function clearPreview() {
  if (state.previewMarker) state.editorMap?.removeLayer(state.previewMarker);
  if (state.previewCircle) state.editorMap?.removeLayer(state.previewCircle);
  state.previewMarker = null;
  state.previewCircle = null;
}

function openStopModal() {
  $('pickedCoords').textContent = `${state.selectedLatLng.lat.toFixed(5)}, ${state.selectedLatLng.lng.toFixed(5)}`;
  $('stopTitleInput').value = `Stopp ${state.stops.length + 1}`;
  $('contentType').value = 'video';
  $('unlockType').value = 'photo';
  $('stopRadius').value = '40';
  state.currentMedia = null;
  renderContentFields();
  renderUnlockFields();
  $('stopModal').classList.remove('hidden');
}

function closeStopModal() {
  $('stopModal').classList.add('hidden');
  state.selectedLatLng = null;
  state.currentMedia = null;
  clearPreview();
}

function renderContentFields() {
  const wrap = $('contentFields');
  const type = $('contentType').value;
  if (type === 'video') {
    wrap.innerHTML = `
      <label class="field"><span>Tekst til video</span><textarea id="contentText" rows="3" placeholder="F.eks. Gå til husken vi alltid bruker."></textarea></label>
      <label class="field"><span>Velg video</span><input id="contentFile" type="file" accept="video/*"></label>
      <div id="mediaPreview" class="media-preview muted">Ingen video valgt ennå.</div>`;
  } else if (type === 'image') {
    wrap.innerHTML = `
      <label class="field"><span>Bildetekst</span><textarea id="contentText" rows="3" placeholder="F.eks. Se godt på dette stedet."></textarea></label>
      <label class="field"><span>Velg bilde</span><input id="contentFile" type="file" accept="image/*"></label>
      <div id="mediaPreview" class="media-preview muted">Ingen bilde valgt ennå.</div>`;
  } else if (type === 'riddle') {
    wrap.innerHTML = `
      <label class="field"><span>Gåte</span><textarea id="contentText" rows="4" placeholder="Skriv gåten her."></textarea></label>
      <label class="field"><span>Riktig svar</span><input id="riddleAnswer" type="text" placeholder="F.eks. huske"></label>`;
  } else {
    wrap.innerHTML = `
      <label class="field"><span>Historie</span><textarea id="contentText" rows="5" placeholder="Skriv en historie eller et minne om stedet."></textarea></label>`;
  }
  const fileInput = $('contentFile');
  if (fileInput) {
    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) {
        state.currentMedia = null;
        renderMediaPreview();
        return;
      }
      state.currentMedia = {
        name: file.name,
        mime: file.type,
        dataUrl: await fileToDataUrl(file)
      };
      renderMediaPreview();
    });
  }
  renderMediaPreview();
}

function renderMediaPreview() {
  const preview = $('mediaPreview');
  if (!preview) return;
  if (!state.currentMedia) {
    preview.classList.add('muted');
    preview.innerHTML = 'Ingen fil valgt ennå.';
    return;
  }
  preview.classList.remove('muted');
  if (state.currentMedia.mime.startsWith('image/')) {
    preview.innerHTML = `<img src="${state.currentMedia.dataUrl}" alt=""><div>${escapeHtml(state.currentMedia.name)}</div>`;
  } else {
    preview.innerHTML = `<video controls src="${state.currentMedia.dataUrl}"></video><div>${escapeHtml(state.currentMedia.name)}</div>`;
  }
}

function renderUnlockFields() {
  const wrap = $('unlockFields');
  const type = $('unlockType').value;
  if (type === 'photo') {
    wrap.innerHTML = `<p class="muted">Når stoppet er åpnet, må brukeren ta eller laste opp et bilde for å gå videre.</p>`;
  } else if (type === 'answer') {
    wrap.innerHTML = `<label class="field"><span>Riktig svar for å gå videre</span><input id="unlockAnswer" type="text" placeholder="F.eks. huske"></label>`;
  } else {
    wrap.innerHTML = `<p class="muted">Når stoppet er åpnet, går turen automatisk videre.</p>`;
  }
}

function saveStopFromModal() {
  if (!state.selectedLatLng) return alert('Velg sted på kartet først.');
  const contentType = $('contentType').value;
  const unlockType = $('unlockType').value;
  const stop = {
    id: cryptoRandomId(),
    title: $('stopTitleInput').value.trim() || `Stopp ${state.stops.length + 1}`,
    lat: state.selectedLatLng.lat,
    lng: state.selectedLatLng.lng,
    radius: Number($('stopRadius').value || 40),
    contentType,
    unlockType,
    text: $('contentText')?.value?.trim() || '',
    media: state.currentMedia ? {...state.currentMedia} : null,
    riddleAnswer: $('riddleAnswer')?.value?.trim() || '',
    unlockAnswer: $('unlockAnswer')?.value?.trim() || ''
  };

  if ((contentType === 'video' || contentType === 'image') && !stop.media) return alert('Velg video eller bilde først.');
  if (contentType === 'riddle' && !stop.riddleAnswer) return alert('Skriv riktig svar på gåten.');
  if (unlockType === 'answer' && !stop.unlockAnswer) return alert('Skriv inn svaret som skal låse opp neste stopp.');

  state.stops.push(stop);
  $('stopCount').textContent = String(state.stops.length);
  redrawEditorStops();
  renderStopsList();
  closeStopModal();
  saveDraft();
  setSaveState('Utkast lagret');
}

function redrawEditorStops() {
  if (!state.editorMap) return;
  state.editorMarkers.forEach(item => {
    state.editorMap.removeLayer(item.marker);
    state.editorMap.removeLayer(item.circle);
  });
  state.editorMarkers = [];
  state.stops.forEach((stop, index) => {
    const marker = L.marker([stop.lat, stop.lng]).addTo(state.editorMap).bindPopup(`<strong>${escapeHtml(stop.title)}</strong><br>Stopp ${index+1}`);
    const circle = L.circle([stop.lat, stop.lng], {
      radius: stop.radius,
      color: '#f07b18',
      fillColor: '#f07b18',
      fillOpacity: 0.08
    }).addTo(state.editorMap);
    state.editorMarkers.push({marker, circle});
  });
  if (state.stops.length) {
    const bounds = L.latLngBounds(state.stops.map(s => [s.lat, s.lng]));
    state.editorMap.fitBounds(bounds.pad(0.18));
  }
}

function renderStopsList() {
  const el = $('stopsList');
  if (!state.stops.length) {
    el.className = 'empty';
    el.textContent = 'Ingen stopp ennå.';
    return;
  }
  el.className = '';
  el.innerHTML = state.stops.map((stop, index) => `
    <div class="stop-row">
      <div class="row-title">${index+1}. ${escapeHtml(stop.title)}</div>
      <div class="row-meta">${labelForContent(stop.contentType)} · ${labelForUnlock(stop.unlockType)} · ${stop.radius}m</div>
      <div class="row-actions">
        <button class="mini-btn" onclick="removeStop('${stop.id}')">Slett</button>
      </div>
    </div>
  `).join('');
}
window.removeStop = function(id) {
  state.stops = state.stops.filter(s => s.id !== id);
  $('stopCount').textContent = String(state.stops.length);
  redrawEditorStops();
  renderStopsList();
  saveDraft();
  setSaveState('Utkast lagret');
}

function saveCurrentTour() {
  const title = $('tourTitle').value.trim();
  if (!title) return alert('Gi turen et navn først.');
  if (!state.stops.length) return alert('Legg til minst ett stopp først.');
  const tours = loadTours();
  const id = state.editingTourId || cryptoRandomId();
  const tour = { id, title, stops: structuredClone(state.stops), updatedAt: new Date().toISOString() };
  const index = tours.findIndex(t => t.id === id);
  if (index >= 0) tours[index] = tour; else tours.unshift(tour);
  saveTours(tours);
  state.editingTourId = id;
  clearDraft();
  setSaveState('Lagret');
  renderDraftButton();
  renderLibrary();
  showScreen('library');
  $('shareText').value = serializeTour(tour);
}

function loadTourIntoEditor(tour, fromDraft = false) {
  state.editingTourId = fromDraft ? null : tour.id;
  state.stops = structuredClone(tour.stops || []);
  $('tourTitle').value = tour.title || '';
  $('stopCount').textContent = String(state.stops.length);
  renderStopsList();
  showScreen('editor');
  redrawEditorStops();
  setSaveState(fromDraft ? 'Utkast' : 'Lagret');
}

function renderLibrary() {
  const el = $('tourList');
  const tours = loadTours();
  if (!tours.length) {
    el.className = 'empty';
    el.textContent = 'Ingen lagrede turer ennå.';
    return;
  }
  el.className = '';
  el.innerHTML = tours.map(tour => `
    <div class="tour-row">
      <div class="row-title">${escapeHtml(tour.title)}</div>
      <div class="row-meta">${tour.stops.length} stopp · lagret ${formatDate(tour.updatedAt)}</div>
      <div class="row-actions">
        <button class="mini-btn" onclick="editTour('${tour.id}')">Åpne</button>
        <button class="mini-btn" onclick="playTour('${tour.id}')">Bruk tur</button>
        <button class="mini-btn" onclick="shareTour('${tour.id}')">Del</button>
        <button class="mini-btn" onclick="deleteTour('${tour.id}')">Slett</button>
      </div>
    </div>
  `).join('');
}
window.editTour = function(id) {
  const tour = loadTours().find(t => t.id === id);
  if (tour) loadTourIntoEditor(tour);
}
window.playTour = function(id) {
  const tour = loadTours().find(t => t.id === id);
  if (!tour) return;
  state.playingTour = structuredClone(tour);
  state.playingIndex = 0;
  state.arrived = false;
  showScreen('player');
  renderPlayer();
}
window.shareTour = function(id) {
  const tour = loadTours().find(t => t.id === id);
  if (!tour) return;
  $('shareText').value = serializeTour(tour);
  showScreen('library');
  alert('Delingsdata er klare under "Del / importer tur".');
}
window.deleteTour = function(id) {
  if (!confirm('Slette denne turen?')) return;
  saveTours(loadTours().filter(t => t.id !== id));
  renderLibrary();
}

function downloadShareFile() {
  const text = $('shareText').value.trim();
  if (!text) return alert('Ingen delingsdata å laste ned.');
  const blob = new Blob([text], {type: 'application/json'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `memorytrail-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

function handleImportFile(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => importSharedTour(String(reader.result || ''));
  reader.readAsText(file);
  e.target.value = '';
}

function importSharedTour(text) {
  if (!text) return alert('Lim inn eller velg en tur først.');
  try {
    const parsed = deserializeTour(text);
    const tours = loadTours();
    const copy = { ...parsed, id: cryptoRandomId(), updatedAt: new Date().toISOString(), title: `${parsed.title} (importert)` };
    tours.unshift(copy);
    saveTours(tours);
    renderLibrary();
    alert('Tur importert.');
  } catch (err) {
    alert('Kunne ikke importere turen.');
  }
}

function initPlayerMap() {
  if (!state.playerMap) {
    state.playerMap = L.map('playerMap').setView(DEFAULT_CENTER, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap'
    }).addTo(state.playerMap);
  }
  setTimeout(() => state.playerMap.invalidateSize(), 80);
}

function renderPlayer() {
  if (!state.playingTour) return;
  $('playerTitle').textContent = state.playingTour.title;
  $('donePanel').classList.add('hidden');
  $('unlockPanel').classList.remove('hidden');
  const stop = state.playingTour.stops[state.playingIndex];
  $('playerProgress').textContent = `Stopp ${state.playingIndex + 1} av ${state.playingTour.stops.length}`;
  $('stopTitleView').textContent = stop.title;
  $('distanceText').textContent = 'Gå til stedet for å låse opp innholdet.';
  $('arrivalBanner').classList.add('hidden');
  $('contentBox').innerHTML = 'Innholdet vises når du er innenfor sonen.';
  renderUnlockBox(stop, false);
  drawPlayerStop(stop);
}

function drawPlayerStop(stop) {
  if (state.playerStopMarker) state.playerMap.removeLayer(state.playerStopMarker);
  if (state.playerCircle) state.playerMap.removeLayer(state.playerCircle);
  state.playerStopMarker = L.marker([stop.lat, stop.lng]).addTo(state.playerMap);
  state.playerCircle = L.circle([stop.lat, stop.lng], {
    radius: stop.radius,
    color: '#f07b18',
    fillColor: '#f07b18',
    fillOpacity: 0.1
  }).addTo(state.playerMap);
  state.playerMap.setView([stop.lat, stop.lng], 15);
}

function locateUser() {
  if (!navigator.geolocation) return alert('Posisjon støttes ikke her.');
  navigator.geolocation.getCurrentPosition((pos) => {
    const latlng = [pos.coords.latitude, pos.coords.longitude];
    if (state.playerUserMarker) state.playerMap.removeLayer(state.playerUserMarker);
    state.playerUserMarker = L.marker(latlng).addTo(state.playerMap);
    const stop = state.playingTour.stops[state.playingIndex];
    const dist = metersBetween(latlng[0], latlng[1], stop.lat, stop.lng);
    $('distanceText').textContent = `${Math.round(dist)} meter til stoppet.`;
    if (dist <= stop.radius) arriveAtCurrentStop();
  }, () => alert('Fikk ikke posisjonen din.'));
}

function arriveAtCurrentStop(force = false) {
  if (!state.playingTour) return;
  const stop = state.playingTour.stops[state.playingIndex];
  state.arrived = true;
  $('arrivalBanner').classList.remove('hidden');
  $('distanceText').textContent = force ? 'Simulert ankomst.' : 'Du er innenfor sonen.';
  $('contentBox').innerHTML = renderStopContent(stop);
  renderUnlockBox(stop, true);
}

function renderStopContent(stop) {
  let html = '';
  if (stop.text) html += `<p>${escapeHtml(stop.text).replace(/\n/g,'<br>')}</p>`;
  if (stop.contentType === 'image' && stop.media) html += `<img src="${stop.media.dataUrl}" alt="">`;
  if (stop.contentType === 'video' && stop.media) html += `<video controls src="${stop.media.dataUrl}"></video>`;
  if (stop.contentType === 'riddle') html += `<p><strong>Gåte:</strong> ${escapeHtml(stop.text)}</p>`;
  return html || '<p>Ingen detaljer.</p>';
}

function renderUnlockBox(stop, unlocked) {
  const box = $('unlockBox');
  if (!unlocked) {
    box.innerHTML = '<p class="muted">Fullfør stoppet for å gå videre.</p>';
    return;
  }
  if (stop.unlockType === 'photo') {
    box.innerHTML = `
      <label class="field"><span>Ta eller velg bilde</span><input id="proofFile" type="file" accept="image/*"></label>
      <button class="mini-btn primary" id="proofBtn">Gå til neste sted</button>`;
    $('proofBtn').addEventListener('click', () => {
      if (!$('proofFile').files?.length) return alert('Velg et bilde først.');
      nextStop();
    });
  } else if (stop.unlockType === 'answer') {
    box.innerHTML = `
      <label class="field"><span>Skriv svar</span><input id="answerInput" type="text" placeholder="Svar her"></label>
      <button class="mini-btn primary" id="answerBtn">Sjekk svar</button>`;
    $('answerBtn').addEventListener('click', () => {
      const value = $('answerInput').value.trim().toLowerCase();
      if (value !== (stop.unlockAnswer || '').trim().toLowerCase()) return alert('Feil svar.');
      nextStop();
    });
  } else {
    box.innerHTML = `<button class="mini-btn primary" id="autoNextBtn">Neste sted</button>`;
    $('autoNextBtn').addEventListener('click', nextStop);
  }
}

function nextStop() {
  state.playingIndex += 1;
  if (state.playingIndex >= state.playingTour.stops.length) {
    $('unlockPanel').classList.add('hidden');
    $('donePanel').classList.remove('hidden');
    return;
  }
  renderPlayer();
}

function restartCurrentTour() {
  if (!state.playingTour) return;
  state.playingIndex = 0;
  renderPlayer();
}

function saveDraft() {
  const draft = {
    title: $('tourTitle').value.trim(),
    stops: structuredClone(state.stops)
  };
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  renderDraftButton();
}

function autoSaveDraft() {
  saveDraft();
  if (state.screen === 'editor') setSaveState('Utkast lagret');
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}

function loadTours() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveTours(tours) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(tours));
}

function setSaveState(text) {
  $('saveState').textContent = text;
}

function serializeTour(tour) {
  return JSON.stringify({ app: 'MemoryTrail', version: 18, tour }, null, 2);
}

function deserializeTour(text) {
  const parsed = JSON.parse(text);
  if (parsed.tour) return parsed.tour;
  return parsed;
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function cryptoRandomId() {
  return (crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(16).slice(2)}`);
}

function labelForContent(type) {
  return ({ video:'Video', image:'Bilde', riddle:'Gåte', story:'Historie' })[type] || type;
}
function labelForUnlock(type) {
  return ({ photo:'ta bilde', answer:'skriv svar', auto:'automatisk videre' })[type] || type;
}
function formatDate(v) {
  if (!v) return '';
  const d = new Date(v);
  return d.toLocaleString('no-NO', { day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit' });
}
function metersBetween(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const p1 = lat1 * Math.PI / 180, p2 = lat2 * Math.PI / 180;
  const d1 = (lat2-lat1) * Math.PI / 180;
  const d2 = (lon2-lon1) * Math.PI / 180;
  const a = Math.sin(d1/2)**2 + Math.cos(p1)*Math.cos(p2)*Math.sin(d2/2)**2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}
function escapeHtml(text='') {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
