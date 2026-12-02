import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import enTranslations from '../../public/i18n/en.json';
import { PrivacyPolicy } from './privacy-policy';

describe('PrivacyPolicy', () => {
  let fixture: ComponentFixture<PrivacyPolicy>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PrivacyPolicy],
      providers: [provideTranslateService({ fallbackLang: 'en' })],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', enTranslations);
    await firstValueFrom(translate.use('en'));

    fixture = TestBed.createComponent(PrivacyPolicy);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('starts the data-processing section with its list instead of repeating its heading', () => {
    const headings = [...(fixture.nativeElement as HTMLElement).querySelectorAll('h2')];
    const heading = headings.find((item) => item.textContent?.includes('Data Processing'));

    expect(heading?.nextElementSibling?.tagName).toBe('UL');
    expect(heading?.nextElementSibling?.querySelectorAll('li')).toHaveLength(3);
  });
});
