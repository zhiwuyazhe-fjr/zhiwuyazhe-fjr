import { mkdir, readFile, writeFile } from "node:fs/promises";
import {
  createContributionCard,
  createProjectCard,
  featuredProjects,
  renderOwnedProject,
  renderProjectDetails,
} from "./project-cards.mjs";

const username = "zhiwuyazhe-fjr";
const contributionRepos = [
  "mdiri-ai/SoduWork",
  "anefzaoui/misterdownloadmanager",
  "libracoder/kiri",
  "farion1231/cc-switch",
  "CherryHQ/cherry-studio",
  "HKUDS/CLI-Anything",
  "rtk-ai/rtk",
  "open-city-ai/haidian",
  "HKUDS/Vibe-Trading",
  "super-productivity/super-productivity",
];

const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": "zhiwuyazhe-fjr-profile-readme",
  ...(process.env.GITHUB_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {}),
};

async function getJson(url) {
  const response = await fetch(url, { headers });
  if (!response.ok) {
    throw new Error(`${response.status} while fetching ${url}`);
  }
  return response.json();
}

async function getOwnedProjects() {
  let page = 1;
  const projects = [];

  while (true) {
    const repos = await getJson(
      `https://api.github.com/users/${username}/repos?type=owner&per_page=100&page=${page}`,
    );
    if (repos.length === 0) break;

    // Forks inherit another project's stars, so they are intentionally excluded.
    projects.push(...repos.filter((repo) => !repo.fork));
    page += 1;
  }

  return projects;
}

async function getMergedPullRequests() {
  const repositories = contributionRepos.map((repo) => `repo:${repo}`).join(" ");
  const query = encodeURIComponent(`is:pr is:merged is:public author:${username} ${repositories}`);
  const byRepo = new Map(contributionRepos.map((repo) => [repo.toLowerCase(), []]));
  let fetched = 0;
  for (let page = 1; ; page++) {
    const result = await getJson(`https://api.github.com/search/issues?q=${query}&sort=created&order=desc&per_page=100&page=${page}`);
    if (result.incomplete_results || result.total_count > 1000) {
      throw new Error("GitHub could not return the complete merged PR history");
    }
    for (const pr of result.items) {
      const repo = pr.repository_url.split("/").slice(-2).join("/").toLowerCase();
      if (pr.pull_request?.merged_at && pr.user?.login?.toLowerCase() === username) {
        byRepo.get(repo)?.push(pr);
      }
    }
    fetched += result.items.length;
    if (fetched >= result.total_count) break;
    if (result.items.length === 0) throw new Error("GitHub returned an empty PR search page");
  }
  for (const prs of byRepo.values()) {
    prs.sort((a, b) => b.pull_request.merged_at.localeCompare(a.pull_request.merged_at) || b.number - a.number);
  }
  return byRepo;
}

function createBadge(total) {
  const label = "PROJECT STARS";
  const value = String(total);
  const labelWidth = 150;
  const valueWidth = Math.max(58, 24 + value.length * 18);
  const width = labelWidth + valueWidth;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="40" viewBox="0 0 ${width} 40" role="img" aria-label="${label}: ${value}">
  <title>${label}: ${value}</title>
  <rect width="${labelWidth}" height="40" rx="6" fill="#1f2428"/>
  <path d="M${labelWidth - 6} 0h6v40h-6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6z" fill="#1f2428"/>
  <path d="M${labelWidth} 0h${valueWidth - 6}a6 6 0 0 1 6 6v28a6 6 0 0 1-6 6h-${valueWidth - 6}z" fill="#2bbc8a"/>
  <path d="M18 12l3.1 6.3 7 1-5 4.8 1.2 6.9-6.3-3.3-6.3 3.3 1.2-6.9-5-4.8 7-1z" fill="#fff"/>
  <text x="35" y="26" fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="12" font-weight="700" letter-spacing=".8">${label}</text>
  <text x="${labelWidth + valueWidth / 2}" y="27" text-anchor="middle" fill="#fff" font-family="Verdana,DejaVu Sans,sans-serif" font-size="17" font-weight="700">${value}</text>
</svg>`;
}

const ownedProjects = await getOwnedProjects();
const contributionProjectData = [];
for (const repo of contributionRepos) {
  contributionProjectData.push(await getJson(`https://api.github.com/repos/${repo}`));
}

const ownedProjectStars = ownedProjects.reduce(
  (sum, repo) => sum + repo.stargazers_count,
  0,
);
const contributionProjectStars = contributionProjectData.reduce(
  (sum, repo) => sum + repo.stargazers_count,
  0,
);
const total = ownedProjectStars + contributionProjectStars;

const repoData = new Map(
  [...ownedProjects, ...contributionProjectData].map((repo) => [
    repo.full_name.toLowerCase(),
    repo,
  ]),
);
for (const project of featuredProjects) {
  if (!repoData.has(project.repo.toLowerCase())) throw new Error(`Missing project data for ${project.repo}`);
}

const pullRequests = await getMergedPullRequests();
let readme = await readFile("README.md", "utf8");
const newline = readme.includes("\r\n") ? "\r\n" : "\n";
const owned = (project) => project.repo.toLowerCase().startsWith(`${username}/`);
const stars = (project) => repoData.get(project.repo.toLowerCase()).stargazers_count;
const byStars = (a, b) => stars(b) - stars(a) || a.name.localeCompare(b.name, "en");

function replaceProjectSection(section, content) {
  const start = `<!-- ${section}:start -->`;
  const end = `<!-- ${section}:end -->`;
  const region = new RegExp(`${start}[\\s\\S]*?${end}`);
  if (!region.test(readme)) {
    throw new Error(`Cannot locate the ${section} markers in README.md`);
  }
  const replacement = [start, content, end].join("\n\n").replaceAll("\n", newline);
  readme = readme.replace(region, () => replacement);
}

const ownedCards = featuredProjects.filter(owned).sort(byStars).map(renderOwnedProject);
replaceProjectSection("OWNED_PROJECTS", ['  <p align="left">', ...ownedCards, "  </p>"].join("\n"));

const contributionCards = featuredProjects.filter((project) => !owned(project)).sort(byStars)
  .map((project) => renderProjectDetails(project, pullRequests.get(project.repo.toLowerCase())));
const rows = [];
for (let index = 0; index < contributionCards.length; index += 2) {
  const cells = contributionCards.slice(index, index + 2)
    .map((card) => `<td width="50%" valign="top">\n${card}\n</td>`);
  if (cells.length === 1) cells.push('<td width="50%"></td>');
  rows.push(`<tr>\n${cells.join("\n")}\n</tr>`);
}
replaceProjectSection("CONTRIBUTION_PROJECTS", ['<table role="presentation">', ...rows, "</table>"].join("\n"));

await mkdir("assets/project-cards", { recursive: true });
for (const project of featuredProjects) {
  const repo = repoData.get(project.repo.toLowerCase());
  const prs = pullRequests.get(project.repo.toLowerCase());
  for (const theme of ["dark", "light"]) {
    const suffix = theme === "dark" ? "" : "-light";
    const card = prs
      ? createContributionCard(project, repo, prs.length, theme)
      : createProjectCard(project, repo, theme);
    await writeFile(`assets/project-cards/${project.slug}${suffix}.svg`, card);
  }
}
await writeFile("assets/featured-project-stars.svg", createBadge(total));
await writeFile("README.md", readme);
console.log(
  `Updated featured project stars: ${ownedProjectStars} owned + ${contributionProjectStars} contributed = ${total}`,
);
