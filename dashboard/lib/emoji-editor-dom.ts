/** Keep the Discord payload separate from the editor's image-only DOM. */
export const CUSTOM_EMOJI_PATTERN =
  /<(a?):([A-Za-z0-9_]+):(\d{5,22})>|<emoji:(\d{5,22})>/g;

export function serialiseEmojiDom(root: Node): string {
  let text = "";
  for (const node of Array.from(root.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE)
      text += (node.textContent || "").replace(/\u00a0/g, " ");
    else if (node instanceof HTMLImageElement && node.dataset.emojiRaw)
      text += node.dataset.emojiRaw;
    else if (node instanceof HTMLBRElement) text += "\n";
    else {
      if (
        node instanceof HTMLElement &&
        /^(DIV|P)$/.test(node.tagName) &&
        text &&
        !text.endsWith("\n")
      )
        text += "\n";
      text += serialiseEmojiDom(node);
    }
  }
  return text;
}

export function emojiSelection(root: HTMLElement): [number, number] | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const prefix = range.cloneRange();
  prefix.selectNodeContents(root);
  prefix.setEnd(range.startContainer, range.startOffset);
  const start = serialiseEmojiDom(prefix.cloneContents()).length;
  return [start, start + serialiseEmojiDom(range.cloneContents()).length];
}

export function restoreEmojiSelection(
  root: HTMLElement,
  offsets: [number, number],
) {
  const point = (offset: number): [Node, number] => {
    for (const node of Array.from(root.childNodes)) {
      const length =
        node instanceof HTMLImageElement
          ? (node.dataset.emojiRaw || "").length
          : (node.textContent || "").length;
      if (offset <= length) {
        if (node.nodeType === Node.TEXT_NODE) return [node, offset];
        const index = Array.prototype.indexOf.call(root.childNodes, node);
        return [root, index + (offset > 0 ? 1 : 0)];
      }
      offset -= length;
    }
    return [root, root.childNodes.length];
  };
  const range = document.createRange();
  const start = point(offsets[0]),
    end = point(offsets[1]);
  range.setStart(...start);
  range.setEnd(...end);
  const selection = window.getSelection();
  selection?.removeAllRanges();
  selection?.addRange(range);
}
