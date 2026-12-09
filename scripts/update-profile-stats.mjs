import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createCommitChart, createContributionSummary, escapeMarkup } from "./profile-stats.mjs";

const username = "zhiwuyazhe-fjr";
const timeZone = "Asia/Shanghai";
const calendarLength = 365;
const dayMs = 86_400_000;
const token = process.env.GITHUB_TOKEN;
const headers = {
  Accept: "application/vnd.github+json",
  "User-Agent": `${username}-profile-readme`,
  ...(token ? { Authorization: `Bearer ${token}` } : {}),
};

async function github(path, payload) {
  const response = await fetch(`https://api.github.com/${path}`, {
    headers: payload ? { ...headers, "Content-Type": "application/json" } : headers,
    method: payload ? "POST" : "GET",
    body: payload ? JSON.stringify(payload) : undefined,
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for ${path}`);
  const json = await response.json();
  if (json.errors?.length) throw new Error(json.errors.map(({ message }) => message).join("; "));
  return json;
}

function recentDates() {
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format();
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: calendarLength }, (_, index) =>
    new Date(end - (calendarLength - 1 - index) * dayMs).toISOString().slice(0, 10),
  );
}

async function githubStats(dates) {
  // Keep each range below GitHub's 100-node limit for daily commits per repository.
  const ranges = [];
  for (let start = 0; start < dates.length; start += 92) {
    ranges.push(dates.slice(start, start + 92));
  }
  const variables = { login: username };
  const argumentsByRange = ranges.map((range, index) => {
    variables[`from${index}`] = `${range[0]}T00:00:00Z`;
    variables[`to${index}`] = `${range.at(-1)}T23:59:59Z`;
    return `$from${index}: DateTime!, $to${index}: DateTime!`;
  });
  const commitFields = ranges.map((_, index) => `
      period${index}: contributionsCollection(from: $from${index}, to: $to${index}) {
        totalRepositoriesWithContributedCommits
        commitContributionsByRepository(maxRepositories: 100) {
          repository { visibility }
          contributions(first: 100) {
            pageInfo { hasNextPage }
            nodes { occurredAt commitCount }
          }
        }
      }`).join("\n");
  const query = `query ProfileStats($login: String!, ${argumentsByRange.join(", ")}) {
    user(login: $login) {
      createdAt
      ${commitFields}
    }
  }`;
  const { data: { user } } = await github("graphql", { query, variables });
  const perDay = new Map(dates.map((date) => [date, 0]));
  for (const [index, range] of ranges.entries()) {
    const period = user[`period${index}`];
    const repos = period.commitContributionsByRepository;
    if (repos.length < period.totalRepositoriesWithContributedCommits ||
        repos.some(({ contributions }) => contributions.pageInfo.hasNextPage)) {
      throw new Error("GitHub returned an incomplete commit history");
    }
    for (const { repository, contributions } of repos) {
      if (repository.visibility !== "PUBLIC") continue;
      for (const { occurredAt, commitCount } of contributions.nodes) {
        const date = occurredAt.slice(0, 10);
        if (date >= range[0] && date <= range.at(-1)) perDay.set(date, perDay.get(date) + commitCount);
      }
    }
  }

  return {
    chart: [...perDay].map(([date, count]) => ({ date, count })),
    joinedAt: user.createdAt,
  };
}

async function lifetimeStats(joinedAt, today) {
  const categories = [
    ["commits", "commitContributionsByRepository", "totalRepositoriesWithContributedCommits"],
    ["issues", "issueContributionsByRepository", "totalRepositoriesWithContributedIssues"],
    ["pullRequests", "pullRequestContributionsByRepository", "totalRepositoriesWithContributedPullRequests"],
  ];
  const windows = [];
  const firstYear = Number(joinedAt.slice(0, 4));
  const lastYear = Number(today.slice(0, 4));
  for (let year = firstYear; year <= lastYear; year++) {
    windows.push({
      from: year === firstYear ? joinedAt : `${year}-01-01T00:00:00Z`,
      to: year === lastYear ? `${today}T23:59:59Z` : `${year}-12-31T23:59:59Z`,
    });
  }
  const fields = categories.map(([key, group, total]) => `
    ${key}: ${group}(maxRepositories: 100) {
      repository { visibility }
      contributions(first: 1) { totalCount }
    }
    ${key}Repositories: ${total}`).join("\n");
  const totals = Object.fromEntries(categories.map(([key]) => [key, 0]));
  const calendarDays = new Map();
  for (const { from, to } of windows) {
    const query = `query LifetimeStats($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) {
        contributionsCollection(from: $from, to: $to) {
          contributionCalendar { weeks { contributionDays { date contributionCount } } }
          ${fields}
        }
      }
    }`;
    const { data: { user } } = await github("graphql", {
      query, variables: { login: username, from, to },
    });
    const collection = user.contributionsCollection;
    for (const [key] of categories) {
      if (collection[key].length < collection[`${key}Repositories`]) {
        throw new Error(`GitHub returned an incomplete ${key} history for ${from.slice(0, 4)}`);
      }
      for (const { repository, contributions } of collection[key]) {
        if (repository.visibility === "PUBLIC") totals[key] += contributions.totalCount;
      }
    }
    for (const { contributionDays } of collection.contributionCalendar.weeks) {
      for (const { date, contributionCount } of contributionDays) {
        if (contributionCount && date >= from.slice(0, 10) && date <= to.slice(0, 10)) {
          calendarDays.set(Date.parse(`${date}T00:00:00Z`), contributionCount);
        }
      }
    }
  }

  const activeDays = new Set(calendarDays.keys());
  let running = 0;
  let longest = 0;
  let previous;
  for (const day of [...activeDays].sort((a, b) => a - b)) {
    running = day - previous === dayMs ? running + 1 : 1;
    longest = Math.max(longest, running);
    previous = day;
  }
  let day = Date.parse(`${today}T00:00:00Z`);
  if (!activeDays.has(day)) day -= dayMs;
  let current = 0;
  while (activeDays.has(day)) {
    current++;
    day -= dayMs;
  }
  const total = [...calendarDays.values()].reduce((sum, count) => sum + count, 0);
  return { ...totals, total, joinedAt, current, longest };
}

function activityItem(event) {
  const repo = event.repo.name;
  const payload = event.payload;
  const base = { repo, date: event.created_at };
  const link = `https://github.com/${repo}`;
  switch (event.type) {
    case "IssueCommentEvent":
      return { ...base, action: "Commented", url: payload.comment.html_url, title: payload.issue.title };
    case "PullRequestReviewEvent":
      if (payload.action === "dismissed") return;
      return { ...base, action: "Reviewed", url: payload.review?.html_url, pr: payload.pull_request?.number, title: payload.pull_request?.title };
    case "PullRequestEvent": {
      let action;
      if (payload.action === "merged" || (payload.action === "closed" && payload.pull_request?.merged)) action = "Merged PR";
      if (payload.action === "opened" || payload.action === "reopened") action = "Opened PR";
      if (!action) return;
      const pr = payload.pull_request?.number ?? payload.number;
      return { ...base, action, pr, url: pr ? `${link}/pull/${pr}` : undefined, title: payload.pull_request?.title };
    }
    case "IssuesEvent":
      if (payload.action !== "opened" && payload.action !== "reopened") return;
      return { ...base, action: "Opened issue", url: payload.issue.html_url, title: payload.issue.title };
    case "ReleaseEvent":
      if (payload.action !== "published" || payload.release?.draft) return;
      return { ...base, action: "Released", url: payload.release?.html_url, title: payload.release?.name || payload.release?.tag_name };
  }
}

async function recentActivity() {
  const events = await github(`users/${username}/events/public?per_page=100`);
  const items = events
    .map(activityItem)
    .filter((item) => item?.url?.startsWith("https://github.com/"))
    .sort((a, b) => b.date.localeCompare(a.date));
  const unique = [...new Map(items.toReversed().map((item) => [item.url, item])).values()].sort((a, b) => b.date.localeCompare(a.date));
  return Promise.all(unique.slice(0, 5).map(async (item) => {
    if (item.title || !item.pr) return item;
    try {
      const pr = await github(`repos/${item.repo}/pulls/${item.pr}`);
      return { ...item, title: pr.title };
    } catch {
      return { ...item, title: `Pull request #${item.pr}` };
    }
  }));
}

function activityMarkup(items) {
  const dateFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone });
  if (!items.length) return "  <p>No recent public activity to show.</p>";
  const entries = items.map(({ action, date, repo, title, url }) => {
    const label = (title || repo).replace(/^(?:fix|feat|docs|refactor|chore|test|perf)(?:\([^)]+\))?!?:\s+/i, "")
      .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()).replace(/\s+/g, " ");
    return `    <li><sub>${dateFormat.format(new Date(date))} · ${action} · ${escapeMarkup(repo)}</sub><br /><a href="${escapeMarkup(url)}">${escapeMarkup(label)}</a></li>`;
  });
  return ["  <ul>", ...entries, "  </ul>"].join("\n");
}

const dates = recentDates();
const [{ chart, joinedAt }, activity] = await Promise.all([githubStats(dates), recentActivity()]);
const summary = await lifetimeStats(joinedAt, dates.at(-1));
const readme = await readFile("README.md", "utf8");
const start = "<!--RECENT_ACTIVITY:start-->";
const end = "<!--RECENT_ACTIVITY:end-->";
const region = new RegExp(`${start}[\\s\\S]*?${end}`);
if (!region.test(readme)) throw new Error("Cannot locate the recent activity markers");
const newline = readme.includes("\r\n") ? "\r\n" : "\n";
const replacement = [start, activityMarkup(activity), end].join("\n").replaceAll("\n", newline);

await mkdir("assets/profile-stats", { recursive: true });
for (const theme of ["light", "dark"]) {
  await writeFile(`assets/profile-stats/commits-${theme}.svg`, createCommitChart(chart, theme));
  await writeFile(`assets/profile-stats/commits-compact-${theme}.svg`, createCommitChart(chart, theme, true));
  await writeFile(`assets/profile-stats/lifetime-contributions-${theme}.svg`, createContributionSummary(summary, theme));
}
await writeFile("README.md", readme.replace(region, () => replacement));
console.log(`Refreshed ${chart.length} dates, ${chart.reduce((sum, { count }) => sum + count, 0)} public commits, and ${activity.length} activity links.`);
