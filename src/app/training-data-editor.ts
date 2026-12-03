import {
  Component,
  EventEmitter,
  inject,
  Input,
  OnChanges,
  Output,
  signal,
  SimpleChanges,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { StageDefinition, TrainingData } from './training-data';
import { ModificationSelectionMapping } from './training-plan';
import { TrainingDataStore } from './training-data-store';
import { TrainingDataLabelsEditor } from './training-data-labels-editor';
import type { LabelDataChangeRequest } from './training-data-labels-editor';
import { TrainingDataModificationsEditor } from './training-data-modifications-editor';
import type { ModificationDataChangeRequest } from './training-data-modifications-editor';
import { TrainingDataDrillsEditor } from './training-data-drills-editor';
import type { DrillDataChangeRequest, DrillEditorFilterState } from './training-data-drills-editor';
import { TrainingDataStagesEditor } from './training-data-stages-editor';
import { TranslationMessage } from './translation-message';

type EditorSection = 'home' | 'drills' | 'stages' | 'labels' | 'modifications';

@Component({
  selector: 'app-training-data-editor',
  imports: [
    TrainingDataDrillsEditor,
    TrainingDataLabelsEditor,
    TrainingDataModificationsEditor,
    TrainingDataStagesEditor,
    TranslatePipe,
  ],
  templateUrl: './training-data-editor.html',
  styleUrl: './training-data-editor.css',
})
export class TrainingDataEditor implements OnChanges {
  private readonly trainingDataStore = inject(TrainingDataStore);

  @Input() isEditing = false;
  @Input() isLoading = false;
  @Input() resetToken = 0;
  @Output() readonly dataChanged = new EventEmitter<ModificationSelectionMapping | undefined>();

  protected readonly trainingData = this.trainingDataStore.trainingData;
  protected readonly hasUnsavedChanges = this.trainingDataStore.hasUnsavedChanges;
  protected readonly editorSection = signal<EditorSection>('home');
  protected readonly drillFilterState = signal<DrillEditorFilterState>({
    query: '',
    stageId: '',
    labelId: '',
  });
  protected readonly editorError = signal<TranslationMessage | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resetToken']) {
      this.editorSection.set('home');
      this.drillFilterState.set({ query: '', stageId: '', labelId: '' });
      this.editorError.set(null);
    } else if (changes['isEditing'] && !this.isEditing) {
      this.editorSection.set('home');
    }
  }

  protected stages(): StageDefinition[] {
    const data = this.trainingData();
    return data ? [...data.catalog.stages].sort((a, b) => a.order - b.order) : [];
  }

  protected onDatasetNameChanged(event: Event): void {
    const input = event.target;
    const currentData = this.trainingData();
    if (!(input instanceof HTMLInputElement) || !currentData) {
      return;
    }

    const name = input.value.trim();
    if (!name) {
      input.value = currentData.name;
      this.editorError.set({ key: 'editor.datasetNameRequired' });
      return;
    }

    if (!this.applyTrainingDataChange((data) => ({ ...data, name }))) {
      input.value = currentData.name;
    }
  }

  protected openEditorSection(section: Exclude<EditorSection, 'home'>): void {
    if (this.isLoading) {
      return;
    }

    this.editorError.set(null);
    this.editorSection.set(section);
  }

  protected returnToEditorHome(): void {
    this.editorSection.set('home');
  }

  protected onStageDataChangeRequested(data: TrainingData): void {
    const previousData = this.trainingData();
    if (!previousData) {
      return;
    }

    const removedStage = previousData.catalog.stages.find(
      (stage) => !data.catalog.stages.some((candidate) => candidate.id === stage.id),
    );
    const applied = this.applyTrainingDataChange(() => data);
    if (applied && removedStage && this.drillFilterState().stageId === removedStage.id) {
      this.drillFilterState.update((filters) => ({ ...filters, stageId: '' }));
    }
  }

  protected onStageValidationErrorChanged(error: TranslationMessage | null): void {
    this.editorError.set(error);
  }

  protected onLabelDataChangeRequested(request: LabelDataChangeRequest): void {
    const applied = this.applyTrainingDataChange(() => request.trainingData);
    const deletedLabel = request.deletedLabel;
    if (applied && deletedLabel && this.drillFilterState().labelId === deletedLabel.id) {
      this.drillFilterState.update((filters) => ({
        ...filters,
        labelId: deletedLabel.replacementId,
      }));
    }
  }

  protected onLabelValidationErrorChanged(error: TranslationMessage | null): void {
    this.editorError.set(error);
  }

  protected onModificationDataChangeRequested(request: ModificationDataChangeRequest): void {
    this.applyTrainingDataChange(() => request.trainingData, request.mapping);
  }

  protected onModificationValidationErrorChanged(error: TranslationMessage | null): void {
    this.editorError.set(error);
  }

  protected onDrillDataChangeRequested(request: DrillDataChangeRequest): void {
    const applied = this.applyTrainingDataChange(() => request.trainingData);
    if (applied && request.clearFilters) {
      this.drillFilterState.set({ query: '', stageId: '', labelId: '' });
    }
  }

  protected onDrillFilterStateChanged(filterState: DrillEditorFilterState): void {
    this.drillFilterState.set(filterState);
  }

  protected onDrillValidationErrorChanged(error: TranslationMessage | null): void {
    this.editorError.set(error);
  }

  private applyTrainingDataChange(
    update: (data: TrainingData) => TrainingData,
    modificationMapping?: ModificationSelectionMapping,
  ): boolean {
    const validationError = this.trainingDataStore.applyChange(update);
    if (validationError) {
      this.editorError.set({
        key: 'editor.changeRejected',
        detail: {
          key: validationError.translationKey,
          params: validationError.params,
        },
      });
      return false;
    }

    this.editorError.set(null);
    this.dataChanged.emit(modificationMapping);
    return true;
  }
}
