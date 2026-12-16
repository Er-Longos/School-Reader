export async function readText(file) {
  const raw = await file.text();
  const extension = file.name.split('.').pop().toLowerCase();
  if (!['html', 'htm'].includes(extension)) return raw;

  // Per le pagine salvate da Argo/Gmail estrae il testo visibile,
  // non il codice HTML.
  const documentHtml = new DOMParser().parseFromString(raw, 'text/html');
  documentHtml.querySelectorAll('script, style, noscript').forEach(node => node.remove());
  documentHtml.querySelectorAll('br').forEach(node => node.replaceWith('\n'));
  documentHtml.querySelectorAll('p, div, li, tr, h1, h2, h3, h4').forEach(node => node.append('\n'));
  return documentHtml.body?.innerText || documentHtml.body?.textContent || '';
}
