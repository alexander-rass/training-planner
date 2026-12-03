import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import scaJg2020Data from '../../data/sca_jg2020_data.json';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingDataStore } from './training-data-store';
import { configureAppTestBed, createAppFixture, openEditorSection } from './app-test-fixtures';

describe('App data loading', () => {
  beforeEach(configureAppTestBed);

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });
  it('should offer a JSON file picker', async () => {
    const fixture = await createAppFixture();
    await fixture.whenStable();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('input[type="file"]')?.getAttribute('accept')).toContain('.json');
  });

  it('keeps the active local filename when a replacement file fails to load', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const store = TestBed.inject(TrainingDataStore);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    const legacyData = JSON.parse(trainingDataJson) as Record<string, unknown>;
    delete legacyData['name'];

    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [{ name: 'pilot-data.json', text: async () => JSON.stringify(legacyData) }],
    });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const activeData = store.trainingData();
    expect(activeData?.name).toBe('pilot data');
    expect(compiled.querySelector('.file-name')?.textContent).toContain('pilot-data.json');

    Object.defineProperty(fileInput, 'files', {
      configurable: true,
      value: [{ name: 'invalid-data.json', text: async () => '{invalid json' }],
    });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(store.trainingData()).toBe(activeData);
    expect(compiled.querySelector('.file-name')?.textContent).toContain('pilot-data.json');
    expect(compiled.querySelector('.message.error')?.textContent).toContain('invalid-data.json');
    expect(compiled.querySelector('.message.error')?.textContent).toContain('bleibt aktiv');
  });

  it('warns before replacing edited training data', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const file = { name: 'pilot-data.json', text: async () => trainingDataJson };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [file] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const editButton = [...compiled.querySelectorAll('.header-actions button')].find((button) =>
      button.textContent?.includes('Daten bearbeiten'),
    ) as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titleInput = compiled.querySelector(
      '.editor-form .editor-field input',
    ) as HTMLInputElement;
    titleInput.value = 'Unsaved title';
    titleInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const datasetSelect = compiled.querySelector('.dataset-picker select') as HTMLSelectElement;
    datasetSelect.value = 'sca-jg-2020';
    datasetSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(
      expect.stringContaining('verwirft deine aktuellen Änderungen'),
    );
    TestBed.inject(HttpTestingController).expectNone('data/sca_jg2020_data.json');
  });

  it('reloads the same JSON file after confirming replacement of edited data', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const initialFile = { name: 'pilot-data.json', text: async () => trainingDataJson };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [initialFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const editButton = [...compiled.querySelectorAll('.header-actions button')].find((button) =>
      button.textContent?.includes('Daten bearbeiten'),
    ) as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titleInput = compiled.querySelector(
      '.editor-form .editor-field input',
    ) as HTMLInputElement;
    titleInput.value = 'Edited before reload';
    titleInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const reloadedFile = {
      name: 'pilot-data.json',
      text: vi.fn().mockResolvedValue(trainingDataJson),
    };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [reloadedFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(
      expect.stringContaining('verwirft deine aktuellen Änderungen'),
    );
    expect(reloadedFile.text).toHaveBeenCalledOnce();
    expect(compiled.querySelector('.file-name')?.textContent).toContain('pilot-data.json');

    const enterEditButton = [...compiled.querySelectorAll('.header-actions button')].find(
      (button) => button.textContent?.includes('Daten bearbeiten'),
    ) as HTMLButtonElement;
    enterEditButton.click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      (compiled.querySelector('.editor-form .editor-field input') as HTMLInputElement).value,
    ).toBe('Passing for U11');
  });

  it('reloads the selected predefined dataset after its working copy was edited', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const datasetSelect = compiled.querySelector('.dataset-picker select') as HTMLSelectElement;
    datasetSelect.value = 'sca-jg-2020';
    datasetSelect.dispatchEvent(new Event('change'));
    TestBed.inject(HttpTestingController)
      .expectOne('data/sca_jg2020_data.json')
      .flush(JSON.stringify(scaJg2020Data));
    await fixture.whenStable();
    fixture.detectChanges();

    const editButton = [...compiled.querySelectorAll('.header-actions button')].find((button) =>
      button.textContent?.includes('Daten bearbeiten'),
    ) as HTMLButtonElement;
    editButton.click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titleInput = compiled.querySelector(
      '.editor-form .editor-field input',
    ) as HTMLInputElement;
    titleInput.value = 'Edited predefined drill';
    titleInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const reloadButton = [...compiled.querySelectorAll('.header-actions button')].find((button) =>
      button.textContent?.includes('neu laden'),
    ) as HTMLButtonElement;
    reloadButton.click();
    TestBed.inject(HttpTestingController)
      .expectOne('data/sca_jg2020_data.json')
      .flush(JSON.stringify(scaJg2020Data));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(
      expect.stringContaining('verwirft deine aktuellen Änderungen'),
    );
    const reopenEditor = [...compiled.querySelectorAll('.header-actions button')].find((button) =>
      button.textContent?.includes('Daten bearbeiten'),
    ) as HTMLButtonElement;
    reopenEditor.click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      (compiled.querySelector('.editor-form .editor-field input') as HTMLInputElement).value,
    ).toBe(scaJg2020Data.drills[0]?.title);
    expect(compiled.querySelector('.unsaved-status')).toBeNull();
  });

  it('loads a selected named dataset from its deployed data file', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const datasetSelect = compiled.querySelector('.dataset-picker select') as HTMLSelectElement;
    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);

    datasetSelect.value = 'sca-jg-2020';
    datasetSelect.dispatchEvent(new Event('change'));
    TestBed.inject(HttpTestingController)
      .expectOne('data/sca_jg2020_data.json')
      .flush(JSON.stringify(scaJg2020Data));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(datasetSelect.value).toBe('sca-jg-2020');
    expect(compiled.querySelector('.stage h2')?.textContent).toBe('Warm-up');
    expect(confirmSpy).not.toHaveBeenCalled();
  });

  it('keeps the current plan when replacement with a named dataset is canceled', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const initialFile = { name: 'pilot-data.json', text: async () => trainingDataJson };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [initialFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const drillSelect = compiled.querySelector('.slot .select-control select') as HTMLSelectElement;
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const datasetSelect = compiled.querySelector('.dataset-picker select') as HTMLSelectElement;
    datasetSelect.value = 'sca-jg-2020';
    datasetSelect.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('SCA JG 2020'));
    expect(datasetSelect.value).toBe('');
    expect(
      (compiled.querySelector('.slot .select-control select') as HTMLSelectElement).value,
    ).toBe('drill-001');
    TestBed.inject(HttpTestingController).expectNone('data/sca_jg2020_data.json');
  });

  it('loads a named dataset after confirming replacement', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const initialFile = { name: 'pilot-data.json', text: async () => trainingDataJson };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [initialFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const datasetSelect = compiled.querySelector('.dataset-picker select') as HTMLSelectElement;
    datasetSelect.value = 'sca-jg-2020';
    datasetSelect.dispatchEvent(new Event('change'));
    TestBed.inject(HttpTestingController)
      .expectOne('data/sca_jg2020_data.json')
      .flush(JSON.stringify(scaJg2020Data));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('SCA JG 2020'));
    expect(compiled.querySelectorAll('.stage')).toHaveLength(3);
    expect(datasetSelect.value).toBe('sca-jg-2020');
  });

  it('does not read a replacement JSON file when its confirmation is canceled', async () => {
    const fixture = await createAppFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const fileInput = compiled.querySelector('input[type="file"]') as HTMLInputElement;
    const initialFile = { name: 'pilot-data.json', text: async () => trainingDataJson };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [initialFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    const drillSelect = compiled.querySelector('.slot .select-control select') as HTMLSelectElement;
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const replacementFile = {
      name: 'replacement.json',
      text: vi.fn().mockResolvedValue(trainingDataJson),
    };
    Object.defineProperty(fileInput, 'files', { configurable: true, value: [replacementFile] });
    fileInput.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(confirmSpy).toHaveBeenCalledWith(expect.stringContaining('replacement.json'));
    expect(replacementFile.text).not.toHaveBeenCalled();
    expect(compiled.querySelector('.file-name')?.textContent).toContain('pilot-data.json');
    expect(
      (compiled.querySelector('.slot .select-control select') as HTMLSelectElement).value,
    ).toBe('drill-001');
  });
});
