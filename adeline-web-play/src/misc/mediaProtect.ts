const PROTECTED_TAGS = new Set(['IMG', 'SVG', 'PICTURE', 'CANVAS', 'VIDEO']);

function isProtectedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  if (PROTECTED_TAGS.has(target.tagName.toUpperCase())) return true;
  return target.closest('img, svg, picture, [data-protect-media]') !== null;
}

function lockImages(root: ParentNode) {
  const images = root.querySelectorAll('img');
  for (const img of images) {
    img.setAttribute('draggable', 'false');
  }
}

export function installMediaProtection(): () => void {
  lockImages(document);

  const onDragStart = (event: DragEvent) => {
    if (isProtectedTarget(event.target)) {
      event.preventDefault();
    }
  };

  const onContextMenu = (event: MouseEvent) => {
    if (isProtectedTarget(event.target)) {
      event.preventDefault();
    }
  };

  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const node of mutation.addedNodes) {
        if (node instanceof HTMLImageElement) {
          node.setAttribute('draggable', 'false');
        } else if (node instanceof Element) {
          lockImages(node);
        }
      }
    }
  });

  document.addEventListener('dragstart', onDragStart, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  observer.observe(document.documentElement, { childList: true, subtree: true });

  return () => {
    document.removeEventListener('dragstart', onDragStart, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    observer.disconnect();
  };
}
