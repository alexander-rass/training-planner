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
import { MarkdownDescriptionEditor } from './markdown-description-editor';
import { nextAvailableId } from './editor-utils';
import { SearchField } from './search-field';
import {
  Drill,
  LabelDefinition,
  ModificationDefinition,
  StageDefinition,
  TrainingData,
  TrainingDataValidationError,
} from './training-data';
import { ModificationSelectionMapping } from './training-plan';
import { TrainingDataStore } from './training-data-store';
import { TrainingDataStagesEditor } from './training-data-stages-editor';
import { TranslationMessage } from './translation-message';

type EditorSection = 'home' | 'drills' | 'stages' | 'labels' | 'modifications';

@Component({
  selector: 'app-training-data-editor',
  imports: [MarkdownDescriptionEditor, SearchField, TrainingDataStagesEditor, TranslatePipe],
  templateUrl: './training-data-editor.html',
})
export class TrainingDataEditor implements OnChanges {
  private readonly trainingDataStore = inject(TrainingDataStore);
  private readonly translate = inject(TranslateService);

  @Input() isEditing = false;
  @Input() isLoading = false;
  @Input() resetToken = 0;
  @Output() readonly dataChanged = new EventEmitter<ModificationSelectionMapping | undefined>();

  protected readonly trainingData = this.trainingDataStore.trainingData;
  protected readonly hasUnsavedChanges = this.trainingDataStore.hasUnsavedChanges;
  protected readonly selectedEditorDrillId = signal<string | null>(null);
  protected readonly editorSection = signal<EditorSection>('home');
  protected readonly editorSearchQuery = signal('');
  protected readonly labelSearchQuery = signal('');
  protected readonly modificationSearchQuery = signal('');
  protected readonly assignmentPicker = signal<'labels' | 'modifications' | null>(null);
  protected readonly assignmentSearchQuery = signal('');
  protected readonly selectedLabelId = signal<string | null>(null);
  protected readonly selectedModificationId = signal<string | null>(null);
  protected readonly editorStageFilterId = signal('');
  protected readonly editorLabelFilterId = signal('');
  protected readonly editorError = signal<TranslationMessage | null>(null);
  protected readonly pendingLabelDeletionId = signal<string | null>(null);
  protected readonly labelReassignmentId = signal('');
  protected readonly pendingModificationDeletionId = signal<string | null>(null);
  protected readonly modificationReassignmentId = signal('');
  protected readonly modificationOptionMappings = signal<Record<string, string>>({});
  protected readonly pendingOptionDeletion = signal<{
    modificationId: string;
    optionId: string;
  } | null>(null);
  protected readonly optionReassignmentId = signal('');

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resetToken']) {
      this.editorSection.set('home');
      this.selectedEditorDrillId.set(null);
      this.modificationSearchQuery.set('');
      this.labelSearchQuery.set('');
      this.closeAssignmentPicker();
      this.selectedLabelId.set(null);
      this.selectedModificationId.set(null);
      this.editorSearchQuery.set('');
      this.editorStageFilterId.set('');
      this.editorLabelFilterId.set('');
      this.editorError.set(null);
      this.cancelLabelDeletion();
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
    } else if (changes['isEditing'] && !this.isEditing) {
      this.editorSection.set('home');
      this.selectedEditorDrillId.set(null);
      this.selectedLabelId.set(null);
      this.selectedModificationId.set(null);
      this.closeAssignmentPicker();
      this.cancelLabelDeletion();
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
    }
  }

  protected selectedModification(): ModificationDefinition | undefined {
    const selectedId = this.selectedModificationId();
    return this.trainingData()?.catalog.modifications.find(
      (modification) => modification.id === selectedId,
    );
  }

  protected selectedLabel(): LabelDefinition | undefined {
    const selectedId = this.selectedLabelId();
    return this.trainingData()?.catalog.labels.find((label) => label.id === selectedId);
  }

  protected filteredModifications(): ModificationDefinition[] {
    const modifications = this.trainingData()?.catalog.modifications ?? [];
    return this.filterByQuery(modifications, this.modificationSearchQuery());
  }

  protected filteredLabels(): LabelDefinition[] {
    const labels = this.trainingData()?.catalog.labels ?? [];
    const selectedLabel = this.selectedLabel();
    if (selectedLabel) {
      return [selectedLabel];
    }
    return this.filterByQuery(labels, this.labelSearchQuery());
  }

  protected onModificationSearchChanged(query: string): void {
    this.modificationSearchQuery.set(query);
  }

  protected onLabelSearchChanged(query: string): void {
    this.labelSearchQuery.set(query);
  }

  protected onAssignmentSearchChanged(query: string): void {
    this.assignmentSearchQuery.set(query);
  }

  protected assignedLabels(drill: Drill): LabelDefinition[] {
    const labels = this.trainingData()?.catalog.labels ?? [];
    return labels.filter((label) => drill.labelIds.includes(label.id));
  }

  protected assignedModifications(drill: Drill): ModificationDefinition[] {
    const modifications = this.trainingData()?.catalog.modifications ?? [];
    return modifications.filter((modification) => drill.modificationIds.includes(modification.id));
  }

  protected availableLabelsForDrill(drill: Drill): LabelDefinition[] {
    const labels = this.trainingData()?.catalog.labels ?? [];
    const unassignedLabels = labels.filter((label) => !drill.labelIds.includes(label.id));
    return this.filterByQuery(unassignedLabels, this.assignmentSearchQuery());
  }

  protected availableModificationsForDrill(drill: Drill): ModificationDefinition[] {
    const modifications = this.trainingData()?.catalog.modifications ?? [];
    const unassignedModifications = modifications.filter(
      (modification) => !drill.modificationIds.includes(modification.id),
    );
    return this.filterByQuery(unassignedModifications, this.assignmentSearchQuery());
  }

  protected hasUnassignedLabels(drill: Drill): boolean {
    return (
      this.trainingData()?.catalog.labels.some((label) => !drill.labelIds.includes(label.id)) ??
      false
    );
  }

  protected hasUnassignedModifications(drill: Drill): boolean {
    return (
      this.trainingData()?.catalog.modifications.some(
        (modification) => !drill.modificationIds.includes(modification.id),
      ) ?? false
    );
  }

  protected toggleAssignmentPicker(type: 'labels' | 'modifications'): void {
    if (this.isLoading) {
      return;
    }

    if (this.assignmentPicker() === type) {
      this.closeAssignmentPicker();
      return;
    }
    this.assignmentPicker.set(type);
    this.assignmentSearchQuery.set('');
  }

  protected closeAssignmentPicker(): void {
    this.assignmentPicker.set(null);
    this.assignmentSearchQuery.set('');
  }

  protected addLabelToDrill(drill: Drill, labelId: string): void {
    if (this.isLoading || drill.labelIds.includes(labelId)) {
      return;
    }
    this.updateDrill(drill.id, (current) => ({
      ...current,
      labelIds: [...current.labelIds, labelId],
    }));
  }

  protected removeLabelFromDrill(drill: Drill, labelId: string): void {
    if (this.isLoading) {
      return;
    }
    this.updateDrill(drill.id, (current) => ({
      ...current,
      labelIds: current.labelIds.filter((id) => id !== labelId),
    }));
  }

  protected addModificationToDrill(drill: Drill, modificationId: string): void {
    if (this.isLoading || drill.modificationIds.includes(modificationId)) {
      return;
    }
    this.updateDrill(drill.id, (current) => ({
      ...current,
      modificationIds: [...current.modificationIds, modificationId],
    }));
  }

  protected removeModificationFromDrill(drill: Drill, modificationId: string): void {
    if (this.isLoading) {
      return;
    }
    this.updateDrill(drill.id, (current) => ({
      ...current,
      modificationIds: current.modificationIds.filter((id) => id !== modificationId),
    }));
  }

  protected selectModification(modificationId: string): void {
    if (
      this.trainingData()?.catalog.modifications.some(
        (modification) => modification.id === modificationId,
      )
    ) {
      this.selectedModificationId.set(modificationId);
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
    }
  }

  protected selectLabel(labelId: string): void {
    if (this.trainingData()?.catalog.labels.some((label) => label.id === labelId)) {
      this.selectedLabelId.set(labelId);
      this.cancelLabelDeletion();
    }
  }

  protected returnToLabelList(): void {
    this.selectedLabelId.set(null);
    this.cancelLabelDeletion();
  }

  protected returnToModificationList(): void {
    this.selectedModificationId.set(null);
    this.cancelModificationDeletion();
    this.cancelOptionDeletion();
  }

  protected stages(): StageDefinition[] {
    const data = this.trainingData();
    return data ? [...data.catalog.stages].sort((a, b) => a.order - b.order) : [];
  }

  protected editorDrill(): Drill | undefined {
    const selectedId = this.selectedEditorDrillId();
    return this.trainingData()?.drills.find((drill) => drill.id === selectedId);
  }

  protected filteredEditorDrills(): Drill[] {
    const data = this.trainingData();
    if (!data) {
      return [];
    }

    const query = this.editorSearchQuery().trim().toLowerCase();
    const stageId = this.editorStageFilterId();
    const labelId = this.editorLabelFilterId();
    const labelsById = new Map(data.catalog.labels.map((label) => [label.id, label.label]));
    return data.drills.filter(
      (drill) =>
        (!query ||
          [
            drill.title,
            drill.descriptionMarkdown,
            ...(drill.coachingPoints ?? []),
            ...drill.labelIds.map((id) => labelsById.get(id) ?? ''),
          ]
            .join(' ')
            .toLowerCase()
            .includes(query)) &&
        (!stageId || drill.availableStageIds.includes(stageId)) &&
        (!labelId || drill.labelIds.includes(labelId)),
    );
  }

  protected onEditorSearchChanged(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.editorSearchQuery.set(input.value);
    }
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

  protected onEditorStageFilterChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const stageId = select.value;
    if (!stageId || this.trainingData()?.catalog.stages.some((stage) => stage.id === stageId)) {
      this.editorStageFilterId.set(stageId);
    } else {
      select.value = this.editorStageFilterId();
    }
  }

  protected onEditorLabelFilterChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const labelId = select.value;
    if (!labelId || this.trainingData()?.catalog.labels.some((label) => label.id === labelId)) {
      this.editorLabelFilterId.set(labelId);
    } else {
      select.value = this.editorLabelFilterId();
    }
  }

  protected clearEditorFilters(): void {
    this.editorSearchQuery.set('');
    this.editorStageFilterId.set('');
    this.editorLabelFilterId.set('');
  }

  protected openEditorSection(section: Exclude<EditorSection, 'home'>): void {
    if (this.isLoading) {
      return;
    }

    this.editorError.set(null);
    this.selectedEditorDrillId.set(null);
    this.editorSection.set(section);
    this.closeAssignmentPicker();
    if (section !== 'labels') {
      this.selectedLabelId.set(null);
      this.cancelLabelDeletion();
    }
    if (section !== 'modifications') {
      this.selectedModificationId.set(null);
      this.cancelModificationDeletion();
      this.cancelOptionDeletion();
    }
  }

  protected returnToEditorHome(): void {
    this.editorSection.set('home');
    this.selectedEditorDrillId.set(null);
    this.closeAssignmentPicker();
    this.selectedLabelId.set(null);
    this.cancelLabelDeletion();
    this.cancelModificationDeletion();
    this.cancelOptionDeletion();
    this.selectedModificationId.set(null);
  }

  protected addModification(): void {
    const data = this.trainingData();
    if (!data || this.isLoading) {
      return;
    }

    const label = this.translatedString('editor.newModification');
    const optionLabel = this.translatedString('editor.newModificationOption');
    const id = nextAvailableId(
      'new-modification',
      data.catalog.modifications.map((item) => item.id),
    );
    const optionId = nextAvailableId('new-option', []);
    const applied = this.applyTrainingDataChange((current) => ({
      ...current,
      catalog: {
        ...current.catalog,
        modifications: [
          ...current.catalog.modifications,
          { id, label, type: 'single-select', options: [{ id: optionId, label: optionLabel }] },
        ],
      },
    }));
    if (applied) {
      this.selectedModificationId.set(id);
    }
  }

  protected onModificationLabelChanged(modification: ModificationDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = modification.label;
      this.editorError.set({ key: 'editor.modificationNameRequired' });
      return;
    }
    if (
      !this.updateModification(modification.id, (current) => ({ ...current, label: input.value }))
    ) {
      input.value = modification.label;
    }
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
      this.editorError.set({ key: 'editor.modificationOptionRequired' });
      return;
    }
    if (
      !this.updateModification(modification.id, (current) => ({
        ...current,
        options: current.options.map((candidate) =>
          candidate.id === optionId ? { ...candidate, label: input.value } : candidate,
        ),
      }))
    ) {
      input.value = option.label;
    }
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
    const modification = this.trainingData()?.catalog.modifications.find(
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
      this.editorError.set({ key: 'editor.modificationOptionReassignmentUnavailable' });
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
    if (
      !this.applyTrainingDataChange(
        (data) => ({
          ...data,
          catalog: {
            ...data.catalog,
            modifications: data.catalog.modifications.map((candidate) =>
              candidate.id === modification.id
                ? {
                    ...candidate,
                    options: candidate.options.filter((item) => item.id !== option.id),
                  }
                : candidate,
            ),
          },
        }),
        mapping,
      )
    ) {
      return;
    }
    this.cancelOptionDeletion();
  }

  protected modificationOptionIsPending(modificationId: string, optionId: string): boolean {
    const pending = this.pendingOptionDeletion();
    return pending?.modificationId === modificationId && pending.optionId === optionId;
  }

  protected drillsUsingModification(modificationId: string): Drill[] {
    return (
      this.trainingData()?.drills.filter((drill) =>
        drill.modificationIds.includes(modificationId),
      ) ?? []
    );
  }

  protected requestDeleteModification(modification: ModificationDefinition): void {
    if (this.isLoading) {
      return;
    }
    this.cancelOptionDeletion();
    this.editorError.set(null);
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
      this.trainingData()?.catalog.modifications.some(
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
      this.trainingData()?.catalog.modifications.find(
        (modification) => modification.id === targetId,
      )?.options ?? []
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
    const remainingModifications = this.trainingData()?.catalog.modifications.filter(
      (candidate) => candidate.id !== modification.id,
    );
    const targetModification = remainingModifications?.find(
      (candidate) => candidate.id === targetModificationId,
    );
    if (targetModificationId && !targetModification) {
      this.editorError.set({ key: 'editor.modificationReassignmentUnavailable' });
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
          this.editorError.set({ key: 'editor.modificationOptionReassignmentUnavailable' });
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
    const applied = this.applyTrainingDataChange(
      (data) => ({
        ...data,
        catalog: {
          ...data.catalog,
          modifications: data.catalog.modifications.filter(
            (candidate) => candidate.id !== modification.id,
          ),
        },
        drills: data.drills.map((drill) => ({
          ...drill,
          modificationIds: this.replaceReferenceId(
            drill.modificationIds,
            modification.id,
            targetModificationId,
          ),
        })),
      }),
      mapping,
    );
    if (applied) {
      this.cancelModificationDeletion();
      this.selectedModificationId.set(null);
    }
  }

  protected onDrillModificationToggled(drill: Drill, modificationId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    const modificationIds = input.checked
      ? [...drill.modificationIds, modificationId]
      : drill.modificationIds.filter((id) => id !== modificationId);
    if (!this.updateDrill(drill.id, (current) => ({ ...current, modificationIds }))) {
      input.checked = drill.modificationIds.includes(modificationId);
    }
  }

  protected addLabel(): void {
    const data = this.trainingData();
    if (!data || this.isLoading) {
      return;
    }

    const label = this.translate.instant('editor.newLabel');
    if (typeof label !== 'string') {
      throw new Error('The new label must be a string.');
    }

    const existingIds = new Set(data.catalog.labels.map((candidate) => candidate.id));
    let id = 'new-label';
    let suffix = 2;
    while (existingIds.has(id)) {
      id = `new-label-${suffix}`;
      suffix += 1;
    }

    const applied = this.applyTrainingDataChange((current) => ({
      ...current,
      catalog: {
        ...current.catalog,
        labels: [...current.catalog.labels, { id, label }],
      },
    }));
    if (applied) {
      this.labelSearchQuery.set('');
      this.selectedLabelId.set(id);
      this.cancelLabelDeletion();
    }
  }

  protected onLabelNameChanged(label: LabelDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = label.label;
      this.editorError.set({ key: 'editor.labelNameRequired' });
      return;
    }
    if (
      !this.applyTrainingDataChange((data) => ({
        ...data,
        catalog: {
          ...data.catalog,
          labels: data.catalog.labels.map((candidate) =>
            candidate.id === label.id ? { ...candidate, label: input.value } : candidate,
          ),
        },
      }))
    ) {
      input.value = label.label;
    }
  }

  protected onMainFilterLabelToggled(label: LabelDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    this.applyTrainingDataChange((data) => ({
      ...data,
      catalog: {
        ...data.catalog,
        mainFilterLabelIds: input.checked
          ? data.catalog.mainFilterLabelIds.includes(label.id)
            ? data.catalog.mainFilterLabelIds
            : [...data.catalog.mainFilterLabelIds, label.id]
          : data.catalog.mainFilterLabelIds.filter((id) => id !== label.id),
      },
    }));
  }

  protected drillsUsingLabel(labelId: string): Drill[] {
    return this.trainingData()?.drills.filter((drill) => drill.labelIds.includes(labelId)) ?? [];
  }

  protected requestDeleteLabel(label: LabelDefinition): void {
    if (this.isLoading) {
      return;
    }
    this.editorError.set(null);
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
      this.trainingData()?.catalog.labels.some(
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

    const targetLabelId = this.labelReassignmentId();
    const remainingLabels = this.trainingData()?.catalog.labels.filter(
      (candidate) => candidate.id !== label.id,
    );
    if (targetLabelId && !remainingLabels?.some((candidate) => candidate.id === targetLabelId)) {
      this.editorError.set({ key: 'editor.labelReassignmentUnavailable' });
      return;
    }

    const applied = this.applyTrainingDataChange((data) => ({
      ...data,
      catalog: {
        ...data.catalog,
        labels: data.catalog.labels.filter((candidate) => candidate.id !== label.id),
        mainFilterLabelIds: this.replaceReferenceId(
          data.catalog.mainFilterLabelIds,
          label.id,
          targetLabelId,
        ),
      },
      drills: data.drills.map((drill) => ({
        ...drill,
        labelIds: this.replaceReferenceId(drill.labelIds, label.id, targetLabelId),
      })),
    }));
    if (!applied) {
      return;
    }

    if (this.editorLabelFilterId() === label.id) {
      this.editorLabelFilterId.set(targetLabelId);
    }
    this.selectedLabelId.set(null);
    this.cancelLabelDeletion();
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
    if (applied && removedStage && this.editorStageFilterId() === removedStage.id) {
      this.editorStageFilterId.set('');
    }
  }

  protected onStageValidationErrorChanged(error: TranslationMessage | null): void {
    this.editorError.set(error);
  }

  protected returnToDrillSearch(): void {
    this.closeAssignmentPicker();
    this.selectedEditorDrillId.set(null);
  }

  protected selectEditorDrill(drillId: string): void {
    if (this.trainingData()?.drills.some((drill) => drill.id === drillId)) {
      this.closeAssignmentPicker();
      this.selectedEditorDrillId.set(drillId);
    }
  }

  protected addDrill(): void {
    const data = this.trainingData();
    const firstStage = this.stages()[0];
    if (!data || this.isLoading) {
      return;
    }

    const title = this.translate.instant('editor.newDrillTitle');
    if (typeof title !== 'string') {
      throw new Error('The new drill title must be a string.');
    }

    const existingIds = new Set(data.drills.map((drill) => drill.id));
    let id = 'new-drill';
    let suffix = 2;
    while (existingIds.has(id)) {
      id = `new-drill-${suffix}`;
      suffix += 1;
    }

    const drill: Drill = {
      id,
      title,
      availableStageIds: firstStage ? [firstStage.id] : [],
      labelIds: [],
      descriptionMarkdown: '',
      modificationIds: [],
    };
    if (
      !this.applyTrainingDataChange((current) => ({
        ...current,
        drills: [...current.drills, drill],
      }))
    ) {
      return;
    }
    this.selectedEditorDrillId.set(drill.id);
    this.clearEditorFilters();
  }

  protected confirmDeleteDrill(drill: Drill): void {
    const message = this.translate.instant('editor.deleteDrillConfirmation', {
      title: drill.title,
    });
    if (typeof message !== 'string') {
      throw new Error('The drill deletion confirmation must be a string.');
    }
    if (typeof window !== 'undefined' && !window.confirm(message)) {
      return;
    }

    if (
      !this.applyTrainingDataChange((data) => ({
        ...data,
        drills: data.drills.filter((candidate) => candidate.id !== drill.id),
      }))
    ) {
      return;
    }

    this.selectedEditorDrillId.set(null);
  }

  protected onDrillTitleChanged(drillId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = this.trainingData()?.drills.find((drill) => drill.id === drillId)?.title ?? '';
      this.editorError.set({ key: 'editor.titleRequired' });
      return;
    }
    if (!this.updateDrill(drillId, (drill) => ({ ...drill, title: input.value }))) {
      input.value = this.trainingData()?.drills.find((drill) => drill.id === drillId)?.title ?? '';
    }
  }

  protected onDrillDescriptionChanged(drillId: string, markdown: string): void {
    this.updateDrill(drillId, (drill) => ({ ...drill, descriptionMarkdown: markdown }));
  }

  protected addCoachingPoint(drill: Drill): void {
    if (this.isLoading) {
      return;
    }

    const point = this.translate.instant('editor.newCoachingPoint');
    if (typeof point !== 'string' || point.trim().length === 0) {
      throw new Error('The new coaching point must be a non-empty string.');
    }

    this.updateDrill(drill.id, (current) => ({
      ...current,
      coachingPoints: [...(current.coachingPoints ?? []), point],
    }));
  }

  protected onCoachingPointChanged(drill: Drill, index: number, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLTextAreaElement)) {
      return;
    }

    const currentPoint = this.trainingData()?.drills.find((candidate) => candidate.id === drill.id)
      ?.coachingPoints?.[index];
    if (currentPoint === undefined) {
      input.value = '';
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = currentPoint;
      this.editorError.set({ key: 'editor.coachingPointRequired' });
      return;
    }
    if (
      !this.updateDrill(drill.id, (current) => ({
        ...current,
        coachingPoints: (current.coachingPoints ?? []).map((point, pointIndex) =>
          pointIndex === index ? input.value : point,
        ),
      }))
    ) {
      input.value = currentPoint;
    }
  }

  protected moveCoachingPoint(drill: Drill, index: number, direction: -1 | 1): void {
    const points = [...(drill.coachingPoints ?? [])];
    const destination = index + direction;
    if (
      this.isLoading ||
      index < 0 ||
      index >= points.length ||
      destination < 0 ||
      destination >= points.length
    ) {
      return;
    }

    const point = points[index];
    const destinationPoint = points[destination];
    if (point === undefined || destinationPoint === undefined) {
      return;
    }

    points[index] = destinationPoint;
    points[destination] = point;
    this.updateDrill(drill.id, (current) => ({ ...current, coachingPoints: points }));
  }

  protected deleteCoachingPoint(drill: Drill, index: number): void {
    if (this.isLoading) {
      return;
    }

    this.updateDrill(drill.id, (current) => ({
      ...current,
      coachingPoints: (current.coachingPoints ?? []).filter(
        (_, pointIndex) => pointIndex !== index,
      ),
    }));
  }

  protected onDescriptionFormattingFailed(): void {
    this.editorError.set({ key: 'editor.formattingFailed' });
  }

  protected onDrillStageToggled(drill: Drill, stageId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const availableStageIds = input.checked
      ? [...drill.availableStageIds, stageId]
      : drill.availableStageIds.filter((id) => id !== stageId);
    if (!this.updateDrill(drill.id, (current) => ({ ...current, availableStageIds }))) {
      input.checked = drill.availableStageIds.includes(stageId);
    }
  }

  private updateDrill(drillId: string, update: (drill: Drill) => Drill): boolean {
    return this.applyTrainingDataChange((data) => ({
      ...data,
      drills: data.drills.map((drill) => (drill.id === drillId ? update(drill) : drill)),
    }));
  }

  private updateModification(
    modificationId: string,
    update: (modification: ModificationDefinition) => ModificationDefinition,
  ): boolean {
    return this.applyTrainingDataChange((data) => ({
      ...data,
      catalog: {
        ...data.catalog,
        modifications: data.catalog.modifications.map((modification) =>
          modification.id === modificationId ? update(modification) : modification,
        ),
      },
    }));
  }

  private translatedString(key: string): string {
    const value = this.translate.instant(key);
    if (typeof value !== 'string' || value.trim().length === 0) {
      throw new Error(`The translation "${key}" must be a non-empty string.`);
    }
    return value;
  }

  private filterByQuery<T extends { label: string }>(items: T[], query: string): T[] {
    const normalizedQuery = query.trim().toLowerCase();
    return items.filter((item) => item.label.toLowerCase().includes(normalizedQuery));
  }

  private replaceReferenceId(ids: string[], removedId: string, replacementId: string): string[] {
    const updatedIds: string[] = [];
    for (const id of ids) {
      const updatedId = id === removedId ? replacementId : id;
      if (updatedId && !updatedIds.includes(updatedId)) {
        updatedIds.push(updatedId);
      }
    }
    return updatedIds;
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
