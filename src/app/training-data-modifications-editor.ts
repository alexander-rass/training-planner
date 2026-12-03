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
import { AffectedDrillsSummary } from './affected-drills-summary';
import { SearchField } from './search-field';
import { Drill, ModificationDefinition, TrainingData } from './training-data';
import { ModificationSelectionMapping } from './training-plan';
import { TranslationMessage } from './translation-message';

export interface ModificationDataChangeRequest {
  trainingData: TrainingData;
  mapping?: ModificationSelectionMapping;
}

@Component({
  selector: 'app-training-data-modifications-editor',
  imports: [AffectedDrillsSummary, SearchField, TranslatePipe],
  templateUrl: './training-data-modifications-editor.html',
  styleUrl: './training-data-modifications-editor.css',
})
export class TrainingDataModificationsEditor implements OnChanges {
  private readonly translate = inject(TranslateService);

  @Input({ required: true }) trainingData!: TrainingData;
  @Input() isLoading = false;
  @Output() readonly trainingDataChangeRequested =
    new EventEmitter<ModificationDataChangeRequest>();
  @Output() readonly validationError = new EventEmitter<TranslationMessage | null>();
  @Output() readonly returnToHome = new EventEmitter<void>();

  protected readonly modificationSearchQuery = signal('');
  protected readonly selectedModificationId = signal<string | null>(null);
  protected readonly pendingModificationDeletionId = signal<string | null>(null);
  protected readonly modificationReassignmentId = signal('');
  protected readonly modificationOptionMappings = signal<Record<string, string>>({});
  protected readonly pendingOptionDeletion = signal<{
    modificationId: string;
    optionId: string;
  } | null>(null);
  protected readonly optionReassignmentId = signal('');
  private readonly pendingNewModificationId = signal<string | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['trainingData']) {
      return;
    }

    const modifications = this.trainingData.catalog.modifications;
    const pendingNewModificationId = this.pendingNewModificationId();
    if (pendingNewModificationId) {
      this.pendingNewModificationId.set(null);
      if (modifications.some((modification) => modification.id === pendingNewModificationId)) {
        this.selectedModificationId.set(pendingNewModificationId);
      }
    }

    const selectedModificationId = this.selectedModificationId();
    if (
      selectedModificationId &&
      !modifications.some((modification) => modification.id === selectedModificationId)
    ) {
      this.selectedModificationId.set(null);
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
      return;
    }

    const pendingModificationId = this.pendingModificationDeletionId();
    if (
      pendingModificationId &&
      !modifications.some((modification) => modification.id === pendingModificationId)
    ) {
      this.cancelModificationDeletion();
    }

    const pendingOption = this.pendingOptionDeletion();
    if (pendingOption) {
      const modification = modifications.find(
        (candidate) => candidate.id === pendingOption.modificationId,
      );
      if (!modification?.options.some((option) => option.id === pendingOption.optionId)) {
        this.cancelOptionDeletion();
      }
    }
  }

  protected selectedModification(): ModificationDefinition | undefined {
    const selectedId = this.selectedModificationId();
    return this.trainingData.catalog.modifications.find(
      (modification) => modification.id === selectedId,
    );
  }

  protected filteredModifications(): ModificationDefinition[] {
    return filterByQuery(this.trainingData.catalog.modifications, this.modificationSearchQuery());
  }

  protected onModificationSearchChanged(query: string): void {
    this.modificationSearchQuery.set(query);
  }

  protected selectModification(modificationId: string): void {
    if (
      this.trainingData.catalog.modifications.some(
        (modification) => modification.id === modificationId,
      )
    ) {
      this.selectedModificationId.set(modificationId);
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
    }
  }

  protected returnToModificationList(): void {
    this.selectedModificationId.set(null);
    this.cancelModificationDeletion();
    this.cancelOptionDeletion();
  }

  protected addModification(): void {
    if (this.isLoading) {
      return;
    }

    const label = this.translatedString('editor.newModification');
    const optionLabel = this.translatedString('editor.newModificationOption');
    const id = nextAvailableId(
      'new-modification',
      this.trainingData.catalog.modifications.map((item) => item.id),
    );
    const optionId = nextAvailableId('new-option', []);
    this.pendingNewModificationId.set(id);
    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        modifications: [
          ...this.trainingData.catalog.modifications,
          { id, label, type: 'single-select', options: [{ id: optionId, label: optionLabel }] },
        ],
      },
    });
  }

  protected onModificationLabelChanged(modification: ModificationDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = modification.label;
      this.validationError.emit({ key: 'editor.modificationNameRequired' });
      return;
    }

    this.updateModification(modification.id, (current) => ({ ...current, label: input.value }));
    input.value = modification.label;
  }

  protected addModificationOption(modification: ModificationDefinition): void {
    if (this.isLoading) {
      return;
    }

    const label = this.translatedString('editor.newModificationOption');
    const optionId = nextAvailableId(
      'new-option',
      modification.options.map((option) => option.id),
    );
    this.updateModification(modification.id, (current) => ({
      ...current,
      options: [...current.options, { id: optionId, label }],
    }));
  }

  protected onModificationOptionLabelChanged(
    modification: ModificationDefinition,
    optionId: string,
    event: Event,
  ): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    const option = modification.options.find((candidate) => candidate.id === optionId);
    if (!option) {
      input.value = '';
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = option.label;
      this.validationError.emit({ key: 'editor.modificationOptionRequired' });
      return;
    }

    this.updateModification(modification.id, (current) => ({
      ...current,
      options: current.options.map((candidate) =>
        candidate.id === optionId ? { ...candidate, label: input.value } : candidate,
      ),
    }));
    input.value = option.label;
  }

  protected requestDeleteModificationOption(
    modification: ModificationDefinition,
    optionId: string,
  ): void {
    if (this.isLoading || modification.options.length <= 1) {
      return;
    }
    this.cancelModificationDeletion();
    this.pendingOptionDeletion.set({ modificationId: modification.id, optionId });
    this.optionReassignmentId.set('');
  }

  protected onOptionReassignmentChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const pending = this.pendingOptionDeletion();
    const modification = this.trainingData.catalog.modifications.find(
      (candidate) => candidate.id === pending?.modificationId,
    );
    const validTarget =
      !select.value ||
      modification?.options.some(
        (option) => option.id === select.value && option.id !== pending?.optionId,
      );
    if (validTarget) {
      this.optionReassignmentId.set(select.value);
    } else {
      select.value = this.optionReassignmentId();
    }
  }

  protected cancelOptionDeletion(): void {
    this.pendingOptionDeletion.set(null);
    this.optionReassignmentId.set('');
  }

  protected confirmDeleteModificationOption(modification: ModificationDefinition): void {
    const pending = this.pendingOptionDeletion();
    if (
      !pending ||
      pending.modificationId !== modification.id ||
      this.isLoading ||
      modification.options.length <= 1
    ) {
      return;
    }

    const option = modification.options.find((candidate) => candidate.id === pending.optionId);
    if (!option) {
      this.cancelOptionDeletion();
      return;
    }
    const replacementOptionId = this.optionReassignmentId();
    if (
      replacementOptionId &&
      !modification.options.some(
        (candidate) => candidate.id === replacementOptionId && candidate.id !== option.id,
      )
    ) {
      this.validationError.emit({ key: 'editor.modificationOptionReassignmentUnavailable' });
      return;
    }

    const mapping = replacementOptionId
      ? {
          [modification.id]: {
            targetModificationId: modification.id,
            optionIds: { [option.id]: replacementOptionId },
          },
        }
      : undefined;
    this.requestChange(
      {
        ...this.trainingData,
        catalog: {
          ...this.trainingData.catalog,
          modifications: this.trainingData.catalog.modifications.map((candidate) =>
            candidate.id === modification.id
              ? {
                  ...candidate,
                  options: candidate.options.filter((item) => item.id !== option.id),
                }
              : candidate,
          ),
        },
      },
      mapping,
    );
  }

  protected modificationOptionIsPending(modificationId: string, optionId: string): boolean {
    const pending = this.pendingOptionDeletion();
    return pending?.modificationId === modificationId && pending.optionId === optionId;
  }

  protected drillsUsingModification(modificationId: string): Drill[] {
    return this.trainingData.drills.filter((drill) =>
      drill.modificationIds.includes(modificationId),
    );
  }

  protected requestDeleteModification(modification: ModificationDefinition): void {
    if (this.isLoading) {
      return;
    }
    this.cancelOptionDeletion();
    this.validationError.emit(null);
    this.pendingModificationDeletionId.set(modification.id);
    this.modificationReassignmentId.set('');
    this.modificationOptionMappings.set({});
  }

  protected onModificationReassignmentChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }
    const modificationId = this.pendingModificationDeletionId();
    const validTarget =
      !select.value ||
      this.trainingData.catalog.modifications.some(
        (modification) => modification.id === select.value && modification.id !== modificationId,
      );
    if (validTarget) {
      this.modificationReassignmentId.set(select.value);
      this.modificationOptionMappings.set({});
    } else {
      select.value = this.modificationReassignmentId();
    }
  }

  protected onModificationOptionMappingChanged(optionId: string, event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }
    this.modificationOptionMappings.update((mappings) => ({
      ...mappings,
      [optionId]: select.value,
    }));
  }

  protected targetModificationOptions(): ModificationDefinition['options'] {
    const targetId = this.modificationReassignmentId();
    return (
      this.trainingData.catalog.modifications.find((modification) => modification.id === targetId)
        ?.options ?? []
    );
  }

  protected cancelModificationDeletion(): void {
    this.pendingModificationDeletionId.set(null);
    this.modificationReassignmentId.set('');
    this.modificationOptionMappings.set({});
  }

  protected confirmDeleteModification(modification: ModificationDefinition): void {
    if (this.pendingModificationDeletionId() !== modification.id || this.isLoading) {
      return;
    }

    const targetModificationId = this.modificationReassignmentId();
    const remainingModifications = this.trainingData.catalog.modifications.filter(
      (candidate) => candidate.id !== modification.id,
    );
    const targetModification = remainingModifications.find(
      (candidate) => candidate.id === targetModificationId,
    );
    if (targetModificationId && !targetModification) {
      this.validationError.emit({ key: 'editor.modificationReassignmentUnavailable' });
      return;
    }

    const optionIds: Record<string, string> = {};
    if (targetModification) {
      for (const option of modification.options) {
        const targetOptionId = this.modificationOptionMappings()[option.id];
        if (
          targetOptionId &&
          !targetModification.options.some((candidate) => candidate.id === targetOptionId)
        ) {
          this.validationError.emit({ key: 'editor.modificationOptionReassignmentUnavailable' });
          return;
        }
        if (targetOptionId) {
          optionIds[option.id] = targetOptionId;
        }
      }
    }

    const mapping: ModificationSelectionMapping | undefined = targetModification
      ? {
          [modification.id]: {
            targetModificationId: targetModification.id,
            optionIds,
          },
        }
      : undefined;
    this.requestChange(
      {
        ...this.trainingData,
        catalog: {
          ...this.trainingData.catalog,
          modifications: remainingModifications,
        },
        drills: this.trainingData.drills.map((drill) => ({
          ...drill,
          modificationIds: replaceReferenceId(
            drill.modificationIds,
            modification.id,
            targetModificationId,
          ),
        })),
      },
      mapping,
    );
  }

  protected onDrillModificationToggled(drill: Drill, modificationId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const checked = input.checked;
    input.checked = !checked;
    const modificationIds = checked
      ? [...drill.modificationIds, modificationId]
      : drill.modificationIds.filter((id) => id !== modificationId);
    this.requestChange({
      ...this.trainingData,
      drills: this.trainingData.drills.map((candidate) =>
        candidate.id === drill.id ? { ...candidate, modificationIds } : candidate,
      ),
    });
  }

  private updateModification(
    modificationId: string,
    update: (modification: ModificationDefinition) => ModificationDefinition,
  ): void {
    if (this.isLoading) {
      return;
    }
    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        modifications: this.trainingData.catalog.modifications.map((modification) =>
          modification.id === modificationId ? update(modification) : modification,
        ),
      },
    });
  }

  private requestChange(trainingData: TrainingData, mapping?: ModificationSelectionMapping): void {
    this.validationError.emit(null);
    this.trainingDataChangeRequested.emit(mapping ? { trainingData, mapping } : { trainingData });
  }

  private translatedString(key: string): string {
    const value = this.translate.instant(key);
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new Error(`The translation "${key}" must be a non-empty string.`);
    }
    return value;
  }
}
