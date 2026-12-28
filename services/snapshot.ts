// Build a detached document. The site streams some controls in separate
// segments, leaving loading placeholders in the original response.
export function rewardSnapshot(html: string): Document {
  const doc = document.implementation.createHTMLDocument("");
  const template = doc.createElement("template");
  template.innerHTML = html;
  doc.body.append(template.content);
  for (const segment of doc.querySelectorAll('div[hidden][id^="S:"]')) {
    const boundary = doc.getElementById("B:" + segment.id.slice(2));
    if (
      boundary?.tagName !== "TEMPLATE" ||
      boundary.previousSibling?.nodeValue !== "$?"
    ) {
      // Some responses deliver the whole product in a standalone segment.
      if (segment.querySelector("h1")) segment.removeAttribute("hidden");
      continue;
    }
    // Replace only a complete, paired Suspense fallback. Do not run inline JS.
    let end = boundary.nextSibling;
    let depth = 0;
    for (; end; end = end.nextSibling) {
      if (end.nodeType !== Node.COMMENT_NODE) continue;
      if (end.nodeValue === "/$") {
        if (depth === 0) break;
        depth--;
      } else if (end.nodeValue?.startsWith("$")) depth++;
    }
    if (!end || segment.contains(boundary)) continue;
    const range = doc.createRange();
    range.setStartAfter(boundary);
    range.setEndBefore(end);
    range.deleteContents();
    boundary.replaceWith(...Array.from(segment.childNodes));
    segment.remove();
  }
  return doc;
}
