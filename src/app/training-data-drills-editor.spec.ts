import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { vi } from 'vitest';
import { TrainingDataDrillsEditor, DrillEditorFilterState } from './training-data-drills-editor';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingDataStore } from './training-data-store';

describe('TrainingDataDrillsEditor', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrainingDataDrillsEditor],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function createEditorFixture(contents = trainingDataJson) {
    const store = TestBed.inject(TrainingDataStore);
    store.load(contents);
    const fixture = TestBed.createComponent(TrainingDataDrillsEditor);
    let filterState: DrillEditorFilterState = { query: '', stageId: '', labelId: '' };
    const validationErrors: (string | null)[] = [];
    fixture.componentRef.setInput('trainingData', store.trainingData()!);
    fixture.componentRef.setInput('filterState', filterState);
    fixture.componentInstance.trainingDataChangeRequested.subscribe((request) => {
      const validationError = store.applyChange(() => request.trainingData);
      if (validationError) {
        fixture.componentInstance.validationError.emit({
          key: 'editor.changeRejected',
          detail: {
            key: validationError.translationKey,
            params: validationError.params,
          },
        });
        return;
      }
      fixture.componentRef.setInput('trainingData', store.trainingData()!);
      if (request.clearFilters) {
        filterState = { query: '', stageId: '', labelId: '' };
        fixture.componentRef.setInput('filterState', filterState);
      }
    });
    fixture.componentInstance.filterStateChange.subscribe((state) => {
      filterState = state;
      fixture.componentRef.setInput('filterState', filterState);
    });
    fixture.componentInstance.validationError.subscribe((error) =>
      validationErrors.push(error?.key ?? null),
    );
    fixture.detectChanges();
    return { fixture, store, validationErrors };
  }

  function syncTrainingData(
    fixture: ComponentFixture<TrainingDataDrillsEditor>,
    store: TrainingDataStore,
  ): void {
    fixture.componentRef.setInput('trainingData', store.trainingData()!);
    fixture.detectChanges();
  }

  function openFirstDrill(fixture: ComponentFixture<TrainingDataDrillsEditor>): void {
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('searches and filters drills while preserving filters when returning from drill details', () => {
    const { fixture } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const searchInput = compiled.querySelector('input[type="search"]') as HTMLInputElement;

    searchInput.value = 'u11';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.editor-drill-choice')).toHaveLength(1);
    expect(compiled.querySelector('.editor-drill-choice')?.textContent).toContain(
      'Passing for U11',
    );

    searchInput.value = 'moving';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.editor-drill-choice')).toHaveLength(1);
    expect(compiled.querySelector('.editor-drill-choice')?.textContent).toContain(
      'Passing for U11',
    );

    searchInput.value = '';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    const filters = compiled.querySelectorAll('.editor-browser-filters select');
    (filters[0] as HTMLSelectElement).value = 'warmup';
    (filters[0] as HTMLSelectElement).dispatchEvent(new Event('change'));
    (filters[1] as HTMLSelectElement).value = 'u11';
    (filters[1] as HTMLSelectElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.editor-drill-choice')).toHaveLength(1);
    expect(
      compiled.querySelector('.editor-browser > .editor-results-heading')?.textContent,
    ).toContain('1 von 2');

    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.editor-form')).not.toBeNull();
    (compiled.querySelector('.editor-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.editor-form')).toBeNull();
    expect(compiled.querySelectorAll('.editor-drill-choice')).toHaveLength(1);

    const filtersAfterBack = compiled.querySelectorAll('.editor-browser-filters select');
    expect((filtersAfterBack[0] as HTMLSelectElement).value).toBe('warmup');
    expect((filtersAfterBack[1] as HTMLSelectElement).value).toBe('u11');
    (filtersAfterBack[0] as HTMLSelectElement).value = '';
    (filtersAfterBack[0] as HTMLSelectElement).dispatchEvent(new Event('change'));
    (filtersAfterBack[1] as HTMLSelectElement).value = '';
    (filtersAfterBack[1] as HTMLSelectElement).dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.editor-drill-choice')).toHaveLength(2);
  });

  it('previews and deletes a drill image from the validated working data', () => {
    const data = JSON.parse(trainingDataJson) as {
      drills: Array<Record<string, unknown>>;
    };
    data.drills[0] = {
      ...data.drills[0],
      images: [{ id: 'photo-1', mimeType: 'image/png', base64: 'iVBORw0KGgo=' }],
    };
    const { fixture, store } = createEditorFixture(JSON.stringify(data));
    const compiled = fixture.nativeElement as HTMLElement;

    openFirstDrill(fixture);
    expect(compiled.querySelector('.editor-image-item img')?.getAttribute('src')).toBe(
      'data:image/png;base64,iVBORw0KGgo=',
    );

    const outputLimit = compiled.querySelector('.image-output-limit input') as HTMLInputElement;
    outputLimit.value = '2';
    outputLimit.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.images?.[0]?.base64).toBe('iVBORw0KGgo=');

    (compiled.querySelector('.editor-image-item button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(store.trainingData()?.drills[0]?.images).toEqual([]);
    expect(compiled.querySelector('.editor-image-item')).toBeNull();
  });

  it('searches for and adds or removes labels and modifications in drill details', () => {
    const { fixture, store } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const drillChoices = compiled.querySelectorAll('.editor-drill-choice');
    expect(drillChoices[1]?.textContent).toContain('Passing drill');
    (drillChoices[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    const labelGroup = compiled.querySelector('.drill-label-assignments') as HTMLElement;
    (labelGroup.querySelector('.copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const labelSearch = labelGroup.querySelector(
      '.drill-assignment-picker input[type="search"]',
    ) as HTMLInputElement;
    labelSearch.value = 'passing';
    labelSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(labelGroup.querySelectorAll('.drill-assignment-option')).toHaveLength(0);
    expect(labelGroup.querySelector('.drill-assignment-picker')?.textContent).toContain(
      'Keine Labels passen zu dieser Suche',
    );

    labelSearch.value = 'u11';
    labelSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(labelGroup.querySelectorAll('.drill-assignment-option')).toHaveLength(1);
    (labelGroup.querySelector('.drill-assignment-option button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.drills.find((drill) => drill.id === 'drill-002')?.labelIds,
    ).toContain('u11');
    expect(labelGroup.querySelectorAll('.drill-assignment-option')).toHaveLength(0);

    (
      labelGroup.querySelector(
        '.drill-assignment-row button[aria-label*="U11"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.drills.find((drill) => drill.id === 'drill-002')?.labelIds,
    ).not.toContain('u11');

    const modificationGroup = compiled.querySelector(
      '.drill-modification-assignments',
    ) as HTMLElement;
    (modificationGroup.querySelector('.copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const modificationSearch = modificationGroup.querySelector(
      '.drill-assignment-picker input[type="search"]',
    ) as HTMLInputElement;
    modificationSearch.value = 'selection';
    modificationSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(modificationGroup.querySelectorAll('.drill-assignment-option')).toHaveLength(1);
    (
      modificationGroup.querySelector('.drill-assignment-option button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.drills.find((drill) => drill.id === 'drill-002')?.modificationIds,
    ).toEqual(['player-selection']);

    (
      modificationGroup.querySelector(
        '.drill-assignment-row button[aria-label*="Player selection"]',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.drills.find((drill) => drill.id === 'drill-002')?.modificationIds,
    ).toEqual([]);
  });

  it('rejects invalid title edits with actionable validation feedback', () => {
    const { fixture, store, validationErrors } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    openFirstDrill(fixture);
    const titleInput = compiled.querySelector(
      '.editor-form .editor-field input',
    ) as HTMLInputElement;
    titleInput.value = '   ';
    titleInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(titleInput.value).toBe('Passing for U11');
    expect(validationErrors).toContain('editor.titleRequired');
    expect(store.hasUnsavedChanges()).toBe(false);
  });

  it('adds, edits, reorders, and deletes coaching points while rejecting blank text', () => {
    const { fixture, store, validationErrors } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    openFirstDrill(fixture);

    expect(compiled.querySelectorAll('.editor-coaching-point')).toHaveLength(1);
    const singlePointButtons = compiled.querySelectorAll(
      '.editor-coaching-point .coaching-point-actions button',
    );
    expect((singlePointButtons[0] as HTMLButtonElement).disabled).toBe(true);
    expect((singlePointButtons[1] as HTMLButtonElement).disabled).toBe(true);
    expect((singlePointButtons[2] as HTMLButtonElement).textContent).toContain('Löschen');
    expect((singlePointButtons[2] as HTMLButtonElement).getAttribute('aria-label')).toBe(
      'Coaching-Punkt 1 löschen',
    );
    (compiled.querySelector('.editor-coaching-points .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.editor-coaching-point')).toHaveLength(2);

    const textareas = compiled.querySelectorAll('.editor-coaching-point textarea');
    const addedPoint = textareas[1] as HTMLTextAreaElement;
    const defaultText = addedPoint.value;
    addedPoint.value = '   ';
    addedPoint.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(addedPoint.value).toBe(defaultText);
    expect(validationErrors).toContain('editor.coachingPointRequired');

    addedPoint.value = 'Look before receiving.';
    addedPoint.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.coachingPoints).toEqual([
      'Keep **moving**.',
      'Look before receiving.',
    ]);

    (
      compiled.querySelector(
        '.editor-coaching-point:last-child .coaching-point-actions button:first-child',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.coachingPoints).toEqual([
      'Look before receiving.',
      'Keep **moving**.',
    ]);

    (compiled.querySelector('.editor-coaching-point .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.coachingPoints).toEqual(['Keep **moving**.']);

    (compiled.querySelector('.editor-coaching-point .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.coachingPoints).toEqual([]);
    expect(compiled.querySelectorAll('.editor-coaching-point textarea')).toHaveLength(0);
    expect(compiled.querySelector('.editor-coaching-points .editor-hint')?.textContent).toContain(
      'Noch keine Coaching-Punkte',
    );
  });

  it('edits descriptions visually and saves emphasis and lists as Markdown', () => {
    const { fixture, store } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    openFirstDrill(fixture);
    const surface = compiled.querySelector('.markdown-editor-surface') as HTMLDivElement;

    expect(surface.querySelector('strong')?.textContent).toBe('follow your pass');
    expect(surface.textContent).not.toContain('**');

    surface.innerHTML =
      '<p>Pass <strong>quickly</strong> and <em>look</em>.</p><ul><li>Move</li></ul><ol><li>Observe</li></ol>';
    surface.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(store.trainingData()?.drills[0]?.descriptionMarkdown).toBe(
      'Pass **quickly** and *look*.\n\n- Move\n\n1. Observe',
    );
    expect(surface.querySelector('strong')?.textContent).toBe('quickly');
    expect(surface.querySelector('em')?.textContent).toBe('look');
    expect(surface.querySelector('ul li')?.textContent).toBe('Move');
    expect(surface.querySelector('ol li')?.textContent).toBe('Observe');
    expect(surface.textContent).not.toContain('**');
  });

  it('preserves the cursor position when a formatting button receives focus', () => {
    const { fixture } = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    openFirstDrill(fixture);

    const surface = compiled.querySelector('.markdown-editor-surface') as HTMLDivElement;
    const textNode = surface.querySelector('p')?.firstChild as Text;
    const range = document.createRange();
    range.setStart(textNode, 2);
    range.collapse(true);
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event('selectionchange'));

    const originalDescriptor = Object.getOwnPropertyDescriptor(document, 'execCommand');
    const execCommand = vi.fn(() => {
      expect(document.getSelection()?.anchorNode).toBe(textNode);
      expect(document.getSelection()?.anchorOffset).toBe(2);
      return true;
    });
    Object.defineProperty(document, 'execCommand', { configurable: true, value: execCommand });

    try {
      const bulletButton = compiled.querySelectorAll(
        '.markdown-editor-toolbar button',
      )[2] as HTMLButtonElement;
      bulletButton.focus();
      bulletButton.click();

      expect(execCommand).toHaveBeenCalledWith('insertUnorderedList');
    } finally {
      if (originalDescriptor) {
        Object.defineProperty(document, 'execCommand', originalDescriptor);
      } else {
        Reflect.deleteProperty(document, 'execCommand');
      }
    }
  });
});
