import { Component, effect, inject, signal } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { TrainingDataEditor } from './training-data-editor';
import { TrainingPlanView } from './training-plan-view';
import { TrainingDataValidationError } from './training-data';
import { createJsonDownloadPayload } from './training-data-download';
import { ModificationSelectionMapping } from './training-plan';
import { TrainingDataSource } from './training-data-source';
import { TrainingDataStore } from './training-data-store';
import { TranslationMessage } from './translation-message';
import { PrivacyPolicy } from './privacy-policy';
import packageMetadata from '../../package.json';

@Component({
  selector: 'app-root',
  imports: [TrainingDataEditor, TrainingPlanView, TranslatePipe, PrivacyPolicy],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App {
  protected readonly appVersion = packageMetadata.version;
  protected readonly repositoryUrl = 'https://github.com/alexander-rass/training-planner';
  private readonly translate = inject(TranslateService);
  private readonly trainingDataStore = inject(TrainingDataStore);
  protected readonly dataSource = inject(TrainingDataSource);
  private readonly translatedDocumentTitle = this.translate.translate('app.documentTitle');

  protected readonly trainingData = this.trainingDataStore.trainingData;
  protected readonly hasUnsavedChanges = this.trainingDataStore.hasUnsavedChanges;
  protected readonly isEditingData = signal(false);
  protected readonly planDataChangeToken = signal(0);
  protected readonly modificationSelectionMapping = signal<ModificationSelectionMapping | null>(
    null,
  );
  protected readonly currentLanguage = this.translate.currentLang;
  protected readonly languageError = signal<TranslationMessage | null>(null);
  protected readonly downloadError = signal<TranslationMessage | null>(null);
  protected readonly downloadNotice = signal<TranslationMessage | null>(null);
  protected showPrivacyPolicy = signal(false);
  private readonly translatedPrivacyPolicyTitle = this.translate.translate('privacyPolicy.heading');

  constructor() {
    effect(() => {
      const title = this.showPrivacyPolicy()
        ? this.translatedPrivacyPolicyTitle()
        : this.translatedDocumentTitle();
      const language = this.currentLanguage();
      if (typeof document !== 'undefined') {
        if (typeof title === 'string') {
          document.title = title;
        }
        document.documentElement.lang = language ?? 'de';
      }
    });
    effect(() => {
      this.dataSource.dataRevision();
      this.isEditingData.set(this.dataSource.isNewDataset());
      this.downloadError.set(null);
      this.downloadNotice.set(null);
    });
  }

  protected toggleDataEditor(): void {
    this.isEditingData.update((editing) => !editing);
  }

  protected onTrainingDataEdited(mapping?: ModificationSelectionMapping): void {
    this.modificationSelectionMapping.set(mapping ?? null);
    this.planDataChangeToken.update((token) => token + 1);
    this.downloadError.set(null);
    this.downloadNotice.set(null);
  }

  protected onLanguageSelected(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const language = select.value;
    if (language !== 'de' && language !== 'en') {
      select.value = this.currentLanguage() ?? 'de';
      return;
    }

    this.languageError.set(null);
    this.translate.use(language).subscribe({
      error: () => {
        this.languageError.set({ key: 'language.loadFailed', params: { language } });
        select.value = this.currentLanguage() ?? 'de';
      },
    });
  }

  protected downloadJsonCopy(): void {
    this.downloadError.set(null);
    this.downloadNotice.set(null);
    const data = this.trainingData();
    if (!data) {
      return;
    }

    let sourceContent: string;
    try {
      sourceContent = this.trainingDataStore.exportContent();
    } catch (error) {
      if (!(error instanceof TrainingDataValidationError)) {
        throw error;
      }
      this.downloadError.set({
        key: 'editor.exportValidationFailed',
        detail: {
          key: error.translationKey,
          params: error.params,
        },
      });
      return;
    }
    if (typeof document === 'undefined' || typeof URL.createObjectURL !== 'function') {
      this.downloadError.set({ key: 'errors.downloadUnavailable' });
      return;
    }

    const payload = createJsonDownloadPayload(data.name, sourceContent);
    let objectUrl: string | null = null;
    let link: HTMLAnchorElement | null = null;

    try {
      objectUrl = URL.createObjectURL(
        new Blob([payload.content], { type: 'application/json;charset=utf-8' }),
      );
      link = document.createElement('a');
      link.href = objectUrl;
      link.download = payload.fileName;
      link.hidden = true;
      document.body.appendChild(link);
      link.click();
      this.downloadNotice.set({ key: 'errors.downloadRequested' });
    } catch {
      this.downloadError.set({ key: 'errors.downloadFailed' });
    } finally {
      link?.remove();
      if (objectUrl !== null) {
        const urlToRevoke = objectUrl;
        if (typeof window === 'undefined') {
          URL.revokeObjectURL(urlToRevoke);
        } else {
          window.setTimeout(() => URL.revokeObjectURL(urlToRevoke), 0);
        }
      }
    }
  }

  protected togglePrivacyPolicy(): void {
    this.showPrivacyPolicy.update((currentValue) => !currentValue);
  }
}
