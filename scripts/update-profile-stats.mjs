import { mkdir, readFile, writeFile } from "node:fs/promises";
import { createContributionCalendar, createContributionSummary, escapeMarkup } from "./profile-stats.mjs";

const username = "zhiwuyazhe-fjr";
const timeZone = "Asia/Shanghai";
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

async function publishedContributionCalendar() {
  // This is the public calendar fragment rendered on the GitHub profile.
  // Its displayed counts can differ from the authenticated GraphQL collection.
  const response = await fetch(`https://github.com/users/${username}/contributions`, {
    headers: { Accept: "text/html", "Accept-Language": "en-US", "User-Agent": headers["User-Agent"] },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`GitHub returned ${response.status} for the public calendar`);
  const html = await response.text();
  const attributes = (tag) => Object.fromEntries(
    [...tag.matchAll(/\s([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
  );
  const counts = new Map();
  for (const [, tag, label] of html.matchAll(/(<tool-tip\b[^>]*>)([\s\S]*?)<\/tool-tip>/g)) {
    const reference = attributes(tag).for;
    const count = label.trim().match(/^(No|[\d,]+) contributions? on /i)?.[1];
    if (reference && count) counts.set(reference, count.toLowerCase() === "no" ? 0 : Number(count.replaceAll(",", "")));
  }
  const days = [];
  for (const [tag] of html.matchAll(/<td\b[^>]*\bdata-date="[^"]+"[^>]*>/g)) {
    const cell = attributes(tag);
    if (!cell.class?.split(/\s+/).includes("ContributionCalendar-day")) continue;
    const date = cell["data-date"];
    const count = counts.get(cell.id);
    const level = Number(cell["data-level"]);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isInteger(count) ||
        !Number.isInteger(level) || level < 0 || level > 4 || (count === 0) !== (level === 0)) {
      throw new Error(`Could not read the published contribution count or level for ${date}`);
    }
    days.push({ date, count, level });
  }
  days.sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 365 || days.length > 373 ||
      days.some(({ date }, index) => index > 0 && Date.parse(date) - Date.parse(days[index - 1].date) !== dayMs)) {
    throw new Error("GitHub's published calendar did not return a full year of consecutive dates");
  }
  return days;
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

const [chart, user, activity] = await Promise.all([
  publishedContributionCalendar(),
  github(`users/${username}`),
  recentActivity(),
]);
const summary = await lifetimeStats(user.created_at, chart.at(-1).date);
const readme = await readFile("README.md", "utf8");
const start = "<!--RECENT_ACTIVITY:start-->";
const end = "<!--RECENT_ACTIVITY:end-->";
const region = new RegExp(`${start}[\\s\\S]*?${end}`);
if (!region.test(readme)) throw new Error("Cannot locate the recent activity markers");
const newline = readme.includes("\r\n") ? "\r\n" : "\n";
const replacement = [start, activityMarkup(activity), end].join("\n").replaceAll("\n", newline);

await mkdir("assets/profile-stats", { recursive: true });
for (const theme of ["light", "dark"]) {
  await writeFile(`assets/profile-stats/calendar-${theme}.svg`, createContributionCalendar(chart, theme));
  await writeFile(`assets/profile-stats/calendar-compact-${theme}.svg`, createContributionCalendar(chart, theme, true));
  await writeFile(`assets/profile-stats/lifetime-contributions-${theme}.svg`, createContributionSummary(summary, theme));
}
await writeFile("README.md", readme.replace(region, () => replacement));
console.log(`Synced ${chart.length} dates and ${chart.reduce((sum, { count }) => sum + count, 0)} contributions from the public GitHub calendar, plus ${activity.length} activity links.`);
