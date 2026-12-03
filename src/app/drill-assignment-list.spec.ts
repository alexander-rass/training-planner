import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { DrillAssignmentList } from './drill-assignment-list';

describe('DrillAssignmentList', () => {
  let fixture: ComponentFixture<DrillAssignmentList>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DrillAssignmentList],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('de', deTranslations);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('de'));
  });

  function render(
    overrides: Partial<{
      assignedItems: readonly { id: string; label: string }[];
      availableItems: readonly { id: string; label: string }[];
      pickerOpen: boolean;
      catalogItemCount: number;
      hasUnassignedItems: boolean;
    }> = {},
  ): HTMLElement {
    fixture = TestBed.createComponent(DrillAssignmentList);
    fixture.componentRef.setInput('legend', 'Labels');
    fixture.componentRef.setInput(
      'assignedItems',
      overrides.assignedItems ?? [{ id: 'label-1', label: 'U11' }],
    );
    fixture.componentRef.setInput(
      'availableItems',
      overrides.availableItems ?? [{ id: 'label-2', label: 'Passing' }],
    );
    fixture.componentRef.setInput('searchLabel', 'Labels durchsuchen');
    fixture.componentRef.setInput('noAssignedMessage', 'No assigned labels');
    fixture.componentRef.setInput('noCatalogItemsMessage', 'No labels');
    fixture.componentRef.setInput('noSearchMatchesMessage', 'No matches');
    fixture.componentRef.setInput('addMessage', 'Add label');
    fixture.componentRef.setInput('closeMessage', 'Close');
    fixture.componentRef.setInput('addAriaMessage', 'editor.addLabelToDrillAria');
    fixture.componentRef.setInput('removeAriaMessage', 'editor.removeLabelFromDrillAria');
    fixture.componentRef.setInput('pickerId', 'label-assignment-picker');
    fixture.componentRef.setInput('pickerOpen', overrides.pickerOpen ?? false);
    fixture.componentRef.setInput('searchQuery', '');
    fixture.componentRef.setInput('catalogItemCount', overrides.catalogItemCount ?? 2);
    fixture.componentRef.setInput('hasUnassignedItems', overrides.hasUnassignedItems ?? true);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('renders assigned items and emits remove and picker actions', () => {
    const element = render();
    const removed: string[] = [];
    fixture.componentInstance.itemRemove.subscribe((id) => removed.push(id));

    (element.querySelector('.drill-assignment-row button') as HTMLButtonElement).click();
    expect(removed).toEqual(['label-1']);
  });

  it('renders the picker, searches, and emits add actions', () => {
    const element = render({ pickerOpen: true });
    const added: string[] = [];
    fixture.componentInstance.itemAdd.subscribe((id) => added.push(id));

    expect(element.querySelectorAll('.drill-assignment-option')).toHaveLength(1);
    (element.querySelector('.drill-assignment-option button') as HTMLButtonElement).click();
    expect(added).toEqual(['label-2']);

    const search = element.querySelector('input[type="search"]') as HTMLInputElement;
    const queries: string[] = [];
    fixture.componentInstance.searchQueryChange.subscribe((query) => queries.push(query));
    search.value = 'pass';
    search.dispatchEvent(new Event('input'));
    expect(queries).toEqual(['pass']);
  });

  it('shows the catalog and search empty states', () => {
    const noCatalog = render({
      pickerOpen: true,
      catalogItemCount: 0,
      availableItems: [],
    });
    expect(noCatalog.textContent).toContain('No labels');

    const noMatches = render({
      pickerOpen: true,
      availableItems: [],
      hasUnassignedItems: true,
    });
    expect(noMatches.textContent).toContain('No matches');

    const allAssigned = render({
      pickerOpen: true,
      availableItems: [],
      hasUnassignedItems: false,
    });
    expect(allAssigned.textContent).toContain('Alle verfügbaren Einträge');
  });
});
