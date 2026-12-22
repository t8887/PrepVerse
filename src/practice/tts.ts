/** Replaces fenced code blocks with a placeholder phrase for TTS. */
export function stripCodeBlocks(text: string): string {
  return text.replace(/```[\s\S]*?```/g, 'code block skipped').trim();
}

/** Strips common markdown syntax, leaving plain-text suitable for speech. */
export function markdownToSpeech(md: string): string {
  let s = stripCodeBlocks(md);
  s = s.replace(/^#{1,6}\s+/gm, '');
  s = s.replace(/\*{1,2}([^*]+)\*{1,2}/g, '$1');
  s = s.replace(/_{1,2}([^_]+)_{1,2}/g, '$1');
  s = s.replace(/`([^`]+)`/g, '$1');
  s = s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  s = s.replace(/^-{3,}$/gm, '');
  s = s.replace(/\n{3,}/g, '\n\n');
  return s.trim();
}

/** Formats a Q&A card as labelled speech text. */
export function cardToSpeechText(card: { question: string; answer: string }): string {
  return `Question: ${markdownToSpeech(card.question)}\n\nAnswer: ${markdownToSpeech(card.answer)}`;
}
