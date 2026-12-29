let objectivesData = [];
let scheduleData = [];
let stepsData = { dailyGoal: 8000, logs: [] };

function renderObjectives() {
  const list = document.getElementById("objectivesList");
  if (!objectivesData.length) {
    list.innerHTML = `<div class="empty-state">No objectives yet. Add your first goal below.</div>`;
    return;
  }

  list.innerHTML = objectivesData.map((o) => {
    const pct = Math.min(100, Math.round((o.current / (o.target || 1)) * 100));
    return `
      <div class="card">
        <div class="card-header" style="margin-bottom:0.35rem;">
          <div>
            <strong>${escapeHtml(o.title)}</strong>
            <div class="slot-meta">
              <span class="badge badge-${escapeHtml(o.category)}">${escapeHtml(o.category)}</span>
              <span class="muted">${o.current} / ${o.target} ${escapeHtml(o.unit)} (${pct}%)</span>
            </div>
          </div>
          <div class="slot-actions">
            <button type="button" class="btn-sm" onclick="adjustObjective('${escapeHtml(o.id)}', -1)">−1</button>
            <button type="button" class="btn-sm btn-primary" onclick="adjustObjective('${escapeHtml(o.id)}', 1)">+1</button>
            <button type="button" class="btn-sm btn-danger" onclick="deleteObjective('${escapeHtml(o.id)}')">Delete</button>
          </div>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${pct >= 100 ? "green" : ""}" style="width:${pct}%"></div>
        </div>
      </div>
    `;
  }).join("");
}

function adjustObjective(id, delta) {
  const obj = objectivesData.find((o) => o.id === id);
  if (!obj) return;
  obj.current = Math.max(0, obj.current + delta);
  saveCollection("objectives", objectivesData);
  renderObjectives();
}

function deleteObjective(id) {
  objectivesData = objectivesData.filter((o) => o.id !== id);
  saveCollection("objectives", objectivesData);
  renderObjectives();
}

function renderCategorySummary() {
  const totals = { work: 0, studies: 0, sports: 0, kitchen: 0 };
  scheduleData.forEach((slot) => {
    if (totals[slot.category] === undefined) return;
    const [sh, sm] = slot.startTime.split(":").map(Number);
    const [eh, em] = slot.endTime.split(":").map(Number);
    const hours = Math.max(0, ((eh * 60 + em) - (sh * 60 + sm)) / 60);
    totals[slot.category] += hours;
  });

  document.getElementById("categorySummary").innerHTML = Object.entries(totals)
    .map(([cat, hrs]) => `
      <div class="card" style="padding:0.85rem;">
        <span class="badge badge-${cat}">${cat}</span>
        <div style="font-size:1.4rem; font-weight:700; margin-top:0.35rem;">${hrs.toFixed(1)} h</div>
        <div class="muted">Scheduled total</div>
      </div>
    `).join("");
}

function renderStepsChart() {
  const recent = [...stepsData.logs].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  const goal = stepsData.dailyGoal || 8000;
  const maxVal = Math.max(goal, ...recent.map((l) => l.steps), 1000);
  const goalHits = recent.filter((l) => l.steps >= goal).length;

  document.getElementById("goalHitsLabel").textContent = `${goalHits} / ${recent.length} days hit ${goal.toLocaleString()} goal`;
  document.getElementById("dailyGoalInput").value = goal;

  document.getElementById("stepsChart").innerHTML = recent.map((entry) => {
    const h = Math.round((entry.steps / maxVal) * 100);
    const label = entry.date.slice(5);
    return `
      <div class="bar-col">
        <span class="bar-val">${(entry.steps / 1000).toFixed(1)}k</span>
        <div class="bar ${entry.steps >= goal ? "hit-goal" : ""}" style="height:${h}%"></div>
        <span class="bar-label">${escapeHtml(label)}</span>
      </div>
    `;
  }).join("");
}

async function initObjectives() {
  [objectivesData, scheduleData, stepsData] = await Promise.all([
    loadCollection("objectives", "data/default-objectives.json"),
    loadCollection("schedule", "data/default-schedule.json"),
    loadCollection("steps", "data/default-steps.json")
  ]);

  document.getElementById("objectiveForm").addEventListener("submit", (e) => {
    e.preventDefault();
    objectivesData.push({
      id: "obj_" + Date.now(),
      title: document.getElementById("objTitle").value.trim(),
      category: document.getElementById("objCategory").value,
      current: Number(document.getElementById("objCurrent").value) || 0,
      target: Number(document.getElementById("objTarget").value) || 1,
      unit: document.getElementById("objUnit").value.trim() || "units"
    });
    saveCollection("objectives", objectivesData);
    e.target.reset();
    renderObjectives();
    showToast("Objective added");
  });

  document.getElementById("saveGoalBtn").addEventListener("click", () => {
    stepsData.dailyGoal = Math.max(500, parseInt(document.getElementById("dailyGoalInput").value, 10) || 8000);
    saveCollection("steps", stepsData);
    renderStepsChart();
    showToast("Step goal updated");
  });

  renderObjectives();
  renderCategorySummary();
  renderStepsChart();
  wireHeaderDataButtons(initObjectives);
}

document.addEventListener("DOMContentLoaded", initObjectives);
