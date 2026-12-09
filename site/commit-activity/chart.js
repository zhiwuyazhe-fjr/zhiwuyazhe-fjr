const plot = document.getElementById("plot");
const tooltip = document.getElementById("tooltip");
const selection = document.getElementById("selection");
const dark = matchMedia("(prefers-color-scheme: dark)");
const compact = matchMedia("(max-width: 600px)");
const assetVersion = new URL(document.currentScript.src).search;
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
let selectedDate;
let active;
let requestNumber = 0;

function describe(mark) {
  const { date, count } = mark.dataset;
  return `${dateFormat.format(new Date(`${date}T00:00:00Z`))} · ${count} ${count === "1" ? "contribution" : "contributions"}`;
}

function highlight(mark) {
  active?.classList.remove("is-active");
  active = mark;
  tooltip.hidden = !mark;
  if (!mark) return;

  mark.classList.add("is-active");
  tooltip.textContent = describe(mark);
  const column = mark.querySelector(".block-top").getBoundingClientRect();
  const chart = plot.getBoundingClientRect();
  const left = column.left + column.width / 2 - chart.left - tooltip.offsetWidth / 2;
  tooltip.style.left = `${Math.max(6, Math.min(left, chart.width - tooltip.offsetWidth - 6))}px`;
  tooltip.style.top = `${Math.max(6, column.top - chart.top - tooltip.offsetHeight - 8)}px`;
}

async function render() {
  const request = ++requestNumber;
  const file = `calendar-${compact.matches ? "compact-" : ""}${dark.matches ? "dark" : "light"}.svg`;
  try {
    const response = await fetch(file + assetVersion);
    if (!response.ok) throw new Error("Chart could not be loaded");
    const markup = await response.text();
    if (request !== requestNumber) return;
    const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
    if (svg.localName !== "svg") throw new Error("Chart could not be loaded");
    svg.setAttribute("role", "group");
    plot.replaceChildren(svg);
    plot.setAttribute("aria-busy", "false");
    const marks = [...svg.querySelectorAll(".contribution-day")].sort((a, b) => a.dataset.date.localeCompare(b.dataset.date));
    if (!marks.length) throw new Error("No contribution dates found");
    let selected = marks.find((mark) => mark.dataset.date === selectedDate);
    const displayed = () => selected;
    const focusable = selected || marks.find((mark) => Number(mark.dataset.count) > 0) || marks[0];

    marks.forEach((mark, index) => {
      mark.querySelector("title")?.remove();
      mark.setAttribute("role", "button");
      mark.setAttribute("aria-label", describe(mark));
      mark.setAttribute("aria-pressed", String(mark === selected));
      mark.setAttribute("tabindex", mark === focusable ? "0" : "-1");

      function select() {
        selected?.setAttribute("aria-pressed", "false");
        selected = mark;
        selectedDate = mark.dataset.date;
        mark.setAttribute("aria-pressed", "true");
        selection.textContent = describe(mark);
        highlight(mark);
      }
      mark.addEventListener("pointerenter", () => highlight(mark));
      mark.addEventListener("pointerleave", () => highlight(document.activeElement === mark ? mark : displayed()));
      mark.addEventListener("focus", () => highlight(mark));
      mark.addEventListener("blur", () => highlight(displayed()));
      mark.addEventListener("click", select);
      mark.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select();
        } else if (event.key === "Escape") {
          selected?.setAttribute("aria-pressed", "false");
          selected = selectedDate = undefined;
          selection.textContent = "";
          highlight();
        } else if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
          event.preventDefault();
          const next = marks[index + (event.key === "ArrowLeft" ? -1 : 1)];
          if (!next) return;
          mark.setAttribute("tabindex", "-1");
          next.setAttribute("tabindex", "0");
          next.focus();
        }
      });
    });
    highlight(selected);
  } catch {
    if (request !== requestNumber) return;
    plot.setAttribute("aria-busy", "false");
    plot.textContent = "The contribution history could not be loaded. Try refreshing the page.";
    highlight();
  }
}

dark.addEventListener("change", render);
compact.addEventListener("change", render);
render();
