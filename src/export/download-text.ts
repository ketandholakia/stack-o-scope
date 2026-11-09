/**
 * Local-only text download via Blob/object URL and an anchor click; the object URL is
 * always revoked. Returns the byte length for status feedback.
 */
export function downloadText(text: string, fileName: string, mimeType: string): number {
  const blob = new Blob([text], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  document.body.append(anchor);
  try {
    anchor.click();
  } finally {
    anchor.remove();
    URL.revokeObjectURL(url);
  }
  return blob.size;
}
