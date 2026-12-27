import { Fragment, type ReactNode } from "react";

/** Bold and inline code only. Everything else stays plain, escaped text. */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/g).map((part, index) =>
    /^\*\*.+\*\*$/.test(part) ? (
      <strong key={index}>{part.slice(2, -2)}</strong>
    ) : /^`.+`$/.test(part) ? (
      <code key={index}>{part.slice(1, -1)}</code>
    ) : (
      <Fragment key={index}>{part}</Fragment>
    ),
  );
}
/** Turns an answer into paragraphs and lists without interpreting any HTML. */
export function cloudyRichText(text: string): ReactNode {
  const blocks: { kind: "p" | "ul" | "ol"; lines: string[] }[] = [];
  let open = false;
  for (const line of text.split("\n")) {
    if (!line.trim()) {
      open = false;
      continue;
    }
    const bullet = /^\s*[-•*]\s+(.*)/.exec(line);
    const number = /^\s*\d{1,2}[.)]\s+(.*)/.exec(line);
    const kind = bullet ? "ul" : number ? "ol" : "p";
    const last = blocks.at(-1);
    const value = (bullet || number)?.[1] ?? line;
    // Blank lines between list items must not restart the numbering.
    if (last?.kind === kind && (open || kind !== "p")) last.lines.push(value);
    else blocks.push({ kind, lines: [value] });
    open = true;
  }
  return blocks.map((block, index) => {
    if (block.kind === "p")
      return (
        <p key={index}>
          {block.lines.map((line, row) => (
            <Fragment key={row}>
              {row > 0 && <br />}
              {inline(line)}
            </Fragment>
          ))}
        </p>
      );
    const List = block.kind;
    return (
      <List key={index}>
        {block.lines.map((line, row) => (
          <li key={row}>{inline(line)}</li>
        ))}
      </List>
    );
  });
}
