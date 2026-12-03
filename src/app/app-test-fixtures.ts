import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import deTranslations from '../../public/i18n/de.json';
import enTranslations from '../../public/i18n/en.json';
import { App } from './app';
import { trainingDatasetCatalog } from './training-data-test-fixtures';

export async function configureAppTestBed(): Promise<void> {
  await TestBed.configureTestingModule({
    imports: [App],
    providers: [
      provideHttpClient(),
      provideHttpClientTesting(),
      provideTranslateService({ fallbackLang: 'en' }),
    ],
  }).compileComponents();

  const translate = TestBed.inject(TranslateService);
  translate.setTranslation('de', deTranslations);
  translate.setTranslation('en', enTranslations);
  await firstValueFrom(translate.use('de'));
}

export async function createAppFixture(): Promise<ComponentFixture<App>> {
  const fixture = TestBed.createComponent(App);
  TestBed.inject(HttpTestingController)
    .expectOne('data/datasets.json')
    .flush(trainingDatasetCatalog);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
}

export function openEditorSection(
  fixture: ComponentFixture<App>,
  section: 'drills' | 'stages' | 'labels' | 'modifications',
): void {
  const compiled = fixture.nativeElement as HTMLElement;
  const sectionButton = compiled.querySelector(
    `.editor-section-card.${section}-section-card`,
  ) as HTMLButtonElement;
  sectionButton.click();
  fixture.detectChanges();
}

export function translationKeys(value: object, prefix = ''): string[] {
  return Object.entries(value)
    .flatMap(([key, child]) => {
      const path = prefix ? `${prefix}.${key}` : key;
      return typeof child === 'object' && child !== null && !Array.isArray(child)
        ? translationKeys(child, path)
        : [path];
    })
    .sort();
}
