const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, character => ENTITIES[character]);

export const element = id => document.getElementById(id);

// Leaves unchanged markup alone, so a list redrawn on a timer keeps its buttons clickable.
export function show(target, html) {
  if (target.shownHtml === html) return;
  target.shownHtml = html;
  target.innerHTML = html;
}
