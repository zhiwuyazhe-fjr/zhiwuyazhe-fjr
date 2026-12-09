function titleText(title) {
  return title
    .replace(/^(?:feat|fix|test|docs|chore|refactor|perf)(?:\([^)]+\))?!?:\s+|^\[(?:Bug|Feature(?: Request)?)\]\s*:?\s*/i, "")
    .replace(/^\p{Ll}/u, (letter) => letter.toUpperCase());
}

function excerpt(body, isPullRequest) {
  const cleaned = body
    .replace(/<!--[^]*?-->/g, "")
    .replace(/^\s*```[^]*?^\s*```[^\n]*$/gm, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  const sections = cleaned.split(/^#{1,6}\s+/m).map((section, index) => {
    const newline = section.indexOf("\n");
    return index === 0 || newline < 0 ? { title: "", content: section } : {
      title: section.slice(0, newline).trim(), content: section.slice(newline + 1),
    };
  });
  const priority = isPullRequest
    ? [/^(?:summary|what changed|what this|概述|改动摘要|说明)/i, /^(?:solution|implementation|changes|修复|变更)/i, /^(?:problem|motivation|description|why|背景)/i]
    : [/^(?:description|summary|bug description|describe|what happened|问题描述|描述)/i, /^(?:actual behavior|expected and actual|problem|实际行为)/i];
  const supplementary = sections.filter(({ title }) =>
    !/^(?:verification|testing|checklist|related|agent note|human note|how you|source version|version used|steps to reproduce|reproduction|核验|验证|测试|边界)/i.test(title));
  const candidates = priority.flatMap((pattern) => sections.filter(({ title }) => pattern.test(title)));
  candidates.push(...supplementary);

  for (const { content } of candidates) {
    const lines = content.trim().split(/\r?\n/).filter((line) =>
      !/^\s*(?:>|[-*]\s+\[[ x]\]|[-*_]{3,}|fixes #|closes #|resolves #)/i.test(line));
    const text = lines.join(" ")
      .replace(/\[([^\]]+)\]\((?:[^)]*)\)/g, "$1")
      .replace(/<[^>]+>/g, "")
      .replace(/(?:^|\s)https?:\/\/\S+/gi, " ")
      .replace(/(?:^|\s)[-*]\s+|[`*]/g, " ")
      .replace(/\s+/g, " ").trim();
    if (text.length < 24) continue;
    if (text.length <= 240) return text;
    const end = text.slice(0, 240).search(/[.!?。！？][^.!?。！？]{0,45}$/);
    if (end > 110) return text.slice(0, end + 1);
    return `${text.slice(0, 236).trimEnd()}…`;
  }
  return "";
}

export function formatContribution(item, isPullRequest) {
  const body = item.body ?? "";
  const repository = item.repository_url.split("/").slice(-2).join("/");
  const type = isPullRequest ? "pull" : "issues";
  const closeRefs = isPullRequest
    ? [...new Set([...body.matchAll(/\b(?:closes|fixes|resolves)\s+#(\d+)\b/gi)].map((match) => Number(match[1])))].slice(0, 3)
    : [];
  return {
    number: item.number,
    title: titleText(item.title),
    url: `https://github.com/${repository}/${type}/${item.number}`,
    date: isPullRequest ? item.pull_request.merged_at : item.created_at,
    status: isPullRequest ? "Merged" : item.state === "open" ? "Open" : "Closed",
    excerpt: excerpt(body, isPullRequest),
    relatedIssues: closeRefs,
  };
}
