// Scheda strutturata di una circolare, costruita solo con regole locali.

import { extractEvents, formatEventDate } from './dateExtractor.js';
import { extractActionSentence, extractBriefDescription } from './summaryExtractor.js';
import {
  extractAttachments,
  extractRecipients,
  extractSubject,
  normalizeDocumentText
} from './textNormalizer.js';

export function analyzeCircolare(rawText, selectedValue = '') {
  const text = normalizeDocumentText(rawText);
  const events = extractEvents(text, selectedValue);
  const mainEvent = events.find(event => event.type !== 'deadline') || events[0] || null;
  const deadline = events.find(event => event.type === 'deadline') || null;
  const subject = extractSubject(text);
  const recipients = extractRecipients(text);
  const attachments = extractAttachments(text);
  const description = extractBriefDescription(text, mainEvent);
  const action = extractActionSentence(text);
  const place = mainEvent?.place || events.find(event => event.place)?.place || '';

  const keyPoints = [];
  if (mainEvent) keyPoints.push(`Quando: ${formatEventDate(mainEvent)}${mainEvent.needsReview ? ' (da verificare)' : ''}.`);
  if (place) keyPoints.push(`Dove: ${place}.`);
  if (deadline && deadline !== mainEvent) keyPoints.push(`Scadenza: ${formatEventDate(deadline)}.`);
  if (action && !description.includes(action)) keyPoints.push(`Da fare: ${action}`);
  if (attachments.length) keyPoints.push(`Allegati: ${attachments.join('; ')}.`);

  return {
    subject,
    recipients,
    description,
    keyPoints: [...new Set(keyPoints)].slice(0, 5),
    events,
    mainEvent,
    deadline,
    place,
    attachments,
    action
  };
}
