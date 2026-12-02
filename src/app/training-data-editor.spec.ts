import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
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
    (
      compiled.querySelector(`.label-list-item[aria-label="${label}"]`) as HTMLButtonElement
    ).click();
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

  it('retargets the drill label filter when deleting its label', () => {
    const fixture = createEditorFixture();
    const compiled = fixture.nativeElement as HTMLElement;

    openEditorSection(fixture, 'drills');
    const labelFilter = compiled.querySelectorAll(
      '.editor-browser-filters select',
    )[1] as HTMLSelectElement;
    labelFilter.value = 'passing';
    labelFilter.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    (
      compiled.querySelector(
        '.editor-browser-page .editor-page-heading button',
      ) as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    openEditorSection(fixture, 'labels');
    selectLabel(fixture, 'Passing');
    (compiled.querySelector('.label-detail-card .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const reassignment = compiled.querySelector('.label-delete-panel select') as HTMLSelectElement;
    reassignment.value = 'u11';
    reassignment.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (compiled.querySelector('.label-delete-actions .delete-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    (
      compiled.querySelector('.label-manager-page .editor-page-heading button') as HTMLButtonElement
    ).click();
    fixture.detectChanges();
    openEditorSection(fixture, 'drills');

    expect(
      (compiled.querySelectorAll('.editor-browser-filters select')[1] as HTMLSelectElement).value,
    ).toBe('u11');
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
});
