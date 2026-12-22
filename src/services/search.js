const fold = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Ricerca per parole (tutte devono comparire) in titolo, nome file e testo.
export function filterDocuments(documents, query, titleOf = doc => doc.name) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (!words.length) return documents;
  return documents.filter(doc => {
    const haystack = fold(`${titleOf(doc)} ${doc.name} ${doc.text}`);
    return words.every(word => haystack.includes(word));
  });
}
