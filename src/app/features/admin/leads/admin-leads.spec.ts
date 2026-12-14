import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import type { AdminLead } from '@domains';

import { adminTestProviders, API_ROOT } from '../shared/admin-testing';
import { AdminLeads } from './admin-leads';

const lead = (id: string, status: AdminLead['status'] = 'Novo'): AdminLead => ({
  id,
  name: `Lead ${id}`,
  email: `${id}@x.gov.br`,
  municipality: 'Recife',
  message: 'Oi',
  createdAt: '2026-10-26T12:00:00Z',
  status,
  internalNote: null,
});

describe('AdminLeads', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: adminTestProviders() });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  const list = (query: string, items: AdminLead[], total = items.length) =>
    http
      .expectOne(`${API_ROOT}/admin/leads?${query}`)
      .flush({ items, page: 1, pageSize: 20, total });

  function setup() {
    const fixture = TestBed.createComponent(AdminLeads);
    fixture.detectChanges();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return {
      fixture,
      c: fixture.componentInstance as any,
      el: fixture.nativeElement as HTMLElement,
    };
  }

  it('shows the phone formatted, or a dash when missing', () => {
    const { fixture, c, el } = setup();
    list('page=1&pageSize=20', [
      { ...lead('a'), phone: '11912345678' },
      { ...lead('b'), phone: null },
    ]);
    fixture.detectChanges();
    const cells = el.querySelectorAll('[data-testid="lead-phone"]');
    expect(cells[0].textContent?.trim()).toBe('(11) 91234-5678');
    expect(cells[1].textContent?.trim()).toBe('—');
    c.openDetail({ ...lead('c'), phone: '8132221111' });
    fixture.detectChanges();
    expect(document.querySelector('[data-testid="lead-detail-phone"]')?.textContent?.trim()).toBe(
      '(81) 3222-1111',
    );
  });

  it('lists, paginates and filters', () => {
    const { fixture, c, el } = setup();
    list('page=1&pageSize=20', [lead('a')], 45);
    fixture.detectChanges();
    expect(el.querySelector('tbody')?.textContent).toContain('Lead a');
    expect(el.textContent).toContain('Página 1 de 3');
    c.goTo(0);
    c.goTo(2);
    list('page=2&pageSize=20', [lead('b')], 45);
    c.filter('Contatado');
    list('page=1&pageSize=20&status=Contatado', []);
    fixture.detectChanges();
    expect(el.textContent).toContain('Nenhum lead');
    c.filter('');
    list('page=1&pageSize=20', [], 0);
  });

  it('shows error state and retries', () => {
    const { fixture, el } = setup();
    http
      .expectOne(`${API_ROOT}/admin/leads?page=1&pageSize=20`)
      .flush(null, { status: 500, statusText: 'x' });
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('[role=alert] button')!.click();
    list('page=1&pageSize=20', []);
  });

  it('updates status and note, showing 400 errors', () => {
    const { fixture, c } = setup();
    list('page=1&pageSize=20', [lead('a')]);
    c.openDetail(lead('a'));
    c.form.setValue({ status: 'Contatado', internalNote: '  liguei  ' });
    c.save(new Event('submit'));
    let req = http.expectOne(`${API_ROOT}/admin/leads/a`);
    expect(req.request.body).toEqual({ status: 'Contatado', internalNote: 'liguei' });
    req.flush({ errors: { InternalNote: ['Muito longa'] } }, { status: 400, statusText: 'x' });
    expect(c.noteError()).toBe('Muito longa');
    c.save(new Event('submit'));
    req = http.expectOne(`${API_ROOT}/admin/leads/a`);
    req.flush({ ...lead('a', 'Contatado'), internalNote: 'liguei' });
    fixture.detectChanges();
    expect(c.items()[0].status).toBe('Contatado');
    expect(c.detailOpen()).toBe(false);
  });

  it('reloads when an updated lead leaves the active filter', () => {
    const { c } = setup();
    list('page=1&pageSize=20', [lead('a')]);
    c.filter('Novo');
    list('page=1&pageSize=20&status=Novo', [lead('a')]);
    c.openDetail(lead('a'));
    c.form.patchValue({ status: 'Descartado' });
    c.save(new Event('submit'));
    http.expectOne(`${API_ROOT}/admin/leads/a`).flush(lead('a', 'Descartado'));
    list('page=1&pageSize=20&status=Novo', []);
  });

  it('deletes after confirmation and handles failure', () => {
    const { c } = setup();
    list('page=1&pageSize=20', [lead('a')]);
    c.confirmDelete();
    c.askDelete(lead('a'));
    expect(c.confirmOpen()).toBe(true);
    c.confirmDelete();
    http.expectOne(`${API_ROOT}/admin/leads/a`).flush(null, { status: 404, statusText: 'x' });
    c.confirmDelete();
    http.expectOne(`${API_ROOT}/admin/leads/a`).flush(null);
    list('page=1&pageSize=20', []);
    expect(c.confirmOpen()).toBe(false);
  });

  describe('export CSV', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let click: ReturnType<typeof vi.spyOn>;
    let downloaded: string[] = [];

    beforeEach(() => {
      downloaded = [];
      URL.createObjectURL = vi.fn(() => 'blob:csv');
      URL.revokeObjectURL = vi.fn();
      click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        downloaded.push(this.download);
      });
    });

    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      click.mockRestore();
    });

    const btn = (el: HTMLElement) =>
      el.querySelector<HTMLButtonElement>('[data-testid="export-csv"]')!;

    it('downloads all leads and shows the loading state meanwhile', () => {
      const { fixture, el } = setup();
      list('page=1&pageSize=20', [lead('a')]);
      fixture.detectChanges();
      expect(btn(el).textContent?.trim()).toBe('Exportar CSV');
      btn(el).click();
      fixture.detectChanges();
      expect(btn(el).disabled).toBe(true);
      expect(btn(el).getAttribute('aria-busy')).toBe('true');
      expect(btn(el).textContent?.trim()).toBe('Exportando…');
      http.expectOne(`${API_ROOT}/leads/export`).flush(new Blob(['x']), {
        headers: { 'Content-Disposition': 'attachment; filename=leads-20261214.csv' },
      });
      fixture.detectChanges();
      expect(downloaded).toEqual(['leads-20261214.csv']);
      expect(btn(el).disabled).toBe(false);
      expect(el.querySelector('[data-testid="export-error"]')).toBeNull();
    });

    it('respects the active status filter', () => {
      const { fixture, c, el } = setup();
      list('page=1&pageSize=20', [lead('a')]);
      c.filter('Descartado');
      list('page=1&pageSize=20&status=Descartado', [lead('b', 'Descartado')]);
      fixture.detectChanges();
      btn(el).click();
      c.exportCsv(); // segundo clique enquanto exporta é ignorado
      http.expectOne(`${API_ROOT}/leads/export?status=Descartado`).flush(new Blob(['x']));
      expect(downloaded).toHaveLength(1);
      expect(downloaded[0]).toMatch(/^leads-\d{8}\.csv$/);
    });

    it('shows an accessible error in Portuguese when the export fails', () => {
      const { fixture, el } = setup();
      list('page=1&pageSize=20', [lead('a')]);
      fixture.detectChanges();
      btn(el).click();
      http
        .expectOne(`${API_ROOT}/leads/export`)
        .flush(new Blob(['{}']), { status: 400, statusText: 'Bad Request' });
      fixture.detectChanges();
      const alert = el.querySelector('[data-testid="export-error"]');
      expect(alert?.getAttribute('role')).toBe('alert');
      expect(alert?.textContent).toContain('Não foi possível exportar os leads em CSV');
      expect(downloaded).toEqual([]);
      expect(btn(el).disabled).toBe(false);

      // nova tentativa limpa o erro
      btn(el).click();
      fixture.detectChanges();
      expect(el.querySelector('[data-testid="export-error"]')).toBeNull();
      http.expectOne(`${API_ROOT}/leads/export`).flush(new Blob(['x']));
      expect(downloaded).toHaveLength(1);
    });
  });
});
