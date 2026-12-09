const plot = document.getElementById("plot");
const tooltip = document.getElementById("tooltip");
const selection = document.getElementById("selection");
const dark = matchMedia("(prefers-color-scheme: dark)");
const compact = matchMedia("(max-width: 600px)");
const dateFormat = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });
let selectedDate;
let active;
let requestNumber = 0;

function describe(mark) {
  const { date, count } = mark.dataset;
  return `${dateFormat.format(new Date(`${date}T00:00:00Z`))} · ${count} ${count === "1" ? "commit" : "commits"}`;
}

function highlight(mark) {
  active?.classList.remove("is-active");
  active = mark;
  tooltip.hidden = !mark;
  if (!mark) return;

  mark.classList.add("is-active");
  tooltip.textContent = describe(mark);
  const column = mark.querySelector("path").getBoundingClientRect();
  const chart = plot.getBoundingClientRect();
  const left = column.left + column.width / 2 - chart.left - tooltip.offsetWidth / 2;
  tooltip.style.left = `${Math.max(6, Math.min(left, chart.width - tooltip.offsetWidth - 6))}px`;
  tooltip.style.top = `${Math.max(6, column.top - chart.top - tooltip.offsetHeight - 8)}px`;
}

async function render() {
  const request = ++requestNumber;
  const file = `commits-${compact.matches ? "compact-" : ""}${dark.matches ? "dark" : "light"}.svg`;
  try {
    const response = await fetch(file);
    if (!response.ok) throw new Error("Chart could not be loaded");
    const markup = await response.text();
    if (request !== requestNumber) return;
    const svg = new DOMParser().parseFromString(markup, "image/svg+xml").documentElement;
    if (svg.localName !== "svg") throw new Error("Chart could not be loaded");
    svg.setAttribute("role", "group");
    plot.replaceChildren(svg);
    plot.setAttribute("aria-busy", "false");
    const marks = [...svg.querySelectorAll(".commit-mark")];
    if (!marks.length) throw new Error("No commit dates found");
    let selected = marks.find((mark) => mark.dataset.date === selectedDate);
    const displayed = () => selected;
    const focusable = selected || marks.find((mark) => Number(mark.dataset.count) > 0) || marks[0];
    const columnWidth = compact.matches ? 18 : 20;

    marks.forEach((mark, index) => {
      const bounds = mark.getBBox();
      const base = bounds.y + bounds.height;
      mark.querySelector("title")?.remove();
      const hit = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      hit.setAttribute("class", "hit-area");
      hit.setAttribute("x", bounds.x - 2);
      hit.setAttribute("y", base - (compact.matches ? 64 : 104));
      hit.setAttribute("width", columnWidth);
      hit.setAttribute("height", compact.matches ? 68 : 108);
      hit.setAttribute("rx", 3);
      mark.prepend(hit);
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
    plot.textContent = "The commit history could not be loaded. Try refreshing the page.";
    highlight();
  }
}

dark.addEventListener("change", render);
compact.addEventListener("change", render);
render();
