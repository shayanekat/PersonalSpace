const API_URL = "/gantt/api";

const MONTHS = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
];

// Palette de 16 couleurs
const COLORS = [
  "#579bd5",
  "#70ad47",
  "#ed7d31",
  "#c00000",
  "#7030a0",
  "#4472c4",
  "#00a6a6",
  "#ffc000",
  "#e377c2",
  "#a5a5a5",
  "#5b9bd5",
  "#548235",
  "#bf9000",
  "#843c0c",
  "#8064a2",
  "#ff5050",
];

let calendar = {
  title: "Mon calendrier",
  rows: [],
};

let currentYear = new Date().getFullYear();
let drag = null;
let editingEvent = null;
let selectedColor = COLORS[0];

const $ = (id) => document.getElementById(id);

function uid() {
  return crypto.randomUUID();
}

function daysInYear(year) {
  return (Date.UTC(year + 1, 0, 1) - Date.UTC(year, 0, 1)) / 86400000;
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function dateFromDay(day) {
  const date = new Date(Date.UTC(currentYear, 0, 1));
  date.setUTCDate(date.getUTCDate() + day);
  return date.toISOString().slice(0, 10);
}

// Convertit une date en jour de l'année affichée
function getEventDays(event) {
  const startDate = new Date(event.start + "T00:00:00Z");
  const endDate = new Date(event.end + "T00:00:00Z");

  const originalYear = startDate.getUTCFullYear();

  let start, end;

  if (event.recurring) {
    if (currentYear < originalYear) return null;

    const startMonth = startDate.getUTCMonth();
    const startDay = startDate.getUTCDate();

    const endMonth = endDate.getUTCMonth();
    const endDay = endDate.getUTCDate();

    // Gestion du 29 février les années non bissextiles
    const safeDate = (month, day) => {
      const lastDay = new Date(
        Date.UTC(currentYear, month + 1, 0),
      ).getUTCDate();

      return new Date(Date.UTC(currentYear, month, Math.min(day, lastDay)));
    };

    start = safeDate(startMonth, startDay);
    end = safeDate(endMonth, endDay);
  } else {
    start = startDate;
    end = endDate;
  }

  const yearStart = Date.UTC(currentYear, 0, 1);

  return {
    start: Math.round(
      (Date.UTC(
        start.getUTCFullYear(),
        start.getUTCMonth(),
        start.getUTCDate(),
      ) -
        yearStart) /
        86400000,
    ),
    end: Math.round(
      (Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()) -
        yearStart) /
        86400000,
    ),
  };
}

// --------------------------------------------------
// PALETTE DE COULEURS
// --------------------------------------------------

function buildPalette() {
  const palette = $("color-palette");
  palette.innerHTML = "";

  COLORS.forEach((color) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "color-choice";
    button.style.backgroundColor = color;
    button.title = color;

    button.addEventListener("click", () => {
      selectedColor = color;
      updatePalette();
    });

    palette.appendChild(button);
  });

  updatePalette();
}

function updatePalette() {
  document.querySelectorAll(".color-choice").forEach((button) => {
    button.classList.toggle("selected", button.title === selectedColor);
  });
}

// --------------------------------------------------
// AFFICHAGE
// --------------------------------------------------

function render() {
  $("calendar-title").value = calendar.title;
  $("current-year").textContent = currentYear;

  const totalDays = daysInYear(currentYear);

  const monthHeader = $("month-header");
  const labels = $("row-labels");
  const timeline = $("timeline-rows");

  monthHeader.innerHTML = "";
  labels.innerHTML = "";
  timeline.innerHTML = "";

  const monthWidths = MONTHS.map((_, i) =>
    new Date(Date.UTC(currentYear, i + 1, 0)).getUTCDate(),
  );

  monthHeader.style.gridTemplateColumns = monthWidths
    .map((d) => `${d}fr`)
    .join(" ");

  MONTHS.forEach((month) => {
    const div = document.createElement("div");
    div.className = "month";
    div.textContent = month;
    monthHeader.appendChild(div);
  });

  const today = new Date();

  calendar.rows.forEach((row) => {
    // Séparateur : deux cellules de même hauteur
    if (row.type === "separator") {
      const label = document.createElement("div");
      label.className = "row-separator";

      const track = document.createElement("div");
      track.className = "timeline-row separator";

      labels.appendChild(label);
      timeline.appendChild(track);

      return;
    }

    // Nom de la ligne
    const label = document.createElement("div");
    label.className = "row-label";
    label.textContent = row.name;

    labels.appendChild(label);

    // Zone temporelle
    const track = document.createElement("div");
    track.className = "timeline-row";

    // Date actuelle
    if (today.getFullYear() === currentYear) {
      const todayLine = document.createElement("div");
      todayLine.className = "today-line";

      const todayIndex = Math.floor(
        (Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()) -
          Date.UTC(currentYear, 0, 1)) /
          86400000,
      );

      todayLine.style.left = `${(todayIndex / totalDays) * 100}%`;

      track.appendChild(todayLine);
    }

    // Événements
    row.events.forEach((event) => {
      const days = getEventDays(event);

      if (!days) return;

      const { start, end } = days;

      if (end < 0 || start >= totalDays) return;

      const visibleStart = Math.max(0, start);
      const visibleEnd = Math.min(totalDays - 1, end);

      const element = document.createElement("div");
      element.className = "timeline-event";

      element.textContent = event.title;
      element.style.backgroundColor = event.color || COLORS[0];

      element.style.left = `${(visibleStart / totalDays) * 100}%`;

      element.style.width = `${((visibleEnd - visibleStart + 1) / totalDays) * 100}%`;

      element.addEventListener("pointerdown", (e) => {
        if (e.button !== 0) return;

        e.stopPropagation();

        let mode = "move";

        if (e.target.classList.contains("left")) {
          mode = "resize-left";
        }

        if (e.target.classList.contains("right")) {
          mode = "resize-right";
        }

        startDrag(e, track, element, {
          mode,
          row,
          event,
          start,
          end,
        });
      });

      element.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        openEventModal(event, row);
      });

      element.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        e.stopPropagation();

        if (confirm(`Supprimer "${event.title}" ?`)) {
          row.events = row.events.filter((item) => item !== event);
          render();
        }
      });

      const leftHandle = document.createElement("div");
      leftHandle.className = "event-handle left";

      const rightHandle = document.createElement("div");
      rightHandle.className = "event-handle right";

      element.append(leftHandle, rightHandle);
      track.appendChild(element);
    });

    track.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || e.target !== track) return;

      startDrag(e, track, null, {
        mode: "create",
        row,
      });
    });

    timeline.appendChild(track);
  });

  if (calendar.rows.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-message";
    empty.textContent = "Ajoute une ligne pour commencer.";
    timeline.appendChild(empty);
  }
}

// --------------------------------------------------
// GLISSER-DÉPOSER
// --------------------------------------------------

function startDrag(e, track, element, info) {
  const rect = track.getBoundingClientRect();

  drag = {
    ...info,
    element,
    rect,
    startX: e.clientX,
    currentStart: info.start,
    currentEnd: info.end,
  };

  if (info.mode === "create") {
    const preview = document.createElement("div");
    preview.className = "timeline-event";
    preview.style.backgroundColor = COLORS[0];
    preview.style.opacity = "0.8";
    preview.textContent = "Nouvelle période";

    track.appendChild(preview);
    drag.element = preview;
  }

  document.addEventListener("pointermove", onDragMove);
  document.addEventListener("pointerup", onDragEnd, { once: true });
}

function onDragMove(e) {
  if (!drag) return;

  const totalDays = daysInYear(currentYear);

  const delta = Math.round(
    ((e.clientX - drag.startX) / drag.rect.width) * totalDays,
  );

  let start = drag.start;
  let end = drag.end;

  if (drag.mode === "create") {
    const initial = Math.floor(
      ((drag.startX - drag.rect.left) / drag.rect.width) * totalDays,
    );

    const current = Math.floor(
      ((e.clientX - drag.rect.left) / drag.rect.width) * totalDays,
    );

    start = clamp(Math.min(initial, current), 0, totalDays - 1);
    end = clamp(Math.max(initial, current), 0, totalDays - 1);
  } else if (drag.mode === "move") {
    start = clamp(drag.start + delta, 0, totalDays - 1);

    end = clamp(drag.end + delta, start, totalDays - 1);
  } else if (drag.mode === "resize-left") {
    start = clamp(drag.start + delta, 0, drag.end);
  } else if (drag.mode === "resize-right") {
    end = clamp(drag.end + delta, drag.start, totalDays - 1);
  }

  drag.currentStart = start;
  drag.currentEnd = end;

  drag.element.style.left = `${(start / totalDays) * 100}%`;

  drag.element.style.width = `${((end - start + 1) / totalDays) * 100}%`;
}

function onDragEnd() {
  if (!drag) return;

  document.removeEventListener("pointermove", onDragMove);

  const { mode, row, event, currentStart, currentEnd } = drag;

  if (mode === "create") {
    const title = "Nouvelle période";

    row.events.push({
      id: uid(),
      title,
      start: dateFromDay(currentStart),
      end: dateFromDay(currentEnd),
      color: COLORS[0],
      recurring: false,
    });

    const newEvent = row.events[row.events.length - 1];

    drag = null;
    render();

    // Ouvre directement la configuration après création
    openEventModal(newEvent, row);
    return;
  } else {
    event.start = dateFromDay(currentStart);
    event.end = dateFromDay(currentEnd);
  }

  drag = null;
  render();
}

// --------------------------------------------------
// MODIFICATION DES ÉVÉNEMENTS
// --------------------------------------------------

function openEventModal(event, row) {
  editingEvent = { event, row };

  $("event-title").value = event.title;
  $("event-recurring").checked = event.recurring === true;

  selectedColor = event.color || COLORS[0];

  updatePalette();

  $("event-modal").classList.remove("hidden");
  $("event-title").focus();
}

function closeEventModal() {
  $("event-modal").classList.add("hidden");
  editingEvent = null;
}

$("save-event").addEventListener("click", () => {
  if (!editingEvent) return;

  const title = $("event-title").value.trim();

  if (!title) {
    alert("Le texte ne peut pas être vide.");
    return;
  }

  editingEvent.event.title = title;
  editingEvent.event.color = selectedColor;
  editingEvent.event.recurring = $("event-recurring").checked;

  closeEventModal();
  render();
});

$("cancel-event").addEventListener("click", closeEventModal);

$("delete-event").addEventListener("click", () => {
  if (!editingEvent) return;

  if (confirm("Supprimer cet événement ?")) {
    const { event, row } = editingEvent;

    row.events = row.events.filter((item) => item !== event);

    closeEventModal();
    render();
  }
});

$("event-modal").addEventListener("click", (e) => {
  if (e.target === $("event-modal")) {
    closeEventModal();
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    closeEventModal();
  }
});

// --------------------------------------------------
// GESTION DES LIGNES ET SÉPARATEURS
// --------------------------------------------------

$("add-row").addEventListener("click", () => {
  const input = $("new-row-name");
  const name = input.value.trim();

  if (!name) return;

  calendar.rows.push({
    id: uid(),
    type: "line",
    name,
    events: [],
  });

  input.value = "";
  render();
});

$("add-separator").addEventListener("click", () => {
  calendar.rows.push({
    id: uid(),
    type: "separator",
    name: "",
    events: [],
  });

  render();
});

// --------------------------------------------------
// NAVIGATION ENTRE LES ANNÉES
// --------------------------------------------------

$("previous-year").addEventListener("click", () => {
  currentYear--;
  render();
});

$("next-year").addEventListener("click", () => {
  currentYear++;
  render();
});

$("calendar-title").addEventListener("input", (e) => {
  calendar.title = e.target.value;
});

// --------------------------------------------------
// SAUVEGARDE
// --------------------------------------------------

$("save-calendar").addEventListener("click", async () => {
  const status = $("save-status");
  const button = $("save-calendar");

  button.disabled = true;
  status.textContent = "Sauvegarde en cours...";

  try {
    const response = await fetch(API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(calendar),
    });

    if (!response.ok) {
      throw new Error("Erreur lors de la sauvegarde");
    }

    status.textContent = "✔ Calendrier sauvegardé !";
  } catch (error) {
    status.textContent = "Erreur : " + error.message;
  } finally {
    button.disabled = false;
  }
});

// --------------------------------------------------
// CHARGEMENT INITIAL
// --------------------------------------------------

async function init() {
  buildPalette();

  try {
    const response = await fetch(API_URL);

    if (!response.ok) {
      throw new Error("Impossible de charger le calendrier");
    }

    calendar = await response.json();

    if (!Array.isArray(calendar.rows)) {
      calendar.rows = [];
    }

    // Compatibilité avec les anciennes données
    calendar.rows.forEach((row) => {
      if (row.type === "separator") return;

      if (!Array.isArray(row.events)) {
        row.events = [];
      }

      row.events.forEach((event) => {
        if (!event.color) event.color = COLORS[0];
        if (event.recurring === undefined) {
          event.recurring = false;
        }
      });
    });

    render();
  } catch (error) {
    $("save-status").textContent = error.message;
  }
}

init();
