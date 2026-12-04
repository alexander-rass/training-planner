import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { TrainingDataStore } from './training-data-store';
import { trainingDataJson } from './training-data-test-fixtures';
import { TrainingPlanView } from './training-plan-view';

describe('TrainingPlanView', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TrainingPlanView],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function createPlanFixture(contents = trainingDataJson) {
    TestBed.inject(TrainingDataStore).load(contents);
    const fixture = TestBed.createComponent(TrainingPlanView);
    fixture.componentRef.setInput('resetToken', 1);
    fixture.detectChanges();
    return fixture;
  }

  it('filters drill choices by labels, formats drill content, and resizes plan slots', () => {
    const fixture = createPlanFixture();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelectorAll('.slot')).toHaveLength(1);
    expect(compiled.querySelector('.stage h2')?.textContent).toContain('Warm-up');

    (compiled.querySelector('.additional-filters .filter-chip') as HTMLButtonElement).click();
    fixture.detectChanges();

    const drillSelect = compiled.querySelector('.slot .select-control select') as HTMLSelectElement;
    expect(drillSelect.querySelectorAll('option')).toHaveLength(2);
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(drillSelect.value).toBe('drill-001');
    expect(compiled.querySelector('.description')?.textContent).toContain(
      'Pass and follow your pass.',
    );
    expect(compiled.querySelector('.description strong')?.textContent).toBe('follow your pass');
    expect(compiled.querySelector('.description')?.textContent).not.toContain('**');
    expect(compiled.querySelector('.coaching-points h4')?.textContent).toBe('Coaching-Punkte');
    expect(compiled.querySelector('.coaching-points li')?.textContent).toContain('Keep moving.');

    const modificationSelect = compiled.querySelector('.modifications select') as HTMLSelectElement;
    modificationSelect.value = 'line';
    modificationSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const messagePreview = compiled.querySelector('.message-preview') as HTMLElement;
    expect(messagePreview.textContent).toContain('Warm-up');
    expect(messagePreview.textContent).toContain('Passing for U11');
    expect(messagePreview.textContent).toContain('Coaching-Punkte');
    expect(messagePreview.textContent).toContain('Keep moving.');
    expect(messagePreview.textContent).toContain('Player selection: Stand in line');
    expect(messagePreview.textContent).not.toContain('*');
    expect(messagePreview.querySelector('h2')?.textContent).toBe('Warm-up');
    expect(messagePreview.querySelector('ul ul')).not.toBeNull();

    const countInput = compiled.querySelector('.count-control input') as HTMLInputElement;
    countInput.value = '0';
    countInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelector('.slot')).toBeNull();
    expect((compiled.querySelector('.share .copy-button') as HTMLButtonElement).disabled).toBe(
      false,
    );
  });

  it('previews attached drill images in planning mode', () => {
    const data = JSON.parse(trainingDataJson) as {
      drills: Array<Record<string, unknown>>;
    };
    data.drills[0] = {
      ...data.drills[0],
      images: [{ id: 'photo-1', mimeType: 'image/jpeg', base64: '/9j/AA==' }],
    };
    const fixture = createPlanFixture(JSON.stringify(data));
    const compiled = fixture.nativeElement as HTMLElement;
    const drillSelect = compiled.querySelector('.slot .select-control select') as HTMLSelectElement;
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const image = compiled.querySelector('.drill-image-gallery img') as HTMLImageElement;
    expect(image.getAttribute('src')).toBe('data:image/jpeg;base64,/9j/AA==');
    expect(image.alt).toContain('Passing for U11');
    expect(compiled.querySelectorAll('.share-image-item')).toHaveLength(1);
    expect(compiled.querySelector('.share-image-item a')?.getAttribute('download')).toBe(
      'drill-1-passing-for-u11-image-1-of-1.jpg',
    );
    expect(compiled.querySelector('.share-images [role="status"]')?.textContent).toContain(
      'Das Teilen von Bildern wird hier nicht unterstützt.',
    );

    const countInput = compiled.querySelector('.count-control input') as HTMLInputElement;
    countInput.value = '2';
    countInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const secondDrillSelect = compiled.querySelectorAll('.slot .select-control select')[1];
    if (!(secondDrillSelect instanceof HTMLSelectElement)) {
      throw new Error('Expected a second drill selection control.');
    }
    secondDrillSelect.value = 'drill-001';
    secondDrillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.share-image-item')).toHaveLength(1);
  });

  it('reassigns selected plan options when a modification is reassigned', () => {
    const fixture = createPlanFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const drillSelect = compiled.querySelector('.slot .select-control select') as HTMLSelectElement;
    drillSelect.value = 'drill-001';
    drillSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const optionSelect = compiled.querySelector('.modifications select') as HTMLSelectElement;
    optionSelect.value = 'line';
    optionSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(optionSelect.value).toBe('line');

    const store = TestBed.inject(TrainingDataStore);
    const validationError = store.applyChange((current) => ({
      ...current,
      catalog: {
        ...current.catalog,
        modifications: [
          {
            id: 'player-layout',
            label: 'Player layout',
            type: 'single-select',
            options: [{ id: 'circle', label: 'Circle' }],
          },
        ],
      },
      drills: current.drills.map((drill) =>
        drill.id === 'drill-001' ? { ...drill, modificationIds: ['player-layout'] } : drill,
      ),
    }));
    expect(validationError).toBeNull();

    fixture.componentRef.setInput('modificationSelectionMapping', {
      'player-selection': {
        targetModificationId: 'player-layout',
        optionIds: { line: 'circle' },
      },
    });
    fixture.componentRef.setInput('dataChangeToken', 1);
    fixture.detectChanges();

    const reassignedSelect = compiled.querySelector('.modifications select') as HTMLSelectElement;
    expect(reassignedSelect.value).toBe('circle');
    expect(compiled.querySelector('.message-preview')?.textContent).toContain(
      'Player layout: Circle',
    );
  });

  it('limits plan slots to 100 per stage', () => {
    const fixture = createPlanFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const countInput = compiled.querySelector('.count-control input') as HTMLInputElement;

    expect(countInput.max).toBe('100');
    countInput.value = '101';
    countInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(countInput.value).toBe('1');
    expect(compiled.querySelectorAll('.slot')).toHaveLength(1);
    expect(compiled.querySelector('.message.error')?.textContent).toContain('100');

    countInput.value = '100';
    countInput.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.slot')).toHaveLength(100);
  });

  it('keeps a stage visible without slots when its default drill count becomes zero', () => {
    const fixture = createPlanFixture();
    const compiled = fixture.nativeElement as HTMLElement;
    const store = TestBed.inject(TrainingDataStore);

    expect(compiled.querySelectorAll('.slot')).toHaveLength(1);
    expect(
      store.applyChange((current) => ({
        ...current,
        catalog: {
          ...current.catalog,
          stages: current.catalog.stages.map((stage) => ({
            ...stage,
            defaultDrillCount: 0,
          })),
        },
      })),
    ).toBeNull();

    fixture.componentRef.setInput('dataChangeToken', 1);
    fixture.detectChanges();

    expect(compiled.querySelector('.stage h2')?.textContent).toContain('Warm-up');
    expect((compiled.querySelector('.count-control input') as HTMLInputElement).value).toBe('0');
    expect(compiled.querySelectorAll('.slot')).toHaveLength(0);
    expect(compiled.querySelector('.empty-stage')).not.toBeNull();
  });
});
