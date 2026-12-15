import type { ReactNode } from "react";
import { MathText } from "./MathText";

type Block =
  | { kind: "heading"; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "quote"; text: string }
  | { kind: "code"; text: string }
  | { kind: "math"; text: string }
  | { kind: "table"; header: string[]; rows: string[][] };

const BULLET = /^\s*[-*•]\s+(.*)$/;
const NUMBERED = /^\s*\d+[.)]\s+(.*)$/;
const HEADING = /^\s*#{1,4}\s+(.*)$/;
const QUOTE = /^\s*>\s?(.*)$/;
const TABLE_ROW = /^\s*\|.*\|\s*$/;
const TABLE_DIVIDER = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let paragraph: string[] = [];

  const flushParagraph = () => {
    if (paragraph.length) blocks.push({ kind: "paragraph", text: paragraph.join("\n") });
    paragraph = [];
  };

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const trimmed = line.trim();
    const last = blocks[blocks.length - 1];

    if (trimmed.startsWith("```")) {
      flushParagraph();
      const body: string[] = [];
      index++;
      while (index < lines.length && !lines[index].trim().startsWith("```")) body.push(lines[index++]);
      blocks.push({ kind: "code", text: body.join("\n") });
      continue;
    }

    if (trimmed.startsWith("$$") || trimmed.startsWith("\\[")) {
      flushParagraph();
      const close = trimmed.startsWith("$$") ? "$$" : "\\]";
      let body = trimmed.slice(2);
      if (body.trimEnd().endsWith(close) && body.length >= close.length) {
        blocks.push({ kind: "math", text: body.trimEnd().slice(0, -close.length) });
        continue;
      }
      const collected = [body];
      index++;
      while (index < lines.length && !lines[index].includes(close)) collected.push(lines[index++]);
      if (index < lines.length) collected.push(lines[index].slice(0, lines[index].indexOf(close)));
      body = collected.join(" ");
      blocks.push({ kind: "math", text: body });
      continue;
    }

    if (TABLE_ROW.test(line) && index + 1 < lines.length && TABLE_DIVIDER.test(lines[index + 1])) {
      flushParagraph();
      const header = splitRow(line);
      const rows: string[][] = [];
      index += 2;
      while (index < lines.length && TABLE_ROW.test(lines[index])) rows.push(splitRow(lines[index++]));
      index--;
      blocks.push({ kind: "table", header, rows });
      continue;
    }

    const heading = line.match(HEADING);
    const bullet = line.match(BULLET);
    const numbered = line.match(NUMBERED);
    const quote = line.match(QUOTE);

    if (!trimmed) {
      flushParagraph();
    } else if (heading) {
      flushParagraph();
      blocks.push({ kind: "heading", text: heading[1] });
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = Boolean(numbered);
      const text = (bullet ?? numbered)![1];
      if (last?.kind === "list" && last.ordered === ordered) last.items.push(text);
      else blocks.push({ kind: "list", ordered, items: [text] });
    } else if (quote) {
      flushParagraph();
      if (last?.kind === "quote") last.text += `\n${quote[1]}`;
      else blocks.push({ kind: "quote", text: quote[1] });
    } else {
      paragraph.push(line.replace(/\s+$/, ""));
    }
  }
  flushParagraph();
  return blocks;
}

const INLINE = /(\$(?!\s)[^$\n]+?(?<!\s)\$|\\\([^)]*\\\)|\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|(?<![\w*])\*[^*\s][^*]*\*(?!\w)|(?<![\w_])_[^_\s][^_]*_(?![\w]))/g;

function renderInline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (!part) return null;
    if ((part.startsWith("$") && part.endsWith("$") && part.length > 2) || (part.startsWith("\\(") && part.endsWith("\\)"))) {
      return <MathText key={index} source={part.startsWith("$") ? part.slice(1, -1) : part.slice(2, -2)} />;
    }
    if ((part.startsWith("**") && part.endsWith("**")) || (part.startsWith("__") && part.endsWith("__"))) {
      if (part.length > 4)
        return (
          <strong key={index} className="font-semibold text-ink">
            {renderInline(part.slice(2, -2))}
          </strong>
        );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={index} className="rounded bg-composer px-1 py-px font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) {
      return (
        <a
          key={index}
          href={link[2]}
          target="_blank"
          rel="noopener noreferrer"
          className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:decoration-ink"
        >
          {link[1]}
        </a>
      );
    }
    if ((part.startsWith("*") && part.endsWith("*")) || (part.startsWith("_") && part.endsWith("_"))) {
      if (part.length > 2) return <em key={index}>{renderInline(part.slice(1, -1))}</em>;
    }
    return part;
  });
}

export function RichText({ text, lang }: { text: string; lang?: string }) {
  return (
    <div lang={lang} className="flex flex-col gap-2.5 text-body text-ink-body">
      {parseBlocks(text).map((block, index) => {
        switch (block.kind) {
          case "heading":
            return (
              <p key={index} className="mt-1 font-semibold text-ink">
                {renderInline(block.text)}
              </p>
            );
          case "list": {
            const ListTag = block.ordered ? "ol" : "ul";
            return (
              <ListTag
                key={index}
                className={`flex flex-col gap-1 pl-5 marker:text-ink-muted ${block.ordered ? "list-decimal" : "list-disc"}`}
              >
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>{renderInline(item)}</li>
                ))}
              </ListTag>
            );
          }
          case "quote":
            return (
              <blockquote key={index} className="whitespace-pre-line border-l-2 border-line-strong pl-3 text-ink-muted">
                {renderInline(block.text)}
              </blockquote>
            );
          case "code":
            return (
              <pre key={index} className="overflow-x-auto rounded-lg bg-composer px-3.5 py-3 font-mono text-caption text-ink">
                <code>{block.text}</code>
              </pre>
            );
          case "math":
            return <MathText key={index} source={block.text} display />;
          case "table":
            return (
              <div key={index} className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full border-collapse text-left text-ui">
                  <thead className="bg-composer">
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th key={cellIndex} scope="col" className="whitespace-nowrap px-3 py-2 font-semibold text-ink">
                          {renderInline(cell)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {block.header.map((_, cellIndex) => (
                          <td key={cellIndex} className="px-3 py-2 align-top">
                            {renderInline(row[cellIndex] ?? "")}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={index} className="whitespace-pre-line">
                {renderInline(block.text)}
              </p>
            );
        }
      })}
    </div>
  );
}
