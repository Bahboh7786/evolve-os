import './index.css';

const listEl = document.getElementById('clips') as HTMLUListElement;
const undoBtn = document.getElementById('undo') as HTMLButtonElement;
const redoBtn = document.getElementById('redo') as HTMLButtonElement;
const clearBtn = document.getElementById('clear') as HTMLButtonElement;
const devBtn = document.getElementById('dev') as HTMLButtonElement;
const menuBtn = document.getElementById('menu-btn') as HTMLButtonElement;
const menuDropdown = document.getElementById('menu-dropdown') as HTMLDivElement;
const searchInput = document.getElementById('search') as HTMLInputElement;

let searchTerm = '';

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
    li.title = 'Click to copy';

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

    li.addEventListener('click', () => copyClip(clip));

    listEl.appendChild(li);
  }
}

async function copyClip(clip: Clip) {
  await window.evolveOS.copyClip(clip.id);
}

async function removeClip(id: number) {
  await window.evolveOS.deleteClip(id);
  refresh();
}

async function refresh() {
  const clips = await window.evolveOS.getClips();
  const term = searchTerm.trim().toLowerCase();
  const filtered = term
    ? clips.filter((clip) => clip.content.toLowerCase().includes(term))
    : clips;
  render(filtered);
}

undoBtn.addEventListener('click', async () => {
  await window.evolveOS.undo();
  refresh();
});

redoBtn.addEventListener('click', async () => {
  await window.evolveOS.redo();
  refresh();
});

clearBtn.addEventListener('click', async () => {
  await window.evolveOS.clearClips();
  refresh();
});

devBtn.addEventListener('click', () => {
  window.evolveOS.toggleDevTools();
});

searchInput.addEventListener('input', () => {
  searchTerm = searchInput.value;
  refresh();
});

menuBtn.addEventListener('click', (event) => {
  event.stopPropagation();
  menuDropdown.classList.toggle('hidden');
});

// Close the menu when clicking anywhere else.
document.addEventListener('click', () => {
  menuDropdown.classList.add('hidden');
});

// Keyboard shortcuts.
document.addEventListener('keydown', (event) => {
  if (event.ctrlKey && !event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    window.evolveOS.undo().then(refresh);
  } else if (event.ctrlKey && event.key.toLowerCase() === 'y') {
    event.preventDefault();
    window.evolveOS.redo().then(refresh);
  }
});

setInterval(refresh, 1000);
refresh();