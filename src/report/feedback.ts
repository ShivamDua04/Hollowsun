/** The note typed into the last F8 report, so the feedback page starts from it. */
let last: { note: string; file: string } | null = null;
export function remember(note: string, file: string) { last = { note, file }; }

/** A new issue on GitHub, filled in as far as the game can. Nothing is sent until the player posts it there. */
export function feedbackUrl(): string {
  const body = [
    last?.note || '<!-- What happened, or what would you change? -->', '',
    ...(last ? [`**Report file:** please drag \`${last.file}\` from your downloads into this box. It holds a screenshot and your save.`, ''] : []),
    '---', `Build: ${__BUILD__}`, `Browser: ${navigator.userAgent}`,
  ].join('\n');
  const q = new URLSearchParams({ title: last?.note.slice(0, 80) ?? '', body, labels: 'feedback' });
  return `https://github.com/${__REPO__}/issues/new?${q}`;
}
