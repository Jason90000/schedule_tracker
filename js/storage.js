let scheduleData = [];
let recipesData = [];
let objectivesData = [];
let stepsData = { dailyGoal: 8000, logs: [] };
let activeCategory = "all";
let selectedDate = getTodayISO();

function handleUrlStepSync() {
  const params = new URLSearchParams(window.location.search);
  const incomingSteps = params.get("steps");
  const incomingDate = params.get("date") || getTodayISO();

  if (incomingSteps !== null && !isNaN(Number(incomingSteps))) {
    upsertSteps(incomingDate, Math.max(0, Math.round(Number(incomingSteps))));
    selectedDate = incomingDate;
    showToast(`Synced ${Number(incomingSteps).toLocaleString()} steps for ${incomingDate}`);
    window.history.replaceState({}, document.title, window.location.pathname);
  }
}

function getStepsForDate(date) {
  const entry = stepsData.logs.find((l) => l.date === date);
  return entry ? entry.steps : 0;
}

function upsertSteps(date, value) {
  const existing = stepsData.logs.find((l) => l.date === date);
  if (existing) {
    existing.steps = value;
  } else {
    stepsData.logs.push({ date, steps: value });
    stepsData.logs.sort((a, b) => a.date.localeCompare(b.date));
  }
  saveCollection("steps", stepsData);
}

function renderStepsWidget() {
  const count = getStepsForDate(selectedDate);
  const goal = stepsData.dailyGoal || 8000;
  const pct = Math.min(100, Math.round((count / goal) * 100));

  document.getElementById("stepsCount").textContent = count.toLocaleString();
  document.getElementById("stepsGoalLabel").textContent = `${goal.toLocaleString()} goal (${pct}%)`;
  document.getElementById("stepsBar").style.width = `${pct}%`;
  document.getElementById("stepsBar").classList.toggle("green", count >= goal);
  document.getElementById("stepsInput").value = count;
}

function renderDropdowns() {
  const recipeSelect = document.getElementById("slotRecipe");
  const objSelect = document.getElementById("slotObjective");

  recipeSelect.innerHTML = `<option value="">— None —</option>` +
    recipesData.map((r) => `<option value="${escapeHtml(r.id)}">${escapeHtml(r.title)}</option>`).join("");

  objSelect.innerHTML = `<option value="">— None —</option>` +
    objectivesData.map((o) => `<option value="${escapeHtml(o.id)}">${escapeHtml(o.title)}</option>`).join("");
}

function renderSchedule() {
  const list = document.getElementById("scheduleList");
  const filtered = scheduleData
    .filter((s) => s.date === selectedDate)
    .filter((s) => activeCategory === "all" || s.category === activeCategory)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (!filtered.length) {
    list.innerHTML = `<div class="empty-state">No slots scheduled for ${selectedDate} in this view.</div>`;
    return;
  }

  list.innerHTML = filtered.map((slot) => {
    const recipe = recipesData.find((r) => r.id === slot.recipeId);
    const obj = objectivesData.find((o) => o.id === slot.objectiveId);
    return `
      <div class="slot-card ${slot.status === "done" ? "done" : ""}" data-category="${escapeHtml(slot.category)}">
        <div>
          <div class="slot-time">${escapeHtml(slot.startTime)} – ${escapeHtml(slot.endTime)}</div>
          <div class="slot-title">${escapeHtml(slot.title)}</div>
          ${slot.notes ? `<div class="muted">${escapeHtml(slot.notes)}</div>` : ""}
          <div class="slot-meta">
            <span class="badge badge-${escapeHtml(slot.category)}">${escapeHtml(slot.category)}</span>
            ${obj ? `<span class="badge">🎯 ${escapeHtml(obj.title)}</span>` : ""}
            ${recipe ? `<button type="button" class="btn-sm" onclick="openRecipeModal('${escapeHtml(recipe.id)}')">📖 ${escapeHtml(recipe.title)}</button>` : ""}
          </div>
        </div>
        <div class="slot-actions">
          <button type="button" class="btn-sm" onclick="toggleSlotStatus('${escapeHtml(slot.id)}')">
            ${slot.status === "done" ? "Undo" : "Done"}
          </button>
          <button type="button" class="btn-sm btn-danger" onclick="deleteSlot('${escapeHtml(slot.id)}')">Delete</button>
        </div>
      </div>
    `;
  }).join("");
}

function toggleSlotStatus(id) {
  const slot = scheduleData.find((s) => s.id === id);
  if (!slot) return;
  slot.status = slot.status === "done" ? "planned" : "done";
  saveCollection("schedule", scheduleData);
  renderSchedule();
}

function deleteSlot(id) {
  scheduleData = scheduleData.filter((s) => s.id !== id);
  saveCollection("schedule", scheduleData);
  renderSchedule();
  showToast("Slot removed");
}

function openRecipeModal(id) {
  const recipe = recipesData.find((r) => r.id === id);
  if (!recipe) return;

  const sourceHtml = recipe.sourceType === "website"
    ? `<a class="btn btn-sm" href="${escapeHtml(recipe.sourceValue)}" target="_blank" rel="noopener">Open website recipe ↗</a>`
    : `<pre>${escapeHtml(recipe.sourceValue)}</pre>`;

  document.getElementById("modalContent").innerHTML = `
    <div class="card-header">
      <h2>${escapeHtml(recipe.title)}</h2>
      <button type="button" class="btn-sm" onclick="closeRecipeModal()">Close</button>
    </div>
    <div class="slot-meta" style="margin-bottom:0.75rem;">
      <span class="badge badge-kitchen">${escapeHtml(recipe.category)}</span>
      <span class="badge">Source: ${escapeHtml(recipe.sourceType)}</span>
      <span class="muted">Prep ${recipe.prepMinutes}m · Cook ${recipe.cookMinutes}m</span>
    </div>
    <div style="margin-bottom:0.75rem;">
      <strong>Ingredients</strong>
      <ul style="padding-left:1.25rem; margin-top:0.25rem; font-size:0.9rem;">
        ${(recipe.ingredients || []).map((i) => `<li>${escapeHtml(i)}</li>`).join("")}
      </ul>
    </div>
    <div style="margin-bottom:0.75rem;">
      <strong>Instructions / Source</strong>
      <div style="margin-top:0.35rem;">${sourceHtml}</div>
    </div>
    ${recipe.notes ? `<div class="muted"><strong>Notes:</strong> ${escapeHtml(recipe.notes)}</div>` : ""}
  `;
  document.getElementById("recipeModal").classList.add("open");
}

function closeRecipeModal() {
  document.getElementById("recipeModal").classList.remove("open");
}

async function initApp() {
  [scheduleData, recipesData, objectivesData, stepsData] = await Promise.all([
    loadCollection("schedule", "data/default-schedule.json"),
    loadCollection("recipes", "data/default-recipes.json"),
    loadCollection("objectives", "data/default-objectives.json"),
    loadCollection("steps", "data/default-steps.json")
  ]);

  handleUrlStepSync();

  const datePicker = document.getElementById("datePicker");
  datePicker.value = selectedDate;
  document.getElementById("slotDate").value = selectedDate;

  datePicker.addEventListener("change", () => {
    selectedDate = datePicker.value || getTodayISO();
    document.getElementById("slotDate").value = selectedDate;
    renderStepsWidget();
    renderSchedule();
  });

  document.querySelectorAll(".pill[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".pill[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      activeCategory = btn.dataset.filter;
      renderSchedule();
    });
  });

  document.getElementById("saveStepsBtn").addEventListener("click", () => {
    const val = Math.max(0, parseInt(document.getElementById("stepsInput").value, 10) || 0);
    upsertSteps(selectedDate, val);
    renderStepsWidget();
    showToast("Steps saved");
  });

  document.querySelectorAll("[data-add-steps]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const next = getStepsForDate(selectedDate) + Number(btn.dataset.addSteps);
      upsertSteps(selectedDate, next);
      renderStepsWidget();
    });
  });

  document.getElementById("slotForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const slot = {
      id: "slot_" + Date.now(),
      date: document.getElementById("slotDate").value,
      startTime: document.getElementById("slotStart").value,
      endTime: document.getElementById("slotEnd").value,
      title: document.getElementById("slotTitle").value.trim(),
      category: document.getElementById("slotCategory").value,
      objectiveId: document.getElementById("slotObjective").value,
      recipeId: document.getElementById("slotRecipe").value,
      status: "planned",
      notes: document.getElementById("slotNotes").value.trim()
    };
    scheduleData.push(slot);
    saveCollection("schedule", scheduleData);
    selectedDate = slot.date;
    datePicker.value = selectedDate;
    e.target.reset();
    document.getElementById("slotDate").value = selectedDate;
    renderStepsWidget();
    renderSchedule();
    showToast("Slot added");
  });

  document.getElementById("recipeModal").addEventListener("click", (e) => {
    if (e.target.id === "recipeModal") closeRecipeModal();
  });

  // Pre-fill recipe from recipes.html "Schedule this" link
  const prefillRecipe = new URLSearchParams(window.location.search).get("scheduleRecipe");
  if (prefillRecipe) {
    const r = recipesData.find((item) => item.id === prefillRecipe);
    if (r) {
      document.getElementById("slotTitle").value = r.title;
      document.getElementById("slotCategory").value = "kitchen";
      document.getElementById("slotRecipe").value = r.id;
    }
  }

  renderDropdowns();
  renderStepsWidget();
  renderSchedule();
  wireHeaderDataButtons(initApp);
}

document.addEventListener("DOMContentLoaded", initApp);
