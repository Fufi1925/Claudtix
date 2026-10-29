import type { Language } from "./translations";

/** Translate changed subtrees once per frame, without observing our own writes. */
export function startDomTranslations(language: Language, translate: (language: Language, root: ParentNode) => void) {
  const roots = new Set<Element>();
  let frame: number | undefined;
  let stopped = false;
  let flushing = false;
  const options: MutationObserverInit = {
    childList: true, characterData: true, attributes: true,
    attributeFilter: ["placeholder", "title", "aria-label", "alt"], subtree: true,
  };
  const add = (node: Node) => {
    const root = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    if (!root || !root.isConnected || root.closest("script,style,noscript,code,pre,[contenteditable],[data-no-translate]")) return;
    // Include an attribute's own element as well as text descendants. The DOM
    // translator scans attributes below its root, so use the enclosing parent.
    const enclosing = root.parentElement || root;
    for (const saved of roots) {
      if (saved.contains(enclosing)) return;
      if (enclosing.contains(saved)) roots.delete(saved);
    }
    roots.add(enclosing);
    if (frame === undefined && !flushing) frame = requestAnimationFrame(flush);
  };
  const collect = (records: MutationRecord[]) => {
    for (const record of records) {
      if (record.type === "childList") {
        for (const node of record.addedNodes) add(node);
      } else add(record.target);
    }
  };
  const observer = new MutationObserver(collect);
  const flush = () => {
    frame = undefined;
    if (stopped) return;
    flushing = true;
    // Include records not delivered yet, then suppress only our synchronous
    // text/attribute writes. React updates after this stack are observed again.
    collect(observer.takeRecords());
    observer.disconnect();
    const pending = [...roots];
    roots.clear();
    try {
      for (const root of pending) if (root.isConnected) translate(language, root);
    } finally {
      flushing = false;
      if (!stopped) observer.observe(document.body, options);
    }
  };
  roots.add(document.body);
  frame = requestAnimationFrame(flush);
  observer.observe(document.body, options);
  return () => {
    stopped = true;
    observer.disconnect();
    if (frame !== undefined) cancelAnimationFrame(frame);
    roots.clear();
  };
}
