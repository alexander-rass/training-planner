import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { trainingDataJson } from './training-data-test-fixtures';
import { configureAppTestBed, createAppFixture, translationKeys } from './app-test-fixtures';

describe('App', () => {
  beforeEach(configureAppTestBed);

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it('should create the app', async () => {
    const fixture = await createAppFixture();
    const app = fixture.componentInstance;
    expect(app).toBeTruthy();
  });

  it('provides the same translation keys in both languages', () => {
    expect(translationKeys(deTranslations)).toEqual(translationKeys(enTranslations));
  });

  it('switches between German and English at runtime', async () => {
    const fixture = await createAppFixture();
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const languageSelect = compiled.querySelector('.language-picker select') as HTMLSelectElement;
    expect(languageSelect.value).toBe('de');
    expect(document.documentElement.lang).toBe('de');
    expect(compiled.querySelector('.page-header h1')?.textContent).toContain(
      'Trainingseinheit planen',
    );
    expect(compiled.querySelector('.file-picker button')?.textContent).toContain('Datei auswählen');
    expect(compiled.querySelector('.file-name')?.textContent).toContain('Keine Datei ausgewählt');
    const footerPrivacyButton = compiled.querySelector(
      '.page-footer .toggle-privacy-policy-button',
    ) as HTMLButtonElement;
    expect(compiled.querySelector('.page-footer')?.textContent).toContain('Version 0.1.0');
    expect(
      (compiled.querySelector('.page-footer a') as HTMLAnchorElement)?.href,
    ).toBe('https://github.com/alexander-rass/training-planner');
    expect(footerPrivacyButton.textContent).toContain('Datenschutzerklärung');

    footerPrivacyButton.click();
    fixture.detectChanges();
    expect(compiled.querySelector('app-privacy-policy h1')?.textContent).toContain(
      'Datenschutzerklärung',
    );
    expect(compiled.querySelector('app-privacy-policy')?.textContent).toContain('E-Mail:');
    expect(compiled.querySelector('.page-header h1')?.hasAttribute('hidden')).toBe(true);
    expect(
      compiled.querySelector('.page-header .toggle-privacy-policy-button')?.textContent,
    ).toContain('Zurück');
    expect(document.title).toBe('Datenschutzerklärung');
    (
      compiled.querySelector('.page-header .toggle-privacy-policy-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.title).toBe('Trainingsplaner');

    languageSelect.value = 'en';
    languageSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('.page-header h1')?.textContent).toContain(
      'Build a training session',
    );
    expect(compiled.querySelector('.file-picker button')?.textContent).toContain('Choose file');
    expect(compiled.querySelector('.file-name')?.textContent).toContain('No file selected');
    expect(footerPrivacyButton.textContent).toContain('Privacy policy');
    footerPrivacyButton.click();
    fixture.detectChanges();
    expect(compiled.querySelector('app-privacy-policy h1')?.textContent).toContain(
      'Privacy policy',
    );
    expect(compiled.querySelector('app-privacy-policy')?.textContent).toContain('Email:');
    expect(document.title).toBe('Privacy policy');
    (
      compiled.querySelector('.page-header .toggle-privacy-policy-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(document.title).toBe('Training planner');
    expect(document.documentElement.lang).toBe('en');
  });

  it('preserves the selected plan when returning from the inline privacy policy', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [{ name: 'pilot-data.json', text: async () => trainingDataJson }],
    });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const slot = compiled.querySelector('.stage .slot') as HTMLElement;
    const drillSelect = slot.querySelector('.select-control select') as HTMLSelectElement;
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const modificationSelect = slot.querySelector('.modifications select') as HTMLSelectElement;
    modificationSelect.value = 'line';
    modificationSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (
      compiled.querySelector('.page-footer .toggle-privacy-policy-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (
      compiled.querySelector('.page-header .toggle-privacy-policy-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(
      (compiled.querySelector('.stage .slot .select-control select') as HTMLSelectElement).value,
    ).toBe('drill-001');
    expect((compiled.querySelector('.modifications select') as HTMLSelectElement).value).toBe(
      'line',
    );
    expect(compiled.querySelector('.message-preview')?.textContent).toContain('Stand in line');
  });
});
