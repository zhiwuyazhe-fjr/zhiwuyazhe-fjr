import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createProjectCard, featuredProjects } from "./project-cards.mjs";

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

await mkdir("assets", { recursive: true });
await writeFile("assets/featured-project-stars.svg", createBadge(total));
await mkdir("assets/project-cards", { recursive: true });
const repoData = new Map(
  [...ownedProjects, ...contributionProjectData].map((repo) => [
    repo.full_name.toLowerCase(),
    repo,
  ]),
);
for (const project of featuredProjects) {
  const repo = repoData.get(project.repo.toLowerCase());
  if (!repo) throw new Error(`Missing project data for ${project.repo}`);
  await writeFile(`assets/project-cards/${project.slug}.svg`, createProjectCard(project, repo));
  await writeFile(`assets/project-cards/${project.slug}-light.svg`, createProjectCard(project, repo, "light"));
}

// Keep each existing section in star order whenever the cards are refreshed.
let readme = await readFile("README.md", "utf8");
for (const [heading, isOwned] of [
  ["My Top Open Source Projects", true],
  ["Top Projects I've Contributed To", false],
]) {
  const sectionStart = readme.indexOf(`<summary><h2>📘 ${heading}</h2></summary>`);
  const contributionStart = readme.indexOf(`<summary><h2>📕 ${heading}</h2></summary>`);
  const headingStart = Math.max(sectionStart, contributionStart);
  const blockStart = readme.indexOf('  <p align="left">', headingStart);
  const blockEnd = readme.indexOf("  </p>", blockStart);
  if (headingStart < 0 || blockStart < 0 || blockEnd < 0 || blockStart > readme.indexOf("</details>", headingStart)) {
    throw new Error(`Cannot locate project cards for ${heading}`);
  }
  const contentStart = readme.indexOf("\n", blockStart) + 1;
  const lines = readme.slice(contentStart, blockEnd).trimEnd().split(/\r?\n/);
  const entries = lines.map((line) => {
    const match = line.match(/^\s*<a href="https:\/\/github\.com\/([^"/]+\/[^"/]+)"><picture>/);
    if (!match || !repoData.has(match[1].toLowerCase())) {
      throw new Error(`Unexpected project card in ${heading}: ${line}`);
    }
    return { line, repo: match[1].toLowerCase() };
  });
  const expected = featuredProjects.filter((project) => project.repo.toLowerCase().startsWith(`${username.toLowerCase()}/`) === isOwned);
  if (entries.length !== expected.length || new Set(entries.map((entry) => entry.repo)).size !== expected.length || expected.some((project) => !entries.some((entry) => entry.repo === project.repo.toLowerCase()))) {
    throw new Error(`Project cards do not match the featured project list for ${heading}`);
  }
  entries.sort((a, b) => repoData.get(b.repo).stargazers_count - repoData.get(a.repo).stargazers_count);
  const newline = readme.includes("\r\n") ? "\r\n" : "\n";
  readme = readme.slice(0, contentStart) + entries.map((entry) => entry.line).join(newline) + newline + readme.slice(blockEnd);
}
await writeFile("README.md", readme);
console.log(
  `Updated featured project stars: ${ownedProjectStars} owned + ${contributionProjectStars} contributed = ${total}`,
);
