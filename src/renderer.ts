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
      'button, input, textarea, select, .clip, .media, .menu-dropdown, .modal-overlay, .add-row',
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
