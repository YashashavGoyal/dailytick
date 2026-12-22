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
  focus: {
    taskId: null,
    taskTitle: '',
    baseActualTime: 0,
    elapsedSeconds: 0,
    paused: false,
    intervalId: null,
  },
};

function getTodayDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function applyTheme(theme) {
  const normalized = theme === 'light' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', normalized);
  localStorage.setItem('dailytick_theme', normalized);

  const btn = document.getElementById('btnThemeToggle');
  if (btn) {
    btn.innerHTML =
      normalized === 'light'
        ? '<i class="fa-solid fa-moon"></i>'
        : '<i class="fa-solid fa-circle-half-stroke"></i>';
    btn.title = normalized === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme';
  }

  const drawerThemeLabel = document.getElementById('drawerThemeLabel');
  if (drawerThemeLabel) {
    drawerThemeLabel.textContent =
      normalized === 'light' ? 'Switch to Dark Theme' : 'Switch to Light Theme';
  }
}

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

    const drawerName = document.getElementById('drawerUserName');
    const drawerAvatar = document.getElementById('drawerUserAvatar');
    const mobileMenuBtn = document.getElementById('btnMobileMenu');
    if (drawerName) drawerName.textContent = displayName;
    if (drawerAvatar) drawerAvatar.textContent = displayName.charAt(0).toUpperCase();
    if (mobileMenuBtn) mobileMenuBtn.classList.add('is-auth');

    // Fetch and render initial task data
    fetchAndRender();
  } else {
    guestNav.style.display = 'flex';
    guestView.style.display = 'block';
    authNav.style.display = 'none';
    appView.style.display = 'none';

    const mobileMenuBtn = document.getElementById('btnMobileMenu');
    if (mobileMenuBtn) mobileMenuBtn.classList.remove('is-auth');
    closeMobileDrawer();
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

    const todayKey = getTodayDateKey();
    const tzOffset = new Date().getTimezoneOffset();

    // 2. Fetch today, urgent, challenges, and efficiency/streak summary in parallel
    const [resToday, resUrgent, resChallenges, resStats] = await Promise.all([
      api(`/tasks/today?date=${todayKey}&tzOffset=${tzOffset}`),
      api('/tasks/urgent'),
      api(`/challenges?date=${todayKey}`),
      api(`/tasks/efficiency?tzOffset=${tzOffset}`),
    ]);

    const todayTasks = resToday.data || [];
    const urgentTasks = resUrgent.data || [];
    const challengesData = resChallenges.data || { today: [], history: [] };
    const statsData = resStats.data || null;

    const totalTasksCount = statsData?.totalTasks ?? state.tasks.length;
    const pendingChallengesCount = (challengesData.today || []).filter((c) => !c.isCompleted).length;

    // Update Header Counter Badges & Streak Pill
    document.getElementById('countAll').textContent = totalTasksCount;
    document.getElementById('countToday').textContent = todayTasks.length;
    document.getElementById('countUrgent').textContent = urgentTasks.length;
    document.getElementById('countChallenges').textContent = pendingChallengesCount;

    const streakCount = statsData?.streak?.currentStreak ?? 0;
    const headerStreakEl = document.getElementById('headerStreakCount');
    if (headerStreakEl) headerStreakEl.textContent = `${streakCount}d`;

    // Render based on current active tab
    if (state.currentTab === 'all') {
      renderAllTasksList(state.tasks);
    } else if (state.currentTab === 'today') {
      renderTodayTasksList(todayTasks);
    } else if (state.currentTab === 'urgent') {
      renderUrgentTasksList(urgentTasks);
    } else if (state.currentTab === 'matrix') {
      await renderMatrixView();
    } else if (state.currentTab === 'challenges') {
      renderChallengesView(challengesData);
    } else if (state.currentTab === 'efficiency') {
      renderEfficiencyView(statsData);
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
        <span class="matrix-item-title clickable" onclick="openEditTaskModal('${task.id}')" title="Click to edit">${escapeHTML(task.title)}</span>
      </div>
      <div class="task-actions">
        <span class="badge badge-priority" style="font-size: 0.65rem;">P${task.priority}</span>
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

// Render "My Day / Today's Plan"
function renderTodayTasksList(tasks) {
  const container = document.getElementById('todayTasksList');
  if (!container) return;

  const titleEl = document.getElementById('todayDateTitle');
  if (titleEl) {
    const todayLabel = new Date().toLocaleDateString(undefined, {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
    });
    titleEl.textContent = `My Day — ${todayLabel}`;
  }

  const doneCount = tasks.filter((t) => t.status === 'completed').length;
  const pct = tasks.length > 0 ? Math.round((doneCount / tasks.length) * 100) : 0;
  const barEl = document.getElementById('todayProgressBar');
  const textEl = document.getElementById('todayProgressText');
  if (barEl) barEl.style.width = `${pct}%`;
  if (textEl) textEl.textContent = `${doneCount} of ${tasks.length} completed (${pct}%)`;

  if (tasks.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-sun empty-state-icon" style="color: var(--important-amber)"></i>
        <h4>Your Today list is clear</h4>
        <p>Pin tasks from All Tasks using the sun button, or plan a new task for today.</p>
        <button class="btn btn-primary" onclick="openCreateTaskModal({ plannedToday: true })">
          <i class="fa-solid fa-plus"></i> Plan Task for Today
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = tasks.map((task) => buildTaskItemHTML(task)).join('');
}

// Render "Daily Challenges"
function renderChallengesView(data) {
  const todayList = document.getElementById('todayChallengesList');
  const historySection = document.getElementById('challengesHistorySection');
  const historyList = document.getElementById('historyChallengesList');
  if (!todayList) return;

  const todayItems = data.today || [];
  const historyItems = data.history || [];
  const doneCount = todayItems.filter((c) => c.isCompleted).length;

  document.getElementById('challengeDoneCount').textContent = doneCount;
  document.getElementById('challengeTotalCount').textContent = todayItems.length;

  if (todayItems.length === 0) {
    todayList.innerHTML = `
      <div class="empty-state">
        <i class="fa-solid fa-trophy empty-state-icon" style="color: var(--important-amber)"></i>
        <h4>No challenges set for today</h4>
        <p>Add a 1-day challenge above to push your focus and build your daily streak!</p>
      </div>
    `;
  } else {
    todayList.innerHTML = todayItems.map((c) => buildChallengeItemHTML(c, true)).join('');
  }

  if (historySection && historyList) {
    if (historyItems.length > 0) {
      historySection.style.display = 'block';
      historyList.innerHTML = historyItems.map((c) => buildChallengeItemHTML(c, false)).join('');
    } else {
      historySection.style.display = 'none';
    }
  }
}

function buildChallengeItemHTML(c, isToday) {
  const pct = Math.min(100, Math.round((c.currentCount / Math.max(1, c.targetCount)) * 100));
  return `
    <div class="challenge-item ${c.isCompleted ? 'completed' : ''}">
      <div class="challenge-main">
        <div class="challenge-title-row">
          ${isToday ? `
            <button class="task-check-btn" onclick="toggleChallengeComplete('${c.id}', ${!c.isCompleted})" title="Toggle Complete">
              <div class="checkbox-circle">
                ${c.isCompleted ? '<i class="fa-solid fa-check" style="font-size: 11px;"></i>' : ''}
              </div>
            </button>
          ` : `<span class="badge badge-priority">${escapeHTML(c.challengeDate)}</span>`}
          <span class="challenge-title">${escapeHTML(c.title)}</span>
        </div>
        <div class="challenge-progress-track">
          <div class="challenge-progress-fill" style="width: ${pct}%"></div>
        </div>
      </div>
      <div class="challenge-actions">
        <span class="challenge-count-badge">${c.currentCount}/${c.targetCount}</span>
        ${isToday && c.targetCount > 1 ? `
          <button class="btn btn-secondary btn-sm" onclick="incrementChallenge('${c.id}', -1)" title="Decrease">-1</button>
          <button class="btn btn-primary btn-sm" onclick="incrementChallenge('${c.id}', 1)" title="Increase">+1</button>
        ` : ''}
        <button class="btn-task-action delete" onclick="deleteChallenge('${c.id}')" title="Delete Challenge">
          <i class="fa-regular fa-trash-can"></i>
        </button>
      </div>
    </div>
  `;
}

// Render "Efficiency Dashboard"
function renderEfficiencyView(stats) {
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

  const estAccEl = document.getElementById('effEstAccText');
  if (estAccEl) {
    estAccEl.textContent = stats.estimationAccuracy !== null && stats.estimationAccuracy !== undefined
      ? `${stats.estimationAccuracy}%`
      : '—';
  }

  // Streaks & 30-day heatmap
  const streak = stats.streak;
  if (streak) {
    document.getElementById('streakCurrentText').textContent = streak.currentStreak;
    document.getElementById('streakBestText').textContent = streak.bestStreak;
    document.getElementById('streakActiveDaysText').textContent = streak.totalActiveDays;
    document.getElementById('streakTodayText').textContent =
      (streak.todayCompletedTasks || 0) + (streak.todayCompletedChallenges || 0);

    const graceEl = document.getElementById('streakGraceLabel');
    if (graceEl) {
      graceEl.textContent = streak.graceDayUsed ? 'Rest day used in streak' : '1 rest day grace active';
    }

    const heatmapEl = document.getElementById('activityHeatmap');
    if (heatmapEl && Array.isArray(streak.heatmap)) {
      heatmapEl.innerHTML = streak.heatmap
        .map(
          (day) =>
            `<div class="heatmap-cell level-${day.level}" title="${day.date}: ${day.count} completed"></div>`
        )
        .join('');
    }
  }

  // 7-day trend bars
  const trendEl = document.getElementById('dailyTrendChart');
  if (trendEl && Array.isArray(stats.dailyTrend)) {
    const maxCount = Math.max(1, ...stats.dailyTrend.map((d) => d.tasksCompleted));
    trendEl.innerHTML = stats.dailyTrend
      .map((d) => {
        const heightPct = Math.max(6, Math.round((d.tasksCompleted / maxCount) * 80));
        const label = new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, { weekday: 'short' });
        return `
          <div class="trend-bar-col" title="${d.date}: ${d.tasksCompleted} completed, ${d.totalTimeSpent}m">
            <span class="trend-bar-count">${d.tasksCompleted}</span>
            <div class="trend-bar-fill" style="height: ${heightPct}px;"></div>
            <span class="trend-bar-label">${label}</span>
          </div>
        `;
      })
      .join('');
  }
}

// Task Card HTML Builder
function buildTaskItemHTML(task) {
  const isCompleted = task.status === 'completed';
  const dueDateStr = task.dueDate ? formatDueDate(task.dueDate, isCompleted) : null;
  const isOverdue = task.dueDate && new Date(task.dueDate) < new Date() && !isCompleted;
  const quadrantClass =
    task.isImportant && task.isUrgent
      ? 'q-do'
      : task.isImportant
        ? 'q-decide'
        : task.isUrgent
          ? 'q-delegate'
          : 'q-delete';

  return `
    <div class="task-item ${quadrantClass} ${isCompleted ? 'completed' : ''}" id="task-${task.id}">
      <button class="task-check-btn" onclick="toggleTaskStatus('${task.id}', '${task.status}')">
        <div class="checkbox-circle">
          ${isCompleted ? '<i class="fa-solid fa-check" style="font-size: 12px;"></i>' : ''}
        </div>
      </button>

      <div class="task-details">
        <div class="task-header-row">
          <h4 class="task-title">${escapeHTML(task.title)}</h4>
          <div class="task-actions">
            ${!isCompleted ? `
              <button class="btn-task-action" onclick="startFocusTimer('${task.id}', '${encodeURIComponent(task.title)}', ${task.actualTime || 0})" title="Start Focus Timer">
                <i class="fa-solid fa-play"></i>
              </button>
            ` : ''}
            <button class="btn-task-action ${task.plannedDate === getTodayDateKey() ? 'active-today' : ''}" onclick="togglePlanToday('${task.id}', '${task.plannedDate || ''}')" title="Toggle My Day">
              <i class="fa-solid fa-sun"></i>
            </button>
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

          ${task.status === 'in_progress' ? `<span class="badge badge-in-progress"><i class="fa-solid fa-spinner"></i> In Progress</span>` : ''}

          ${dueDateStr ? `<span class="badge badge-due ${isOverdue ? 'overdue' : ''}"><i class="fa-regular fa-calendar"></i> ${dueDateStr}</span>` : ''}

          ${task.estimatedTime ? `<span class="badge badge-priority"><i class="fa-regular fa-clock"></i> Est ${task.estimatedTime}m</span>` : ''}

          ${task.actualTime ? `<span class="badge badge-priority"><i class="fa-solid fa-stopwatch"></i> ${task.actualTime}m</span>` : ''}

          ${task.recurrence && task.recurrence !== 'none' ? `<span class="badge badge-priority"><i class="fa-solid fa-repeat"></i> ${escapeHTML(task.recurrence)}</span>` : ''}

          ${(task.tags || []).map((tag) => `<span class="badge badge-priority">#${escapeHTML(tag)}</span>`).join('')}
        </div>
      </div>
    </div>
  `;
}

function formatDueDate(isoStr, isCompleted = false) {
  const d = new Date(isoStr);
  const now = new Date();

  if (isCompleted) {
    return `Due ${d.toLocaleDateString()}`;
  }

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
  document.getElementById('taskRecurrence').value = 'none';
  document.getElementById('taskPlanToday').checked = Boolean(defaults.plannedToday);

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
    document.getElementById('taskRecurrence').value = task.recurrence || 'none';
    document.getElementById('taskPlanToday').checked = task.plannedDate === getTodayDateKey();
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
    recurrence: document.getElementById('taskRecurrence').value || 'none',
    plannedDate: document.getElementById('taskPlanToday').checked ? getTodayDateKey() : null,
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
function insertQuickToken(token) {
  const input = document.getElementById('quickAddInput');
  if (!input) return;
  const current = input.value.trim();
  input.value = current ? `${current} ${token} ` : `${token} `;
  input.focus();
}

async function applyChallengePreset(title, targetCount = 1) {
  try {
    await api('/challenges', {
      method: 'POST',
      body: JSON.stringify({
        title,
        challengeDate: getTodayDateKey(),
        targetCount,
      }),
    });
    showToast(`Challenge "${title}" added!`);
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openMobileDrawer() {
  document.getElementById('mobileDrawer')?.classList.add('show');
  document.getElementById('mobileDrawerBackdrop')?.classList.add('show');
  document.getElementById('mobileDrawer')?.setAttribute('aria-hidden', 'false');
  document.body.style.overflow = 'hidden';
}

function closeMobileDrawer() {
  document.getElementById('mobileDrawer')?.classList.remove('show');
  document.getElementById('mobileDrawerBackdrop')?.classList.remove('show');
  document.getElementById('mobileDrawer')?.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = 'auto';
}

function navigateTabFromDrawer(tabId) {
  closeMobileDrawer();
  const btn = document.querySelector(`.tab-btn[data-tab="${tabId}"]`);
  btn?.click();
}

// ----------------------------------------------------
// My Day, Daily Challenges, Focus Timer & Quick Capture
// ----------------------------------------------------
async function togglePlanToday(id, currentPlannedDate) {
  const todayKey = getTodayDateKey();
  const nextDate = currentPlannedDate === todayKey ? null : todayKey;
  try {
    await api(`/tasks/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ plannedDate: nextDate }),
    });
    showToast(nextDate ? 'Added to My Day' : 'Removed from My Day');
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleChallengeComplete(id, isCompleted) {
  try {
    await api(`/challenges/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ isCompleted }),
    });
    showToast(isCompleted ? 'Challenge completed!' : 'Challenge reopened');
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function incrementChallenge(id, delta) {
  try {
    await api(`/challenges/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ increment: delta }),
    });
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function deleteChallenge(id) {
  if (!confirm('Delete this challenge?')) return;
  try {
    await api(`/challenges/${id}`, { method: 'DELETE' });
    showToast('Challenge deleted');
    await fetchAndRender();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function updateFocusClockUI() {
  const display = document.getElementById('focusTimerDisplay');
  if (!display) return;
  const mins = String(Math.floor(state.focus.elapsedSeconds / 60)).padStart(2, '0');
  const secs = String(state.focus.elapsedSeconds % 60).padStart(2, '0');
  display.textContent = `${mins}:${secs}`;
}

function stopFocusInterval() {
  if (state.focus.intervalId) {
    clearInterval(state.focus.intervalId);
    state.focus.intervalId = null;
  }
}

function startFocusTimer(taskId, encodedTaskTitle, baseActualTime = 0) {
  stopFocusInterval();
  const taskTitle = decodeURIComponent(encodedTaskTitle || '');
  state.focus = {
    taskId,
    taskTitle,
    baseActualTime: Number(baseActualTime) || 0,
    elapsedSeconds: 0,
    paused: false,
    intervalId: null,
  };

  const bar = document.getElementById('focusTimerBar');
  const titleEl = document.getElementById('focusTaskTitle');
  const pauseBtn = document.getElementById('btnFocusPause');
  if (bar) bar.style.display = 'flex';
  if (titleEl) titleEl.textContent = taskTitle;
  if (pauseBtn) pauseBtn.innerHTML = '<i class="fa-solid fa-pause"></i> Pause';

  updateFocusClockUI();
  state.focus.intervalId = setInterval(() => {
    if (!state.focus.paused) {
      state.focus.elapsedSeconds++;
      updateFocusClockUI();
    }
  }, 1000);
}

function openGlobalSearchModal() {
  const input = document.getElementById('globalSearchInput');
  const resultsEl = document.getElementById('globalSearchResults');
  if (!input || !resultsEl) return;

  input.value = '';
  resultsEl.innerHTML = `<p style="font-size: 0.82rem; color: var(--text-muted); padding: 8px 0;">Type to search across all your tasks...</p>`;
  openModal('searchModal');
  setTimeout(() => input.focus(), 50);
}

async function runGlobalSearch(query) {
  const resultsEl = document.getElementById('globalSearchResults');
  if (!resultsEl) return;

  const trimmed = query.trim();
  if (!trimmed) {
    resultsEl.innerHTML = `<p style="font-size: 0.82rem; color: var(--text-muted); padding: 8px 0;">Type to search across all your tasks...</p>`;
    return;
  }

  try {
    const res = await api(`/tasks?search=${encodeURIComponent(trimmed)}`);
    const items = res.data || [];
    if (items.length === 0) {
      resultsEl.innerHTML = `<p style="font-size: 0.82rem; color: var(--text-muted); padding: 8px 0;">No matching tasks found.</p>`;
      return;
    }

    resultsEl.innerHTML = items
      .slice(0, 12)
      .map(
        (t) => `
        <div class="search-result-item ${t.status === 'completed' ? 'completed' : ''}" onclick="closeModal('searchModal'); openEditTaskModal('${t.id}')">
          <span class="search-result-title">${escapeHTML(t.title)}</span>
          <span class="badge badge-priority">${t.status === 'completed' ? 'Done' : `P${t.priority}`}</span>
        </div>
      `
      )
      .join('');
  } catch (err) {
    resultsEl.innerHTML = `<p style="font-size: 0.82rem; color: var(--urgent-red); padding: 8px 0;">${escapeHTML(err.message)}</p>`;
  }
}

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
  applyTheme(localStorage.getItem('dailytick_theme') || 'dark');
  document.getElementById('btnThemeToggle')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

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

  // Daily Challenge Form
  document.getElementById('challengeForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const titleEl = document.getElementById('challengeTitleInput');
    const targetEl = document.getElementById('challengeTargetInput');
    const title = titleEl.value.trim();
    if (!title) return;

    try {
      await api('/challenges', {
        method: 'POST',
        body: JSON.stringify({
          title,
          challengeDate: getTodayDateKey(),
          targetCount: Number(targetEl.value) || 1,
        }),
      });
      titleEl.value = '';
      targetEl.value = '1';
      showToast('Daily challenge added!');
      await fetchAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Quick Capture Bar (!urgent *important #tag ~15m @today)
  document.getElementById('quickAddForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = document.getElementById('quickAddInput');
    const raw = input.value.trim();
    if (!raw) return;

    const isUrgent = /(^|\s)!urgent(\s|$)/i.test(raw);
    const isImportant = /(^|\s)\*important(\s|$)/i.test(raw);
    const planToday = /(^|\s)@today(\s|$)/i.test(raw);
    const timeMatch = raw.match(/(?:^|\s)~(\d+)m(?:\s|$)/i);
    const estimatedTime = timeMatch ? Number(timeMatch[1]) : null;
    const tags = Array.from(raw.matchAll(/(?:^|\s)#([a-zA-Z0-9_-]+)/g)).map((m) => m[1]);

    const cleanTitle = raw
      .replace(/(^|\s)!urgent(?=\s|$)/gi, ' ')
      .replace(/(^|\s)\*important(?=\s|$)/gi, ' ')
      .replace(/(^|\s)@today(?=\s|$)/gi, ' ')
      .replace(/(^|\s)~\d+m(?=\s|$)/gi, ' ')
      .replace(/(^|\s)#[a-zA-Z0-9_-]+(?=\s|$)/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleanTitle) {
      showToast('Please enter a task title', 'error');
      return;
    }

    try {
      await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: cleanTitle,
          isUrgent,
          isImportant,
          estimatedTime,
          tags,
          plannedDate: planToday ? getTodayDateKey() : null,
        }),
      });
      input.value = '';
      showToast('Task added via Quick Capture');
      await fetchAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // Focus Timer Controls
  document.getElementById('btnFocusPause')?.addEventListener('click', () => {
    state.focus.paused = !state.focus.paused;
    const btn = document.getElementById('btnFocusPause');
    if (btn) {
      btn.innerHTML = state.focus.paused
        ? '<i class="fa-solid fa-play"></i> Resume'
        : '<i class="fa-solid fa-pause"></i> Pause';
    }
  });

  document.getElementById('btnFocusFinish')?.addEventListener('click', async () => {
    if (!state.focus.taskId) return;
    stopFocusInterval();
    const addedMinutes = Math.max(1, Math.round(state.focus.elapsedSeconds / 60));
    const newActualTime = state.focus.baseActualTime + addedMinutes;
    const taskId = state.focus.taskId;

    state.focus.taskId = null;
    document.getElementById('focusTimerBar').style.display = 'none';

    try {
      await api(`/tasks/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify({ actualTime: newActualTime }),
      });
      showToast(`Logged ${addedMinutes}m of focus time!`);
      await fetchAndRender();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  document.getElementById('btnFocusCancel')?.addEventListener('click', () => {
    stopFocusInterval();
    state.focus.taskId = null;
    document.getElementById('focusTimerBar').style.display = 'none';
  });

  // Global Search Modal Input
  let globalSearchTimeout = null;
  document.getElementById('globalSearchInput')?.addEventListener('input', (e) => {
    clearTimeout(globalSearchTimeout);
    globalSearchTimeout = setTimeout(() => {
      runGlobalSearch(e.target.value);
    }, 200);
  });

  // Mobile Drawer Controls
  document.getElementById('btnMobileMenu')?.addEventListener('click', openMobileDrawer);
  document.getElementById('btnCloseMobileDrawer')?.addEventListener('click', closeMobileDrawer);
  document.getElementById('mobileDrawerBackdrop')?.addEventListener('click', closeMobileDrawer);

  document.getElementById('drawerThemeBtn')?.addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme') || 'dark';
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });
  document.getElementById('drawerSyncBtn')?.addEventListener('click', async () => {
    closeMobileDrawer();
    const ok = await fetchAndRender();
    if (ok) showToast('Synchronized with DailyTick');
  });
  document.getElementById('drawerPrintBtn')?.addEventListener('click', () => {
    closeMobileDrawer();
    openModal('printModal');
  });
  document.getElementById('drawerLogoutBtn')?.addEventListener('click', () => {
    closeMobileDrawer();
    logout();
  });

  // Keyboard Shortcuts (N = New Task, / = Search or Quick Search Modal, Esc = Close Modals)
  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName;
    const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

    if (e.key === 'Escape') {
      closeMobileDrawer();
      document.querySelectorAll('.modal-overlay.show').forEach((m) => {
        m.classList.remove('show');
      });
      document.body.style.overflow = 'auto';
      return;
    }

    if (isTyping || !state.token || document.querySelector('.modal-overlay.show')) return;

    if (e.key === 'n' || e.key === 'N') {
      e.preventDefault();
      openCreateTaskModal();
    } else if (e.key === 'c' || e.key === 'C') {
      e.preventDefault();
      const chTabBtn = document.querySelector('.tab-btn[data-tab="challenges"]');
      chTabBtn?.click();
      setTimeout(() => document.getElementById('challengeTitleInput')?.focus(), 60);
    } else if (e.key === '/') {
      e.preventDefault();
      if (state.currentTab === 'all') {
        document.getElementById('taskSearchInput')?.focus();
      } else {
        openGlobalSearchModal();
      }
    }
  });
});