(() => {
  "use strict";

  const STORAGE_KEY = "dispatchflow_crm_data_v1";
  let appData = { leads: [], reminders: [] };
  let currentView = "dashboard";
  let dismissedAlertIds = new Set();

  const sidebar = document.getElementById("sidebar");
  const sidebarOverlay = document.getElementById("sidebarOverlay");
  const mobileMenuBtn = document.getElementById("mobileMenuBtn");
  const pageTitle = document.getElementById("pageTitle");
  const pageSubtitle = document.getElementById("pageSubtitle");
  const navItems = document.querySelectorAll(".nav-item");
  const viewSections = document.querySelectorAll(".view-section");
  const dueAlertBanner = document.getElementById("dueAlertBanner");
  const dueAlertTitle = document.getElementById("dueAlertTitle");
  const dueAlertMessage = document.getElementById("dueAlertMessage");

  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        appData.leads = Array.isArray(parsed.leads) ? parsed.leads : [];
        appData.reminders = Array.isArray(parsed.reminders) ? parsed.reminders : [];
      }
    } catch (err) {
      console.error("Failed to read LocalStorage:", err);
      appData = { leads: [], reminders: [] };
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(appData));
    } catch (err) {
      alert("Error saving data to LocalStorage.");
    }
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(value) {
    if (value === null || value === undefined) return "";
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function formatDateTime(isoString) {
    if (!isoString) return "No date set";
    const dt = new Date(isoString);
    if (Number.isNaN(dt.getTime())) return isoString;
    return dt.toLocaleString([], {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function isSameLocalDay(d1, d2) {
    return (
      d1.getFullYear() === d2.getFullYear() &&
      d1.getMonth() === d2.getMonth() &&
      d1.getDate() === d2.getDate()
    );
  }

  const viewMetadata = {
    dashboard: { title: "Dashboard", subtitle: "Overview of carrier leads and scheduled follow-ups" },
    leads: { title: "Leads Directory", subtitle: "Search, filter, and manage owner-operators and fleet carriers" },
    reminders: { title: "Follow-Up Reminders", subtitle: "Track overdue, today's, and upcoming carrier follow-ups" },
    backup: { title: "Backup & Restore", subtitle: "Export or restore your dispatch database in JSON format" }
  };

  function switchView(viewName) {
    currentView = viewName;
    navItems.forEach((btn) => btn.classList.toggle("active", btn.dataset.view === viewName));
    viewSections.forEach((sec) => sec.classList.toggle("active", sec.id === `view-${viewName}`));
    if (viewMetadata[viewName]) {
      pageTitle.textContent = viewMetadata[viewName].title;
      pageSubtitle.textContent = viewMetadata[viewName].subtitle;
    }
    closeMobileSidebar();
    renderAll();
  }

  function closeMobileSidebar() {
    sidebar.classList.remove("open");
    sidebarOverlay.classList.remove("active");
  }

  mobileMenuBtn.addEventListener("click", () => {
    sidebar.classList.toggle("open");
    sidebarOverlay.classList.toggle("active");
  });

  sidebarOverlay.addEventListener("click", closeMobileSidebar);
  navItems.forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.view)));
  document.querySelectorAll("[data-jump]").forEach((btn) => btn.addEventListener("click", () => switchView(btn.dataset.jump)));

  function openModal(id) { document.getElementById(id).classList.remove("hidden"); }
  function closeModal(id) { document.getElementById(id).classList.add("hidden"); }
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
  });

  const leadForm = document.getElementById("leadForm");
  const addInitialReminderCheck = document.getElementById("addInitialReminderCheck");
  const initialReminderFields = document.getElementById("initialReminderFields");

  addInitialReminderCheck.addEventListener("change", () => {
    initialReminderFields.classList.toggle("hidden", !addInitialReminderCheck.checked);
  });

  function toLocalDateTimeInput(value = new Date()) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 16);
  }

  function formatCommentDateTime(value) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
  }
  function openAddLeadModal() {
    leadForm.reset();
    document.getElementById("leadId").value = "";
    document.getElementById("leadModalTitle").textContent = "Add New Lead";
    document.getElementById("leadStatus").value = "New";
    addInitialReminderCheck.checked = false;
    initialReminderFields.classList.add("hidden");
    openModal("leadModal");
  }

  function openEditLeadModal(leadId) {
    const lead = appData.leads.find((l) => l.id === leadId);
    if (!lead) return;
    leadForm.reset();
    document.getElementById("leadId").value = lead.id;
    document.getElementById("leadModalTitle").textContent = `Edit Lead — ${lead.driverName}`;
    document.getElementById("driverName").value = lead.driverName;
    document.getElementById("phoneNumber").value = lead.phoneNumber;
    document.getElementById("companyName").value = lead.companyName;
    document.getElementById("mcNumber").value = lead.mcNumber;
    document.getElementById("dotNumber").value = lead.dotNumber || "";
    document.getElementById("truckType").value = lead.truckType;
    document.getElementById("leadStatus").value = lead.status;
    document.getElementById("stateCode").value = lead.state;
    document.getElementById("zipCode").value = lead.zip;
    document.getElementById("leadNotes").value = lead.notes || "";
    addInitialReminderCheck.checked = false;
    initialReminderFields.classList.add("hidden");
    openModal("leadModal");
  }

  document.getElementById("openAddLeadBtn").addEventListener("click", openAddLeadModal);

  leadForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const existingId = document.getElementById("leadId").value.trim();
    const driverName = document.getElementById("driverName").value.trim();
    const phoneNumber = document.getElementById("phoneNumber").value.trim();
    const companyName = document.getElementById("companyName").value.trim();
    const mcNumber = document.getElementById("mcNumber").value.trim();
    const dotNumber = document.getElementById("dotNumber").value.trim();
    const truckType = document.getElementById("truckType").value;
    const status = document.getElementById("leadStatus").value;
    const state = document.getElementById("stateCode").value.trim().toUpperCase();
    const zip = document.getElementById("zipCode").value.trim();
    const notes = document.getElementById("leadNotes").value.trim();
    const notesDateTimeEl = document.getElementById("notesDateTime");
    const notesDateTime = notesDateTimeEl && notesDateTimeEl.value ? notesDateTimeEl.value : new Date().toISOString();

    let targetLeadId = existingId;

    if (existingId) {
      const index = appData.leads.findIndex((l) => l.id === existingId);
      if (index !== -1) {
        appData.leads[index] = {
          ...appData.leads[index],
          driverName, phoneNumber, companyName, mcNumber, dotNumber,
          truckType, status, state, zip, notes, notesDateTime,
          updatedAt: new Date().toISOString()
        };
      }
    } else {
      targetLeadId = generateId("lead");
      appData.leads.unshift({
        id: targetLeadId,
        driverName, phoneNumber, companyName, mcNumber, dotNumber,
        truckType, status, state, zip, notes, notesDateTime,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    if (addInitialReminderCheck.checked) {
      const dueDateTime = document.getElementById("initialReminderDateTime").value;
      const reminderNote = document.getElementById("initialReminderNote").value.trim();
      if (dueDateTime) {
        appData.reminders.push({
          id: generateId("rem"),
          leadId: targetLeadId,
          dueDateTime: new Date(dueDateTime).toISOString(),
          note: reminderNote || "Follow up with carrier",
          completed: false,
          notified: false,
          createdAt: new Date().toISOString()
        });
      }
    }

    saveData();
    closeModal("leadModal");
    renderAll();
    checkDueReminders();
  });

  function deleteLead(leadId) {
    const lead = appData.leads.find((l) => l.id === leadId);
    if (!lead) return;
    if (!confirm(`Delete lead "${lead.driverName}" (${lead.companyName}) and all associated follow-up reminders?`)) return;
    appData.leads = appData.leads.filter((l) => l.id !== leadId);
    appData.reminders = appData.reminders.filter((r) => r.leadId !== leadId);
    saveData();
    renderAll();
    checkDueReminders();
  }

  const reminderForm = document.getElementById("reminderForm");
  const cancelEditReminderBtn = document.getElementById("cancelEditReminderBtn");

  function openLeadRemindersModal(leadId) {
    const lead = appData.leads.find((l) => l.id === leadId);
    if (!lead) return;
    resetReminderForm(leadId);
    document.getElementById("reminderModalTitle").textContent = `Reminders — ${lead.driverName}`;
    document.getElementById("reminderModalLeadInfo").textContent =
      `${lead.companyName} | ${lead.mcNumber} | ${lead.phoneNumber} | ${lead.truckType}`;
    renderLeadSpecificReminders(leadId);
    openModal("reminderModal");
  }

  function resetReminderForm(leadId) {
    reminderForm.reset();
    document.getElementById("reminderLeadId").value = leadId;
    document.getElementById("editingReminderId").value = "";
    document.getElementById("reminderFormHeading").textContent = "Add New Follow-Up Reminder";
    document.getElementById("saveReminderBtn").textContent = "Add Reminder";
    cancelEditReminderBtn.classList.add("hidden");
  }

  cancelEditReminderBtn.addEventListener("click", () => {
    resetReminderForm(document.getElementById("reminderLeadId").value);
  });

  function toDateTimeLocalValue(isoString) {
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return "";
    const localDate = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
    return localDate.toISOString().slice(0, 16);
  }

  function startEditReminder(reminderId) {
    const rem = appData.reminders.find((r) => r.id === reminderId);
    if (!rem) return;
    openLeadRemindersModal(rem.leadId);
    document.getElementById("editingReminderId").value = rem.id;
    document.getElementById("reminderDateTime").value = toDateTimeLocalValue(rem.dueDateTime);
    document.getElementById("reminderNote").value = rem.note;
    document.getElementById("reminderFormHeading").textContent = "Edit Follow-Up Reminder";
    document.getElementById("saveReminderBtn").textContent = "Update Reminder";
    cancelEditReminderBtn.classList.remove("hidden");
  }

  reminderForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const leadId = document.getElementById("reminderLeadId").value;
    const editingId = document.getElementById("editingReminderId").value;
    const rawDateTime = document.getElementById("reminderDateTime").value;
    const note = document.getElementById("reminderNote").value.trim();
    if (!leadId || !rawDateTime || !note) return;

    const isoDue = new Date(rawDateTime).toISOString();

    if (editingId) {
      const idx = appData.reminders.findIndex((r) => r.id === editingId);
      if (idx !== -1) {
        appData.reminders[idx] = { ...appData.reminders[idx], dueDateTime: isoDue, note, notified: false };
        dismissedAlertIds.delete(editingId);
      }
    } else {
      appData.reminders.push({
        id: generateId("rem"),
        leadId,
        dueDateTime: isoDue,
        note,
        completed: false,
        notified: false,
        createdAt: new Date().toISOString()
      });
    }

    saveData();
    resetReminderForm(leadId);
    renderLeadSpecificReminders(leadId);
    renderAll();
    checkDueReminders();
  });

  function toggleReminderComplete(reminderId) {
    const rem = appData.reminders.find((r) => r.id === reminderId);
    if (!rem) return;
    rem.completed = !rem.completed;
    saveData();
    const activeLeadModalId = document.getElementById("reminderLeadId").value;
    if (!document.getElementById("reminderModal").classList.contains("hidden") && activeLeadModalId) {
      renderLeadSpecificReminders(activeLeadModalId);
    }
    renderAll();
    checkDueReminders();
  }

  function deleteReminder(reminderId) {
    const rem = appData.reminders.find((r) => r.id === reminderId);
    if (!rem || !confirm("Delete this follow-up reminder?")) return;
    const leadId = rem.leadId;
    appData.reminders = appData.reminders.filter((r) => r.id !== reminderId);
    saveData();
    if (!document.getElementById("reminderModal").classList.contains("hidden")) {
      renderLeadSpecificReminders(leadId);
    }
    renderAll();
    checkDueReminders();
  }

  function classifyReminders() {
    const now = new Date();
    const overdue = [], today = [], upcoming = [], completed = [];
    const sorted = [...appData.reminders].sort((a, b) => new Date(a.dueDateTime) - new Date(b.dueDateTime));
    sorted.forEach((rem) => {
      if (rem.completed) return completed.push(rem);
      const due = new Date(rem.dueDateTime);
      if (due <= now) overdue.push(rem);
      else if (isSameLocalDay(due, now)) today.push(rem);
      else upcoming.push(rem);
    });
    return { overdue, today, upcoming, completed };
  }

  function updateNotificationButtonState() {
    const btn = document.getElementById("enableNotificationsBtn");
    if (!("Notification" in window)) {
      btn.textContent = "Notifications Unsupported";
      btn.disabled = true;
      return;
    }
    if (Notification.permission === "granted") {
      btn.textContent = "Notifications Enabled";
      btn.classList.remove("btn-outline");
      btn.classList.add("btn-success");
    } else if (Notification.permission === "denied") {
      btn.textContent = "Notifications Blocked";
    } else {
      btn.textContent = "Enable Notifications";
    }
  }

  document.getElementById("enableNotificationsBtn").addEventListener("click", async () => {
    if (!("Notification" in window)) {
      alert("This browser does not support desktop notifications.");
      return;
    }
    const permission = await Notification.requestPermission();
    updateNotificationButtonState();
    if (permission === "granted") {
      new Notification("DispatchFlow Notifications Active", {
        body: "You will be alerted when follow-up reminders become due while the browser is open."
      });
      checkDueReminders();
    } else if (permission === "denied") {
      alert("Browser notifications are blocked. Enable them in your browser site settings.");
    }
  });

  function checkDueReminders() {
    const now = new Date();
    const dueReminders = appData.reminders.filter((r) => !r.completed && new Date(r.dueDateTime) <= now);
    const activeBannerItems = dueReminders.filter((r) => !dismissedAlertIds.has(r.id));

    if (activeBannerItems.length > 0) {
      const first = activeBannerItems[0];
      const lead = appData.leads.find((l) => l.id === first.leadId);
      const leadLabel = lead ? `${lead.driverName} (${lead.companyName})` : "Carrier Lead";
      dueAlertTitle.textContent = activeBannerItems.length === 1
        ? `Follow-Up Reminder Due: ${leadLabel}`
        : `${activeBannerItems.length} Follow-Up Reminders Due / Overdue`;
      dueAlertMessage.textContent = `${first.note} — Scheduled for ${formatDateTime(first.dueDateTime)}`;
      dueAlertBanner.classList.remove("hidden");
    } else {
      dueAlertBanner.classList.add("hidden");
    }

    let stateChanged = false;
    dueReminders.forEach((rem) => {
      if (!rem.notified) {
        rem.notified = true;
        stateChanged = true;
        if ("Notification" in window && Notification.permission === "granted") {
          const lead = appData.leads.find((l) => l.id === rem.leadId);
          const title = lead ? `Follow-Up Due: ${lead.driverName} (${lead.mcNumber})` : "Dispatch Follow-Up Due";
          const notif = new Notification(title, {
            body: `${rem.note}\nScheduled: ${formatDateTime(rem.dueDateTime)}`,
            tag: rem.id
          });
          notif.onclick = () => { window.focus(); switchView("reminders"); };
        }
      }
    });
    if (stateChanged) saveData();
  }

  document.getElementById("viewDueRemindersBtn").addEventListener("click", () => switchView("reminders"));
  document.getElementById("dismissBannerBtn").addEventListener("click", () => {
    const now = new Date();
    appData.reminders.filter((r) => !r.completed && new Date(r.dueDateTime) <= now).forEach((r) => dismissedAlertIds.add(r.id));
    dueAlertBanner.classList.add("hidden");
  });

  function renderReminderCard(rem, statusClass = "") {
    const lead = appData.leads.find((l) => l.id === rem.leadId);
    const leadHeader = lead
      ? `${escapeHtml(lead.driverName)} — ${escapeHtml(lead.companyName)} (${escapeHtml(lead.mcNumber)})`
      : "Unknown Lead";
    return `
      <div class="reminder-item ${statusClass}">
        <div>
          <div class="reminder-meta">${formatDateTime(rem.dueDateTime)}</div>
          <div class="reminder-lead-title">${leadHeader}</div>
          <div class="reminder-note-text">${escapeHtml(rem.note)}</div>
        </div>
        <div class="reminder-actions">
          <button class="btn btn-sm ${rem.completed ? "btn-outline" : "btn-success"}" onclick="window.dispatchApp.toggleReminder('${rem.id}')">${rem.completed ? "Reopen" : "Complete"}</button>
          <button class="btn btn-sm btn-outline" onclick="window.dispatchApp.editReminder('${rem.id}')">Edit</button>
          <button class="btn btn-sm btn-danger-outline" onclick="window.dispatchApp.deleteReminder('${rem.id}')">Delete</button>
        </div>
      </div>
    `;
  }

  function renderLeadSpecificReminders(leadId) {
    const container = document.getElementById("leadSpecificRemindersList");
    const items = appData.reminders.filter((r) => r.leadId === leadId).sort((a, b) => new Date(a.dueDateTime) - new Date(b.dueDateTime));
    if (items.length === 0) {
      container.innerHTML = `<p class="muted-text">No reminders scheduled for this lead yet.</p>`;
      return;
    }
    const now = new Date();
    container.innerHTML = items.map((rem) => {
      let cls = "";
      if (rem.completed) cls = "is-completed";
      else if (new Date(rem.dueDateTime) <= now) cls = "is-overdue";
      else if (isSameLocalDay(new Date(rem.dueDateTime), now)) cls = "is-today";
      return renderReminderCard(rem, cls);
    }).join("");
  }

  function renderDashboard() {
    const { overdue, today } = classifyReminders();
    document.getElementById("statTotalLeads").textContent = appData.leads.length;
    document.getElementById("statNewLeads").textContent = appData.leads.filter((l) => l.status === "New").length;
    document.getElementById("statInterestedLeads").textContent = appData.leads.filter((l) => l.status === "Interested").length;
    document.getElementById("statFollowupsDue").textContent = overdue.length + today.length;
    document.getElementById("statConvertedLeads").textContent = appData.leads.filter((l) => l.status === "Converted").length;

    const priorityContainer = document.getElementById("dashboardPriorityReminders");
    const priorityList = [...overdue.map((r) => ({ rem: r, cls: "is-overdue" })), ...today.map((r) => ({ rem: r, cls: "is-today" }))];
    priorityContainer.innerHTML = priorityList.length === 0
      ? `<p class="muted-text">No overdue or today's follow-up reminders.</p>`
      : `<div class="reminder-list">${priorityList.slice(0, 5).map((item) => renderReminderCard(item.rem, item.cls)).join("")}</div>`;

    const recentContainer = document.getElementById("dashboardRecentLeads");
    recentContainer.innerHTML = appData.leads.length === 0
      ? `<p class="muted-text">No carrier leads added yet. Click "+ Add New Lead" to get started.</p>`
      : `<div class="reminder-list">${appData.leads.slice(0, 5).map((lead) => {
          const badgeClass = `status-${lead.status.replace(/\s+/g, "-")}`;
          return `
            <div class="reminder-item">
              <div>
                <div class="reminder-lead-title">${escapeHtml(lead.driverName)} — ${escapeHtml(lead.companyName)}</div>
                <div class="lead-secondary">${escapeHtml(lead.mcNumber)} &bull; ${escapeHtml(lead.truckType)} &bull; ${escapeHtml(lead.state)} ${escapeHtml(lead.zip)}</div>
              </div>
              <span class="status-badge ${badgeClass}">${escapeHtml(lead.status)}</span>
            </div>
          `;
        }).join("")}</div>`;
  }

  function renderLeadsTable() {
    const query = document.getElementById("leadSearchInput").value.trim().toLowerCase();
    const statusFilter = document.getElementById("leadStatusFilter").value;
    const filtered = appData.leads.filter((lead) => {
      if (statusFilter !== "ALL" && lead.status !== statusFilter) return false;
      if (!query) return true;
      return (
        lead.driverName.toLowerCase().includes(query) ||
        lead.phoneNumber.toLowerCase().includes(query) ||
        lead.companyName.toLowerCase().includes(query) ||
        lead.mcNumber.toLowerCase().includes(query) ||
        (lead.dotNumber || "").toLowerCase().includes(query)
      );
    });

    const tbody = document.getElementById("leadsTableBody");
    const emptyState = document.getElementById("leadsEmptyState");
    if (filtered.length === 0) {
      tbody.innerHTML = "";
      emptyState.classList.remove("hidden");
      return;
    }

    emptyState.classList.add("hidden");
    const now = new Date();
    tbody.innerHTML = filtered.map((lead) => {
      const badgeClass = `status-${lead.status.replace(/\s+/g, "-")}`;
      const leadReminders = appData.reminders.filter((r) => r.leadId === lead.id && !r.completed);
      const overdueCount = leadReminders.filter((r) => new Date(r.dueDateTime) <= now).length;
      let reminderSummary = `${leadReminders.length} active`;
      if (overdueCount > 0) reminderSummary += ` <span class="pill pill-danger">${overdueCount} due</span>`;

      return `
        <tr>
          <td>
            <div class="lead-primary">${escapeHtml(lead.driverName)}</div>
            <div class="lead-secondary">${escapeHtml(lead.companyName)}</div>
          </td>
          <td><strong>${escapeHtml(lead.mcNumber)}</strong>${lead.dotNumber ? `<div class="lead-secondary">DOT: ${escapeHtml(lead.dotNumber)}</div>` : ""}</td>
          <td>${escapeHtml(lead.phoneNumber)}</td>
          <td>
            <div>${escapeHtml(lead.truckType)}</div>
            <div class="lead-secondary">${escapeHtml(lead.state)} ${escapeHtml(lead.zip)}</div>
          </td>
          <td><span class="status-badge ${badgeClass}">${escapeHtml(lead.status)}</span></td>
          <td>${reminderSummary}</td>
          <td class="notes-cell">
            ${lead.notes ? `<div>${escapeHtml(lead.notes)}</div><small style="display:block;margin-top:5px;color:#64748b;">Date: ${escapeHtml(formatCommentDateTime(lead.notesDateTime || lead.createdAt))}</small>` : "—"}
          </td>
          <td class="text-right">
            <div class="table-actions">
              <button class="btn btn-sm btn-navy" onclick="window.dispatchApp.openReminders('${lead.id}')">Reminders</button>
              <button class="btn btn-sm btn-outline" onclick="window.dispatchApp.editLead('${lead.id}')">Edit</button>
              <button class="btn btn-sm btn-danger-outline" onclick="window.dispatchApp.deleteLead('${lead.id}')">Delete</button>
            </div>
          </td>
        </tr>
      `;
    }).join("");
  }

  function renderRemindersView() {
    const { overdue, today, upcoming, completed } = classifyReminders();
    document.getElementById("countOverdue").textContent = overdue.length;
    document.getElementById("countToday").textContent = today.length;
    document.getElementById("countUpcoming").textContent = upcoming.length;
    document.getElementById("countCompleted").textContent = completed.length;

    document.getElementById("overdueRemindersList").innerHTML = overdue.length
      ? overdue.map((r) => renderReminderCard(r, "is-overdue")).join("")
      : `<p class="muted-text">No overdue reminders.</p>`;
    document.getElementById("todayRemindersList").innerHTML = today.length
      ? today.map((r) => renderReminderCard(r, "is-today")).join("")
      : `<p class="muted-text">No remaining reminders scheduled for today.</p>`;
    document.getElementById("upcomingRemindersList").innerHTML = upcoming.length
      ? upcoming.map((r) => renderReminderCard(r, "")).join("")
      : `<p class="muted-text">No upcoming reminders scheduled.</p>`;
    document.getElementById("completedRemindersList").innerHTML = completed.length
      ? completed.map((r) => renderReminderCard(r, "is-completed")).join("")
      : `<p class="muted-text">No completed reminders yet.</p>`;
  }

  function renderBackupSummary() {
    document.getElementById("backupSummaryText").innerHTML =
      `<strong>Current Local Database:</strong> ${appData.leads.length} Leads &bull; ${appData.reminders.length} Reminders`;
  }

  function renderSidebarBadges() {
    document.getElementById("navLeadsCount").textContent = appData.leads.length;
    const { overdue } = classifyReminders();
    const dueBadge = document.getElementById("navDueBadge");
    if (overdue.length > 0) {
      dueBadge.textContent = overdue.length;
      dueBadge.classList.remove("hidden");
    } else {
      dueBadge.classList.add("hidden");
    }
  }

  function renderAll() {
    renderSidebarBadges();
    renderDashboard();
    renderLeadsTable();
    renderRemindersView();
    renderBackupSummary();
  }

  document.getElementById("leadSearchInput").addEventListener("input", renderLeadsTable);
  document.getElementById("leadStatusFilter").addEventListener("change", renderLeadsTable);

  document.getElementById("exportJsonBtn").addEventListener("click", () => {
    const payload = {
      app: "DispatchFlow Truck Dispatching CRM",
      exportedAt: new Date().toISOString(),
      leads: appData.leads,
      reminders: appData.reminders
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `dispatchflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  document.getElementById("importJsonBtn").addEventListener("click", () => {
    const fileInput = document.getElementById("importJsonFile");
    const statusMsg = document.getElementById("restoreStatusMsg");
    const file = fileInput.files[0];
    if (!file) {
      statusMsg.textContent = "Please choose a JSON backup file first.";
      statusMsg.style.color = "#dc2626";
      return;
    }
    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (!parsed || !Array.isArray(parsed.leads) || !Array.isArray(parsed.reminders)) {
          throw new Error("Invalid backup structure.");
        }
        if (!confirm(`Restore ${parsed.leads.length} leads and ${parsed.reminders.length} reminders? This replaces current data.`)) return;
        appData.leads = parsed.leads;
        appData.reminders = parsed.reminders;
        dismissedAlertIds.clear();
        saveData();
        renderAll();
        checkDueReminders();
        statusMsg.textContent = `Successfully restored ${appData.leads.length} leads and ${appData.reminders.length} reminders.`;
        statusMsg.style.color = "#059669";
        fileInput.value = "";
      } catch (err) {
        statusMsg.textContent = "Restore failed: Invalid or corrupted JSON backup file.";
        statusMsg.style.color = "#dc2626";
      }
    };
    reader.readAsText(file);
  });

  window.dispatchApp = {
    editLead: openEditLeadModal,
    deleteLead: deleteLead,
    openReminders: openLeadRemindersModal,
    toggleReminder: toggleReminderComplete,
    editReminder: startEditReminder,
    deleteReminder: deleteReminder
  };

  loadData();
  updateNotificationButtonState();
  renderAll();
  checkDueReminders();
  setInterval(() => {
    checkDueReminders();
    if (currentView === "reminders" || currentView === "dashboard") renderAll();
  }, 15000);


// ---------- EXCEL_EXPORT_FEATURE ----------
const exportExcelBtn = document.getElementById("exportExcelBtn");

if (exportExcelBtn) {
    exportExcelBtn.addEventListener("click", () => {

        if (typeof XLSX === "undefined") {
            alert("Excel library not loaded. Check your internet connection.");
            return;
        }

        const leads = appData.leads || [];
        const reminders = appData.reminders || [];

        if (leads.length === 0) {
            alert("No leads available to export.");
            return;
        }

        const leadRows = leads.map(lead => ({
            "Driver Name": lead.driverName || "",
            "Phone Number": lead.phoneNumber || "",
            "Company Name": lead.companyName || "",
            "MC Number": lead.mcNumber || "",
            "DOT Number": lead.dotNumber || "",
            "Truck Type": lead.truckType || "",
            "Status": lead.status || "",
            "State": lead.state || "",
            "ZIP Code": lead.zip || "",
            "Comments": lead.notes || "",
            "Date Added": lead.createdAt || "",
            "Last Updated": lead.updatedAt || ""
        }));

        const reminderRows = reminders.map(rem => {
            const lead = leads.find(l => l.id === rem.leadId);

            return {
                "Driver Name": lead?.driverName || "",
                "Company": lead?.companyName || "",
                "Phone": lead?.phoneNumber || "",
                "MC Number": lead?.mcNumber || "",
                "Follow-up Date": rem.dueDateTime || "",
                "Reminder Note": rem.note || "",
                "Completed": rem.completed ? "Yes" : "No"
            };
        });

        const workbook = XLSX.utils.book_new();

        const leadSheet = XLSX.utils.json_to_sheet(leadRows);
        const reminderSheet = XLSX.utils.json_to_sheet(reminderRows);

        XLSX.utils.book_append_sheet(workbook, leadSheet, "All Leads");
        XLSX.utils.book_append_sheet(workbook, reminderSheet, "Reminders");

        const today = new Date().toISOString().slice(0, 10);

        XLSX.writeFile(
            workbook,
            "DispatchFlow-Leads-" + today + ".xlsx"
        );
    });
}
// ---------- END EXCEL_EXPORT_FEATURE ----------
})();

// --- Export Leads to Excel (.csv) ---
function escapeCsvCell(value) {
  const text = String(value ?? "");
  const safeText = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safeText.replace(/"/g, '""')}"`;
}

function downloadLeadsAsExcel(leads) {
  if (!Array.isArray(leads) || leads.length === 0) {
    alert("Download karne ke liye koi lead maujood nahi hai.");
    return;
  }

  const headers = ["ID", "Name / Company", "Phone", "Status", "Follow-up", "Notes"];
  const rows = leads.map((lead) => [
    lead.id ?? "",
    lead.name ?? lead.company ?? "",
    lead.phone ?? "",
    lead.status ?? "",
    lead.followUp ?? lead.reminder ?? "",
    lead.notes ?? ""
  ]);

  const csvData =
    "\uFEFF" +
    [headers, ...rows]
      .map((row) => row.map(escapeCsvCell).join(","))
      .join("\r\n");

  const blob = new Blob([csvData], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const today = new Date().toISOString().slice(0, 10);

  a.href = url;
  a.download = `dispatch-leads-${today}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

document.getElementById("exportExcelBtn")?.addEventListener("click", () => {
  // Agar aapki LocalStorage key ka naam kuch aur hai to yahan replace karein
  const savedLeads = JSON.parse(localStorage.getItem("dispatch_leads") || "[]");
  downloadLeadsAsExcel(savedLeads);
});

// --- Timestamped Note Helper ([YYYY-MM-DD HH:MM] Note text) ---
function formatNoteTimestamp(dateObj = new Date()) {
  const pad = (n) => String(n).padStart(2, "0");
  const yyyy = dateObj.getFullYear();
  const mm = pad(dateObj.getMonth() + 1);
  const dd = pad(dateObj.getDate());
  const hh = pad(dateObj.getHours());
  const min = pad(dateObj.getMinutes());
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

function appendTimestampedNote(existingNotes, newNoteText, dateObj = new Date()) {
  const cleanNote = String(newNoteText ?? "").trim();
  if (!cleanNote) return String(existingNotes ?? "");

  const stampedEntry = `[${formatNoteTimestamp(dateObj)}] ${cleanNote}`;
  const current = String(existingNotes ?? "").trim();
  return current ? `${current}\n${stampedEntry}` : stampedEntry;
}

window.appendTimestampedNote = appendTimestampedNote;
