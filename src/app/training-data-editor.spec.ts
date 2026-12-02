import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { vi } from 'vitest';
import { markdownFromEditableContent } from './markdown-description-editor';
import { TrainingDataEditor } from './training-data-editor';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingDataStore } from './training-data-store';

describe('TrainingDataEditor', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrainingDataEditor],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function createEditorFixture() {
    TestBed.inject(TrainingDataStore).load(trainingDataJson);
    const fixture = TestBed.createComponent(TrainingDataEditor);
    fixture.componentRef.setInput('isEditing', true);
    fixture.componentRef.setInput('resetToken', 1);
    fixture.detectChanges();
    return fixture;
  }

  function openEditorSection(
    fixture: ComponentFixture<TrainingDataEditor>,
    section: 'drills' | 'stages' | 'labels' | 'modifications',
  ) {
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector(`.${section}-section-card`) as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  function selectModification(fixture: ComponentFixture<TrainingDataEditor>, label: string): void {
    const compiled = fixture.nativeElement as HTMLElement;
    (
      compiled.querySelector(`.modification-list-item[aria-label="${label}"]`) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
  }

  function selectLabel(fixture: ComponentFixture<TrainingDataEditor>, label: string): void {
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector(`.label-list-item[aria-label="${label}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  it('presents editing areas separately and navigates back to the hub', () => {
    const fixture = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelectorAll('.editor-section-card')).toHaveLength(4);
    expect(compiled.querySelector('.stage-manager-page')).toBeNull();
    expect(compiled.querySelector('.editor-browser-page')).toBeNull();

    openEditorSection(fixture, 'stages');
    expect(compiled.querySelector('.stage-manager-page')).not.toBeNull();
    expect(compiled.querySelector('.editor-browser-page')).toBeNull();
    (
      compiled.querySelector('.stage-manager-page .editor-page-heading button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    openEditorSection(fixture, 'labels');
    expect(compiled.querySelector('.label-manager-page')).not.toBeNull();
    expect(compiled.querySelector('.stage-manager-page')).toBeNull();
    expect(compiled.querySelector('.label-detail-card')).toBeNull();
    selectLabel(fixture, 'U11');
    expect(compiled.querySelector('.label-detail-card')).not.toBeNull();
    (compiled.querySelector('.label-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-detail-card')).toBeNull();
    (
      compiled.querySelector('.label-manager-page .editor-page-heading button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    openEditorSection(fixture, 'modifications');
    expect(compiled.querySelector('.modification-manager-page')).not.toBeNull();
    expect(compiled.querySelector('.modification-detail-page')).toBeNull();
    expect(compiled.querySelector('.modification-options')).toBeNull();
    selectModification(fixture, 'Player selection');
    expect(compiled.querySelector('.modification-detail-page')).not.toBeNull();
    expect(compiled.querySelector('.modification-options')).not.toBeNull();
    (compiled.querySelector('.modification-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.modification-detail-page')).toBeNull();
    (
      compiled.querySelector(
        '.modification-manager-page .editor-page-heading button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    openEditorSection(fixture, 'drills');
    expect(compiled.querySelector('.editor-browser-page')).not.toBeNull();
    expect(compiled.querySelector('.stage-manager-page')).toBeNull();
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    (
      compiled.querySelector('.editor-page-navigation button:last-child') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.editor-section-card')).toHaveLength(4);
    expect(compiled.querySelector('.editor-form')).toBeNull();
  });

  it('edits the dataset name and restores it when the input is blank', () => {
    const fixture = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const nameInput = compiled.querySelector('.dataset-name-field input') as HTMLInputElement;
    const store = TestBed.inject(TrainingDataStore);

    nameInput.value = '  Team U11  ';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(store.trainingData()?.name).toBe('Team U11');
    expect(store.hasUnsavedChanges()).toBe(true);

    nameInput.value = '  ';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(nameInput.value).toBe('Team U11');
    expect(store.trainingData()?.name).toBe('Team U11');
    expect(compiled.querySelector('.data-editor .message.error')?.textContent).toContain(
      'darf nicht leer sein',
    );
  });

  it('searches modifications in the list and shows options only after selection', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'modifications');
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelectorAll('.modification-list-item')).toHaveLength(1);
    expect(compiled.querySelector('.modification-options')).toBeNull();

    const search = compiled.querySelector(
      '.modification-browser-controls input[type="search"]',
    ) as HTMLInputElement;
    search.value = 'selection';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.modification-list-item')).toHaveLength(1);

    search.value = 'not found';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.modification-list-item')).toHaveLength(0);
    expect(compiled.querySelector('.modification-list')?.textContent).toContain(
      'Keine Anpassung passt zu dieser Suche',
    );

    search.value = '';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    selectModification(fixture, 'Player selection');
    expect(
      compiled.querySelector('.modification-editor-row[aria-label="Player selection"]'),
    ).not.toBeNull();
    expect(compiled.querySelectorAll('.modification-option-row')).toHaveLength(1);
  });

  it('creates, renames, and manages main-filter labels', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'labels');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);

    const search = compiled.querySelector(
      '.label-manager-page app-search-field input',
    ) as HTMLInputElement;
    search.value = 'u11';
    search.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (compiled.querySelector('.label-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.catalog.labels).toHaveLength(3);
    expect(compiled.querySelector('.label-detail-card')).not.toBeNull();

    const nameInput = compiled.querySelector(
      '.label-detail-card input[type="text"]',
    ) as HTMLInputElement;
    nameInput.value = 'Finishing';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(
      store.trainingData()?.catalog.labels.find((label) => label.id === 'new-label')?.label,
    ).toBe('Finishing');

    const mainFilterCheckbox = compiled.querySelector(
      '.label-detail-card input[type="checkbox"]',
    ) as HTMLInputElement;
    mainFilterCheckbox.click();
    fixture.detectChanges();
    expect(store.trainingData()?.catalog.mainFilterLabelIds).toContain('new-label');
    mainFilterCheckbox.click();
    fixture.detectChanges();
    expect(store.trainingData()?.catalog.mainFilterLabelIds).not.toContain('new-label');

    nameInput.value = '  ';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(nameInput.value).toBe('Finishing');
    expect(compiled.querySelector('.data-editor .message.error')?.textContent).toContain(
      'darf nicht leer sein',
    );

    (compiled.querySelector('.label-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      (compiled.querySelector('.label-manager-page app-search-field input') as HTMLInputElement)
        .value,
    ).toBe('');
    expect(compiled.querySelector('.label-list-item[aria-label="Finishing"]')).not.toBeNull();
    selectLabel(fixture, 'Finishing');
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel')?.textContent).toContain(
      'keiner Übung und keinem Hauptfilter zugeordnet',
    );
    expect(compiled.querySelector('.label-delete-panel select')).toBeNull();
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.catalog.labels.some((label) => label.id === 'new-label')).toBe(
      false,
    );
  });

  it('searches labels in the label manager', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'labels');
    const compiled = fixture.nativeElement as HTMLElement;
    const search = compiled.querySelector(
      '.label-manager-page app-search-field input',
    ) as HTMLInputElement;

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
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'labels');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);

    selectLabel(fixture, 'Passing');
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel [role="alert"]')?.textContent).toContain(
      '2 Übungen',
    );
    expect(compiled.querySelectorAll('.label-delete-panel li')).toHaveLength(2);
    expect(compiled.querySelectorAll('.label-delete-panel [role="alert"]')).toHaveLength(2);
    expect(store.trainingData()?.catalog.labels.some((label) => label.id === 'passing')).toBe(true);

    (compiled.querySelector('.label-delete-actions .text-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.label-delete-panel')).toBeNull();
    expect(store.trainingData()?.catalog.labels.some((label) => label.id === 'passing')).toBe(true);

    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const reassignment = compiled.querySelector('.label-delete-panel select') as HTMLSelectElement;
    reassignment.value = 'u11';
    reassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const data = store.trainingData();
    expect(data?.catalog.labels.map((label) => label.id)).toEqual(['u11']);
    expect(data?.catalog.mainFilterLabelIds).toEqual(['u11']);
    expect(data?.drills.map((drill) => drill.labelIds)).toEqual([['u11'], ['u11']]);
    expect(compiled.querySelector('.label-delete-panel')).toBeNull();

    selectLabel(fixture, 'U11');
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('.label-delete-panel select') as HTMLSelectElement).value).toBe(
      '',
    );
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.catalog.labels).toEqual([]);
    expect(store.trainingData()?.catalog.mainFilterLabelIds).toEqual([]);
    expect(store.trainingData()?.drills.map((drill) => drill.labelIds)).toEqual([[], []]);
  });

  it('shows only two drill examples when many drills use a label', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'labels');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);
    const data = store.trainingData();
    if (!data?.drills[0]) {
      throw new Error('The test training data must contain a drill.');
    }

    const firstDrill = data.drills[0];
    const error = store.applyChange((current) => ({
      ...current,
      drills: [
        ...current.drills,
        ...Array.from({ length: 3 }, (_, index) => ({
          ...firstDrill,
          id: `label-extra-drill-${index + 1}`,
          title: `Label extra drill ${index + 1}`,
        })),
      ],
    }));
    expect(error).toBeNull();
    fixture.detectChanges();

    selectLabel(fixture, 'Passing');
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

  it('searches for and adds or removes labels and modifications in drill details', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);
    const drillChoices = compiled.querySelectorAll('.editor-drill-choice');
    expect(drillChoices[1]?.textContent).toContain('Passing drill');
    (drillChoices[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    const labelGroup = compiled.querySelector('.drill-label-assignments') as HTMLElement;
    const addLabels = labelGroup.querySelector('.copy-button') as HTMLButtonElement;
    addLabels.click();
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

    const u11RemoveButton = labelGroup.querySelector(
      '.drill-assignment-row button[aria-label*="U11"]',
    ) as HTMLButtonElement;
    u11RemoveButton.click();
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

    const modificationRemoveButton = modificationGroup.querySelector(
      '.drill-assignment-row button[aria-label*="Player selection"]',
    ) as HTMLButtonElement;
    modificationRemoveButton.click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.drills.find((drill) => drill.id === 'drill-002')?.modificationIds,
    ).toEqual([]);
  });

  it('creates and edits modifications, options, and drill availability', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'modifications');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);
    let optionSelectionMapping: unknown;
    fixture.componentInstance.dataChanged.subscribe((mapping) => {
      if (mapping) {
        optionSelectionMapping = mapping;
      }
    });

    (compiled.querySelector('.modification-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    let modification = store
      .trainingData()
      ?.catalog.modifications.find((candidate) => candidate.id === 'new-modification');
    expect(modification).toMatchObject({
      label: 'Neue Anpassung',
      type: 'single-select',
      options: [{ id: 'new-option', label: 'Neue Option' }],
    });

    const nameInput = compiled.querySelector(
      '.modification-editor-row[aria-label="Neue Anpassung"] .modification-editor-fields input',
    ) as HTMLInputElement;
    nameInput.value = 'Intensity';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const row = compiled.querySelector(
      '.modification-editor-row[aria-label="Intensity"]',
    ) as HTMLElement;

    (row.querySelector('.modification-options > button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(row.querySelectorAll('.modification-option-row')).toHaveLength(2);
    const optionInputs = row.querySelectorAll('.modification-option-row input');
    (optionInputs[1] as HTMLInputElement).value = 'Fast';
    optionInputs[1]?.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    modification = store
      .trainingData()
      ?.catalog.modifications.find((candidate) => candidate.id === 'new-modification');
    expect(modification?.options.map((option) => option.label)).toEqual(['Neue Option', 'Fast']);

    const secondOptionRow = row.querySelectorAll('.modification-option-row')[1] as HTMLElement;
    (secondOptionRow.querySelector('.delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const optionDeletePanel = row.querySelector('.modification-delete-panel') as HTMLElement;
    const optionReassignment = optionDeletePanel.querySelector('select') as HTMLSelectElement;
    optionReassignment.value = 'new-option';
    optionReassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (
      optionDeletePanel.querySelector(
        '.modification-delete-actions .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      store
        .trainingData()
        ?.catalog.modifications.find((candidate) => candidate.id === 'new-modification')
        ?.options.map((option) => option.id),
    ).toEqual(['new-option']);
    expect(optionSelectionMapping).toEqual({
      'new-modification': {
        targetModificationId: 'new-modification',
        optionIds: { 'new-option-2': 'new-option' },
      },
    });

    const availability = row.querySelectorAll('.modification-drill-list input');
    expect((availability[0] as HTMLInputElement).checked).toBe(false);
    (availability[0] as HTMLInputElement).click();
    fixture.detectChanges();
    expect(store.trainingData()?.drills[0]?.modificationIds).toContain('new-modification');
    expect(store.trainingData()?.drills[1]?.modificationIds).not.toContain('new-modification');

    nameInput.value = '  ';
    nameInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(nameInput.value).toBe('Intensity');
    expect(compiled.querySelector('.data-editor .message.error')?.textContent).toContain(
      'darf nicht leer sein',
    );
  });

  it('warns before deleting a used modification and supports option-mapped reassignment', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'modifications');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);
    let emittedMapping: unknown;
    fixture.componentInstance.dataChanged.subscribe((mapping) => {
      if (mapping) {
        emittedMapping = mapping;
      }
    });

    (compiled.querySelector('.modification-manager .copy-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.modification-back-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    selectModification(fixture, 'Player selection');
    expect(
      store.applyChange((current) => ({
        ...current,
        catalog: {
          ...current.catalog,
          modifications: current.catalog.modifications.map((modification) =>
            modification.id === 'player-selection'
              ? {
                  ...modification,
                  options: [
                    ...modification.options,
                    ...Array.from({ length: 4 }, (_, index) => ({
                      id: `selection-${index + 1}`,
                      label: `Selection ${index + 1}`,
                    })),
                  ],
                }
              : modification,
          ),
        },
      })),
    ).toBeNull();
    fixture.detectChanges();
    const sourceRow = compiled.querySelector(
      '.modification-editor-row[aria-label="Player selection"]',
    ) as HTMLElement;
    (sourceRow.querySelector('.delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(
      compiled.querySelector('.modification-delete-panel [role="alert"]')?.textContent,
    ).toContain('1 Übungen');
    expect(compiled.querySelector('.modification-delete-panel')?.textContent).toContain(
      'Passing for U11',
    );
    const rowChildren = Array.from(sourceRow.children);
    expect(rowChildren.indexOf(compiled.querySelector('.modification-delete-panel')!)).toBeLessThan(
      rowChildren.indexOf(compiled.querySelector('.modification-options')!),
    );
    (
      compiled.querySelector('.modification-delete-actions .text-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    expect(
      store.trainingData()?.catalog.modifications.some((item) => item.id === 'player-selection'),
    ).toBe(true);

    (
      compiled.querySelector(
        '.modification-editor-row[aria-label="Player selection"] .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    const deletePanel = compiled.querySelector('.modification-delete-panel') as HTMLElement;
    const reassignment = deletePanel.querySelector('select') as HTMLSelectElement;
    reassignment.value = 'new-modification';
    reassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const optionMapping = deletePanel.querySelector(
      '.modification-option-mappings select',
    ) as HTMLSelectElement;
    optionMapping.value = 'new-option';
    optionMapping.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (
      deletePanel.querySelector('.modification-delete-actions .delete-button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(store.trainingData()?.catalog.modifications.map((item) => item.id)).toEqual([
      'new-modification',
    ]);
    expect(store.trainingData()?.drills[0]?.modificationIds).toEqual(['new-modification']);
    expect(store.trainingData()?.drills[1]?.modificationIds).toEqual([]);
    expect(emittedMapping).toEqual({
      'player-selection': {
        targetModificationId: 'new-modification',
        optionIds: { line: 'new-option' },
      },
    });
    expect(compiled.querySelector('.modification-delete-panel')).toBeNull();
  });

  it('shows a usage count and two examples when many drills use a modification', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'modifications');
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);
    const firstDrill = store.trainingData()?.drills[0];
    if (!firstDrill) {
      throw new Error('The test training data must contain a drill.');
    }

    expect(
      store.applyChange((current) => ({
        ...current,
        drills: [
          ...current.drills,
          ...Array.from({ length: 4 }, (_, index) => ({
            ...firstDrill,
            id: `modification-extra-drill-${index + 1}`,
            title: `Extra drill ${index + 1}`,
          })),
        ],
      })),
    ).toBeNull();
    fixture.detectChanges();
    selectModification(fixture, 'Player selection');

    (
      compiled.querySelector(
        '.modification-editor-row[aria-label="Player selection"] .delete-button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();

    expect(
      compiled.querySelector('.modification-delete-panel [role="alert"]')?.textContent,
    ).toContain('5 Übungen');
    expect(compiled.querySelectorAll('.modification-delete-panel li')).toHaveLength(2);
    expect(compiled.querySelector('.modification-delete-panel')?.textContent).not.toContain(
      'Extra drill 2',
    );
  });

  it('searches and filters drills while preserving filters when returning from drill details', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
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

  it('rejects invalid title edits with actionable feedback and keeps valid data', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const titleInput = compiled.querySelector(
      '.editor-form .editor-field input',
    ) as HTMLInputElement;
    titleInput.value = '   ';
    titleInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(titleInput.value).toBe('Passing for U11');
    expect(compiled.querySelector('.data-editor .message.error')?.textContent).toContain(
      'Der Übungstitel darf nicht leer sein',
    );
    expect(compiled.querySelector('.unsaved-status')).toBeNull();
    expect(TestBed.inject(TrainingDataStore).hasUnsavedChanges()).toBe(false);
  });

  it('adds, edits, reorders, and deletes coaching points while rejecting blank text', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();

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
    expect(compiled.querySelector('.data-editor .message.error')?.textContent).toContain(
      'darf nicht leer sein',
    );

    addedPoint.value = 'Look before receiving.';
    addedPoint.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(TestBed.inject(TrainingDataStore).trainingData()?.drills[0]?.coachingPoints).toEqual([
      'Keep **moving**.',
      'Look before receiving.',
    ]);

    const moveEarlier = compiled.querySelector(
      '.editor-coaching-point:last-child .coaching-point-actions button:first-child',
    ) as HTMLButtonElement;
    moveEarlier.click();
    fixture.detectChanges();
    expect(TestBed.inject(TrainingDataStore).trainingData()?.drills[0]?.coachingPoints).toEqual([
      'Look before receiving.',
      'Keep **moving**.',
    ]);

    (compiled.querySelector('.editor-coaching-point .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(TestBed.inject(TrainingDataStore).trainingData()?.drills[0]?.coachingPoints).toEqual([
      'Keep **moving**.',
    ]);

    (compiled.querySelector('.editor-coaching-point .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(TestBed.inject(TrainingDataStore).trainingData()?.drills[0]?.coachingPoints).toEqual([]);
    expect(compiled.querySelectorAll('.editor-coaching-point textarea')).toHaveLength(0);
    expect(compiled.querySelector('.editor-coaching-points .editor-hint')?.textContent).toContain(
      'Noch keine Coaching-Punkte',
    );
  });

  it('edits descriptions visually and saves emphasis and lists as Markdown', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();
    const surface = compiled.querySelector('.markdown-editor-surface') as HTMLDivElement;

    expect(surface.querySelector('strong')?.textContent).toBe('follow your pass');
    expect(surface.textContent).not.toContain('**');

    surface.innerHTML =
      '<p>Pass <strong>quickly</strong> and <em>look</em>.</p><ul><li>Move</li></ul><ol><li>Observe</li></ol>';
    surface.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(TestBed.inject(TrainingDataStore).trainingData()?.drills[0]?.descriptionMarkdown).toBe(
      'Pass **quickly** and *look*.\n\n- Move\n\n1. Observe',
    );
    expect(surface.querySelector('strong')?.textContent).toBe('quickly');
    expect(surface.querySelector('em')?.textContent).toBe('look');
    expect(surface.querySelector('ul li')?.textContent).toBe('Move');
    expect(surface.querySelector('ol li')?.textContent).toBe('Observe');
    expect(surface.textContent).not.toContain('**');
  });

  it('escapes Markdown syntax typed as ordinary text', () => {
    const editable = document.createElement('div');
    editable.textContent =
      'Literal **stars** and _underscores_.\n1. not a list\n- not a bullet\n# not a heading\n![image](url)';

    expect(markdownFromEditableContent(editable)).toBe(
      'Literal \\*\\*stars\\*\\* and \\_underscores\\_.\n1\\. not a list\n\\- not a bullet\n\\# not a heading\n\\!\\[image\\]\\(url\\)',
    );
  });

  it('preserves the cursor position when a formatting button receives focus', () => {
    const fixture = createEditorFixture();
    openEditorSection(fixture, 'drills');
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.editor-drill-choice') as HTMLButtonElement).click();
    fixture.detectChanges();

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

  it('preserves emphasis when the browser uses styled spans', () => {
    const editable = document.createElement('div');
    editable.innerHTML =
      '<span style="font-weight: 700">Bold</span> <span style="font-style: italic">italic</span>';

    expect(markdownFromEditableContent(editable)).toBe('**Bold** *italic*');
  });
});
