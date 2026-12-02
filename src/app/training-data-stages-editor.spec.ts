import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { firstValueFrom } from 'rxjs';
import { parseTrainingData, TrainingData } from './training-data';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingDataStagesEditor } from './training-data-stages-editor';
import { TranslationMessage } from './translation-message';

describe('TrainingDataStagesEditor', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrainingDataStagesEditor],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function createEditorFixture() {
    let data = parseTrainingData(JSON.parse(trainingDataJson));
    const fixture = TestBed.createComponent(TrainingDataStagesEditor);
    fixture.componentRef.setInput('trainingData', data);
    fixture.componentRef.setInput('isLoading', false);
    fixture.componentInstance.trainingDataChangeRequested.subscribe((updatedData) => {
      data = updatedData;
      fixture.componentRef.setInput('trainingData', updatedData);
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

  it('creates, edits, reorders, and validates stages while preserving optional diagram data', () => {
    const { fixture, getData, validationErrors } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const initialStageMoveButtons = compiled.querySelectorAll(
      '.stage-editor-row[aria-label="Warm-up"] .stage-order-controls button',
    );
    expect((initialStageMoveButtons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((initialStageMoveButtons[1] as HTMLButtonElement).disabled).toBe(true);

    (compiled.querySelector('.stage-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(getData().catalog.stages.find((stage) => stage.id === 'new-stage')).toMatchObject({
      label: 'Neue Phase',
      order: 2,
      defaultDrillCount: 1,
    });
    expect(getData().drills[0].diagram).toEqual({ kind: 'future-diagram' });

    let stageRow = compiled.querySelector(
      '.stage-editor-row[aria-label="Neue Phase"]',
    ) as HTMLElement;
    const nameInput = stageRow.querySelector('input[type="text"]') as HTMLInputElement;
    nameInput.value = 'Finishing';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(getData().catalog.stages.find((stage) => stage.id === 'new-stage')?.label).toBe(
      'Finishing',
    );

    stageRow = compiled.querySelector('.stage-editor-row[aria-label="Finishing"]') as HTMLElement;
    const countInput = stageRow.querySelector('input[type="number"]') as HTMLInputElement;
    countInput.value = '3';
    countInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(getData().catalog.stages.find((stage) => stage.id === 'new-stage')).toMatchObject({
      label: 'Finishing',
      order: 2,
      defaultDrillCount: 3,
    });

    stageRow = compiled.querySelector('.stage-editor-row[aria-label="Finishing"]') as HTMLElement;
    (stageRow.querySelector('.stage-order-controls button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      getData()
        .catalog.stages.slice()
        .sort((left, right) => left.order - right.order)
        .map(({ id, order }) => ({ id, order })),
    ).toEqual([
      { id: 'new-stage', order: 1 },
      { id: 'warmup', order: 2 },
    ]);

    stageRow = compiled.querySelector('.stage-editor-row[aria-label="Finishing"]') as HTMLElement;
    const reorderedCountInput = stageRow.querySelector('input[type="number"]') as HTMLInputElement;
    reorderedCountInput.value = '-1';
    reorderedCountInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(reorderedCountInput.value).toBe('3');
    expect(validationErrors.at(-1)).toMatchObject({
      key: 'editor.invalidStageDrillCount',
      params: { max: 100 },
    });
    expect(
      getData().catalog.stages.find((stage) => stage.id === 'new-stage')?.defaultDrillCount,
    ).toBe(3);

    reorderedCountInput.value = '100';
    reorderedCountInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(
      getData().catalog.stages.find((stage) => stage.id === 'new-stage')?.defaultDrillCount,
    ).toBe(100);

    reorderedCountInput.value = '101';
    reorderedCountInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(reorderedCountInput.value).toBe('100');
    expect(validationErrors.at(-1)).toMatchObject({
      key: 'editor.invalidStageDrillCount',
      params: { max: 100 },
    });
    expect(
      getData().catalog.stages.find((stage) => stage.id === 'new-stage')?.defaultDrillCount,
    ).toBe(100);
  });

  it('warns before deleting a used stage and supports cancellation or reassignment', () => {
    const { fixture, getData } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.stage-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const warmupRow = compiled.querySelector(
      '.stage-editor-row[aria-label="Warm-up"]',
    ) as HTMLElement;
    (warmupRow.querySelector('.delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.stage-delete-panel [role="alert"]')?.textContent).toContain(
      'Warm-up',
    );
    expect(compiled.querySelector('.stage-delete-panel')?.textContent).toContain('Passing for U11');
    expect(compiled.querySelector('.stage-delete-panel')?.textContent).toContain('Passing drill');
    expect(getData().catalog.stages.some((stage) => stage.id === 'warmup')).toBe(true);

    const reassignment = compiled.querySelector('.stage-delete-panel select') as HTMLSelectElement;
    reassignment.value = 'new-stage';
    reassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (compiled.querySelector('.stage-delete-actions .text-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(getData().catalog.stages.some((stage) => stage.id === 'warmup')).toBe(true);

    (
      compiled.querySelector(
        '.stage-editor-row[aria-label="Warm-up"] .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const confirmedReassignment = compiled.querySelector(
      '.stage-delete-panel select',
    ) as HTMLSelectElement;
    confirmedReassignment.value = 'new-stage';
    confirmedReassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (compiled.querySelector('.stage-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(getData().catalog.stages.map((stage) => stage.id)).toEqual(['new-stage']);
    expect(getData().drills.map((drill) => drill.availableStageIds)).toEqual([
      ['new-stage'],
      ['new-stage'],
    ]);
    expect(compiled.querySelector('.stage-delete-panel')).toBeNull();
  });

  it('shows a usage count and two examples when many drills use a stage', () => {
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
          id: `extra-drill-${index + 1}`,
          title: `Extra drill ${index + 1}`,
        })),
      ],
    });

    (
      compiled.querySelector(
        '.stage-editor-row[aria-label="Warm-up"] .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.stage-delete-panel [role="alert"]')?.textContent).toContain(
      '5 Übungen',
    );
    expect(compiled.querySelectorAll('.stage-delete-panel li')).toHaveLength(2);
    expect(compiled.querySelector('.stage-delete-panel')?.textContent).not.toContain(
      'Extra drill 1',
    );
  });

  it('allows deleting the last used stage and leaves its drills unassigned', () => {
    const { fixture, getData } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    (
      compiled.querySelector(
        '.stage-editor-row[aria-label="Warm-up"] .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    const reassignment = compiled.querySelector('.stage-delete-panel select') as HTMLSelectElement;
    expect(reassignment.options).toHaveLength(1);
    expect(reassignment.value).toBe('');
    (compiled.querySelector('.stage-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(getData().catalog.stages).toEqual([]);
    expect(getData().drills.map((drill) => drill.availableStageIds)).toEqual([[], []]);
    expect(compiled.querySelector('.stage-manager-page .editor-hint')?.textContent).toContain(
      'keine Phasen definiert',
    );
  });
});
