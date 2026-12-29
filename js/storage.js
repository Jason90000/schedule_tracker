const STORAGE_KEYS = {
  schedule: "planner_schedule_v1",
  objectives: "planner_objectives_v1",
  recipes: "planner_recipes_v1",
  steps: "planner_steps_v1"
};

function getTodayISO() {
  const now = new Date();
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now - offset).toISOString().slice(0, 10);
}

function getOffsetDateISO(daysOffset) {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d - offset).toISOString().slice(0, 10);
}

const INLINE_DEFAULTS = {
  schedule: [
    {
      id: "slot_01",
      date: getTodayISO(),
      startTime: "09:00",
      endTime: "11:30",
      title: "Deep Work: Project Planning",
      category: "work",
      objectiveId: "",
      recipeId: "",
      status: "done",
      notes: "Review milestones and push starter repo."
    },
    {
      id: "slot_02",
      date: getTodayISO(),
      startTime: "13:00",
      endTime: "14:00",
      title: "Study: JavaScript LocalStorage & APIs",
      category: "studies",
      objectiveId: "obj_studies",
      recipeId: "",
      status: "planned",
      notes: "Focus on modular JS and JSON backup."
    },
    {
      id: "slot_03",
      date: getTodayISO(),
      startTime: "15:00",
      endTime: "16:30",
      title: "Bake Sourdough Bread",
      category: "kitchen",
      objectiveId: "obj_baking",
      recipeId: "rec_sourdough_01",
      status: "planned",
      notes: "Preheat Dutch oven 30 min before baking."
    },
    {
      id: "slot_04",
      date: getTodayISO(),
      startTime: "18:00",
      endTime: "19:00",
      title: "Evening Run / Mobility",
      category: "sports",
      objectiveId: "obj_sports",
      recipeId: "",
      status: "planned",
      notes: "Easy 5km pace + 10 min stretch."
    }
  ],
  objectives: [
    {
      id: "obj_baking",
      title: "Master Sourdough Baking",
      category: "kitchen",
      current: 2,
      target: 10,
      unit: "loaves"
    },
    {
      id: "obj_studies",
      title: "Finish Web Dev & JS Track",
      category: "studies",
      current: 6,
      target: 20,
      unit: "hours"
    },
    {
      id: "obj_sports",
      title: "Consistent Training Sessions",
      category: "sports",
      current: 4,
      target: 12,
      unit: "sessions"
    }
  ],
  recipes: [
    {
      id: "rec_sourdough_01",
      title: "Country Sourdough Bread",
      category: "baking",
      sourceType: "website",
      sourceValue: "https://www.theperfectloaf.com/beginners-sourdough-bread/",
      prepMinutes: 30,
      cookMinutes: 45,
      ingredients: [
        "500g bread flour",
        "350g warm water",
        "100g active starter",
        "10g salt"
      ],
      notes: "Bulk ferment ~4h with 4 sets of stretch & folds every 30 min. Bake at 240°C covered 20 min, uncovered 20–25 min."
    },
    {
      id: "rec_chicken_bowl_01",
      title: "Meal Prep Teriyaki Chicken Bowls",
      category: "meal-prep",
      sourceType: "gemini",
      sourceValue: "1. Dice 600g chicken thighs and pan-sear.\n2. Glaze with 3 tbsp soy sauce, 2 tbsp mirin, 1 tbsp honey, minced garlic.\n3. Portion with steamed rice and roasted broccoli into 4 containers.",
      prepMinutes: 15,
      cookMinutes: 25,
      ingredients: [
        "600g chicken thighs",
        "2 cups cooked rice",
        "1 head broccoli",
        "soy sauce",
        "mirin",
        "honey",
        "garlic"
      ],
      notes: "Good in the fridge for 4 days."
    },
    {
      id: "rec_pasta_memo_01",
      title: "Quick Garlic Olive Oil Pasta",
      category: "cooking",
      sourceType: "memo",
      sourceValue: "Slice 4 cloves garlic thin, infuse gently in olive oil with chili flakes. Toss with al dente spaghetti + a splash of pasta water + parsley.",
      prepMinutes: 5,
      cookMinutes: 12,
      ingredients: [
        "200g spaghetti",
        "4 cloves garlic",
        "olive oil",
        "chili flakes"
      ],
      notes: "Weeknight go-to."
    }
  ],
  steps: {
    dailyGoal: 8000,
    logs: [
      { date: getOffsetDateISO(-6), steps: 6420 },
      { date: getOffsetDateISO(-5), steps: 8850 },
      { date: getOffsetDateISO(-4), steps: 9120 },
      { date: getOffsetDateISO(-3), steps: 5300 },
      { date: getOffsetDateISO(-2), steps: 10240 },
      { date: getOffsetDateISO(-1), steps: 8150 },
      { date: getTodayISO(), steps: 4200 }
    ]
  }
};

function showToast(msg) {
  let toast = document.getElementById("toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "toast";
    toast.className = "toast";
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.classList.add("show");
  clearTimeout(window.__toastTimer);
  window.__toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}

async function loadCollection(key, defaultFile) {
  const cached = localStorage.getItem(STORAGE_KEYS[key]);
  if (cached) {
    try {
      return JSON.parse(cached);
    } catch {
      console.warn(`Corrupted cache for ${key}, reloading default.`);
    }
  }
  try {
    const res = await fetch(defaultFile);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    localStorage.setItem(STORAGE_KEYS[key], JSON.stringify(data));
    return data;
  } catch (err) {
    console.warn(`Could not fetch ${defaultFile}, using built-in defaults:`, err);
    const fallback = JSON.parse(JSON.stringify(INLINE_DEFAULTS[key]));
    localStorage.setItem(STORAGE_KEYS[key], JSON.stringify(fallback));
    return fallback;
  }
}

function saveCollection(key, data) {
  localStorage.setItem(STORAGE_KEYS[key], JSON.stringify(data));
}

async function exportAllData() {
  const payload = {
    exportedAt: new Date().toISOString(),
    schedule: await loadCollection("schedule", "data/default-schedule.json"),
    objectives: await loadCollection("objectives", "data/default-objectives.json"),
    recipes: await loadCollection("recipes", "data/default-recipes.json"),
    steps: await loadCollection("steps", "data/default-steps.json")
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `schedule-backup-${getTodayISO()}.json`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("Backup exported");
}

function importAllData(file, onComplete) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      ["schedule", "objectives", "recipes", "steps"].forEach((key) => {
        if (data[key] !== undefined) saveCollection(key, data[key]);
      });
      showToast("Backup imported");
      if (onComplete) onComplete();
    } catch {
      alert("Invalid JSON backup file.");
    }
  };
  reader.readAsText(file);
}

function wireHeaderDataButtons(onReload) {
  const exportBtn = document.getElementById("exportBtn");
  const importInput = document.getElementById("importInput");
  if (exportBtn) exportBtn.addEventListener("click", exportAllData);
  if (importInput) {
    importInput.addEventListener("change", (e) => {
      if (e.target.files[0]) {
        importAllData(e.target.files[0], onReload);
        e.target.value = "";
      }
    });
  }
}

function escapeHtml(str = "") {
  return String(str).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}
