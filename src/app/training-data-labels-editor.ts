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
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { filterByQuery, nextAvailableId, replaceReferenceId } from './editor-utils';
import { SearchField } from './search-field';
import { Drill, LabelDefinition, TrainingData } from './training-data';
import { TranslationMessage } from './translation-message';
import { AffectedDrillsSummary } from './affected-drills-summary';

export interface LabelDataChangeRequest {
  trainingData: TrainingData;
  deletedLabel?: {
    id: string;
    replacementId: string;
  };
}

@Component({
  selector: 'app-training-data-labels-editor',
  imports: [AffectedDrillsSummary, SearchField, TranslatePipe],
  templateUrl: './training-data-labels-editor.html',
  styleUrl: './training-data-labels-editor.css',
})
export class TrainingDataLabelsEditor implements OnChanges {
  private readonly translate = inject(TranslateService);

  @Input({ required: true }) trainingData!: TrainingData;
  @Input() isLoading = false;
  @Output() readonly trainingDataChangeRequested = new EventEmitter<LabelDataChangeRequest>();
  @Output() readonly validationError = new EventEmitter<TranslationMessage | null>();
  @Output() readonly returnToHome = new EventEmitter<void>();

  protected readonly labelSearchQuery = signal('');
  protected readonly selectedLabelId = signal<string | null>(null);
  protected readonly pendingLabelDeletionId = signal<string | null>(null);
  protected readonly labelReassignmentId = signal('');
  private readonly pendingNewLabelId = signal<string | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['trainingData']) {
      const labels = this.trainingData.catalog.labels;
      const pendingNewLabelId = this.pendingNewLabelId();
      if (pendingNewLabelId) {
        this.pendingNewLabelId.set(null);
        if (labels.some((label) => label.id === pendingNewLabelId)) {
          this.labelSearchQuery.set('');
          this.selectedLabelId.set(pendingNewLabelId);
        }
      }

      const pendingLabelId = this.pendingLabelDeletionId();
      const selectedLabelId = this.selectedLabelId();
      if (pendingLabelId && !labels.some((label) => label.id === pendingLabelId)) {
        this.cancelLabelDeletion();
      }
      if (selectedLabelId && !labels.some((label) => label.id === selectedLabelId)) {
        this.selectedLabelId.set(null);
      }
    }
  }

  protected selectedLabel(): LabelDefinition | undefined {
    const selectedId = this.selectedLabelId();
    return this.trainingData.catalog.labels.find((label) => label.id === selectedId);
  }

  protected filteredLabels(): LabelDefinition[] {
    const selectedLabel = this.selectedLabel();
    if (selectedLabel) {
      return [selectedLabel];
    }
    return filterByQuery(this.trainingData.catalog.labels, this.labelSearchQuery());
  }

  protected onLabelSearchChanged(query: string): void {
    this.labelSearchQuery.set(query);
  }

  protected selectLabel(labelId: string): void {
    if (this.trainingData.catalog.labels.some((label) => label.id === labelId)) {
      this.selectedLabelId.set(labelId);
      this.cancelLabelDeletion();
    }
  }

  protected returnToLabelList(): void {
    this.selectedLabelId.set(null);
    this.cancelLabelDeletion();
  }

  protected addLabel(): void {
    if (this.isLoading) {
      return;
    }

    const label = this.translate.instant('editor.newLabel');
    if (typeof label !== 'string') {
      throw new Error('The new label must be a string.');
    }

    const id = nextAvailableId(
      'new-label',
      this.trainingData.catalog.labels.map((candidate) => candidate.id),
    );
    this.pendingNewLabelId.set(id);
    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        labels: [...this.trainingData.catalog.labels, { id, label }],
      },
    });
  }

  protected onLabelNameChanged(label: LabelDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = label.label;
      this.validationError.emit({ key: 'editor.labelNameRequired' });
      return;
    }

    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        labels: this.trainingData.catalog.labels.map((candidate) =>
          candidate.id === label.id ? { ...candidate, label: input.value } : candidate,
        ),
      },
    });
    input.value = label.label;
  }

  protected onMainFilterLabelToggled(label: LabelDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const checked = input.checked;
    input.checked = !checked;
    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        mainFilterLabelIds: checked
          ? this.trainingData.catalog.mainFilterLabelIds.includes(label.id)
            ? this.trainingData.catalog.mainFilterLabelIds
            : [...this.trainingData.catalog.mainFilterLabelIds, label.id]
          : this.trainingData.catalog.mainFilterLabelIds.filter((id) => id !== label.id),
      },
    });
  }

  protected drillsUsingLabel(labelId: string): Drill[] {
    return this.trainingData.drills.filter((drill) => drill.labelIds.includes(labelId));
  }

  protected requestDeleteLabel(label: LabelDefinition): void {
    if (this.isLoading) {
      return;
    }
    this.validationError.emit(null);
    this.pendingLabelDeletionId.set(label.id);
    this.labelReassignmentId.set('');
  }

  protected onLabelReassignmentChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const labelId = this.pendingLabelDeletionId();
    const validTarget =
      !select.value ||
      this.trainingData.catalog.labels.some(
        (label) => label.id === select.value && label.id !== labelId,
      );
    if (validTarget) {
      this.labelReassignmentId.set(select.value);
    } else {
      select.value = this.labelReassignmentId();
    }
  }

  protected cancelLabelDeletion(): void {
    this.pendingLabelDeletionId.set(null);
    this.labelReassignmentId.set('');
  }

  protected confirmDeleteLabel(label: LabelDefinition): void {
    if (this.pendingLabelDeletionId() !== label.id || this.isLoading) {
      return;
    }

    const replacementId = this.labelReassignmentId();
    const remainingLabels = this.trainingData.catalog.labels.filter(
      (candidate) => candidate.id !== label.id,
    );
    if (replacementId && !remainingLabels.some((candidate) => candidate.id === replacementId)) {
      this.validationError.emit({ key: 'editor.labelReassignmentUnavailable' });
      return;
    }

    this.requestChange(
      {
        ...this.trainingData,
        catalog: {
          ...this.trainingData.catalog,
          labels: remainingLabels,
          mainFilterLabelIds: replaceReferenceId(
            this.trainingData.catalog.mainFilterLabelIds,
            label.id,
            replacementId,
          ),
        },
        drills: this.trainingData.drills.map((drill) => ({
          ...drill,
          labelIds: replaceReferenceId(drill.labelIds, label.id, replacementId),
        })),
      },
      { id: label.id, replacementId },
    );
  }

  private requestChange(
    trainingData: TrainingData,
    deletedLabel?: LabelDataChangeRequest['deletedLabel'],
  ): void {
    this.validationError.emit(null);
    this.trainingDataChangeRequested.emit(
      deletedLabel ? { trainingData, deletedLabel } : { trainingData },
    );
  }
}
