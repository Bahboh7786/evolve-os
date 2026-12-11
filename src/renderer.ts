import './index.css';

const listEl = document.getElementById('clips') as HTMLUListElement;
const undoBtn = document.getElementById('undo') as HTMLButtonElement;
const redoBtn = document.getElementById('redo') as HTMLButtonElement;
const clearBtn = document.getElementById('clear') as HTMLButtonElement;
const devBtn = document.getElementById('dev') as HTMLButtonElement;
const menuBtn = document.getElementById('menu-btn') as HTMLButtonElement;
const menuDropdown = document.getElementById('menu-dropdown') as HTMLDivElement;
const searchInput = document.getElementById('search') as HTMLInputElement;
const addInput = document.getElementById('add-input') as HTMLInputElement;
const addBtn = document.getElementById('add-btn') as HTMLButtonElement;
const addRow = document.getElementById('add-row') as HTMLDivElement;
const imageList = document.getElementById('image-list') as HTMLUListElement;
const tabText = document.getElementById('tab-text') as HTMLButtonElement;
const tabImage = document.getElementById('tab-image') as HTMLButtonElement;
const launchTextBtn = document.getElementById('launch-text') as HTMLButtonElement;
const launchPaintBtn = document.getElementById('launch-paint') as HTMLButtonElement;
const customLaunchersEl = document.getElementById(
  'custom-launchers',
) as HTMLSpanElement;

const menuSave = document.getElementById('menu-save') as HTMLButtonElement;
const menuEdit = document.getElementById('menu-edit') as HTMLButtonElement;
const menuImport = document.getElementById('menu-import') as HTMLButtonElement;
const menuExport = document.getElementById('menu-export') as HTMLButtonElement;
const menuSettings = document.getElementById('menu-settings') as HTMLButtonElement;
const menuTray = document.getElementById('menu-tray') as HTMLButtonElement;

const overlay = document.getElementById('modal-overlay') as HTMLDivElement;
const editModal = document.getElementById('edit-modal') as HTMLDivElement;
const editTextarea = document.getElementById('edit-textarea') as HTMLTextAreaElement;
const editCancelBtn = document.getElementById('edit-cancel') as HTMLButtonElement;
const editSaveBtn = document.getElementById('edit-save') as HTMLButtonElement;
const settingsModal = document.getElementById('settings-modal') as HTMLDivElement;
const setAlwaysOnTop = document.getElementById('set-always-on-top') as HTMLInputElement;
const setHotkeyInput = document.getElementById('set-hotkey') as HTMLInputElement;
const setFileClick = document.getElementById('set-file-click') as HTMLSelectElement;
const setFileCtrl = document.getElementById('set-file-ctrl') as HTMLSelectElement;
const setOpacity = document.getElementById('set-opacity') as HTMLInputElement;
const setPoll = document.getElementById('set-poll') as HTMLInputElement;
const setTextEditor = document.getElementById(
  'set-text-editor',
) as HTMLSelectElement;
const nppRow = document.getElementById('npp-row') as HTMLDivElement;
const setNppPath = document.getElementById('set-npp-path') as HTMLInputElement;
const launchersList = document.getElementById(
  'launchers-list',
) as HTMLDivElement;
const addLauncherBtn = document.getElementById(
  'add-launcher-btn',
) as HTMLButtonElement;
const settingsCloseBtn = document.getElementById('settings-close') as HTMLButtonElement;
const toast = document.getElementById('toast') as HTMLDivElement;

let searchTerm = '';
let allClips: Clip[] = [];
let allImages: ImageItem[] = [];
let selectedId: number | null = null;
let selectedImageId: number | null = null;
let draggedId: number | null = null;
let toastTimer: number | null = null;
let activeTab: 'text' | 'image' = 'text';

function render(clips: Clip[]) {
  listEl.innerHTML = '';

  if (clips.length === 0) {
    listEl.innerHTML =
      '<li class="empty">Nothing copied yet — copy something to see it here.</li>';
    return;
  }

  for (const clip of clips) {
    const li = document.createElement('li');
    li.className = 'clip';
    if (clip.id === selectedId) li.classList.add('selected');
    li.title = clip.content;
    li.draggable = true;
    li.dataset.id = String(clip.id);

    if (clip.pinned) {
      const pin = document.createElement('span');
      pin.className = 'pin';
      pin.textContent = '📌';
      li.appendChild(pin);
    }

    const text = document.createElement('span');
    text.className = 'clip-text';
    text.textContent = clip.content;
    li.appendChild(text);

    const del = document.createElement('button');
    del.className = 'delete';
    del.textContent = '✕';
    del.title = 'Delete';
    del.addEventListener('click', (event) => {
      event.stopPropagation();
      removeClip(clip.id);
    });
    li.appendChild(del);

    li.addEventListener('click', () => {
      selectedId = clip.id;
      updateSelectionHighlight();
      copyClip(clip);
    });

    li.addEventListener('dragstart', (event) => {
      draggedId = clip.id;
      li.classList.add('dragging');
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', String(clip.id));
      }
    });

    li.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
    });

    li.addEventListener('drop', (event) => {
      event.preventDefault();
      if (draggedId === null || draggedId === clip.id) return;
      const rect = li.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      moveClip(draggedId, clip.id, after);
    });

    li.addEventListener('dragend', () => {
      li.classList.remove('dragging');
      draggedId = null;
    });

    listEl.appendChild(li);
  }
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatType(mime?: string): string {
  if (!mime) return '';
  return mime.split('/')[1]?.toUpperCase() ?? mime.toUpperCase();
}

function infoLine(text: string, muted: boolean): HTMLSpanElement {
  const span = document.createElement('span');
  span.className = muted ? 'info-line muted' : 'info-line';
  span.textContent = text;
  return span;
}

function renderImages(images: ImageItem[]) {
  imageList.innerHTML = '';

  if (images.length === 0) {
    imageList.innerHTML = '<li class="empty">No images copied yet.</li>';
    return;
  }

  for (const img of images) {
    const isFile = img.kind === 'file';
    const li = document.createElement('li');
    li.className = isFile ? 'media file' : 'media';
    if (img.id === selectedImageId) li.classList.add('selected');
    li.dataset.id = String(img.id);
    li.title = isFile ? 'Click to copy path' : 'Click to copy image';

    const thumb = document.createElement('img');
    thumb.className = isFile ? 'thumb small' : 'thumb';
    thumb.src = img.thumb;
    thumb.alt = '';
    li.appendChild(thumb);

    const info = document.createElement('div');
    info.className = 'media-info';
    if (isFile) {
      info.appendChild(infoLine(img.name ?? '', false));
      info.appendChild(infoLine(img.path ?? '', true));
      info.appendChild(infoLine(formatBytes(img.size ?? 0), true));
    } else {
      const meta =
        `${img.width} × ${img.height} · ${formatBytes(img.size ?? 0)}` +
        (img.mime ? ` · ${formatType(img.mime)}` : '');
      info.appendChild(infoLine(meta, false));
      if (img.url) info.appendChild(infoLine(img.url, true));
    }
    li.appendChild(info);

    const del = document.createElement('button');
    del.className = 'delete';
    del.textContent = '✕';
    del.title = 'Delete';
    del.addEventListener('click', (event) => {
      event.stopPropagation();
      removeImage(img.id);
    });
    li.appendChild(del);

    li.addEventListener('click', () => {
      selectedImageId = img.id;
      updateImageSelectionHighlight();
      copyImage(img.id);
    });

    imageList.appendChild(li);
  }
}

function updateSelectionHighlight() {
  listEl.querySelectorAll('.clip').forEach((el) => {
    el.classList.toggle(
      'selected',
      (el as HTMLElement).dataset.id === String(selectedId),
    );
  });
}

function updateImageSelectionHighlight() {
  imageList.querySelectorAll('.media').forEach((el) => {
    el.classList.toggle(
      'selected',
      (el as HTMLElement).dataset.id === String(selectedImageId),
    );
  });
}

async function copyClip(clip: Clip) {
  await window.evolveOS.copyClip(clip.id);
}

async function copyImage(id: number) {
  await window.evolveOS.copyImage(id);
}

async function removeClip(id: number) {
  await window.evolveOS.deleteClip(id);
  if (selectedId === id) selectedId = null;
  refresh();
}

async function removeImage(id: number) {
  await window.evolveOS.deleteImage(id);
  if (selectedImageId === id) selectedImageId = null;
  refresh();
}

async function addFromInput() {
  const value = addInput.value;
  if (!value.trim()) return;
  await window.evolveOS.addClip(value);
  addInput.value = '';
  refresh();
}

function moveClip(fromId: number, targetId: number, after: boolean) {
  window.evolveOS.moveClip(fromId, targetId, after).then(refresh);
}

async function refresh() {
  allClips = await window.evolveOS.getClips();
  allImages = await window.evolveOS.getImages();
  if (selectedId !== null && !allClips.some((c) => c.id === selectedId)) {
    selectedId = null;
  }
  if (
    selectedImageId !== null &&
    !allImages.some((i) => i.id === selectedImageId)
  ) {
    selectedImageId = null;
  }
  renderActive();
}

function renderActive() {
  if (activeTab === 'image') {
    renderImages(allImages);
    return;
  }
  const term = searchTerm.trim().toLowerCase();
  const filtered = term
    ? allClips.filter((clip) => clip.content.toLowerCase().includes(term))
    : allClips;
  render(filtered);
}

function setActiveTab(tab: 'text' | 'image') {
  activeTab = tab;
  tabText.classList.toggle('active', tab === 'text');
  tabImage.classList.toggle('active', tab === 'image');
  addRow.classList.toggle('hidden', tab !== 'text');
  listEl.classList.toggle('hidden', tab !== 'text');
  imageList.classList.toggle('hidden', tab !== 'image');
  renderActive();
}

function showToast(message: string) {
  toast.textContent = message;
  toast.classList.add('show');
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 2200);
}

function closeMenu() {
  menuDropdown.classList.add('hidden');
}

function closeModals() {
  editModal.classList.add('hidden');
  settingsModal.classList.add('hidden');
  overlay.classList.add('hidden');
}

function openEditModal() {
  const clip = allClips.find((c) => c.id === selectedId);
  if (!clip) return;
  editTextarea.value = clip.content;
  editModal.classList.remove('hidden');
  overlay.classList.remove('hidden');
  editTextarea.focus();
}

async function openSettingsModal() {
  const s = await window.evolveOS.getSettings();
  setAlwaysOnTop.checked = s.alwaysOnTop;
  setHotkeyInput.value = s.globalHotkey;
  setFileClick.value = s.fileClickAction;
  setFileCtrl.value = s.fileCtrlClickAction;
  setOpacity.value = String(s.glassOpacity);
  setPoll.value = String(s.pollIntervalMs);
  setTextEditor.value = s.textEditor;
  setNppPath.value = s.notepadPlusPlusPath;
  nppRow.classList.toggle('hidden', s.textEditor !== 'notepad++');
  renderLauncherList(s.extraLaunchers);
  settingsModal.classList.remove('hidden');
  overlay.classList.remove('hidden');
}

function makeId(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function createLauncherRow(launcher: QuickLaunch): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'launcher-row';
  row.dataset.id = launcher.id;

  const label = document.createElement('input');
  label.type = 'text';
  label.placeholder = 'Name';
  label.value = launcher.label;
  label.className = 'launcher-label';

  const path = document.createElement('input');
  path.type = 'text';
  path.placeholder = 'Program path (.exe)';
  path.value = launcher.path;
  path.className = 'launcher-path';

  const remove = document.createElement('button');
  remove.className = 'btn launcher-remove';
  remove.textContent = '✕';
  remove.title = 'Remove';
  remove.addEventListener('click', () => {
    row.remove();
    saveLaunchers();
  });

  const persist = () => saveLaunchers();
  label.addEventListener('change', persist);
  path.addEventListener('change', persist);

  row.appendChild(label);
  row.appendChild(path);
  row.appendChild(remove);
  return row;
}

function renderLauncherList(launchers: QuickLaunch[]) {
  launchersList.innerHTML = '';
  for (const launcher of launchers) {
    launchersList.appendChild(createLauncherRow(launcher));
  }
}

function readLaunchers(): QuickLaunch[] {
  const result: QuickLaunch[] = [];
  launchersList
    .querySelectorAll<HTMLDivElement>('.launcher-row')
    .forEach((row) => {
      const label = (
        row.querySelector('.launcher-label') as HTMLInputElement
      ).value.trim();
      const path = (
        row.querySelector('.launcher-path') as HTMLInputElement
      ).value.trim();
      if (!label && !path) return;
      result.push({
        id: row.dataset.id ?? makeId(),
        label,
        path,
      });
    });
  return result;
}

async function saveLaunchers() {
  await window.evolveOS.setSettings({ extraLaunchers: readLaunchers() });
  renderQuickLaunch();
}

function setButtonIcon(button: HTMLButtonElement, dataUrl: string) {
  if (!dataUrl) return;
  const img = document.createElement('img');
  img.className = 'ql-icon';
  img.src = dataUrl;
  img.alt = '';
  img.draggable = false;
  button.textContent = '';
  button.appendChild(img);
}

function renderQuickLaunch() {
  window.evolveOS.getSettings().then((s) => {
    customLaunchersEl.innerHTML = '';
    for (const launcher of s.extraLaunchers) {
      if (!launcher.label) continue;
      const btn = document.createElement('button');
      btn.className = 'ql-btn ql-custom';
      btn.textContent = launcher.label;
      btn.title = launcher.label + (launcher.path ? ` — ${launcher.path}` : '');
      btn.addEventListener('click', async () => {
        const res = await window.evolveOS.launchCustom(launcher.id);
        if (res.ok) showToast(`Launched ${launcher.label}`);
        else if (res.error) showToast(res.error);
      });
      window.evolveOS.getCustomIcon(launcher.id).then((dataUrl) => {
        setButtonIcon(btn, dataUrl);
      });
      customLaunchersEl.appendChild(btn);
    }
  });
}

async function loadFixedIcons() {
  const textIcon = await window.evolveOS.getTextEditorIcon();
  setButtonIcon(launchTextBtn, textIcon);
  const paintIcon = await window.evolveOS.getPaintIcon();
  setButtonIcon(launchPaintBtn, paintIcon);
}

tabText.addEventListener('click', () => setActiveTab('text'));
tabImage.addEventListener('click', () => setActiveTab('image'));

launchTextBtn.addEventListener('click', async () => {
  const res = await window.evolveOS.launchText();
  if (res.ok) showToast('Launched Notepad');
  else if (res.error) showToast(res.error);
});

launchPaintBtn.addEventListener('click', async () => {
  const res = await window.evolveOS.launchPaint();
  if (res.ok) showToast('Launched Paint');
  else if (res.error) showToast(res.error);
});

undoBtn.addEventListener('click', async () => {
  if (activeTab === 'image') await window.evolveOS.undoImages();
  else await window.evolveOS.undo();
  refresh();
});

redoBtn.addEventListener('click', async () => {
  if (activeTab === 'image') await window.evolveOS.redoImages();
  else await window.evolveOS.redo();
  refresh();
});

clearBtn.addEventListener('click', async () => {
  if (activeTab === 'image') {
    await window.evolveOS.clearImages();
    selectedImageId = null;
  } else {
    await window.evolveOS.clearClips();
    selectedId = null;
  }
  refresh();
});

devBtn.addEventListener('click', () => {
  window.evolveOS.toggleDevTools();
});

searchInput.addEventListener('input', () => {
  searchTerm = searchInput.value;
  refresh();
});

addBtn.addEventListener('click', addFromInput);
addInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter') {
    event.preventDefault();
    addFromInput();
  }
});

menuBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  menuDropdown.classList.toggle('hidden');
});

menuSave.addEventListener('click', async () => {
  closeMenu();
  if (selectedId === null) {
    showToast('Select a clip first');
    return;
  }
  await window.evolveOS.togglePin(selectedId);
  refresh();
});

menuEdit.addEventListener('click', () => {
  closeMenu();
  if (selectedId === null) {
    showToast('Select a clip first');
    return;
  }
  openEditModal();
});

menuImport.addEventListener('click', async () => {
  closeMenu();
  const res = await window.evolveOS.importClips();
  if (res.canceled) return;
  if (res.error) {
    showToast(res.error);
    return;
  }
  showToast(`Imported ${res.count} clip${res.count === 1 ? '' : 's'}`);
  refresh();
});

menuExport.addEventListener('click', async () => {
  closeMenu();
  const res = await window.evolveOS.exportClips();
  if (res.canceled) return;
  showToast(`Exported ${res.count} clip${res.count === 1 ? '' : 's'}`);
});

menuSettings.addEventListener('click', () => {
  closeMenu();
  openSettingsModal();
});

menuTray.addEventListener('click', () => {
  closeMenu();
  window.evolveOS.hideToTray();
});

editCancelBtn.addEventListener('click', closeModals);

editSaveBtn.addEventListener('click', async () => {
  const value = editTextarea.value;
  if (!value.trim() || selectedId === null) return;
  const ok = await window.evolveOS.editClip(selectedId, value);
  closeModals();
  if (!ok) showToast('That exact text is already in your history');
  refresh();
});

editTextarea.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && event.ctrlKey) {
    event.preventDefault();
    editSaveBtn.click();
  }
});

settingsCloseBtn.addEventListener('click', closeModals);

setAlwaysOnTop.addEventListener('change', () => {
  window.evolveOS.setSettings({ alwaysOnTop: setAlwaysOnTop.checked });
});

setHotkeyInput.addEventListener('change', async () => {
  const value = setHotkeyInput.value.trim();
  const res = await window.evolveOS.setGlobalHotkey(value);
  if (res.ok) {
    showToast(value ? `Hotkey set to ${value}` : 'Hotkey disabled');
  } else {
    showToast(`Could not register "${value}"`);
    const s = await window.evolveOS.getSettings();
    setHotkeyInput.value = s.globalHotkey;
  }
});

setFileClick.addEventListener('change', async () => {
  const value = setFileClick.value as 'path' | 'file';
  fileClickAction = value;
  await window.evolveOS.setSettings({ fileClickAction: value });
});

setFileCtrl.addEventListener('change', async () => {
  const value = setFileCtrl.value as 'path' | 'file';
  fileCtrlClickAction = value;
  await window.evolveOS.setSettings({ fileCtrlClickAction: value });
});

setOpacity.addEventListener('input', () => {
  document.documentElement.style.setProperty('--glass-alpha', setOpacity.value);
});

setOpacity.addEventListener('change', () => {
  window.evolveOS.setSettings({ glassOpacity: Number(setOpacity.value) });
});

setPoll.addEventListener('change', () => {
  const value = Number(setPoll.value);
  if (Number.isFinite(value) && value >= 250) {
    window.evolveOS.setSettings({ pollIntervalMs: value });
  }
});

setTextEditor.addEventListener('change', () => {
  nppRow.classList.toggle('hidden', setTextEditor.value !== 'notepad++');
  window.evolveOS.setSettings({
    textEditor: setTextEditor.value as 'notepad' | 'notepad++',
  });
});

setNppPath.addEventListener('change', () => {
  window.evolveOS.setSettings({ notepadPlusPlusPath: setNppPath.value });
});

addLauncherBtn.addEventListener('click', () => {
  launchersList.appendChild(
    createLauncherRow({ id: makeId(), label: '', path: '' }),
  );
  saveLaunchers();
});

overlay.addEventListener('click', (event) => {
  if (event.target === overlay) closeModals();
});

// Close the menu when clicking anywhere else.
document.addEventListener('click', () => {
  closeMenu();
});

// Manual window dragging. `-webkit-app-region: drag` swallows mouse events, so
// it can't coexist with click-to-close. Instead we tell a click apart from a
// drag ourselves: a click (no movement) closes the menu, a drag moves the
// window via IPC.
const DRAG_THRESHOLD = 4;
let dragArmed = false;
let dragging = false;
let dragStart = { x: 0, y: 0 };

function isInteractive(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return Boolean(
    el.closest(
      'button, input, textarea, select, .clip, .media, .menu-dropdown, .modal-overlay, .add-row, .places-panel, .places-context, .places-resizer',
    ),
  );
}

document.addEventListener('mousedown', (event) => {
  if (event.button !== 0 || isInteractive(event.target)) {
    dragArmed = false;
    dragging = false;
    return;
  }
  dragArmed = true;
  dragging = false;
  dragStart = { x: event.screenX, y: event.screenY };
  window.evolveOS.beginDrag(event.screenX, event.screenY);
  event.preventDefault();
});

document.addEventListener('mousemove', (event) => {
  if (!dragArmed) return;
  if (!dragging) {
    if (
      Math.abs(event.screenX - dragStart.x) < DRAG_THRESHOLD &&
      Math.abs(event.screenY - dragStart.y) < DRAG_THRESHOLD
    ) {
      return;
    }
    dragging = true;
  }
  window.evolveOS.dragMove(event.screenX, event.screenY);
});

document.addEventListener('mouseup', () => {
  window.evolveOS.endDrag();
  dragArmed = false;
  dragging = false;
});

// Keyboard shortcuts.
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    (activeTab === 'image'
      ? window.evolveOS.undoImages()
      : window.evolveOS.undo()
    ).then(refresh);
  } else if (event.ctrlKey && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    (activeTab === 'image'
      ? window.evolveOS.redoImages()
      : window.evolveOS.redo()
    ).then(refresh);
  }
});

// Apply the persisted glass opacity on startup.
window.evolveOS.getSettings().then((s) => {
  document.documentElement.style.setProperty('--glass-alpha', String(s.glassOpacity));
});

renderQuickLaunch();
loadFixedIcons();
setInterval(refresh, 1000);
refresh();

// ---------------------------------------------------------------------------
// Places panel (filesystem tree)
// ---------------------------------------------------------------------------

const placesBtn = document.getElementById('places-btn') as HTMLButtonElement;
const placesPanel = document.getElementById('places-panel') as HTMLElement;
const placesTree = document.getElementById('places-tree') as HTMLDivElement;
const placesAddBtn = document.getElementById('places-add') as HTMLButtonElement;
const placesRefresh = document.getElementById(
  'places-refresh',
) as HTMLButtonElement;
const placesUndoBtn = document.getElementById('places-undo') as HTMLButtonElement;
const placesRedoBtn = document.getElementById('places-redo') as HTMLButtonElement;
const placesShowFiles = document.getElementById(
  'places-show-files',
) as HTMLInputElement;
const placesContext = document.getElementById('places-context') as HTMLDivElement;
const placesResizer = document.getElementById(
  'places-resizer',
) as HTMLDivElement;

let favorites: FavoriteEntry[] = [];
let showFiles = false;
let panelOpen = true;
let placesWidth = 250;
let fileClickAction: 'path' | 'file' = 'path';
let fileCtrlClickAction: 'path' | 'file' = 'file';
const expanded = new Set<string>();
const childrenCache = new Map<string, ListResult>();
const hiddenByDir = new Map<string, Set<string>>();
const revealDirs = new Set<string>();
let dragSource: { path: string; isDir: boolean } | null = null;
let resizing = false;
let resizeStartX = 0;
let resizeStartWidth = 0;

function normPath(p: string): string {
  return p.replace(/\\/g, '/').toLowerCase();
}

function parentPath(p: string): string {
  const norm = p.replace(/\//g, '\\');
  const stripped =
    norm.length > 3 && norm.endsWith('\\') ? norm.slice(0, -1) : norm;
  const i = stripped.lastIndexOf('\\');
  if (i < 0) return stripped;
  let parent = stripped.slice(0, i);
  if (/^[A-Za-z]:$/.test(parent)) parent += '\\';
  return parent;
}

function baseName(p: string): string {
  const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/'));
  return i < 0 ? p : p.slice(i + 1);
}

function loadPlacesUiState(): void {
  try {
    panelOpen = localStorage.getItem('places-open') !== '0';
    showFiles = localStorage.getItem('places-show-files') === '1';
    const saved = localStorage.getItem('places-expanded');
    if (saved) {
      for (const p of JSON.parse(saved) as string[]) expanded.add(p);
    }
    const width = Number(localStorage.getItem('places-width'));
    if (Number.isFinite(width) && width >= 160) placesWidth = width;
  } catch {
    // ignore — UI state is best-effort.
  }
}

function applyPlacesWidth(): void {
  document.documentElement.style.setProperty(
    '--places-width',
    `${placesWidth}px`,
  );
}

function setPlacesWidth(px: number): void {
  const min = 160;
  const max = Math.max(min, window.innerWidth - 280);
  placesWidth = Math.round(Math.min(max, Math.max(min, px)));
  applyPlacesWidth();
  try {
    localStorage.setItem('places-width', String(placesWidth));
  } catch {
    // ignore.
  }
}

const EYE_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const EYE_OFF_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>';

function createToggleButton(isHidden: boolean): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.className = 'places-toggle';
  btn.title = isHidden ? 'Show this folder' : 'Hide this folder';
  btn.innerHTML = isHidden ? EYE_OFF_SVG : EYE_SVG;
  return btn;
}

function toggleHidden(parentPath: string, name: string): void {
  const key = normPath(parentPath);
  const set = hiddenByDir.get(key);
  if (set?.has(name)) {
    set.delete(name);
    if (set.size === 0) hiddenByDir.delete(key);
  } else if (set) {
    set.add(name);
  } else {
    hiddenByDir.set(key, new Set([name]));
  }
  void renderPlaces();
}

async function toggleReveal(folderPath: string): Promise<void> {
  if (revealDirs.has(folderPath)) {
    revealDirs.delete(folderPath);
  } else {
    revealDirs.add(folderPath);
    expanded.add(folderPath);
    savePlacesUiState();
  }
  await renderPlaces();
}

function savePlacesUiState(): void {
  try {
    localStorage.setItem('places-open', panelOpen ? '1' : '0');
    localStorage.setItem('places-show-files', showFiles ? '1' : '0');
    localStorage.setItem('places-expanded', JSON.stringify([...expanded]));
  } catch {
    // ignore.
  }
}

async function ensureFolderCached(folderPath: string): Promise<ListResult> {
  let cached = childrenCache.get(folderPath);
  if (!cached) {
    cached = await window.evolveOS.listFolder(folderPath, showFiles);
    childrenCache.set(folderPath, cached);
  }
  return cached;
}

async function loadExpandedSubtree(folderPath: string): Promise<void> {
  if (!expanded.has(folderPath)) return;
  const cached = await ensureFolderCached(folderPath);
  for (const kid of cached.nodes) {
    if (kid.isDir) await loadExpandedSubtree(kid.path);
  }
}

function clearDropHighlights(): void {
  placesTree.querySelectorAll('.drop-target').forEach((el) => {
    el.classList.remove('drop-target');
  });
}

function isDropAllowed(targetDir: string): boolean {
  if (!dragSource) return false;
  if (dragSource.isDir) {
    const s = normPath(dragSource.path);
    const t = normPath(targetDir);
    return t !== s && !t.startsWith(`${s}/`);
  }
  return normPath(parentPath(dragSource.path)) !== normPath(targetDir);
}

function renderPlacesTree(): void {
  placesTree.innerHTML = '';
  if (!panelOpen) return;
  for (const fav of favorites) {
    renderFolderNode(placesTree, fav.path, fav.label, 0, fav.id, fav.missing);
  }
}

async function renderPlaces(): Promise<void> {
  placesTree.innerHTML = '';
  if (!panelOpen) return;
  for (const fav of favorites) {
    await loadExpandedSubtree(fav.path);
  }
  renderPlacesTree();
}

function renderFolderNode(
  container: HTMLElement,
  folderPath: string,
  label: string,
  depth: number,
  favoriteId?: string,
  missing = false,
  parentPath: string | null = null,
  isHidden = false,
): void {
  container.appendChild(
    createTreeRow(
      folderPath,
      label,
      depth,
      true,
      favoriteId,
      missing,
      parentPath,
      isHidden,
    ),
  );

  if (!expanded.has(folderPath)) return;

  const kidsContainer = document.createElement('div');
  kidsContainer.className = 'places-children';
  container.appendChild(kidsContainer);

  const cached = childrenCache.get(folderPath);
  if (!cached || !cached.ok) {
    const msg = document.createElement('div');
    msg.className = 'places-empty';
    msg.textContent = cached ? 'Cannot open this folder' : '';
    kidsContainer.appendChild(msg);
    return;
  }
  const hiddenSet = hiddenByDir.get(normPath(folderPath));
  const revealing = revealDirs.has(folderPath);
  for (const kid of cached.nodes) {
    const kidHidden = hiddenSet?.has(kid.name) ?? false;
    if (kidHidden && !revealing) continue;
    if (kid.isDir) {
      renderFolderNode(
        kidsContainer,
        kid.path,
        kid.name,
        depth + 1,
        undefined,
        false,
        folderPath,
        kidHidden,
      );
    } else {
      renderFileNode(kidsContainer, kid, depth + 1);
    }
  }
}

function renderFileNode(
  container: HTMLElement,
  node: FsNode,
  depth: number,
): void {
  container.appendChild(createTreeRow(node.path, node.name, depth, false));
}

function createTreeRow(
  nodePath: string,
  name: string,
  depth: number,
  isDir: boolean,
  favoriteId?: string,
  missing = false,
  parentPath: string | null = null,
  isHidden = false,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'places-row';
  if (isDir) row.classList.add('is-dir');
  if (missing) row.classList.add('missing');
  if (isHidden) row.classList.add('dimmed');
  row.style.paddingLeft = `${depth * 14 + 6}px`;
  row.dataset.path = nodePath;
  row.title = nodePath;
  row.draggable = true;

  const toggleSlot = document.createElement('span');
  toggleSlot.className = 'places-toggle-slot';
  if (isDir && parentPath !== null) {
    const toggleBtn = createToggleButton(isHidden);
    toggleBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleHidden(parentPath, name);
    });
    toggleSlot.appendChild(toggleBtn);
  }
  row.appendChild(toggleSlot);

  const chevron = document.createElement('span');
  chevron.className = 'places-chevron';
  if (isDir) {
    chevron.textContent = expanded.has(nodePath) ? '▾' : '▸';
    chevron.addEventListener('click', (event) => {
      event.stopPropagation();
      void toggleFolder(nodePath);
    });
  } else {
    chevron.classList.add('leaf');
  }
  row.appendChild(chevron);

  const icon = document.createElement('span');
  icon.className = 'places-icon';
  icon.textContent = missing
    ? '⚠'
    : isDir
      ? expanded.has(nodePath)
        ? '📂'
        : '📁'
      : '📄';
  row.appendChild(icon);

  const labelEl = document.createElement('span');
  labelEl.className = 'places-label';
  labelEl.textContent = name;
  row.appendChild(labelEl);

  if (isDir) {
    const hiddenCount = hiddenByDir.get(normPath(nodePath))?.size ?? 0;
    if (hiddenCount > 0) {
      const note = document.createElement('span');
      note.className = 'places-hidden-note';
      note.textContent = `(+ ${hiddenCount} other${hiddenCount === 1 ? '' : 's'})`;
      note.title = 'Show hidden items';
      note.addEventListener('click', (event) => {
        event.stopPropagation();
        void toggleReveal(nodePath);
      });
      row.appendChild(note);
    }
  }

  row.addEventListener('click', (event) => {
    if (isDir) {
      if (event.ctrlKey) void openInExplorer(nodePath);
      else void toggleFolder(nodePath);
    } else {
      void doFileClick(nodePath, event.ctrlKey);
    }
  });

  row.addEventListener('contextmenu', (event) => {
    event.preventDefault();
    event.stopPropagation();
    openPlacesContext(event.clientX, event.clientY, nodePath, name, isDir, favoriteId);
  });

  row.addEventListener('dragstart', (event) => {
    dragSource = { path: nodePath, isDir };
    row.classList.add('dragging');
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = 'copyMove';
      event.dataTransfer.setData('text/plain', nodePath);
    }
  });

  row.addEventListener('dragend', () => {
    row.classList.remove('dragging');
    dragSource = null;
    clearDropHighlights();
  });

  if (isDir) {
    row.addEventListener('dragover', (event) => {
      if (!dragSource || !isDropAllowed(nodePath)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = event.ctrlKey ? 'copy' : 'move';
      }
      row.classList.add('drop-target');
    });

    row.addEventListener('dragleave', () => {
      row.classList.remove('drop-target');
    });

    row.addEventListener('drop', (event) => {
      event.preventDefault();
      row.classList.remove('drop-target');
      if (!dragSource) return;
      const src = dragSource;
      dragSource = null;
      void dropEntry(src, nodePath, event.ctrlKey);
    });
  }

  return row;
}

async function toggleFolder(folderPath: string): Promise<void> {
  if (expanded.has(folderPath)) expanded.delete(folderPath);
  else expanded.add(folderPath);
  savePlacesUiState();
  await renderPlaces();
}

async function openInExplorer(folderPath: string): Promise<void> {
  const res = await window.evolveOS.openFolder(folderPath);
  if (!res.ok) showToast(res.error ?? 'Could not open');
}

async function copyText(text: string): Promise<void> {
  await window.evolveOS.addClip(text);
  showToast('Copied to clipboard');
  refresh();
}

async function copyFilePath(filePath: string): Promise<void> {
  await window.evolveOS.addClip(filePath);
  showToast('Copied file path');
  refresh();
}

async function copyFile(filePath: string): Promise<void> {
  const res = await window.evolveOS.copyFile(filePath);
  if (res.ok) showToast('Copied file');
  else showToast(res.error ?? 'Could not copy');
  refresh();
}

async function doFileClick(filePath: string, ctrl: boolean): Promise<void> {
  const action = ctrl ? fileCtrlClickAction : fileClickAction;
  if (action === 'file') await copyFile(filePath);
  else await copyFilePath(filePath);
}

async function dropEntry(
  source: { path: string; isDir: boolean },
  targetDir: string,
  copy: boolean,
): Promise<void> {
  const res = await window.evolveOS.moveEntry(source.path, targetDir, copy);
  if (!res.ok) {
    if (!res.canceled) showToast(res.error ?? 'Move failed');
    return;
  }
  showToast(`${copy ? 'Copied' : 'Moved'} "${baseName(source.path)}"`);
  childrenCache.clear();
  await renderPlaces();
}

async function pinAsRoot(folderPath: string): Promise<void> {
  favorites = await window.evolveOS.addFavorite(folderPath);
  await renderPlaces();
}

async function removeFavorite(id: string): Promise<void> {
  favorites = await window.evolveOS.removeFavorite(id);
  await renderPlaces();
}

function openPlacesContext(
  x: number,
  y: number,
  nodePath: string,
  name: string,
  isDir: boolean,
  favoriteId?: string,
): void {
  placesContext.innerHTML = '';

  const items: Array<{ label: string; action: () => void }> = [];
  items.push({
    label: isDir ? 'Open in Explorer' : 'Open',
    action: () => void openInExplorer(nodePath),
  });
  items.push({ label: 'Copy path', action: () => void copyText(nodePath) });
  if (!isDir) {
    items.push({ label: 'Copy name', action: () => void copyText(name) });
  }
  if (isDir) {
    if (favoriteId) {
      items.push({
        label: 'Remove favorite',
        action: () => void removeFavorite(favoriteId),
      });
    } else {
      items.push({ label: 'Pin as root', action: () => void pinAsRoot(nodePath) });
    }
  }

  for (const item of items) {
    const btn = document.createElement('button');
    btn.className = 'places-context-item';
    btn.textContent = item.label;
    btn.addEventListener('click', () => {
      closePlacesContext();
      item.action();
    });
    placesContext.appendChild(btn);
  }

  placesContext.classList.remove('hidden');
  placesContext.style.left = `${x}px`;
  placesContext.style.top = `${y}px`;
  const rect = placesContext.getBoundingClientRect();
  if (rect.right > window.innerWidth) {
    placesContext.style.left = `${window.innerWidth - rect.width - 8}px`;
  }
  if (rect.bottom > window.innerHeight) {
    placesContext.style.top = `${window.innerHeight - rect.height - 8}px`;
  }
}

function closePlacesContext(): void {
  placesContext.classList.add('hidden');
}

placesBtn.addEventListener('click', () => {
  panelOpen = !panelOpen;
  placesPanel.classList.toggle('hidden', !panelOpen);
  placesResizer.classList.toggle('hidden', !panelOpen);
  savePlacesUiState();
  if (panelOpen) void renderPlaces();
});

placesAddBtn.addEventListener('click', async () => {
  favorites = await window.evolveOS.pickFavorite();
  await renderPlaces();
});

placesRefresh.addEventListener('click', async () => {
  childrenCache.clear();
  favorites = await window.evolveOS.getFavorites();
  await renderPlaces();
});

placesUndoBtn.addEventListener('click', async () => {
  const res = await window.evolveOS.undoMove();
  if (!res.ok) {
    if (res.error) showToast(res.error);
    return;
  }
  showToast('Undone');
  childrenCache.clear();
  await renderPlaces();
});

placesRedoBtn.addEventListener('click', async () => {
  const res = await window.evolveOS.redoMove();
  if (!res.ok) {
    if (res.error) showToast(res.error);
    return;
  }
  showToast('Redone');
  childrenCache.clear();
  await renderPlaces();
});

placesShowFiles.addEventListener('change', () => {
  showFiles = placesShowFiles.checked;
  childrenCache.clear();
  savePlacesUiState();
  void renderPlaces();
});

placesResizer.addEventListener('mousedown', (event) => {
  event.preventDefault();
  event.stopPropagation();
  resizing = true;
  resizeStartX = event.clientX;
  resizeStartWidth = placesWidth;
  placesResizer.classList.add('active');
});

document.addEventListener('mousemove', (event) => {
  if (!resizing) return;
  setPlacesWidth(resizeStartWidth + (event.clientX - resizeStartX));
});

document.addEventListener('mouseup', () => {
  if (!resizing) return;
  resizing = false;
  placesResizer.classList.remove('active');
});

// Re-clamp the panel width if the window shrinks below it.
window.addEventListener('resize', () => {
  if (panelOpen) setPlacesWidth(placesWidth);
});

document.addEventListener('click', () => {
  closePlacesContext();
});

async function initPlaces(): Promise<void> {
  loadPlacesUiState();
  placesPanel.classList.toggle('hidden', !panelOpen);
  placesResizer.classList.toggle('hidden', !panelOpen);
  applyPlacesWidth();
  placesShowFiles.checked = showFiles;
  favorites = await window.evolveOS.getFavorites();
  await renderPlaces();
}

void initPlaces();

// ---------------------------------------------------------------------------
// UI zoom (Ctrl + mouse wheel)
// ---------------------------------------------------------------------------

const ZOOM_MIN = 0.6;
const ZOOM_MAX = 2.0;
let zoomFactor = 1;

function clampZoom(z: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}

function applyZoom(): void {
  void window.evolveOS.setZoom(zoomFactor);
  try {
    localStorage.setItem('ui-zoom', String(zoomFactor));
  } catch {
    // ignore.
  }
}

function initZoom(): void {
  try {
    const saved = Number(localStorage.getItem('ui-zoom'));
    if (Number.isFinite(saved)) zoomFactor = clampZoom(saved);
  } catch {
    // ignore.
  }
  applyZoom();
}

window.addEventListener(
  'wheel',
  (event) => {
    if (!event.ctrlKey) return;
    event.preventDefault();
    const step = event.deltaY < 0 ? 1.1 : 1 / 1.1;
    zoomFactor = clampZoom(zoomFactor * step);
    applyZoom();
    showToast(`Zoom ${Math.round(zoomFactor * 100)}%`);
  },
  { passive: false },
);

initZoom();

async function loadFileClickSettings(): Promise<void> {
  const s = await window.evolveOS.getSettings();
  fileClickAction = s.fileClickAction;
  fileCtrlClickAction = s.fileCtrlClickAction;
}

void loadFileClickSettings();
