// ===================== State =====================
const state = {
  todos: [],
  categories: [],
  filter: 'all',
  search: '',
  sort: 'created',
  editingId: null,
};

// ===================== Persistence =====================
function save() {
  localStorage.setItem('todos-app-todos', JSON.stringify(state.todos));
  localStorage.setItem('todos-app-categories', JSON.stringify(state.categories));
}

function load() {
  try {
    state.todos = JSON.parse(localStorage.getItem('todos-app-todos')) || [];
    state.categories = JSON.parse(localStorage.getItem('todos-app-categories')) || [];
  } catch {
    state.todos = [];
    state.categories = [];
  }
}

// ===================== Helpers =====================
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

function today() {
  return new Date().toISOString().split('T')[0];
}

function formatDate(dateStr) {
  if (!dateStr) return null;
  const d = new Date(dateStr + 'T00:00:00');
  const t = today();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  if (dateStr === t) return '今日';
  if (dateStr === tomorrow) return '明日';
  return d.toLocaleDateString('ja-JP', { month: 'short', day: 'numeric' });
}

function isOverdue(dateStr) {
  if (!dateStr) return false;
  return dateStr < today();
}

function isToday(dateStr) {
  return dateStr === today();
}

function isTomorrow(dateStr) {
  const t = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  return dateStr === t;
}

const PRIORITY_ORDER = { high: 0, medium: 1, low: 2 };

// ===================== Filter & Sort =====================
function getFilteredTodos() {
  let todos = [...state.todos];

  // Search
  if (state.search) {
    const q = state.search.toLowerCase();
    todos = todos.filter(t =>
      t.title.toLowerCase().includes(q) ||
      (t.note && t.note.toLowerCase().includes(q))
    );
  }

  // Filter
  switch (state.filter) {
    case 'today':
      todos = todos.filter(t => !t.completed && isToday(t.due));
      break;
    case 'upcoming':
      todos = todos.filter(t => !t.completed && t.due && t.due > today());
      break;
    case 'completed':
      todos = todos.filter(t => t.completed);
      break;
    case 'priority-high':
      todos = todos.filter(t => !t.completed && t.priority === 'high');
      break;
    case 'priority-medium':
      todos = todos.filter(t => !t.completed && t.priority === 'medium');
      break;
    case 'priority-low':
      todos = todos.filter(t => !t.completed && t.priority === 'low');
      break;
    case 'all':
    default:
      if (!state.filter.startsWith('cat-')) break;
      // falls through to category
    // eslint-disable-next-line no-fallthrough
  }

  if (state.filter.startsWith('cat-')) {
    const catId = state.filter.slice(4);
    todos = todos.filter(t => !t.completed && t.categoryId === catId);
  }

  // Sort
  todos.sort((a, b) => {
    // Completed tasks go to bottom
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    switch (state.sort) {
      case 'due':
        if (!a.due && !b.due) return 0;
        if (!a.due) return 1;
        if (!b.due) return -1;
        return a.due.localeCompare(b.due);
      case 'priority':
        return (PRIORITY_ORDER[a.priority] || 1) - (PRIORITY_ORDER[b.priority] || 1);
      case 'alpha':
        return a.title.localeCompare(b.title, 'ja');
      default: // created
        return b.createdAt - a.createdAt;
    }
  });

  return todos;
}

// ===================== Counts =====================
function getCounts() {
  const active = state.todos.filter(t => !t.completed);
  const t = today();
  return {
    all: state.todos.filter(t => !t.completed).length,
    today: active.filter(x => isToday(x.due)).length,
    upcoming: active.filter(x => x.due && x.due > t).length,
    completed: state.todos.filter(t => t.completed).length,
    high: active.filter(x => x.priority === 'high').length,
    medium: active.filter(x => x.priority === 'medium').length,
    low: active.filter(x => x.priority === 'low').length,
  };
}

// ===================== Render =====================
function render() {
  renderCounts();
  renderCategories();
  renderTasks();
  renderStats();
  syncCategorySelects();
}

function renderCounts() {
  const c = getCounts();
  document.getElementById('countAll').textContent = c.all;
  document.getElementById('countToday').textContent = c.today;
  document.getElementById('countUpcoming').textContent = c.upcoming;
  document.getElementById('countCompleted').textContent = c.completed;
  document.getElementById('countHigh').textContent = c.high;
  document.getElementById('countMedium').textContent = c.medium;
  document.getElementById('countLow').textContent = c.low;
}

function renderStats() {
  const total = state.todos.length;
  const done = state.todos.filter(t => t.completed).length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  document.getElementById('progressFill').style.width = pct + '%';
  document.getElementById('statsText').textContent = `${done} / ${total} 完了`;
}

function renderCategories() {
  const list = document.getElementById('categoryList');
  list.innerHTML = '';
  state.categories.forEach(cat => {
    const btn = document.createElement('button');
    btn.className = 'category-item nav-item' + (state.filter === `cat-${cat.id}` ? ' active' : '');
    btn.dataset.filter = `cat-${cat.id}`;
    const count = state.todos.filter(t => !t.completed && t.categoryId === cat.id).length;
    btn.innerHTML = `
      <span class="category-dot" style="background:${cat.color}"></span>
      ${escapeHtml(cat.name)}
      <span class="nav-count">${count}</span>
    `;
    btn.addEventListener('click', () => setFilter(`cat-${cat.id}`, cat.name));
    list.appendChild(btn);
  });
}

function renderTasks() {
  const list = document.getElementById('taskList');
  const emptyState = document.getElementById('emptyState');
  const filtered = getFilteredTodos();

  // Remove old task items (keep emptyState)
  const oldItems = list.querySelectorAll('.task-item');
  oldItems.forEach(el => el.remove());

  // Update badge
  document.getElementById('taskCountBadge').textContent = `${filtered.length}件`;

  if (filtered.length === 0) {
    emptyState.style.display = 'flex';
    return;
  }
  emptyState.style.display = 'none';

  filtered.forEach(todo => {
    list.insertBefore(createTaskEl(todo), emptyState);
  });
}

function createTaskEl(todo) {
  const cat = state.categories.find(c => c.id === todo.categoryId);
  const dueFmt = formatDate(todo.due);
  const overdue = isOverdue(todo.due) && !todo.completed;
  const todayDue = isToday(todo.due) && !todo.completed;
  const subtasksDone = (todo.subtasks || []).filter(s => s.done).length;
  const subtasksTotal = (todo.subtasks || []).length;

  const el = document.createElement('div');
  el.className = 'task-item' + (todo.completed ? ' completed' : '');
  el.draggable = true;
  el.dataset.id = todo.id;

  el.innerHTML = `
    <div class="priority-bar ${todo.priority}"></div>
    <div class="task-checkbox ${todo.completed ? 'checked' : ''}" data-id="${todo.id}">
      <svg class="check-icon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3">
        <polyline points="20 6 9 17 4 12"/>
      </svg>
    </div>
    <div class="task-content">
      <div class="task-title">${escapeHtml(todo.title)}</div>
      ${todo.note ? `<div class="task-note">${escapeHtml(todo.note)}</div>` : ''}
      <div class="task-meta-row">
        <span class="task-tag tag-priority-${todo.priority}">
          ${todo.priority === 'high' ? '高' : todo.priority === 'medium' ? '中' : '低'}
        </span>
        ${cat ? `<span class="tag-category" style="background:${cat.color}">${escapeHtml(cat.name)}</span>` : ''}
        ${dueFmt ? `<span class="tag-due ${overdue ? 'overdue' : todayDue ? 'today' : ''}">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/>
            <line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
          </svg>
          ${overdue ? '期限切れ: ' : ''}${dueFmt}
        </span>` : ''}
        ${subtasksTotal > 0 ? `<span class="subtask-progress">
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
          </svg>
          ${subtasksDone}/${subtasksTotal}
        </span>` : ''}
      </div>
    </div>
    <div class="task-actions">
      <button class="task-action-btn edit-btn" data-id="${todo.id}" title="編集">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
          <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
        </svg>
      </button>
      <button class="task-action-btn danger delete-btn" data-id="${todo.id}" title="削除">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
          <path d="M10 11v6"/><path d="M14 11v6"/>
        </svg>
      </button>
    </div>
  `;

  // Checkbox toggle
  el.querySelector('.task-checkbox').addEventListener('click', e => {
    e.stopPropagation();
    toggleTodo(todo.id);
  });

  // Edit button
  el.querySelector('.edit-btn').addEventListener('click', e => {
    e.stopPropagation();
    openEditModal(todo.id);
  });

  // Delete button
  el.querySelector('.delete-btn').addEventListener('click', e => {
    e.stopPropagation();
    deleteTodo(todo.id);
  });

  // Click to edit
  el.addEventListener('click', () => openEditModal(todo.id));

  // Drag & Drop
  el.addEventListener('dragstart', onDragStart);
  el.addEventListener('dragover', onDragOver);
  el.addEventListener('dragleave', onDragLeave);
  el.addEventListener('drop', onDrop);
  el.addEventListener('dragend', onDragEnd);

  return el;
}

function escapeHtml(str) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ===================== Filter Navigation =====================
const FILTER_TITLES = {
  all: 'すべてのタスク',
  today: '今日のタスク',
  upcoming: '予定のタスク',
  completed: '完了済み',
  'priority-high': '優先度: 高',
  'priority-medium': '優先度: 中',
  'priority-low': '優先度: 低',
};

function setFilter(filter, customTitle) {
  state.filter = filter;
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.filter === filter);
  });
  document.querySelectorAll('.category-item').forEach(el => {
    el.classList.toggle('active', el.dataset.filter === filter);
  });
  const title = customTitle || FILTER_TITLES[filter] || 'タスク';
  document.getElementById('pageTitle').textContent = title;
  renderTasks();
}

// ===================== CRUD =====================
function addTodo(title, priority, categoryId, due) {
  if (!title.trim()) return;
  const todo = {
    id: genId(),
    title: title.trim(),
    priority: priority || 'medium',
    categoryId: categoryId || null,
    due: due || null,
    note: '',
    subtasks: [],
    completed: false,
    createdAt: Date.now(),
  };
  state.todos.unshift(todo);
  save();
  render();
}

function toggleTodo(id) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  todo.completed = !todo.completed;
  todo.completedAt = todo.completed ? Date.now() : null;
  save();
  render();
}

function deleteTodo(id) {
  state.todos = state.todos.filter(t => t.id !== id);
  save();
  render();
}

function updateTodo(id, updates) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  Object.assign(todo, updates);
  save();
  render();
}

// ===================== Add Task Form =====================
function setupAddForm() {
  const input = document.getElementById('addTaskInput');
  const btn = document.getElementById('addTaskBtn');

  function submit() {
    const title = input.value;
    const priority = document.getElementById('newTaskPriority').value;
    const categoryId = document.getElementById('newTaskCategory').value;
    const due = document.getElementById('newTaskDue').value;
    addTodo(title, priority, categoryId, due);
    input.value = '';
    document.getElementById('newTaskDue').value = '';
  }

  input.addEventListener('keydown', e => {
    if (e.key === 'Enter') submit();
  });
  btn.addEventListener('click', submit);
}

// ===================== Edit Modal =====================
function syncCategorySelects() {
  const selects = [
    document.getElementById('newTaskCategory'),
    document.getElementById('editCategory'),
  ];
  selects.forEach(sel => {
    if (!sel) return;
    const currentVal = sel.value;
    // Rebuild options (keep first "none" option)
    while (sel.options.length > 1) sel.remove(1);
    state.categories.forEach(cat => {
      const opt = document.createElement('option');
      opt.value = cat.id;
      opt.textContent = cat.name;
      sel.appendChild(opt);
    });
    sel.value = currentVal;
  });
}

function openEditModal(id) {
  const todo = state.todos.find(t => t.id === id);
  if (!todo) return;
  state.editingId = id;

  document.getElementById('editTitle').value = todo.title;
  document.getElementById('editNote').value = todo.note || '';
  document.getElementById('editPriority').value = todo.priority;
  document.getElementById('editDue').value = todo.due || '';
  syncCategorySelects();
  document.getElementById('editCategory').value = todo.categoryId || '';

  renderSubtasks(todo.subtasks || []);

  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('editTitle').focus();
}

function closeEditModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  state.editingId = null;
}

function renderSubtasks(subtasks) {
  const list = document.getElementById('subtaskList');
  list.innerHTML = '';
  subtasks.forEach((sub, i) => {
    const item = document.createElement('div');
    item.className = 'subtask-item';
    item.innerHTML = `
      <div class="subtask-checkbox ${sub.done ? 'checked' : ''}">
        <svg class="check-icon" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="3">
          <polyline points="20 6 9 17 4 12"/>
        </svg>
      </div>
      <span class="subtask-text ${sub.done ? 'done' : ''}">${escapeHtml(sub.text)}</span>
      <button class="subtask-delete" data-index="${i}">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
          <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
        </svg>
      </button>
    `;
    item.querySelector('.subtask-checkbox').addEventListener('click', () => {
      if (!state.editingId) return;
      const todo = state.todos.find(t => t.id === state.editingId);
      if (!todo) return;
      todo.subtasks[i].done = !todo.subtasks[i].done;
      renderSubtasks(todo.subtasks);
    });
    item.querySelector('.subtask-delete').addEventListener('click', () => {
      if (!state.editingId) return;
      const todo = state.todos.find(t => t.id === state.editingId);
      if (!todo) return;
      todo.subtasks.splice(i, 1);
      renderSubtasks(todo.subtasks);
    });
    list.appendChild(item);
  });
}

function setupEditModal() {
  document.getElementById('modalClose').addEventListener('click', closeEditModal);
  document.getElementById('cancelEditBtn').addEventListener('click', closeEditModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modalOverlay')) closeEditModal();
  });

  document.getElementById('saveEditBtn').addEventListener('click', () => {
    if (!state.editingId) return;
    const todo = state.todos.find(t => t.id === state.editingId);
    if (!todo) return;
    const newTitle = document.getElementById('editTitle').value.trim();
    if (!newTitle) return;
    todo.title = newTitle;
    todo.note = document.getElementById('editNote').value;
    todo.priority = document.getElementById('editPriority').value;
    todo.categoryId = document.getElementById('editCategory').value || null;
    todo.due = document.getElementById('editDue').value || null;
    save();
    render();
    closeEditModal();
  });

  document.getElementById('deleteTaskBtn').addEventListener('click', () => {
    if (!state.editingId) return;
    deleteTodo(state.editingId);
    closeEditModal();
  });

  // Subtask add
  const subtaskInput = document.getElementById('subtaskInput');
  document.getElementById('addSubtaskBtn').addEventListener('click', () => {
    const text = subtaskInput.value.trim();
    if (!text || !state.editingId) return;
    const todo = state.todos.find(t => t.id === state.editingId);
    if (!todo) return;
    todo.subtasks = todo.subtasks || [];
    todo.subtasks.push({ id: genId(), text, done: false });
    subtaskInput.value = '';
    renderSubtasks(todo.subtasks);
  });
  subtaskInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('addSubtaskBtn').click();
  });

  // Save on Enter in title
  document.getElementById('editTitle').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('saveEditBtn').click();
  });
}

// ===================== Category Modal =====================
let selectedColor = '#6366f1';

function setupCategoryModal() {
  document.getElementById('addCategoryBtn').addEventListener('click', () => {
    document.getElementById('categoryName').value = '';
    selectedColor = '#6366f1';
    document.querySelectorAll('.color-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.color === selectedColor);
    });
    document.getElementById('categoryModalOverlay').classList.add('open');
    document.getElementById('categoryName').focus();
  });

  document.getElementById('categoryModalClose').addEventListener('click', closeCategoryModal);
  document.getElementById('cancelCategoryBtn').addEventListener('click', closeCategoryModal);
  document.getElementById('categoryModalOverlay').addEventListener('click', e => {
    if (e.target === document.getElementById('categoryModalOverlay')) closeCategoryModal();
  });

  document.querySelectorAll('.color-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedColor = btn.dataset.color;
      document.querySelectorAll('.color-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });

  document.getElementById('saveCategoryBtn').addEventListener('click', () => {
    const name = document.getElementById('categoryName').value.trim();
    if (!name) return;
    state.categories.push({ id: genId(), name, color: selectedColor });
    save();
    render();
    closeCategoryModal();
  });

  document.getElementById('categoryName').addEventListener('keydown', e => {
    if (e.key === 'Enter') document.getElementById('saveCategoryBtn').click();
  });
}

function closeCategoryModal() {
  document.getElementById('categoryModalOverlay').classList.remove('open');
}

// ===================== Theme =====================
function setupTheme() {
  const saved = localStorage.getItem('todos-app-theme') || 'light';
  document.body.dataset.theme = saved;

  document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.body.dataset.theme;
    const next = current === 'light' ? 'dark' : 'light';
    document.body.dataset.theme = next;
    localStorage.setItem('todos-app-theme', next);
  });
}

// ===================== Search & Sort =====================
function setupSearch() {
  const input = document.getElementById('searchInput');
  let timer;
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      state.search = input.value;
      renderTasks();
    }, 150);
  });
}

function setupSort() {
  document.getElementById('sortSelect').addEventListener('change', e => {
    state.sort = e.target.value;
    renderTasks();
  });
}

// ===================== Navigation =====================
function setupNav() {
  document.querySelectorAll('.nav-item[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      setFilter(btn.dataset.filter);
    });
  });
}

// ===================== Drag & Drop =====================
let dragSrcId = null;

function onDragStart(e) {
  dragSrcId = e.currentTarget.dataset.id;
  e.currentTarget.classList.add('dragging');
  e.dataTransfer.effectAllowed = 'move';
}

function onDragOver(e) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  e.currentTarget.classList.add('drag-over');
}

function onDragLeave(e) {
  e.currentTarget.classList.remove('drag-over');
}

function onDrop(e) {
  e.preventDefault();
  e.currentTarget.classList.remove('drag-over');
  const targetId = e.currentTarget.dataset.id;
  if (dragSrcId === targetId) return;

  const srcIdx = state.todos.findIndex(t => t.id === dragSrcId);
  const tgtIdx = state.todos.findIndex(t => t.id === targetId);
  if (srcIdx === -1 || tgtIdx === -1) return;

  const [item] = state.todos.splice(srcIdx, 1);
  state.todos.splice(tgtIdx, 0, item);
  save();
  renderTasks();
}

function onDragEnd(e) {
  e.currentTarget.classList.remove('dragging');
  document.querySelectorAll('.task-item').forEach(el => el.classList.remove('drag-over'));
}

// ===================== Keyboard Shortcuts =====================
function setupKeyboard() {
  document.addEventListener('keydown', e => {
    // Close modal on Escape
    if (e.key === 'Escape') {
      if (document.getElementById('modalOverlay').classList.contains('open')) {
        closeEditModal();
      }
      if (document.getElementById('categoryModalOverlay').classList.contains('open')) {
        closeCategoryModal();
      }
    }

    // Ctrl/Cmd + K → focus search
    if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
      e.preventDefault();
      document.getElementById('searchInput').focus();
    }

    // Ctrl/Cmd + N → focus add task
    if ((e.ctrlKey || e.metaKey) && e.key === 'n') {
      e.preventDefault();
      document.getElementById('addTaskInput').focus();
    }
  });
}

// ===================== Init =====================
function init() {
  load();
  setupTheme();
  setupNav();
  setupAddForm();
  setupEditModal();
  setupCategoryModal();
  setupSearch();
  setupSort();
  setupKeyboard();
  render();

  // Demo data if empty
  if (state.todos.length === 0) {
    seedDemoData();
  }
}

function seedDemoData() {
  // Add sample categories
  const cats = [
    { id: genId(), name: '仕事', color: '#6366f1' },
    { id: genId(), name: 'プライベート', color: '#10b981' },
  ];
  state.categories = cats;

  const t = today();
  const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];
  const next3 = new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0];

  state.todos = [
    {
      id: genId(), title: 'プロジェクトの企画書を作成する', priority: 'high',
      categoryId: cats[0].id, due: t, note: 'クライアントへの提出期限は今日',
      subtasks: [
        { id: genId(), text: '市場調査', done: true },
        { id: genId(), text: 'コスト試算', done: false },
        { id: genId(), text: 'スケジュール作成', done: false },
      ],
      completed: false, createdAt: Date.now() - 5000,
    },
    {
      id: genId(), title: 'チームミーティングの準備', priority: 'medium',
      categoryId: cats[0].id, due: tomorrow, note: '',
      subtasks: [], completed: false, createdAt: Date.now() - 4000,
    },
    {
      id: genId(), title: '読書: アトミック・ハビット', priority: 'low',
      categoryId: cats[1].id, due: next3, note: '第3章まで読む',
      subtasks: [], completed: false, createdAt: Date.now() - 3000,
    },
    {
      id: genId(), title: 'ジムへ行く', priority: 'medium',
      categoryId: cats[1].id, due: t, note: '',
      subtasks: [], completed: false, createdAt: Date.now() - 2000,
    },
    {
      id: genId(), title: 'メールの返信をまとめて行う', priority: 'high',
      categoryId: cats[0].id, due: null, note: '',
      subtasks: [], completed: true, createdAt: Date.now() - 1000,
      completedAt: Date.now(),
    },
  ];

  save();
  render();
}

document.addEventListener('DOMContentLoaded', init);
