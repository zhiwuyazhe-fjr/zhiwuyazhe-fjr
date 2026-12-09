const projectsList = document.getElementById("projects");
const loadStatus = document.getElementById("load-status");
const dialog = document.getElementById("contributions");
const repository = document.getElementById("repository");
const projectTitle = document.getElementById("project-title");
const description = document.getElementById("project-description");
const entries = document.getElementById("entries");
const filters = [...dialog.querySelectorAll("[data-list]")];
const version = new URL(document.currentScript.src).search;
const profileTheme = /^#gh-(light|dark)-mode-only$/.exec(location.hash)?.[1];
const systemTheme = matchMedia("(prefers-color-scheme: dark)");
const dateFormat = new Intl.DateTimeFormat("en-US", {
  year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Shanghai",
});
let currentProject;
let opener;

function syncTheme() {
  document.documentElement.dataset.theme = profileTheme || (systemTheme.matches ? "dark" : "light");
}
syncTheme();
systemTheme.addEventListener("change", syncTheme);

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

function sourceLink(url, text, className) {
  const link = element("a", className, text);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function recordRow(item) {
  const row = element("li", "entry");
  const meta = element("p", "entry-meta");
  const state = element("span", "entry-status", item.status);
  state.dataset.state = item.status;
  const date = element("time", "", dateFormat.format(new Date(item.date)));
  date.dateTime = item.date;
  meta.append(state, element("span", "", `· #${item.number} ·`), date);
  const title = sourceLink(item.url, item.title, "entry-title");
  row.append(meta, title);
  if (item.excerpt) row.append(element("p", "entry-excerpt", item.excerpt));
  if (item.relatedIssues.length) {
    const related = element("p", "entry-related", "Linked issues");
    for (const number of item.relatedIssues) {
      related.append(sourceLink(`https://github.com/${currentProject.repo}/issues/${number}`, `#${number}`));
    }
    row.append(related);
  }
  return row;
}

function showList(key) {
  const records = currentProject[key];
  for (const button of filters) button.setAttribute("aria-pressed", String(button.dataset.list === key));
  if (!records.length) {
    entries.replaceChildren(element("p", "empty", key === "issues"
      ? "I haven’t opened a public issue in this repository." : "No merged pull requests yet."));
  } else {
    const list = element("ul", "entries");
    list.append(...records.map(recordRow));
    entries.replaceChildren(list);
  }
  entries.scrollTop = 0;
}

function showProject(project, trigger) {
  currentProject = project;
  opener = trigger;
  repository.href = `https://github.com/${project.repo}`;
  repository.textContent = `${project.repo} ↗`;
  projectTitle.textContent = project.name;
  description.textContent = project.description;
  for (const button of filters) button.querySelector("span").textContent = project[button.dataset.list].length;
  showList("pullRequests");
  if (!dialog.open) dialog.showModal();
  const url = new URL(location.href);
  url.searchParams.set("project", project.slug);
  url.hash = "";
  history.replaceState(null, "", url);
  document.title = `${project.name} contributions · Jiarui Fan`;
}

function projectRow(project) {
  const row = element("li");
  const link = element("a", "project-link");
  link.href = `?project=${project.slug}`;
  link.append(
    element("strong", "project-name", project.name),
    element("span", "project-repo", project.repo),
    element("span", "project-count", `${project.pullRequests.length} PRs · ${project.issues.length} issues →`),
  );
  link.addEventListener("click", (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    showProject(project, link);
  });
  row.append(link);
  return row;
}

for (const button of filters) {
  button.addEventListener("click", () => showList(button.dataset.list));
}
dialog.addEventListener("close", () => {
  const url = new URL(location.href);
  url.searchParams.delete("project");
  history.replaceState(null, "", url);
  document.title = "Open-source contributions · Jiarui Fan";
  opener?.focus();
});

async function start() {
  try {
    const response = await fetch(`./activity.json${version}`);
    if (!response.ok) throw new Error("Could not load contributions");
    const projects = await response.json();
    const rows = projects.map(projectRow);
    projectsList.replaceChildren(...rows);
    const slug = new URLSearchParams(location.search).get("project");
    const index = projects.findIndex((project) => project.slug === slug);
    loadStatus.hidden = !slug || index >= 0;
    if (index >= 0) showProject(projects[index], rows[index].querySelector("a"));
    else if (slug) loadStatus.textContent = "This project is not in the contribution list.";
  } catch {
    loadStatus.textContent = "The contribution list could not be loaded. Try refreshing the page.";
  }
}

start();
