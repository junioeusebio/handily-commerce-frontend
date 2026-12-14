/** Helpers do download do CSV de leads (BE #72). */

const pad = (n: number) => String(n).padStart(2, '0');

/** Nome padrão `leads-YYYYMMDD.csv` com a data local de hoje. */
export function defaultLeadsCsvName(now: Date = new Date()): string {
  return `leads-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}.csv`;
}

/**
 * Lê o nome do arquivo do `Content-Disposition` (`filename*=UTF-8''...` ou `filename=`).
 * Sem header legível, usa `fallback`.
 */
export function filenameFromDisposition(
  header: string | null | undefined,
  fallback: string = defaultLeadsCsvName(),
): string {
  if (!header) {
    return fallback;
  }
  const ext = /filename\*\s*=\s*(?:UTF-8|utf-8)''([^;]+)/.exec(header);
  const plain = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(header);
  let name = '';
  if (ext?.[1]) {
    try {
      name = decodeURIComponent(ext[1].trim());
    } catch {
      name = '';
    }
  }
  if (!name && plain) {
    name = (plain[1] ?? plain[2] ?? '').trim();
  }
  // Só o nome, sem caminho.
  name = name.split(/[\\/]/).pop()?.trim() ?? '';
  return name || fallback;
}

/** Dispara o download de um Blob com um `<a download>` temporário. */
export function downloadBlob(blob: Blob, filename: string, doc: Document = document): void {
  const url = URL.createObjectURL(blob);
  const a = doc.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  doc.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
