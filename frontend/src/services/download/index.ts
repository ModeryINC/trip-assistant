/**
 * A file name from a title, in plain ASCII: Chromium saves a download whose name has letters
 * such as "ł" or "ż" as "download", so they lose their marks ("Połoniny" → "Poloniny"); what
 * file systems refuse becomes "-".
 */
export const fileName = (title: string, extension: string) =>
  `${
    title
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[łŁ]/g, (c) => (c === 'ł' ? 'l' : 'L'))
      .replace(/[^\x20-\x7e]+/g, '')
      .replace(/[\\/:*?"<>|]+/g, '-')
      .trim() || 'trip'
  }.${extension}`;

/** Saves text made on the device as a file, named from `title`. */
export function download(text: string, type: string, title: string, extension: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([text], { type }));
  link.download = fileName(title, extension);
  document.body.append(link);
  link.click();
  link.remove();
  // kept a while: a browser that reads the file late would otherwise lose it
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
