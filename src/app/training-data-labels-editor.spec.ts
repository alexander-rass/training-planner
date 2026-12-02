import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { parseTrainingData, TrainingData } from './training-data';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingDataLabelsEditor } from './training-data-labels-editor';
import { TranslationMessage } from './translation-message';

describe('TrainingDataLabelsEditor', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrainingDataLabelsEditor],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function createEditorFixture() {
    let data = parseTrainingData(JSON.parse(trainingDataJson));
    const fixture = TestBed.createComponent(TrainingDataLabelsEditor);
    fixture.componentRef.setInput('trainingData', data);
    fixture.componentRef.setInput('isLoading', false);
    fixture.componentInstance.trainingDataChangeRequested.subscribe((request) => {
      data = request.trainingData;
      fixture.componentRef.setInput('trainingData', data);
    });
    const validationErrors: TranslationMessage[] = [];
    fixture.componentInstance.validationError.subscribe((error) => {
      if (error) {
        validationErrors.push(error);
      }
    });
    fixture.detectChanges();

    return {
      fixture,
      getData: () => data,
      setData: (updatedData: TrainingData) => {
        data = updatedData;
        fixture.componentRef.setInput('trainingData', updatedData);
        fixture.detectChanges();
      },
      validationErrors,
    };
  }

  it('creates and edits labels, clears search, and opens the new label', () => {
    const { fixture, getData, validationErrors } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const search = compiled.querySelector('app-search-field input') as HTMLInputElement;

    search.value = 'u11';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (compiled.querySelector('.label-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(getData().catalog.labels).toHaveLength(3);
    expect(getData().drills[0]?.diagram).toEqual({ kind: 'future-diagram' });
    expect(compiled.querySelector('.label-detail-card')).not.toBeNull();

    const nameInput = compiled.querySelector(
      '.label-detail-card input[type="text"]',
    ) as HTMLInputElement;
    nameInput.value = 'Finishing';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(getData().catalog.labels.find((label) => label.id === 'new-label')?.label).toBe(
      'Finishing',
    );

    const mainFilterCheckbox = compiled.querySelector(
      '.label-detail-card input[type="checkbox"]',
    ) as HTMLInputElement;
    mainFilterCheckbox.click();
    fixture.detectChanges();
    expect(getData().catalog.mainFilterLabelIds).toContain('new-label');
    mainFilterCheckbox.click();
    fixture.detectChanges();
    expect(getData().catalog.mainFilterLabelIds).not.toContain('new-label');

    nameInput.value = '  ';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(nameInput.value).toBe('Finishing');
    expect(validationErrors.at(-1)).toEqual({ key: 'editor.labelNameRequired' });

    (compiled.querySelector('.label-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('app-search-field input') as HTMLInputElement).value).toBe('');
    expect(compiled.querySelector('.label-list-item[aria-label="Finishing"]')).not.toBeNull();

    (
      compiled.querySelector('.label-list-item[aria-label="Finishing"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel')?.textContent).toContain(
      'keiner Übung und keinem Hauptfilter zugeordnet',
    );
    expect(compiled.querySelector('.label-delete-panel select')).toBeNull();
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(getData().catalog.labels.some((label) => label.id === 'new-label')).toBe(false);
    expect(compiled.querySelector('.label-detail-card')).toBeNull();
  });

  it('searches labels in the list', () => {
    const { fixture } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const search = compiled.querySelector('app-search-field input') as HTMLInputElement;

    search.value = 'u11';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.label-editor-list .label-list-item')).toHaveLength(1);
    expect(
      compiled.querySelector('.label-editor-list .label-list-item')?.getAttribute('aria-label'),
    ).toBe('U11');

    search.value = 'missing';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.label-editor-list .label-list-item')).toHaveLength(0);
    expect(compiled.querySelector('.label-editor-list')?.textContent).toContain(
      'Keine Labels passen zu dieser Suche',
    );
  });

  it('warns before deleting a used label and supports cancellation, reassignment, or removal', () => {
    const { fixture, getData } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;

    (
      compiled.querySelector('.label-list-item[aria-label="Passing"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel [role="alert"]')?.textContent).toContain(
      '2 Übungen',
    );
    expect(compiled.querySelectorAll('.label-delete-panel li')).toHaveLength(2);
    expect(getData().catalog.labels.some((label) => label.id === 'passing')).toBe(true);

    (compiled.querySelector('.label-delete-actions .text-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel')).toBeNull();
    expect(getData().catalog.labels.some((label) => label.id === 'passing')).toBe(true);

    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const reassignment = compiled.querySelector('.label-delete-panel select') as HTMLSelectElement;
    reassignment.value = 'u11';
    reassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(getData().catalog.labels.map((label) => label.id)).toEqual(['u11']);
    expect(getData().catalog.mainFilterLabelIds).toEqual(['u11']);
    expect(getData().drills.map((drill) => drill.labelIds)).toEqual([['u11'], ['u11']]);
    expect(compiled.querySelector('.label-detail-card')).toBeNull();
    expect(compiled.querySelector('.label-delete-panel')).toBeNull();

    (
      compiled.querySelector('.label-list-item[aria-label="U11"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('.label-delete-panel select') as HTMLSelectElement).value).toBe(
      '',
    );
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(getData().catalog.labels).toEqual([]);
    expect(getData().catalog.mainFilterLabelIds).toEqual([]);
    expect(getData().drills.map((drill) => drill.labelIds)).toEqual([[], []]);
  });

  it('shows only two drill examples when many drills use a label', () => {
    const { fixture, getData, setData } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const data = getData();
    const firstDrill = data.drills[0];
    if (!firstDrill) {
      throw new Error('The test training data must contain a drill.');
    }

    setData({
      ...data,
      drills: [
        ...data.drills,
        ...Array.from({ length: 3 }, (_, index) => ({
          ...firstDrill,
          id: `label-extra-drill-${index + 1}`,
          title: `Label extra drill ${index + 1}`,
        })),
      ],
    });

    (
      compiled.querySelector('.label-list-item[aria-label="Passing"]') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel [role="alert"]')?.textContent).toContain(
      '5 Übungen',
    );
    expect(compiled.querySelectorAll('.label-delete-panel li')).toHaveLength(2);
    expect(compiled.querySelector('.label-delete-panel')?.textContent).not.toContain(
      'Label extra drill 1',
    );
  });
});
