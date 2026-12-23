for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => {
  const text = b.previousElementSibling.textContent.trim(), was = b.textContent;
  try { await navigator.clipboard.writeText(text); b.textContent = b.dataset.copy; } catch { getSelection().selectAllChildren(b.previousElementSibling); }
  setTimeout(() => (b.textContent = was), 1600);
};
