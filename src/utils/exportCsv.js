/**
 * Converts an array of objects to a CSV string and triggers a browser download.
 *
 * @param {string} filename - The name of the downloaded file (e.g. "members.csv")
 * @param {Array<Object>} rows - Array of flat objects. Keys become column headers.
 */
export function exportToCsv(filename, rows) {
  if (!rows || rows.length === 0) {
    console.warn('[exportToCsv] No data to export.');
    return;
  }

  const headers = Object.keys(rows[0]);

  const csvRows = [
    headers.join(','),
    ...rows.map((row) =>
      headers
        .map((header) => {
          const cell = row[header];
          const value = cell === null || cell === undefined ? '' : String(cell);
          // Escape double quotes and wrap in quotes if contains comma, newline, or quote
          if (
            value.includes(',') ||
            value.includes('\n') ||
            value.includes('"')
          ) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        })
        .join(',')
    ),
  ];

  const csvString = csvRows.join('\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  URL.revokeObjectURL(url);
}
