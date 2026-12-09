import gitBlock from "./vendor/github-profile-3d-contrib/GitBlockSettings.json" with { type: "json" };

const palettes = {
  light: { bg: "#fcfefd", border: "#cedbd3", text: "#14281f", muted: "#435b50", rule: "#dde8e0", front: "#16825e", accent: "#086448" },
  dark: { bg: "#101b17", border: "#2e473b", text: "#e6f2e9", muted: "#a9c4b6", rule: "#2b4237", front: "#36aa7d", accent: "#8ee1b5" },
};

// These are the side colors in the upstream GitBlock demo at e235d118.
const sideColors = [
  { left: ["#cfcfcf", "#8e8e8e"], right: ["#aeaeae", "#777777"] },
  { left: ["#33a23c", "#0a200c"], right: ["#2b8833", "#091b0a"] },
  { left: ["#4540d5", "#020044"], right: ["#3a36b3", "#020039"] },
  { left: ["#d5ab00", "#403300"], right: ["#b38f00", "#362b00"] },
  { left: ["#d50024", "#40000b"], right: ["#b3001e", "#360009"] },
];
const tilt = Math.tan(Math.PI / 6);
const projectSkew = Math.atan(1 / (2 * tilt)) * 180 / Math.PI;
const fixed = (number) => Number(number.toFixed(4));

const formatter = new Intl.NumberFormat("en-US");
const calendarDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const shortDate = (date) => calendarDate.format(new Date(`${date}T00:00:00Z`));

export function escapeMarkup(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[char]);
}

function frame(width, height, colors, title, description, body, definitions = "") {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">
  <title id="title">${escapeMarkup(title)}</title>
  <desc id="desc">${escapeMarkup(description)}</desc>${definitions ? `\n${definitions}` : ""}
  <rect x=".5" y=".5" width="${width - 1}" height="${height - 1}" rx="12" fill="${colors.bg}" stroke="${colors.border}"/>
  <g font-family="-apple-system,BlinkMacSystemFont,Segoe UI,sans-serif" fill="${colors.text}">
${body}
  </g>
</svg>
`;
}

function blockPatterns() {
  const patterns = gitBlock.contribPatterns.flatMap((level, index) =>
    Object.entries(level).map(([face, pattern]) => {
      const { width, bitmap } = pattern;
      const [background, foreground] = face === "top"
        ? [pattern.backgroundColor, pattern.foregroundColor]
        : sideColors[index][face];
      const pixels = [];
      for (const [y, row] of bitmap.entries()) {
        const bits = BigInt(row);
        for (let x = 0; x < width; x++) {
          if (bits & (1n << BigInt(width - 1 - x))) pixels.push(`M${x} ${y}h1v1h-1Z`);
        }
      }
      return `    <pattern id="gitblock-${index}-${face}" width="${width}" height="${bitmap.length}" patternUnits="userSpaceOnUse">
      <rect width="${width}" height="${bitmap.length}" fill="${background}"/>
      <path d="${pixels.join("")}" fill="${foreground}"/>
    </pattern>`;
    }));
  return `  <defs>\n${patterns.join("\n")}\n  </defs>`;
}

function prism(x, y, tileWidth, tileDepth, height, count, date, level) {
  const title = `<title>${shortDate(date)}: ${count} ${count === 1 ? "commit" : "commits"}</title>`;
  const mark = `class="commit-mark" data-date="${date}" data-count="${count}" transform="translate(${fixed(x)} ${fixed(y - height)})"`;
  const { top, left, right } = gitBlock.contribPatterns[level];
  const leftScale = Math.hypot(tileWidth, tileDepth) / left.width;
  const rightScale = Math.hypot(tileWidth, tileDepth) / right.width;
  return `    <g ${mark}>
      ${title}
      <rect class="commit-cap" width="${top.width}" height="${top.width}" transform="skewY(-30) skewX(${fixed(projectSkew)}) scale(${fixed(tileWidth / top.width)} ${fixed(2 * tileDepth / top.width)})" fill="url(#gitblock-${level}-top)"/>
      <rect width="${left.width}" height="${fixed(height / leftScale)}" transform="skewY(30) scale(${fixed(tileWidth / left.width)} ${fixed(leftScale)})" fill="url(#gitblock-${level}-left)"/>
      <rect width="${right.width}" height="${fixed(height / rightScale)}" transform="translate(${fixed(tileWidth)} ${fixed(tileDepth)}) skewY(-30) scale(${fixed(tileWidth / right.width)} ${fixed(rightScale)})" fill="url(#gitblock-${level}-right)"/>
    </g>`;
}

function calendarPanel(days, width, top, scale, colors) {
  const firstWeek = days[0].week;
  const lastWeek = days.at(-1).week;
  const step = (width - 50) / (lastWeek - firstWeek + 8);
  const rise = step * tilt;
  const tileWidth = step * .9;
  const tileDepth = rise * .9;
  const baseHeight = step * .15;
  const headroom = Math.max(0, ...days.map(({ week, weekday, count }) =>
    count * scale + baseHeight + tileDepth - (week - firstWeek + weekday) * rise));
  const origin = top + headroom + 7;
  const x = (week, weekday) => 25 + (week - firstWeek + 6 - weekday) * step;
  const y = (week, weekday) => origin + (week - firstWeek + weekday) * rise;
  const layers = [...days].sort((a, b) => y(a.week, a.weekday) - y(b.week, b.weekday));
  const marks = layers.map(({ week, weekday, count, date, level }) =>
    prism(x(week, weekday), y(week, weekday), tileWidth, tileDepth, baseHeight + count * scale, count, date, level));
  let month = "";
  let labeledWeek = -2;
  for (const { date, week } of days) {
    const nextMonth = date.slice(0, 7);
    if (nextMonth === month || week - labeledWeek < 2) continue;
    const label = shortDate(date).split(" ")[0];
    const labelX = x(week, 6) + tileWidth;
    const labelY = y(week, 6) + rise + 15;
    marks.push(`    <text x="${fixed(labelX)}" y="${fixed(labelY)}" text-anchor="middle" font-size="11" fill="${colors.muted}">${label}</text>`);
    month = nextMonth;
    labeledWeek = week;
  }
  return { svg: marks.join("\n"), bottom: y(lastWeek, 6) + rise + 25 };
}

export function createCommitChart(days, theme, compact = false) {
  const colors = palettes[theme];
  const width = compact ? 350 : 710;
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const levels = [...new Set(days.map(({ count }) => count).filter((count) => count > 0))].sort((a, b) => a - b);
  const peak = levels.at(-1) ?? 1;
  const cutoffs = [.25, .50, .75].map((fraction) => levels[Math.ceil(levels.length * fraction) - 1]);
  const scale = (compact ? 59 : 83) / peak;
  const weekday = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const calendar = days.map((day, index) => ({
    ...day, week: Math.floor((index + weekday) / 7), weekday: (index + weekday) % 7,
    level: day.count ? 1 + cutoffs.filter((cutoff) => day.count > cutoff).length : 0,
  }));
  const rows = [];
  const weeksPerPanel = compact ? 14 : calendar.at(-1).week + 1;
  let top = 82;
  for (let start = 0; start <= calendar.at(-1).week; start += weeksPerPanel) {
    const period = calendar.filter(({ week }) => week >= start && week < start + weeksPerPanel);
    const { svg, bottom } = calendarPanel(period, width, top, scale, colors);
    rows.push(svg);
    top = bottom + 7;
  }
  const subtitle = `${shortDate(days[0].date)}, ${days[0].date.slice(0, 4)} – ${shortDate(days.at(-1).date)}, ${days.at(-1).date.slice(0, 4)}`;
  return frame(width, Math.ceil(top), colors, "Commit activity over the past year",
    `${total} commits in public repositories from ${subtitle}. Each block represents a day and its height shows the number of commits.`,
    `    <rect x="18" y="19" width="5" height="33" rx="2.5" fill="${colors.front}"/>
    <text x="33" y="35" font-size="21" font-weight="700">Commit activity</text>
    <text x="33" y="55" fill="${colors.muted}" font-size="12">${subtitle}</text>
    <text x="${width - 20}" y="41" text-anchor="end" font-size="29" font-weight="700" fill="${colors.accent}">${formatter.format(total)}</text>
    <text x="${width - 20}" y="57" text-anchor="end" font-size="11" fill="${colors.muted}">public commits</text>
    <path d="M18 74H${width - 18}" stroke="${colors.rule}"/>
${rows.join("\n")}`, blockPatterns());
}

export function createContributionSummary({ total, commits, issues, pullRequests, joinedAt, current, longest }, theme) {
  const colors = palettes[theme];
  const since = new Intl.DateTimeFormat("en-US", {
    year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Shanghai",
  }).format(new Date(joinedAt));
  const metrics = [[total, "Calendar total"], [commits, "Public commits"], [issues, "Public issues opened"], [pullRequests, "Public PRs opened"]];
  const desktop = metrics.map(([value, label], index) => {
    const x = 22 + index * 170;
    return `      <text x="${x}" y="111" font-size="36" font-weight="700" fill="${index === 0 ? colors.accent : colors.text}">${formatter.format(value)}</text>
      <text x="${x}" y="137" font-size="14" fill="${colors.muted}">${label}</text>`;
  }).join("\n");
  const mobile = metrics.map(([value, label], index) => {
    const x = 24 + (index % 2) * 343;
    const y = 89 + Math.floor(index / 2) * 62;
    return `      <text x="${x}" y="${y}" font-size="32" font-weight="700" fill="${index === 0 ? colors.accent : colors.text}">${formatter.format(value)}</text>
      <text x="${x}" y="${y + 23}" font-size="21" fill="${colors.muted}">${label}</text>`;
  }).join("\n");
  return frame(710, 212, colors, "Lifetime GitHub contributions",
    `Since ${since}: ${total} contributions on the GitHub calendar, ${commits} commits, ${issues} issues opened, and ${pullRequests} pull requests opened in public repositories. Current streak ${current} days, best streak ${longest} days.`,
    `    <g class="summary-wide">
      <text x="22" y="35" font-size="22" font-weight="700">Contributions</text>
      <text x="688" y="35" text-anchor="end" font-size="13" fill="${colors.muted}">Since ${since}</text>
      <path d="M22 55H688 M180 77v65 M350 77v65 M520 77v65 M22 161H688" fill="none" stroke="${colors.rule}"/>
${desktop}
      <text x="22" y="189" font-size="14" fill="${colors.muted}">Current streak <tspan font-weight="700" fill="${colors.text}">${current} days</tspan></text>
      <text x="361" y="189" font-size="14" fill="${colors.muted}">Best streak <tspan font-weight="700" fill="${colors.text}">${longest} days</tspan></text>
    </g>
    <g class="summary-compact">
      <text x="24" y="37" font-size="29" font-weight="700">Contributions</text>
      <text x="686" y="37" text-anchor="end" font-size="21" fill="${colors.muted}">Since ${since}</text>
      <path d="M24 51H686 M345 63v111 M24 181H686" fill="none" stroke="${colors.rule}"/>
${mobile}
      <text x="24" y="203" font-size="20" fill="${colors.muted}">Current streak <tspan font-weight="700" fill="${colors.text}">${current}d</tspan></text>
      <text x="367" y="203" font-size="20" fill="${colors.muted}">Best streak <tspan font-weight="700" fill="${colors.text}">${longest}d</tspan></text>
    </g>`,
    `  <style>
    .summary-compact { display: none; }
    @media (max-width: 550px) {
      .summary-wide { display: none; }
      .summary-compact { display: inline; }
    }
  </style>`);
}
