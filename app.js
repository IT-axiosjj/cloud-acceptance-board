(function () {
  "use strict";

  var STORAGE_KEY = "cloud-acceptance-board::tasks::v1";

  var DEFAULT_TASKS = [
    { id: "seed-1", title: "完成云主机规格与镜像选型", category: "计算", points: 30, done: true, doneAt: "2026-11-03" },
    { id: "seed-2", title: "配置对象存储桶的生命周期策略", category: "存储", points: 20, done: true, doneAt: "2026-11-05" },
    { id: "seed-3", title: "梳理 VPC 子网与安全组规则", category: "网络", points: 25, done: false, doneAt: null },
    { id: "seed-4", title: "接入云监控告警并验证通知链路", category: "运维", points: 30, done: false, doneAt: null },
    { id: "seed-5", title: "完成主机安全基线检查与整改", category: "安全", points: 15, done: false, doneAt: null }
  ];

  var CATEGORIES = ["计算", "存储", "网络", "安全", "运维", "其他"];

  var els = {};
  var tasks = [];
  var currentFilter = "all";
  var storageReady = true;

  function getEls() {
    return {
      list: document.getElementById("taskList"),
      empty: document.getElementById("emptyState"),
      emptyText: document.getElementById("emptyText"),
      filters: document.getElementById("filters"),
      form: document.getElementById("taskForm"),
      title: document.getElementById("taskTitle"),
      category: document.getElementById("taskCategory"),
      points: document.getElementById("taskPoints"),
      formError: document.getElementById("formError"),
      totalPoints: document.getElementById("statTotalPoints"),
      earnedPoints: document.getElementById("statEarnedPoints"),
      pendingCount: document.getElementById("statPendingCount"),
      rate: document.getElementById("statRate"),
      progressBar: document.getElementById("progressBar"),
      progressFill: document.getElementById("progressFill"),
      resetBtn: document.getElementById("resetBtn"),
      clearDoneBtn: document.getElementById("clearDoneBtn"),
      todayLabel: document.getElementById("todayLabel"),
      storageWarning: document.getElementById("storageWarning")
    };
  }

  function escapeHTML(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function pad(number) {
    return number < 10 ? "0" + number : String(number);
  }

  function todayISO() {
    var now = new Date();
    return now.getFullYear() + "-" + pad(now.getMonth() + 1) + "-" + pad(now.getDate());
  }

  function formatDate(iso) {
    if (!iso || typeof iso !== "string") {
      return "";
    }
    var parts = iso.split("-");
    if (parts.length !== 3) {
      return iso;
    }
    return parts[1] + "-" + parts[2];
  }

  function formatTodayLabel() {
    var now = new Date();
    var weekday = ["日", "一", "二", "三", "四", "五", "六"][now.getDay()];
    return "今天 " + now.getFullYear() + " 年 " + (now.getMonth() + 1) + " 月 " + now.getDate() + " 日 · 星期" + weekday;
  }

  function isStorageAvailable() {
    try {
      var probe = "__board_probe__";
      window.localStorage.setItem(probe, "1");
      window.localStorage.removeItem(probe);
      return true;
    } catch (error) {
      return false;
    }
  }

  function sanitizeTask(raw) {
    if (!raw || typeof raw !== "object") {
      return null;
    }
    var title = typeof raw.title === "string" ? raw.title.trim() : "";
    if (!title) {
      return null;
    }
    var points = Number(raw.points);
    if (!isFinite(points) || points < 1 || points > 100) {
      points = 10;
    }
    var category = CATEGORIES.indexOf(raw.category) >= 0 ? raw.category : "其他";
    var done = raw.done === true;
    return {
      id: typeof raw.id === "string" && raw.id ? raw.id : createId(),
      title: title.slice(0, 40),
      category: category,
      points: Math.round(points),
      done: done,
      doneAt: done ? (typeof raw.doneAt === "string" ? raw.doneAt : todayISO()) : null
    };
  }

  function createId() {
    return "task-" + Date.now().toString(36) + "-" + Math.random().toString(16).slice(2, 8);
  }

  function cloneDefaults() {
    return DEFAULT_TASKS.map(function (task) {
      return {
        id: task.id,
        title: task.title,
        category: task.category,
        points: task.points,
        done: task.done,
        doneAt: task.doneAt
      };
    });
  }

  function loadTasks() {
    if (!storageReady) {
      return null;
    }
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      var parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) {
        return null;
      }
      return parsed.map(sanitizeTask).filter(function (task) {
        return task !== null;
      });
    } catch (error) {
      return null;
    }
  }

  function saveTasks() {
    if (!storageReady) {
      return;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
    } catch (error) {
      storageReady = false;
      els.storageWarning.hidden = false;
    }
  }

  function stats() {
    var totalPoints = 0;
    var earnedPoints = 0;
    var doneCount = 0;
    tasks.forEach(function (task) {
      totalPoints += task.points;
      if (task.done) {
        earnedPoints += task.points;
        doneCount += 1;
      }
    });
    var total = tasks.length;
    return {
      totalPoints: totalPoints,
      earnedPoints: earnedPoints,
      pending: total - doneCount,
      done: doneCount,
      total: total,
      rate: total === 0 ? 0 : Math.round((doneCount / total) * 100)
    };
  }

  function visibleTasks() {
    var list = tasks.slice();
    if (currentFilter === "pending") {
      list = list.filter(function (task) {
        return !task.done;
      });
    } else if (currentFilter === "done") {
      list = list.filter(function (task) {
        return task.done;
      });
    } else {
      list.sort(function (a, b) {
        if (a.done === b.done) {
          return 0;
        }
        return a.done ? 1 : -1;
      });
    }
    return list;
  }

  function taskItemHTML(task) {
    var stateLabel = task.done ? "取消验收" : "标记为已验收";
    var metaTail = task.done
      ? '<span class="task-done-at">' + escapeHTML(formatDate(task.doneAt)) + " 验收</span>"
      : '<span class="task-pending-at">等待验收</span>';
    return (
      '<li class="task' + (task.done ? " is-done" : "") + '" data-id="' + escapeHTML(task.id) + '">' +
        '<label class="task-check" title="' + stateLabel + '">' +
          '<input type="checkbox" data-action="toggle" ' + (task.done ? "checked " : "") +
            'aria-label="' + escapeHTML(stateLabel + "：" + task.title) + '" />' +
          '<span class="checkmark" aria-hidden="true"></span>' +
        "</label>" +
        '<div class="task-main">' +
          '<p class="task-title">' + escapeHTML(task.title) + "</p>" +
          '<p class="task-meta">' +
            '<span class="tag">' + escapeHTML(task.category) + "</span>" +
            '<span class="task-points">+' + task.points + " 积分</span>" +
            metaTail +
          "</p>" +
        "</div>" +
        '<button type="button" class="icon-btn" data-action="delete" ' +
          'aria-label="' + escapeHTML("删除任务：" + task.title) + '" title="删除任务">×</button>' +
      "</li>"
    );
  }

  function emptyText() {
    if (currentFilter === "pending") {
      return tasks.length === 0 ? "还没有任务，先在上方添加一个吧" : "太棒了，所有任务都已验收";
    }
    if (currentFilter === "done") {
      return "暂时还没有已验收的任务";
    }
    return "看板还是空的，先添加第一个任务吧";
  }

  function renderList() {
    var list = visibleTasks();
    els.list.innerHTML = list.map(taskItemHTML).join("");
    var isEmpty = list.length === 0;
    els.empty.hidden = !isEmpty;
    if (isEmpty) {
      els.emptyText.textContent = emptyText();
    }
    els.clearDoneBtn.disabled = stats().done === 0;
  }

  function renderStats() {
    var data = stats();
    els.totalPoints.textContent = String(data.totalPoints);
    els.earnedPoints.textContent = String(data.earnedPoints);
    els.pendingCount.textContent = String(data.pending);
    els.rate.textContent = String(data.rate);
    els.progressFill.style.width = data.rate + "%";
    els.progressBar.setAttribute("aria-valuenow", String(data.rate));
    return data;
  }

  function renderFilters(data) {
    var counts = { all: data.total, pending: data.pending, done: data.done };
    var buttons = els.filters.querySelectorAll(".filter-btn");
    Array.prototype.forEach.call(buttons, function (button) {
      var filter = button.getAttribute("data-filter");
      var active = filter === currentFilter;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-pressed", active ? "true" : "false");
      var countEl = button.querySelector(".count");
      if (countEl) {
        countEl.textContent = String(counts[filter] || 0);
      }
    });
  }

  function render() {
    var data = renderStats();
    renderFilters(data);
    renderList();
  }

  function showFormError(message) {
    if (!message) {
      els.formError.hidden = true;
      els.formError.textContent = "";
      return;
    }
    els.formError.textContent = message;
    els.formError.hidden = false;
  }

  function addTask(event) {
    event.preventDefault();
    var title = els.title.value.trim();
    var points = Number(els.points.value);

    if (!title) {
      showFormError("请填写任务名称");
      els.title.focus();
      return;
    }
    if (!isFinite(points) || points < 1 || points > 100) {
      showFormError("积分需为 1 到 100 之间的整数");
      els.points.focus();
      return;
    }

    tasks.unshift({
      id: createId(),
      title: title.slice(0, 40),
      category: els.category.value,
      points: Math.round(points),
      done: false,
      doneAt: null
    });

    showFormError("");
    els.title.value = "";
    els.points.value = "20";
    if (currentFilter === "done") {
      currentFilter = "all";
    }
    saveTasks();
    render();
    els.title.focus();
  }

  function findTask(id) {
    for (var i = 0; i < tasks.length; i += 1) {
      if (tasks[i].id === id) {
        return tasks[i];
      }
    }
    return null;
  }

  function toggleTask(id) {
    var task = findTask(id);
    if (!task) {
      return;
    }
    task.done = !task.done;
    task.doneAt = task.done ? todayISO() : null;
    saveTasks();
    render();
  }

  function deleteTask(id) {
    var task = findTask(id);
    if (!task) {
      return;
    }
    if (!window.confirm("确定要删除任务「" + task.title + "」吗？")) {
      return;
    }
    tasks = tasks.filter(function (item) {
      return item.id !== id;
    });
    saveTasks();
    render();
  }

  function bindEvents() {
    els.form.addEventListener("submit", addTask);

    els.list.addEventListener("change", function (event) {
      var input = event.target;
      if (!input || input.getAttribute("data-action") !== "toggle") {
        return;
      }
      var item = input.closest("[data-id]");
      if (item) {
        toggleTask(item.getAttribute("data-id"));
      }
    });

    els.list.addEventListener("click", function (event) {
      var button = event.target.closest('[data-action="delete"]');
      if (!button) {
        return;
      }
      var item = button.closest("[data-id]");
      if (item) {
        deleteTask(item.getAttribute("data-id"));
      }
    });

    els.filters.addEventListener("click", function (event) {
      var button = event.target.closest(".filter-btn");
      if (!button) {
        return;
      }
      var filter = button.getAttribute("data-filter");
      if (!filter || filter === currentFilter) {
        return;
      }
      currentFilter = filter;
      render();
    });

    els.clearDoneBtn.addEventListener("click", function () {
      var doneCount = stats().done;
      if (doneCount === 0) {
        return;
      }
      if (!window.confirm("确定要清空 " + doneCount + " 个已验收任务吗？此操作不可撤销。")) {
        return;
      }
      tasks = tasks.filter(function (task) {
        return !task.done;
      });
      saveTasks();
      render();
    });

    els.resetBtn.addEventListener("click", function () {
      if (!window.confirm("恢复示例数据会覆盖当前看板内容，是否继续？")) {
        return;
      }
      tasks = cloneDefaults();
      currentFilter = "all";
      saveTasks();
      render();
    });
  }

  function init() {
    els = getEls();
    storageReady = isStorageAvailable();
    if (!storageReady) {
      els.storageWarning.hidden = false;
    }

    var stored = loadTasks();
    tasks = stored !== null ? stored : cloneDefaults();

    els.todayLabel.textContent = formatTodayLabel();
    bindEvents();
    render();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();