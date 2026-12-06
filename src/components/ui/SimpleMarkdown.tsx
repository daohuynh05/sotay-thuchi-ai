"use client";

import React from "react";

/**
 * Lightweight, 100% XSS-safe React Markdown renderer (zero dangerouslySetInnerHTML).
 * Supports headings, bold (**), italic (*), inline code (`), bullet/numbered lists,
 * blockquotes (>), and simple markdown tables — never leaks raw ** markers.
 */

function renderInline(text: string): React.ReactNode[] {
  // Match **bold**, `code`, or *italic*
  const tokenRegex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\s][^*]*\*)/g;
  const parts: React.ReactNode[] = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = tokenRegex.exec(text)) !== null) {
    if (match.index > lastIdx) {
      parts.push(text.slice(lastIdx, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(
        <strong key={key++} className="font-bold tabular-nums" style={{ color: "var(--theme-ink)" }}>
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded-md text-[11px] font-mono font-semibold"
          style={{ backgroundColor: "var(--theme-card)", color: "var(--theme-primary-strong)" }}
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      parts.push(
        <em key={key++} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIdx = match.index + token.length;
  }

  if (lastIdx < text.length) {
    // Strip any stray unmatched double-asterisks just in case
    parts.push(text.slice(lastIdx).replace(/\*\*/g, ""));
  }

  return parts;
}

export function SimpleMarkdown({ content }: { content: string }) {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const blocks: React.ReactNode[] = [];
  let i = 0;
  let bKey = 0;

  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed) {
      i++;
      continue;
    }

    // Markdown table block
    if (trimmed.startsWith("|") && i + 1 < lines.length && lines[i + 1].trim().startsWith("|")) {
      const tableLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        tableLines.push(lines[i].trim());
        i++;
      }
      const parseRow = (r: string) =>
        r
          .replace(/^\|/, "")
          .replace(/\|$/, "")
          .split("|")
          .map((c) => c.trim());

      const headers = parseRow(tableLines[0]);
      const dataRows = tableLines
        .slice(1)
        .filter((l) => !/^\|?[\s:-]+\|?$/.test(l.replace(/\|/g, "")))
        .map(parseRow);

      blocks.push(
        <div
          key={bKey++}
          className="overflow-x-auto rounded-xl border my-1.5"
          style={{ borderColor: "var(--theme-border)", backgroundColor: "var(--theme-card)" }}
        >
          <table className="w-full text-[11px] border-collapse">
            <thead>
              <tr style={{ backgroundColor: "var(--theme-surface)" }}>
                {headers.map((h, hi) => (
                  <th
                    key={hi}
                    className="text-left px-2.5 py-1.5 font-bold border-b"
                    style={{ borderColor: "var(--theme-border)", color: "var(--theme-muted)" }}
                  >
                    {renderInline(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {dataRows.map((row, ri) => (
                <tr key={ri} className="border-b last:border-b-0" style={{ borderColor: "var(--theme-border)" }}>
                  {row.map((cell, ci) => (
                    <td key={ci} className="px-2.5 py-1.5 tabular-nums">
                      {renderInline(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      blocks.push(
        <h3 key={bKey++} className="text-xs font-extrabold pt-1" style={{ color: "var(--theme-ink)" }}>
          {renderInline(headingMatch[1])}
        </h3>
      );
      i++;
      continue;
    }

    // Blockquote (> ...)
    if (trimmed.startsWith(">")) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      blocks.push(
        <blockquote
          key={bKey++}
          className="pl-3 py-1.5 pr-2 rounded-r-xl border-l-2 text-[11px]"
          style={{
            borderColor: "var(--theme-primary)",
            backgroundColor: "var(--theme-card)",
            color: "var(--theme-muted)",
          }}
        >
          {quoteLines.map((ql, qi) => (
            <p key={qi}>{renderInline(ql)}</p>
          ))}
        </blockquote>
      );
      continue;
    }

    // Unordered list (- , * , • )
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ""));
        i++;
      }
      blocks.push(
        <ul key={bKey++} className="space-y-1.5 pl-0.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
              <span
                className="w-1.5 h-1.5 rounded-full mt-1.5 shrink-0"
                style={{ backgroundColor: "var(--theme-primary)" }}
              />
              <span className="flex-1">{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      );
      continue;
    }

    // Ordered list (1. , 2. )
    if (/^\d+[.)]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+[.)]\s+/, ""));
        i++;
      }
      blocks.push(
        <ol key={bKey++} className="space-y-1.5 pl-0.5">
          {items.map((item, idx) => (
            <li key={idx} className="flex items-start gap-2 text-xs leading-relaxed">
              <span
                className="w-4 h-4 rounded-full text-[10px] font-extrabold flex items-center justify-center shrink-0 mt-0.5"
                style={{ backgroundColor: "var(--theme-soft)", color: "var(--theme-primary-strong)" }}
              >
                {idx + 1}
              </span>
              <span className="flex-1">{renderInline(item)}</span>
            </li>
          ))}
        </ol>
      );
      continue;
    }

    // Normal paragraph
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^(#{1,4}\s+|[-*•]\s+|\d+[.)]\s+|>|\|)/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i].trim());
      i++;
    }
    blocks.push(
      <p key={bKey++} className="text-xs leading-relaxed">
        {renderInline(paraLines.join(" "))}
      </p>
    );
  }

  return <div className="space-y-2">{blocks}</div>;
}
