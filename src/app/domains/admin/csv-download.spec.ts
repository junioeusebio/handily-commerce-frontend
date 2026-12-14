import { defaultLeadsCsvName, downloadBlob, filenameFromDisposition } from './csv-download';

describe('csv-download', () => {
  describe('defaultLeadsCsvName', () => {
    it('uses the local date as leads-YYYYMMDD.csv', () => {
      expect(defaultLeadsCsvName(new Date(2026, 0, 5))).toBe('leads-20260105.csv');
      expect(defaultLeadsCsvName(new Date(2026, 11, 14))).toBe('leads-20261214.csv');
    });
  });

  describe('filenameFromDisposition', () => {
    it('reads a plain filename', () => {
      expect(filenameFromDisposition('attachment; filename=leads-20261214.csv')).toBe(
        'leads-20261214.csv',
      );
    });

    it('reads a quoted filename', () => {
      expect(filenameFromDisposition('attachment; filename="leads-20261214.csv"')).toBe(
        'leads-20261214.csv',
      );
    });

    it('prefers the RFC 5987 filename*', () => {
      expect(
        filenameFromDisposition(
          "attachment; filename=fallback.csv; filename*=UTF-8''leads%20dez.csv",
        ),
      ).toBe('leads dez.csv');
    });

    it('keeps only the file name, not a path', () => {
      expect(filenameFromDisposition('attachment; filename="../../etc/leads.csv"')).toBe(
        'leads.csv',
      );
    });

    it('falls back when the header is missing or empty', () => {
      expect(filenameFromDisposition(null, 'leads-x.csv')).toBe('leads-x.csv');
      expect(filenameFromDisposition('attachment', 'leads-x.csv')).toBe('leads-x.csv');
      expect(filenameFromDisposition('attachment; filename=""', 'leads-x.csv')).toBe('leads-x.csv');
      expect(filenameFromDisposition("attachment; filename*=UTF-8''%E0%A4%A", 'leads-x.csv')).toBe(
        'leads-x.csv',
      );
    });

    it('falls back to today when no fallback is given', () => {
      expect(filenameFromDisposition(undefined)).toBe(defaultLeadsCsvName());
    });
  });

  describe('downloadBlob', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;

    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
    });

    it('clicks a temporary anchor and revokes the object URL', () => {
      const create = vi.fn(() => 'blob:csv');
      const revoke = vi.fn();
      URL.createObjectURL = create;
      URL.revokeObjectURL = revoke;
      let clicked: HTMLAnchorElement | null = null;
      const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicked = this;
        expect(document.body.contains(this)).toBe(true);
      });

      const blob = new Blob(['a;b'], { type: 'text/csv' });
      downloadBlob(blob, 'leads-20261214.csv');

      expect(create).toHaveBeenCalledWith(blob);
      expect(clicked).not.toBeNull();
      expect(clicked!.download).toBe('leads-20261214.csv');
      expect(clicked!.getAttribute('href')).toBe('blob:csv');
      expect(document.body.contains(clicked)).toBe(false);
      expect(revoke).toHaveBeenCalledWith('blob:csv');
      click.mockRestore();
    });
  });
});
