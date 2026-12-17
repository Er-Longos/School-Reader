export function textFromHtml(raw) {
  // Il contenuto del template rimane inerte: niente script, iframe o risorse remote.
  const template = document.createElement('template');
  template.innerHTML = raw;
  const root = template.content;
  root.querySelectorAll('head, script, style, noscript, template, iframe, object, svg').forEach(node => node.remove());
  root.querySelectorAll('br, hr').forEach(node => node.replaceWith('\n'));
  root.querySelectorAll('td, th').forEach(node => node.append(' '));
  root.querySelectorAll('td p, th p').forEach(node => node.after(' '));
  root.querySelectorAll('p, div, li, tr, h1, h2, h3, h4, section, article, blockquote, pre')
    .forEach(node => { if (!node.closest('td, th')) node.append('\n'); });
  return (root.textContent || '').split('\n').map(line => line.replace(/[\t\r ]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

export async function readText(file) {
  const raw = await file.text();
  return /\.html?$/i.test(file.name) ? textFromHtml(raw) : raw;
}
