// Handwritten summaries keep each card readable at GitHub's displayed size.
export const featuredProjects = [
  { repo: "zhiwuyazhe-fjr/GZHReader", slug: "gzhreader", name: "GZHReader", lines: ["Organize and read WeChat", "articles with ease."] },
  { repo: "zhiwuyazhe-fjr/ChatGPT-Helper", slug: "chatgpt-helper", name: "ChatGPT Helper", lines: ["A lightweight browser companion", "for ChatGPT."] },
  { repo: "zhiwuyazhe-fjr/Flux-Matrix", slug: "flux-matrix", name: "Flux Matrix", lines: ["Learn mathematics with an", "AI-powered problem workspace."] },
  { repo: "zhiwuyazhe-fjr/SleepBaa", slug: "sleepbaa", name: "SleepBaa", lines: ["An AI sleep assistant designed", "for dorm life."] },
  { repo: "zhiwuyazhe-fjr/CodexUseZcode", slug: "codex-use-zcode", name: "CodexUseZcode", lines: ["Connect Codex and Zcode for", "collaborative development."] },
  { repo: "mdiri-ai/SoduWork", slug: "soduwork", name: "SoduWork", lines: ["An AI-native workspace for", "teams and their agents."] },
  { repo: "anefzaoui/misterdownloadmanager", slug: "misterdownloadmanager", name: "Mister Download Manager", lines: ["A cross-platform download", "manager built in Rust."] },
  { repo: "libracoder/kiri", slug: "kiri", name: "Kiri", lines: ["Fast containers and public links", "for sharing what you run."] },
  { repo: "farion1231/cc-switch", slug: "cc-switch", name: "CC Switch", lines: ["A desktop assistant for", "AI coding tools."] },
  { repo: "CherryHQ/cherry-studio", slug: "cherry-studio", name: "Cherry Studio", lines: ["An AI workspace for models,", "agents, and productivity."] },
  { repo: "HKUDS/CLI-Anything", slug: "cli-anything", name: "CLI-Anything", lines: ["Command-line interfaces for", "agent-native software."] },
  { repo: "rtk-ai/rtk", slug: "rtk", name: "RTK", lines: ["A token-saving CLI proxy for", "everyday developer tools."] },
  { repo: "open-city-ai/haidian", slug: "haidian", name: "OpenCity / Haidian", lines: ["Open collaboration on urban", "design in Haidian."] },
  { repo: "HKUDS/Vibe-Trading", slug: "vibe-trading", name: "Vibe-Trading", lines: ["A personal AI trading agent", "for market research."] },
  { repo: "super-productivity/super-productivity", slug: "super-productivity", name: "Super Productivity", lines: ["Tasks, time tracking, and", "daily planning in one place."] },
];

const escapeXml = (value) => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;",
})[char]);

export function renderOwnedProject(project) {
  const path = `./assets/project-cards/${project.slug}`;
  const description = escapeXml(`${project.name}: ${project.lines.join(" ")}`);
  return `    <a href="https://github.com/${project.repo}"><picture><source media="(prefers-color-scheme: dark)" srcset="${path}.svg" /><img width="278" src="${path}-light.svg" alt="${description}" /></picture></a>`;
}

export function renderProjectDetails(project, pullRequests) {
  const repositoryUrl = `https://github.com/${project.repo}`;
  const target = `${project.slug}-merged-prs`;
  const description = escapeXml(`${project.name}: view ${mergedCountLabel(pullRequests.length)}`);
  const [recent, earlier] = [pullRequests.slice(0, 3), pullRequests.slice(3)];
  const renderList = (prs) => [
    "  <ul>",
    ...prs.map(({ number, title }) => {
      const summary = title.replace(/^(?:feat|fix|test|docs|chore|refactor|perf)(?:\([^)]+\))?!?:\s+/i, "").replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
      return `    <li><a href="${repositoryUrl}/pull/${number}">${escapeXml(summary)}</a> <sub>#${number}</sub></li>`;
    }),
    "  </ul>",
  ].join("\n");
  const list = recent.length > 0 ? renderList(recent) : "  <p>No public merged pull requests yet.</p>";
  const archive = earlier.length
    ? `\n  <details><summary><sub>${earlier.length} earlier ${earlier.length === 1 ? "PR" : "PRs"}</sub></summary>\n${renderList(earlier)}\n  </details>`
    : "";
  // GitHub applies its theme to the link suffix and prefixes rendered IDs with user-content-.
  const lightTarget = `${target}#gh-light-mode-only`;
  const darkTarget = `${target}#gh-dark-mode-only`;
  return `<details>
  <summary><a href="#user-content-${lightTarget}"><img width="88%" align="middle" src="./assets/project-cards/${project.slug}-light.svg" alt="${description}" /></a><a href="#user-content-${darkTarget}"><img width="88%" align="middle" src="./assets/project-cards/${project.slug}.svg" alt="${description}" /></a></summary>
  <p><span id="${lightTarget}"></span><span id="${darkTarget}"></span><sub><a href="${repositoryUrl}">${project.repo}</a></sub></p>
${list}${archive}
</details>`;
}

function mergedCountLabel(count) {
  return `${count} merged PR${count === 1 ? "" : "s"}`;
}

function formatCount(count) {
  return count >= 1000 ? `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(count);
}

export function createContributionCard(project, repo, count, theme) {
  const colors = theme === "light"
    ? { bg: "#ffffff", border: "#cdd8d1", title: "#172b22", text: "#41574d", accent: "#08704e", rule: "#e4ebe6" }
    : { bg: "#0d1714", border: "#2d4439", title: "#e5f1e9", text: "#aebfb5", accent: "#64d9ad", rule: "#273b32" };
  const title = escapeXml(project.name);
  const lines = project.lines.map(escapeXml);
  const stars = formatCount(repo.stargazers_count);
  const language = escapeXml(repo.language || "Open source");
  const label = mergedCountLabel(count);
  const alt = escapeXml(`${project.name}. ${project.lines.join(" ")} ${repo.stargazers_count} stars. ${label}.`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="118" viewBox="0 0 360 118" role="img" aria-label="${alt}">
  <title>${alt}</title>
  <style>
    .compact { display: none; }
    @media (max-width: 230px) {
      .standard { display: none; }
      .compact { display: inline; }
    }
  </style>
  <rect x=".5" y=".5" width="359" height="117" rx="8" fill="${colors.bg}" stroke="${colors.border}"/>
  <g class="standard" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif">
    <path d="M17 17h12v13H17zM20 17v13m3-9h3" fill="none" stroke="${colors.accent}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="38" y="29" fill="${colors.title}" font-size="17" font-weight="700">${title}</text>
    <text x="17" y="53" fill="${colors.text}" font-size="13">${lines[0]}</text>
    <text x="17" y="71" fill="${colors.text}" font-size="13">${lines[1]}</text>
    <path d="M17 83h326" stroke="${colors.rule}"/>
    <text x="17" y="104" fill="${colors.text}" font-size="12">${language}</text>
    <path d="m111 93 1.8 3.7 4.1.6-3 2.9.7 4.1-3.6-2-3.6 2 .7-4.1-3-2.9 4.1-.6z" fill="none" stroke="${colors.text}" stroke-width="1.1" stroke-linejoin="round"/>
    <text x="122" y="104" fill="${colors.text}" font-size="12">${stars}</text>
    <text x="327" y="104" fill="${colors.accent}" font-size="12" font-weight="700" text-anchor="end">${label}</text>
    <path d="m334 97 4 4 4-4" fill="none" stroke="${colors.accent}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  <g class="compact" font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif">
    <text x="17" y="46" fill="${colors.title}" font-size="26" font-weight="700">${title}</text>
    <path d="M17 62h326" stroke="${colors.rule}"/>
    <path d="m26 76 2.8 5.7 6.3.9-4.5 4.4 1.1 6.3-5.7-3-5.7 3 1.1-6.3-4.5-4.4 6.3-.9z" fill="none" stroke="${colors.text}" stroke-width="1.8" stroke-linejoin="round"/>
    <text x="44" y="95" fill="${colors.text}" font-size="23">${stars}</text>
    <text x="307" y="95" fill="${colors.accent}" font-size="23" font-weight="700" text-anchor="end">${label}</text>
    <path d="m320 84 7 7 7-7" fill="none" stroke="${colors.accent}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>\n`;
}

export function createProjectCard(project, repo, theme = "dark") {
  const title = escapeXml(project.name);
  const description = project.lines.map(escapeXml);
  const language = escapeXml(repo.language || "Open source");
  const stars = formatCount(repo.stargazers_count);
  const forks = formatCount(repo.forks_count);
  const label = escapeXml(`${project.name}: ${project.lines.join(" ")} ${repo.language || "Open source"}, ${repo.stargazers_count} stars, ${repo.forks_count} forks.`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="150" viewBox="0 0 360 150" role="img" aria-label="${label}">
  <title>${label}</title>
  <rect x=".5" y=".5" width="359" height="149" rx="7" fill="#0d1117" stroke="#30363d"/>
  <path d="M20 23.5a2 2 0 0 1 2-2h12v14H22a2 2 0 0 1-2-2v-10Zm3 0v12m3-10h5" fill="none" stroke="#2bbc8a" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="45" y="33" fill="#2bbc8a" font-family="Verdana,DejaVu Sans,sans-serif" font-size="16" font-weight="700">${title}</text>
  <text x="20" y="62" fill="#c9d1d9" font-family="Verdana,DejaVu Sans,sans-serif" font-size="13">${description[0]}</text>
  <text x="20" y="81" fill="#c9d1d9" font-family="Verdana,DejaVu Sans,sans-serif" font-size="13">${description[1]}</text>
  <path d="M20 101h320" stroke="#212b30"/>
  <circle cx="25" cy="124" r="4" fill="#2bbc8a"/>
  <text x="36" y="128" fill="#a9b6b2" font-family="Verdana,DejaVu Sans,sans-serif" font-size="12">${language}</text>
  <path d="m215 117 2.1 4.3 4.8.7-3.5 3.4.8 4.8-4.2-2.3-4.2 2.3.8-4.8-3.5-3.4 4.8-.7z" fill="none" stroke="#8b9b98" stroke-width="1.2" stroke-linejoin="round"/>
  <text x="228" y="128" fill="#a9b6b2" font-family="Verdana,DejaVu Sans,sans-serif" font-size="12">${stars}</text>
  <path d="M291 118v6a3 3 0 0 0 3 3h2m-5-9a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm7 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4Zm0-11v7m0-7a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z" fill="none" stroke="#8b9b98" stroke-width="1.2"/>
  <text x="307" y="128" fill="#a9b6b2" font-family="Verdana,DejaVu Sans,sans-serif" font-size="12">${forks}</text>
</svg>\n`;
  if (theme === "dark") return svg;
  if (theme !== "light") throw new Error(`Unknown project card theme: ${theme}`);
  const lightColors = {
    "#0d1117": "#ffffff",
    "#30363d": "#d0d7de",
    "#2bbc8a": "#087f5b",
    "#c9d1d9": "#34444a",
    "#212b30": "#e6ece9",
    "#a9b6b2": "#53645f",
    "#8b9b98": "#687b74",
  };
  return svg.replace(/#[0-9a-f]{6}/g, (color) => lightColors[color] ?? color);
}
