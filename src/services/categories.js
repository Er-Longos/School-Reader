// Classificazione degli impegni con regole a parole chiave (nessuna AI).
const RULES = [
  { id: 'deadline', label: 'Scadenza', pattern: /\b(?:scadenza|entro il|entro e non oltre|termine ultimo|consegnare|consegna)\b/i },
  { id: 'closure', label: 'Sospensione', pattern: /\b(?:sospension[ei]|sospes[eio]|festivit[àa]|vacanze|chiusura|non ci saranno lezioni)\b/i },
  { id: 'trip', label: 'Uscita', pattern: /\b(?:uscita|gita|visita(?:\s+guidata|\s+al|\s+alla)?|viaggio d'istruzione|spettacolo|teatro|museo|orientamento)\b/i },
  { id: 'exam', label: 'Verifica', pattern: /\b(?:verifica|esame|prova|interrogazione|simulazione|recupero|olimpiad[ei])\b/i },
  { id: 'meeting', label: 'Riunione', pattern: /\b(?:riunione|consigli?\s+di\s+classe|collegio|assemblea|colloqui?|incontro|scrutinio|convocazione)\b/i },
  { id: 'info', label: 'Avviso', pattern: /\b(?:avviso|comunicazione|variazion[ei]|modifich[ei]|lavori)\b/i }
];

export const CATEGORIES = [...RULES.map(({ id, label }) => ({ id, label })), { id: 'other', label: 'Altro' }];

export function categorize(...parts) {
  const text = parts.filter(Boolean).join(' ');
  for (const rule of RULES) if (rule.pattern.test(text)) return { id: rule.id, label: rule.label };
  return { id: 'other', label: 'Altro' };
}
