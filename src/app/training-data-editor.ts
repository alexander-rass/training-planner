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
import { filterByQuery } from './editor-utils';
import { SearchField } from './search-field';
import {
  Drill,
  LabelDefinition,
  ModificationDefinition,
  StageDefinition,
  TrainingData,
} from './training-data';
import { ModificationSelectionMapping } from './training-plan';
import { TrainingDataStore } from './training-data-store';
import { TrainingDataLabelsEditor } from './training-data-labels-editor';
import type { LabelDataChangeRequest } from './training-data-labels-editor';
import { TrainingDataModificationsEditor } from './training-data-modifications-editor';
import type { ModificationDataChangeRequest } from './training-data-modifications-editor';
import { TrainingDataStagesEditor } from './training-data-stages-editor';
import { TranslationMessage } from './translation-message';

type EditorSection = 'home' | 'drills' | 'stages' | 'labels' | 'modifications';

@Component({
  selector: 'app-training-data-editor',
  imports: [
    MarkdownDescriptionEditor,
    SearchField,
    TrainingDataLabelsEditor,
    TrainingDataModificationsEditor,
    TrainingDataStagesEditor,
    TranslatePipe,
  ],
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
  protected readonly assignmentPicker = signal<'labels' | 'modifications' | null>(null);
  protected readonly assignmentSearchQuery = signal('');
  protected readonly editorStageFilterId = signal('');
  protected readonly editorLabelFilterId = signal('');
  protected readonly editorError = signal<TranslationMessage | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resetToken']) {
      this.editorSection.set('home');
      this.selectedEditorDrillId.set(null);
      this.closeAssignmentPicker();
      this.editorSearchQuery.set('');
      this.editorStageFilterId.set('');
      this.editorLabelFilterId.set('');
      this.editorError.set(null);
    } else if (changes['isEditing'] && !this.isEditing) {
      this.editorSection.set('home');
      this.selectedEditorDrillId.set(null);
      this.closeAssignmentPicker();
    }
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
    return filterByQuery(unassignedLabels, this.assignmentSearchQuery());
  }

  protected availableModificationsForDrill(drill: Drill): ModificationDefinition[] {
    const modifications = this.trainingData()?.catalog.modifications ?? [];
    const unassignedModifications = modifications.filter(
      (modification) => !drill.modificationIds.includes(modification.id),
    );
    return filterByQuery(unassignedModifications, this.assignmentSearchQuery());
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
  }

  protected returnToEditorHome(): void {
    this.editorSection.set('home');
    this.selectedEditorDrillId.set(null);
    this.closeAssignmentPicker();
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

  protected onLabelDataChangeRequested(request: LabelDataChangeRequest): void {
    const applied = this.applyTrainingDataChange(() => request.trainingData);
    if (applied && request.deletedLabel && this.editorLabelFilterId() === request.deletedLabel.id) {
      this.editorLabelFilterId.set(request.deletedLabel.replacementId);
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
