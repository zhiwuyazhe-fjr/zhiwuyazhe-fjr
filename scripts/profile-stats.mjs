const palettes = {
  light: { bg: "#fcfefd", border: "#cedbd3", text: "#14281f", muted: "#435b50", rule: "#dde8e0", front: "#16825e", accent: "#086448", faces: [43, 31, 67] },
  dark: { bg: "#101b17", border: "#2e473b", text: "#e6f2e9", muted: "#a9c4b6", rule: "#2b4237", front: "#36aa7d", accent: "#8ee1b5", faces: [55, 38, 72] },
};

const monthHues = [220, 272, 325, 154, 189, 247, 355, 44, 120, 292, 23, 202];
const monthColors = (date, colors) => {
  const hue = monthHues[Number(date.slice(5, 7)) - 1];
  return colors.faces.map((lightness) => `hsl(${hue}, 65%, ${lightness}%)`);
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

function prism(x, y, tileWidth, tileDepth, height, count, date, colors) {
  const title = `<title>${shortDate(date)}: ${count} ${count === 1 ? "commit" : "commits"}</title>`;
  const mark = `class="commit-mark" data-date="${date}" data-count="${count}" transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"`;
  const cap = `M0 -${tileDepth} ${tileWidth} 0 0 ${tileDepth} -${tileWidth} 0Z`;
  if (!count) {
    return `    <g ${mark}>${title}<path class="commit-cap" d="${cap}" fill="${colors.rule}"/></g>`;
  }
  const [front, side, top] = monthColors(date, colors);
  return `    <g ${mark}>
      ${title}
      <path d="M-${tileWidth} 0 0 ${tileDepth}v-${height}L-${tileWidth} -${height}Z" fill="${front}"/>
      <path d="M${tileWidth} 0 0 ${tileDepth}v-${height}L${tileWidth} -${height}Z" fill="${side}"/>
      <path class="commit-cap" d="${cap}" transform="translate(0 -${height})" fill="${top}"/>
    </g>`;
}

function calendarPanel(days, width, top, scale, colors) {
  const firstWeek = days[0].week;
  const lastWeek = days.at(-1).week;
  const step = (width - 50) / (lastWeek - firstWeek + 8);
  const rise = step * .5;
  const tileWidth = (step * .86).toFixed(2);
  const tileDepth = (rise * .86).toFixed(2);
  const headroom = Math.max(0, ...days.map(({ week, weekday, count }) =>
    count * scale - (week - firstWeek + weekday) * rise));
  const origin = top + headroom + 10;
  const x = (week, weekday) => 25 + (week - firstWeek + 7 - weekday) * step;
  const y = (week, weekday) => origin + (week - firstWeek + weekday) * rise;
  const layers = [...days].sort((a, b) => y(a.week, a.weekday) - y(b.week, b.weekday));
  const marks = layers.map(({ week, weekday, count, date }) =>
    prism(x(week, weekday), y(week, weekday), tileWidth, tileDepth, Number((count * scale).toFixed(2)), count, date, colors));
  let month = "";
  let labeledWeek = -2;
  for (const { date, week } of days) {
    const nextMonth = date.slice(0, 7);
    if (nextMonth === month || week - labeledWeek < 2) continue;
    const label = shortDate(date).split(" ")[0];
    const labelX = x(week, 6);
    const labelY = y(week, 6) + rise + 15;
    const [swatch] = monthColors(date, colors);
    marks.push(`    <circle cx="${(labelX - 13).toFixed(2)}" cy="${(labelY - 4).toFixed(2)}" r="2.2" fill="${swatch}"/><text x="${(labelX + 3).toFixed(2)}" y="${labelY.toFixed(2)}" text-anchor="middle" font-size="11" fill="${colors.muted}">${label}</text>`);
    month = nextMonth;
    labeledWeek = week;
  }
  return { svg: marks.join("\n"), bottom: y(lastWeek, 6) + rise + 25 };
}

export function createCommitChart(days, theme, compact = false) {
  const colors = palettes[theme];
  const width = compact ? 350 : 710;
  const total = days.reduce((sum, day) => sum + day.count, 0);
  const peak = Math.max(...days.map(({ count }) => count), 1);
  const scale = (compact ? 59 : 83) / peak;
  const weekday = new Date(`${days[0].date}T00:00:00Z`).getUTCDay();
  const calendar = days.map((day, index) => ({
    ...day, week: Math.floor((index + weekday) / 7), weekday: (index + weekday) % 7,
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
    `${total} commits in public repositories from ${subtitle}. Each tile represents one day, with column colors grouped by month.`,
    `    <rect x="18" y="19" width="5" height="33" rx="2.5" fill="${colors.front}"/>
    <text x="33" y="35" font-size="21" font-weight="700">Commit activity</text>
    <text x="33" y="55" fill="${colors.muted}" font-size="12">${subtitle}</text>
    <text x="${width - 20}" y="41" text-anchor="end" font-size="29" font-weight="700" fill="${colors.accent}">${formatter.format(total)}</text>
    <text x="${width - 20}" y="57" text-anchor="end" font-size="11" fill="${colors.muted}">public commits</text>
    <path d="M18 74H${width - 18}" stroke="${colors.rule}"/>
${rows.join("\n")}`);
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
