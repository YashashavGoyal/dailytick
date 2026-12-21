// ====================================================
// DailyTick Frontend Application
// Auto-updating, responsive Eisenhower productivity tool
// ====================================================

const API_BASE = '/api/v2';

function getStoredUser() {
  try {
    return JSON.parse(localStorage.getItem('dailytick_user') || 'null');
  } catch {
    localStorage.removeItem('dailytick_user');
    return null;
  }
}

// Application State
const state = {
  token: localStorage.getItem('dailytick_token') || null,
  user: getStoredUser(),
  currentTab: 'all',
  statusFilter: 'all',
  priorityFilter: '',
  searchQuery: '',
  tasks: [],
};

// ----------------------------------------------------
// Toast Notifications
// ----------------------------------------------------
function showToast(message, type = 'success') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <i class="fa-solid fa-${type === 'success' ? 'circle-check' : 'circle-exclamation'}"></i>
    <span>${escapeHTML(String(message))}</span>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

// ----------------------------------------------------
// API Request Helper
// ----------------------------------------------------
async function api(endpoint, options = {}) {
  const headers = {
    'Content-Type': 'application/json',
    ...options.headers,
  };

  if (state.token) {
    headers['Authorization'] = `Bearer ${state.token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401 && state.token) {
      logout();
      throw new Error('Session expired. Please log in again.');
    }
    const errMsg = data.error || data.message || 'Request failed';
    throw new Error(errMsg);
  }

  return data;
}

// ----------------------------------------------------
// Modal Controls
// ----------------------------------------------------
function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.add('show');
    document.body.style.overflow = 'hidden';
  }
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) {
    modal.classList.remove('show');
    document.body.style.overflow = 'auto';
  }
}

// Global click outside modal to close
window.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-overlay')) {
    e.target.classList.remove('show');
    document.body.style.overflow = 'auto';
  }
});

// ----------------------------------------------------
// Authentication Flow
// ----------------------------------------------------
function checkAuth() {
  const guestNav = document.getElementById('guestNav');
  const authNav = document.getElementById('authNav');
  const guestView = document.getElementById('guestView');
  const appView = document.getElementById('appView');
  const userNameDisplay = document.getElementById('userNameDisplay');
  const userAvatar = document.getElementById('userAvatar');

  if (state.token && state.user) {
    guestNav.style.display = 'none';
    guestView.style.display = 'none';
    authNav.style.display = 'flex';
    appView.style.display = 'block';

    const displayName = state.user.firstName || state.user.username;
    userNameDisplay.textContent = displayName;
    userAvatar.textContent = displayName.charAt(0).toUpperCase();

    // Fetch and render initial task data
    fetchAndRender();
  } else {
    guestNav.style.display = 'flex';
    guestView.style.display = 'block';
    authNav.style.display = 'none';
    appView.style.display = 'none';
  }
}

function setAuthSession(token, user) {
  state.token = token;
  state.user = user;
  localStorage.setItem('dailytick_token', token);
  localStorage.setItem('dailytick_user', JSON.stringify(user));
  checkAuth();
}

function logout() {
  state.token = null;
  state.user = null;
  state.tasks = [];
  localStorage.removeItem('dailytick_token');
  localStorage.removeItem('dailytick_user');
  checkAuth();
  showToast('Logged out successfully');
}

// ----------------------------------------------------
// Task Rendering & Views
// ----------------------------------------------------
async function fetchAndRender() {
  if (!state.token) return;

  try {
    // 1. Fetch general task list with filters
    const queryParams = new URLSearchParams();
    if (state.statusFilter !== 'all') queryParams.append('status', state.statusFilter);
    if (state.priorityFilter) queryParams.append('priority', state.priorityFilter);
    if (state.searchQuery.trim()) queryParams.append('search', state.searchQuery.trim());

    const queryString = queryParams.toString() ? `?${queryParams.toString()}` : '';
    const resTasks = await api(`/tasks${queryString}`);
    state.tasks = resTasks.data || [];

    // 2. Fetch urgent list for badge count & urgent view
    const resUrgent = await api('/tasks/urgent');
    const urgentTasks = resUrgent.data || [];

    // 3. Keep "All Tasks" badge showing true total even when filters are active
    const hasFilters =
      state.statusFilter !== 'all' ||
      Boolean(state.priorityFilter) ||
      Boolean(state.searchQuery.trim());

    let totalTasksCount = state.tasks.length;
    if (hasFilters) {
      const resStats = await api('/tasks/efficiency');
      totalTasksCount = resStats.data?.totalTasks ?? state.tasks.length;
    }

    // Update Header Counter Badges
    document.getElementById('countAll').textContent = totalTasksCount;
    document.getElementById('countUrgent').textContent = urgentTasks.length;

    // Render based on current active tab
    if (state.currentTab === 'all') {
      renderAllTasksList(state.tasks);
    } else if (state.currentTab === 'urgent') {
      renderUrgentTasksList(urgentTasks);
    } else if (state.currentTab === 'matrix') {
      await renderMatrixView();
    } else if (state.currentTab === 'efficiency') {
      await renderEfficiencyView();
    }
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    return false;
  }
}

// Render "All Tasks"
function renderAllTasksList(tasks) {
  const container = document.getElementById('tasksList');
  if (!container) return;

  if (tasks.length === 0) {
    const hasFilters =
      state.statusFilter !== 'all' ||
      Boolean(state.priorityFilter) ||
      Boolean(state.searchQuery.trim());

    if (hasFilters) {
      container.innerHTML = `
        <div class="empty-state">
          <i class="fa-solid fa-filter-circle-xmark empty-state-icon"></i>
          <h4>No matching tasks</h4>
          <p>No tasks match your current search or filter criteria.</p>
          <button class="btn btn-secondary" onclick="clearTaskFilters()">
            <i class="fa-solid fa-rotate-left"></i> Clear Filters
          </button>
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-list-check empty-state-icon"></i>
        <h4>No tasks found</h4>
        <p>You have no tasks yet. Add your first task to get started.</p>
        <button class="btn btn-primary" onclick="openCreateTaskModal()">
          <i class="fa-solid fa-plus"></i> Create Your First Task
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = tasks.map((task) => buildTaskItemHTML(task)).join('');
}

function clearTaskFilters() {
  state.statusFilter = 'all';
  state.priorityFilter = '';
  state.searchQuery = '';

  document.querySelectorAll('.filter-pill').forEach((p) => {
    p.classList.toggle('active', p.getAttribute('data-status') === 'all');
  });
  const priorityEl = document.getElementById('priorityFilter');
  if (priorityEl) priorityEl.value = '';
  const searchEl = document.getElementById('taskSearchInput');
  if (searchEl) searchEl.value = '';

  fetchAndRender();
}

// Render "Urgent & Deadlines"
function renderUrgentTasksList(tasks) {
  const container = document.getElementById('urgentTasksList');
  if (!container) return;

  if (tasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-circle-check empty-state-icon" style="color: var(--accent-primary)"></i>
        <h4>All Clear!</h4>
        <p>No urgent tasks or overdue deadlines currently need action.</p>
      </div>
    `;
    return;
  }

  container.innerHTML = tasks.map((task) => buildTaskItemHTML(task)).join('');
}

// Render "Eisenhower Matrix" 2x2 Grid
async function renderMatrixView() {
  const matrixData = await api('/tasks/matrix');
  const matrix = matrixData.data || { do: [], decide: [], delegate: [], delete: [] };

  renderMatrixBox('matrixListDo', matrix.do);
  renderMatrixBox('matrixListDecide', matrix.decide);
  renderMatrixBox('matrixListDelegate', matrix.delegate);
  renderMatrixBox('matrixListDelete', matrix.delete);
}

function renderMatrixBox(elementId, items = []) {
  const el = document.getElementById(elementId);
  if (!el) return;

  if (items.length === 0) {
    el.innerHTML = `<span style="font-size: 0.8rem; color: var(--text-muted); padding: 8px 0;">No tasks in this quadrant</span>`;
    return;
  }

  el.innerHTML = items
    .map(
      (task) => `
    <div class="matrix-task-item ${task.status === 'completed' ? 'completed' : ''}">
      <div class="matrix-item-left">
        <button class="task-check-btn" onclick="toggleTaskStatus('${task.id}', '${task.status}')">
          <div class="checkbox-circle">
            ${task.status === 'completed' ? '<i class="fa-solid fa-check" style="font-size: 11px;"></i>' : ''}
          </div>
        </button>
        <span class="matrix-item-title">${escapeHTML(task.title)}</span>
      </div>
      <div class="task-actions">
        <button class="btn-task-action" onclick="openEditTaskModal('${task.id}')" title="Edit">
          <i class="fa-solid fa-pen"></i>
        </button>
        <button class="btn-task-action delete" onclick="deleteTask('${task.id}')" title="Delete">
          <i class="fa-regular fa-trash-can"></i>
        </button>
      </div>
    </div>
  `
    )
    .join('');
}

// Render "Efficiency Dashboard"
async function renderEfficiencyView() {
  const res = await api('/tasks/efficiency');
  const stats = res.data;
  if (!stats) return;

  // Circular gauge percentage (weighted Efficiency Score)
  const gauge = document.getElementById('completionGauge');
  const rateText = document.getElementById('effRateText');
  const score = stats.efficiencyScore ?? stats.completionRate ?? 0;

  rateText.textContent = `${score}%`;
  gauge.style.background = `conic-gradient(var(--accent-primary) ${score * 3.6}deg, var(--bg-surface-elevated) 0deg)`;

  document.getElementById('effCompletedText').textContent = stats.completedTasks;
  document.getElementById('effPendingText').textContent = stats.pendingTasks;
  document.getElementById('effTotalText').textContent = stats.totalTasks;
  const onTimeEl = document.getElementById('effOnTimeText');
  if (onTimeEl) onTimeEl.textContent = `${stats.onTimeRate ?? 0}%`;

  document.getElementById('effUrgentCount').textContent = stats.urgentPendingCount;
  document.getElementById('effImportantCount').textContent = stats.importantPendingCount;
  document.getElementById('effOverdueCount').textContent = stats.overdueTasksCount;
  document.getElementById('effAvgTime').textContent = `${stats.averageCompletionTime} m`;
}

// Task Card HTML Builder
function buildTaskItemHTML(task) {
  const isCompleted = task.status === 'completed';
  const dueDateStr = task.dueDate ? formatDueDate(task.dueDate) : null;
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && !isCompleted;

  return `
    <div class="task-item ${isCompleted ? 'completed' : ''}" id="task-${task.id}">
      <button class="task-check-btn" onclick="toggleTaskStatus('${task.id}', '${task.status}')">
        <div class="checkbox-circle">
          ${isCompleted ? '<i class="fa-solid fa-check" style="font-size: 12px;"></i>' : ''}
        </div>
      </button>

      <div class="task-details">
        <div class="task-header-row">
          <h4 class="task-title">${escapeHTML(task.title)}</h4>
          <div class="task-actions">
            <button class="btn-task-action" onclick="openEditTaskModal('${task.id}')" title="Edit Task">
              <i class="fa-solid fa-pen"></i>
            </button>
            <button class="btn-task-action delete" onclick="deleteTask('${task.id}')" title="Delete Task">
              <i class="fa-regular fa-trash-can"></i>
            </button>
          </div>
        </div>

        ${task.description ? `<p class="task-description">${escapeHTML(task.description)}</p>` : ''}

        <div class="task-meta-row">
          <!-- Eisenhower Badges (Clickable toggles for instant write-update) -->
          <button class="badge ${task.isImportant ? 'badge-important' : 'badge-priority'}" 
                  onclick="toggleEisenhowerMark('${task.id}', 'isImportant', ${!task.isImportant})" 
                  title="Toggle Important" style="cursor: pointer; border: none;">
            <i class="fa-solid fa-star"></i> ${task.isImportant ? 'Important' : 'Normal'}
          </button>

          <button class="badge ${task.isUrgent ? 'badge-urgent' : 'badge-priority'}" 
                  onclick="toggleEisenhowerMark('${task.id}', 'isUrgent', ${!task.isUrgent})" 
                  title="Toggle Urgent" style="cursor: pointer; border: none;">
            <i class="fa-solid fa-fire"></i> ${task.isUrgent ? 'Urgent' : 'Low Urgency'}
          </button>

          <span class="badge badge-priority">Priority ${task.priority}</span>

          ${dueDateStr ? `<span class="badge badge-due ${isOverdue ? 'overdue' : ''}"><i class="fa-regular fa-calendar"></i> ${dueDateStr}</span>` : ''}

          ${task.estimatedTime ? `<span class="badge badge-priority"><i class="fa-regular fa-clock"></i> Est ${task.estimatedTime}m</span>` : ''}

          ${task.actualTime ? `<span class="badge badge-priority"><i class="fa-solid fa-stopwatch"></i> ${task.actualTime}m</span>` : ''}

          ${(task.tags || []).map((tag) => `<span class="badge badge-priority">#${escapeHTML(tag)}</span>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function formatDueDate(isoStr) {
  const d = new Date(isoStr);
  const now = new Date();

  if (d.getTime() < now.getTime()) {
    return `Overdue (${d.toLocaleDateString()})`;
  }

  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDue = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDays = Math.round((startOfDue.getTime() - startOfToday.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return `Due Today (${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })})`;
  if (diffDays === 1) return `Due Tomorrow`;
  return `Due ${d.toLocaleDateString()}`;
}

function escapeHTML(str) {
  if (!str) return '';
  return str.replace(/[&<>'"]/g, 
    tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
  );
}

// ----------------------------------------------------
// Write Actions (Always Auto-Refresh Frontend)
// ----------------------------------------------------

// 1. Quick Status Toggle
async function toggleTaskStatus(id, currentStatus) {
  const newStatus = currentStatus === 'completed' ? 'todo' : 'completed';
  try {
    await api(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus }),
    });
    showToast(newStatus === 'completed' ? 'Task marked completed' : 'Task restored to todo');
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 2. Quick Eisenhower Mark Toggle
async function toggleEisenhowerMark(id, field, value) {
  try {
    await api(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ [field]: value }),
    });
    showToast(`Updated task priority mark`);
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 3. Delete Task
async function deleteTask(id) {
  if (!confirm('Are you sure you want to delete this task?')) return;

  try {
    await api(`/tasks/${id}`, { method: 'DELETE' });
    showToast('Task deleted successfully');
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 4. Create / Edit Task Modal Submission
function openCreateTaskModal(defaults = {}) {
  document.getElementById('taskModalTitle').textContent = 'Create New Task';
  document.getElementById('editTaskId').value = '';
  document.getElementById('taskTitle').value = '';
  document.getElementById('taskDescription').value = '';
  document.getElementById('taskStatus').value = defaults.status || 'todo';
  document.getElementById('taskPriority').value = '3';
  document.getElementById('taskDueDate').value = '';
  document.getElementById('taskEstTime').value = '';
  document.getElementById('taskActualTime').value = '';
  document.getElementById('taskTags').value = '';

  document.getElementById('taskIsImportant').checked = Boolean(defaults.isImportant);
  document.getElementById('taskIsUrgent').checked = Boolean(defaults.isUrgent);

  openModal('taskModal');
}

async function openEditTaskModal(id) {
  try {
    const res = await api(`/tasks/${id}`);
    const task = res.data;

    document.getElementById('taskModalTitle').textContent = 'Edit Task';
    document.getElementById('editTaskId').value = task.id;
    document.getElementById('taskTitle').value = task.title;
    document.getElementById('taskDescription').value = task.description || '';
    document.getElementById('taskStatus').value = task.status;
    document.getElementById('taskPriority').value = String(task.priority);

    if (task.dueDate) {
      const d = new Date(task.dueDate);
      d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
      document.getElementById('taskDueDate').value = d.toISOString().slice(0, 16);
    } else {
      document.getElementById('taskDueDate').value = '';
    }

    document.getElementById('taskEstTime').value = task.estimatedTime || '';
    document.getElementById('taskActualTime').value = task.actualTime || '';
    document.getElementById('taskTags').value = Array.isArray(task.tags) ? task.tags.join(', ') : '';
    document.getElementById('taskIsImportant').checked = Boolean(task.isImportant);
    document.getElementById('taskIsUrgent').checked = Boolean(task.isUrgent);

    openModal('taskModal');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

document.getElementById('taskForm')?.addEventListener('submit', async (e) => {
  e.preventDefault();

  const id = document.getElementById('editTaskId').value;
  const payload = {
    title: document.getElementById('taskTitle').value.trim(),
    description: document.getElementById('taskDescription').value.trim() || null,
    isImportant: document.getElementById('taskIsImportant').checked,
    isUrgent: document.getElementById('taskIsUrgent').checked,
    status: document.getElementById('taskStatus').value,
    priority: Number(document.getElementById('taskPriority').value),
    dueDate: document.getElementById('taskDueDate').value
      ? new Date(document.getElementById('taskDueDate').value).toISOString()
      : null,
    estimatedTime: document.getElementById('taskEstTime').value
      ? Number(document.getElementById('taskEstTime').value)
      : null,
    actualTime: document.getElementById('taskActualTime').value
      ? Number(document.getElementById('taskActualTime').value)
      : null,
    tags: document
      .getElementById('taskTags')
      .value.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  };

  const saveBtn = document.getElementById('btnSaveTask');
  if (saveBtn) saveBtn.disabled = true;

  try {
    if (id) {
      await api(`/tasks/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
      showToast('Task updated successfully');
    } else {
      await api('/tasks', { method: 'POST', body: JSON.stringify(payload) });
      showToast('Task created successfully');
    }

    closeModal('taskModal');
    // Instant Auto-Refresh
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
});

// ----------------------------------------------------
// Print Options & Formats
// ----------------------------------------------------
document.getElementById('btnPrint')?.addEventListener('click', () => {
  openModal('printModal');
});

document.getElementById('btnConfirmPrint')?.addEventListener('click', async () => {
  const format = document.querySelector('input[name="printFormat"]:checked')?.value || 'simple';
  const includeCompleted = document.getElementById('printIncludeCompleted')?.checked || false;

  try {
    const res = await api(`/tasks/print?format=${format}&includeCompleted=${includeCompleted}`);
    const data = res.data;

    const printArea = document.getElementById('printArea');
    const todayStr = new Date().toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });

    const renderPrintMatrixItems = (items = []) =>
      items
        .map((t) => {
          const done = t.status === 'completed';
          const box = done ? '✓' : '';
          const title = done ? `<s>${escapeHTML(t.title)}</s>` : `<strong>${escapeHTML(t.title)}</strong>`;
          const due = t.dueDate ? ` (${new Date(t.dueDate).toLocaleDateString()})` : '';
          return `<li><span class="print-checkbox-box">${box}</span> ${title}${due}</li>`;
        })
        .join('') || '<li>None</li>';

    if (format === 'eisenhower') {
      const matrix = data.matrix || {};
      printArea.innerHTML = `
        <div class="print-page-header">
          <div>
            <h1>DailyTick — Eisenhower Matrix Agenda</h1>
            <span>Productive Task Categorization Sheet</span>
          </div>
          <span>Date: ${todayStr}</span>
        </div>

        <div class="print-matrix-grid">
          <div class="print-quadrant">
            <div class="print-quadrant-title">
              <span>DO FIRST (Urgent & Important)</span>
              <span>${matrix.do?.length || 0} tasks</span>
            </div>
            <ul>${renderPrintMatrixItems(matrix.do)}</ul>
          </div>

          <div class="print-quadrant">
            <div class="print-quadrant-title">
              <span>SCHEDULE (Important, Not Urgent)</span>
              <span>${matrix.decide?.length || 0} tasks</span>
            </div>
            <ul>${renderPrintMatrixItems(matrix.decide)}</ul>
          </div>

          <div class="print-quadrant">
            <div class="print-quadrant-title">
              <span>DELEGATE (Urgent, Not Important)</span>
              <span>${matrix.delegate?.length || 0} tasks</span>
            </div>
            <ul>${renderPrintMatrixItems(matrix.delegate)}</ul>
          </div>

          <div class="print-quadrant">
            <div class="print-quadrant-title">
              <span>ELIMINATE (Neither Urgent nor Important)</span>
              <span>${matrix.delete?.length || 0} tasks</span>
            </div>
            <ul>${renderPrintMatrixItems(matrix.delete)}</ul>
          </div>
        </div>
      `;
    } else {
      // Simple Format
      const tasks = data.tasks || [];
      printArea.innerHTML = `
        <div class="print-page-header">
          <div>
            <h1>DailyTick — Task Checklist</h1>
            <span>Total Tasks: ${tasks.length}</span>
          </div>
          <span>Date: ${todayStr}</span>
        </div>

        <table class="print-simple-table">
          <thead>
            <tr>
              <th style="width: 40px;"></th>
              <th>Task Title & Context</th>
              <th style="width: 130px;">Priority / Matrix</th>
              <th style="width: 120px;">Deadline</th>
            </tr>
          </thead>
          <tbody>
            ${tasks
              .map(
                (t) => {
                  const done = t.status === 'completed';
                  return `
              <tr>
                <td><span class="print-checkbox-box">${done ? '✓' : ''}</span></td>
                <td>
                  ${done ? `<s>${escapeHTML(t.title)}</s>` : `<strong>${escapeHTML(t.title)}</strong>`}
                  ${t.description ? `<br><small style="color: #666;">${escapeHTML(t.description)}</small>` : ''}
                </td>
                <td>
                  ${t.isUrgent ? '⚡ Urgent ' : ''}${t.isImportant ? '⭐ Important' : ''} (P${t.priority})
                </td>
                <td>${t.dueDate ? new Date(t.dueDate).toLocaleDateString() : '—'}</td>
              </tr>
            `;
                }
              )
              .join('')}
          </tbody>
        </table>
      `;
    }

    closeModal('printModal');
    // Trigger browser print
    setTimeout(() => {
      window.print();
    }, 200);
  } catch (err) {
    showToast(err.message, 'error');
  }
});

// ----------------------------------------------------
// UI Events, Filters & Tabs Setup
// ----------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  checkAuth();

  // Navigation tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.remove('active'));

      btn.classList.add('active');
      const tabId = btn.getAttribute('data-tab');
      state.currentTab = tabId;

      const contentEl = document.getElementById(`tab${tabId.charAt(0).toUpperCase() + tabId.slice(1)}`);
      if (contentEl) contentEl.classList.add('active');

      fetchAndRender();
    });
  });

  // Filter Pills (All / To Do / In Progress / Completed)
  document.querySelectorAll('.filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.statusFilter = pill.getAttribute('data-status');
      fetchAndRender();
    });
  });

  // Priority Filter
  document.getElementById('priorityFilter')?.addEventListener('change', (e) => {
    state.priorityFilter = e.target.value;
    fetchAndRender();
  });

  // Search Input with Debounce
  let searchTimeout = null;
  document.getElementById('taskSearchInput')?.addEventListener('input', (e) => {
    clearTimeout(searchTimeout);
    searchTimeout = setTimeout(() => {
      state.searchQuery = e.target.value;
      fetchAndRender();
    }, 250);
  });

  // Manual Refresh Button with Spinning Animation
  const btnRefresh = document.getElementById('btnRefresh');
  btnRefresh?.addEventListener('click', async () => {
    const icon = btnRefresh.querySelector('i');
    icon?.classList.add('fa-spin');
    const ok = await fetchAndRender();
    if (ok) showToast('Synchronized with DailyTick');
    setTimeout(() => icon?.classList.remove('fa-spin'), 600);
  });

  // New Task Button
  document.getElementById('btnNewTask')?.addEventListener('click', () => {
    openCreateTaskModal();
  });

  // Logout Button
  document.getElementById('btnLogout')?.addEventListener('click', logout);

  // Guest Nav Buttons
  document.getElementById('navLoginBtn')?.addEventListener('click', () => openModal('loginModal'));
  document.getElementById('heroLoginBtn')?.addEventListener('click', () => openModal('loginModal'));
  document.getElementById('navRegisterBtn')?.addEventListener('click', () => openModal('registerModal'));
  document.getElementById('heroGetStartedBtn')?.addEventListener('click', () => openModal('registerModal'));

  // Switch between Login and Register Modals
  document.getElementById('linkToRegister')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeModal('loginModal');
    openModal('registerModal');
  });

  document.getElementById('linkToLogin')?.addEventListener('click', (e) => {
    e.preventDefault();
    closeModal('registerModal');
    openModal('loginModal');
  });

  // Login Form Submission
  document.getElementById('loginForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value.trim();
    const password = document.getElementById('loginPassword').value;

    try {
      const res = await api('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });

      setAuthSession(res.data.token, res.data.user);
      closeModal('loginModal');
      showToast(`Welcome back, ${res.data.user.username}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Register Form Submission
  document.getElementById('registerForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = document.getElementById('regEmail').value.trim();
    const username = document.getElementById('regUsername').value.trim();
    const firstName = document.getElementById('regFirstName').value.trim() || null;
    const lastName = document.getElementById('regLastName').value.trim() || null;
    const password = document.getElementById('regPassword').value;

    try {
      const res = await api('/auth/register', {
        method: 'POST',
        body: JSON.stringify({ email, username, firstName, lastName, password }),
      });

      setAuthSession(res.data.token, res.data.user);
      closeModal('registerModal');
      showToast(`Welcome to DailyTick, ${res.data.user.username}!`);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });
});