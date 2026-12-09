const palettes = {
  light: { bg: "#fcfefd", border: "#cedbd3", text: "#14281f", muted: "#435b50", rule: "#dde8e0", tier: "#e8f4ed", front: "#16825e", side: "#0d5b43", top: "#6dc5a1", accent: "#086448", series: ["#16825e", "#4276a5", "#8367a0", "#a2b6a9"] },
  dark: { bg: "#101b17", border: "#2e473b", text: "#e6f2e9", muted: "#a9c4b6", rule: "#2b4237", tier: "#203b2e", front: "#36aa7d", side: "#1a7354", top: "#97debb", accent: "#8ee1b5", series: ["#56c899", "#77a9d5", "#b394d1", "#586b61"] },
};

const formatter = new Intl.NumberFormat("en-US");
const calendarDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = (date) => calendarDate.format(new Date(`${date}T00:00:00Z`));

export function escapeMarkup(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function frame(width, height, colors, title, description, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">${escapeMarkup(title)}</title>
  <desc id="desc">${escapeMarkup(description)}</desc>
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="12" fill="${colors.bg}" stroke="${colors.border}"/>
  <g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" fill="${colors.text}">
${body}
  </g>
</svg>
`;
}

function prism(x, base, width, height, depth, count, date, colors) {
  const title = `<title>${shortDate(date)}: ${count} ${count === 1 ? "commit" : "commits"}</title>`;
  const mark = `class="commit-mark" data-date="${date}" data-count="${count}"`;
  if (!count) {
    return `    <g ${mark}>${title}<path d="M${x} ${base}h${width}" stroke="${colors.border}" stroke-width="2"/></g>`;
  }
  const top = base - height;
  const right = x + width;
  return `    <g ${mark}>
      ${title}
      <path d="M${x} ${top}h${width}v${height}h-${width}z" fill="${colors.front}"/>
      <path d="M${right} ${top}l${depth} -${depth}v${height}l-${depth} ${depth}z" fill="${colors.side}"/>
      <path d="M${x} ${top}l${depth} -${depth}h${width}l-${depth} ${depth}z" fill="${colors.top}"/>
    </g>`;
}

function plot(days, limit, colors, { left, right, top, base, labelSize, tickIndices }) {
  const step = (right - left) / days.length;
  const width = Math.round(step * .58);
  const depth = Math.min(7, Math.round(step * .25));
  const x = (index) => Math.round(left + step * index + 3);
  const height = base - top;
  return [
    ...[0, limit / 2, limit].map((tick) => {
      const y = Math.round(base - tick / limit * height);
      return `    <path d="M${left} ${y}H${right}" stroke="${colors.rule}"${tick ? ' stroke-dasharray="3 4"' : ""}/><text x="${left - 9}" y="${y + 4}" font-size="${labelSize}" text-anchor="end" fill="${colors.muted}">${tick}</text>`;
    }),
    ...days.map(({ date, count }, index) => prism(x(index), base, width, Number((height * count / limit).toFixed(2)), depth, count, date, colors)),
    ...tickIndices.map((index) => {
      const last = index === days.length - 1;
      const labelX = last ? right : x(index) + 5;
      return `    <text x="${labelX}" y="${base + labelSize + 8}" fill="${colors.muted}" font-size="${labelSize}" text-anchor="${index === 0 ? "start" : last ? "end" : "middle"}">${shortDate(days[index].date)}</text>`;
    }),
  ].join("\n");
}

export function createCommitChart(days, theme, compact = false) {
  const colors = palettes[theme];
  const width = compact ? 350 : 710;
  const height = compact ? 311 : 256;
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(...days.map(({ count }) => count), 1);
  const step = Math.ceil(peak / 10) * 5;
  const limit = step * 2;
  const subtitle = `${shortDate(days[0].date)} – ${shortDate(days.at(-1).date)} · public repos`;
  const plotMarkup = compact
    ? `${plot(days.slice(0, 15), limit, colors, { left: 37, right: 329, top: 108, base: 171, labelSize: 11, tickIndices: [0, 7, 14] })}
${plot(days.slice(15), limit, colors, { left: 37, right: 329, top: 213, base: 276, labelSize: 11, tickIndices: [0, 7, 14] })}`
    : plot(days, limit, colors, { left: 48, right: 682, top: 112, base: 213, labelSize: 12, tickIndices: [0, 7, 14, 21, 29] });
  return frame(width, height, colors, "Commit activity over the last 30 days",
    `${total} commits in public repositories. ${days.map(({ date, count }) => `${date}: ${count}`).join("; ")}.`,
    `    <rect x="18" y="19" width="5" height="33" rx="2.5" fill="${colors.front}"/>
    <text x="33" y="35" font-size="21" font-weight="700">Commit activity</text>
    <text x="33" y="55" fill="${colors.muted}" font-size="12">${subtitle}</text>
    <text x="${width - 20}" y="41" text-anchor="end" font-size="29" font-weight="700" fill="${colors.accent}">${formatter.format(total)}</text>
    <text x="${width - 20}" y="57" text-anchor="end" font-size="11" fill="${colors.muted}">commits in 30 days</text>
    <path d="M18 74H${width - 18}" stroke="${colors.rule}"/>
    <text x="${compact ? 18 : 48}" y="94" font-size="11" fill="${colors.muted}">Commits per day</text>
${plotMarkup}`);
}

export function createContributionSummary({ total, current, longest }, theme) {
  const colors = palettes[theme];
  return frame(350, 155, colors, "Contribution summary",
    `${total} GitHub contributions in the past year; current streak ${current} days; longest streak in that period ${longest} days.`,
    `    <text x="17" y="27" font-size="16" font-weight="700">Contributions</text>
    <text x="333" y="27" text-anchor="end" font-size="11" fill="${colors.muted}">PAST YEAR</text>
    <text x="17" y="79" font-size="39" font-weight="700" fill="${colors.accent}">${formatter.format(total)}</text>
    <text x="18" y="99" font-size="12" fill="${colors.muted}">on the GitHub calendar</text>
    <path d="M175 53v49" stroke="${colors.rule}"/>
    <text x="189" y="72" font-size="23" font-weight="700">${current}<tspan font-size="13">d</tspan></text>
    <text x="189" y="94" font-size="11" fill="${colors.muted}">Current streak</text>
    <text x="266" y="72" font-size="23" font-weight="700">${longest}<tspan font-size="13">d</tspan></text>
    <text x="266" y="94" font-size="11" fill="${colors.muted}">Best streak</text>
    <path d="M17 114h316" stroke="${colors.rule}"/>
    <text x="17" y="136" font-size="11" fill="${colors.muted}">Streaks count any GitHub contribution</text>`);
}

export function createRepositorySummary(repos, theme) {
  const colors = palettes[theme];
  const stars = repos.reduce((sum, repo) => sum + repo.stargazers_count, 0);
  const languages = new Map();
  for (const { language } of repos) {
    if (language) languages.set(language, (languages.get(language) || 0) + 1);
  }
  const named = [...languages].sort(([a, aCount], [b, bCount]) => bCount - aCount || a.localeCompare(b, "en"));
  const groups = named.slice(0, 3);
  const other = repos.length - groups.reduce((sum, [, count]) => sum + count, 0);
  if (other) groups.push(["Other", other]);
  let position = 0;
  const bar = groups.map(([, count], index) => {
    const span = 316 * count / repos.length;
    const rect = `      <rect x="${position.toFixed(2)}" width="${span.toFixed(2)}" height="7" fill="${colors.series[index]}"/>`;
    position += span;
    return rect;
  }).join("\n");
  const labels = groups.map(([name, count], index) => {
    const x = 17 + (index % 2) * 157;
    const y = 119 + Math.floor(index / 2) * 17;
    return `    <circle cx="${x + 3}" cy="${y - 4}" r="3" fill="${colors.series[index]}"/><text x="${x + 12}" y="${y}" font-size="11" fill="${colors.text}">${escapeMarkup(name)} <tspan fill="${colors.muted}">${count}</tspan></text>`;
  }).join("\n");
  return frame(350, 155, colors, "Public repositories",
    `${repos.length} owned public repositories excluding forks, with ${stars} stars in total. Primary languages by repository count: ${groups.map(([name, count]) => `${name} ${count}`).join(", ")}.`,
    `    <text x="17" y="27" font-size="16" font-weight="700">Public repositories</text>
    <text x="333" y="27" text-anchor="end" font-size="11" fill="${colors.muted}">EXCLUDING FORKS</text>
    <text x="17" y="58" font-size="25" font-weight="700" fill="${colors.accent}">${formatter.format(repos.length)} <tspan fill="${colors.text}" font-size="12" font-weight="400">repos</tspan></text>
    <text x="175" y="58" font-size="25" font-weight="700">${formatter.format(stars)} <tspan font-size="12" font-weight="400">stars</tspan></text>
    <text x="17" y="80" font-size="11" fill="${colors.muted}">Primary languages · repo count</text>
    <svg x="17" y="89" width="316" height="7" overflow="hidden">
      <rect width="316" height="7" fill="${colors.tier}"/>
${bar}
    </svg>
${labels}`);
}
