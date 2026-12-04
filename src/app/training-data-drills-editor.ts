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
import { filterByQuery, nextAvailableId } from './editor-utils';
import { DrillAssignmentList } from './drill-assignment-list';
import { MarkdownDescriptionEditor } from './markdown-description-editor';
import {
  Drill,
  DrillImage,
  DEFAULT_IMAGE_OUTPUT_LIMIT_MB,
  LabelDefinition,
  MAX_IMAGES_PER_DRILL,
  MAX_IMAGE_SIZE_BYTES,
  MAX_TOTAL_IMAGE_SIZE_PER_DRILL_BYTES,
  MIN_IMAGE_OUTPUT_LIMIT_MB,
  ModificationDefinition,
  StageDefinition,
  TrainingData,
  base64ByteLength,
} from './training-data';
import { downsampleImage } from './image-downsampling';
import { TranslationMessage } from './translation-message';

export interface DrillEditorFilterState {
  query: string;
  stageId: string;
  labelId: string;
}

export interface DrillDataChangeRequest {
  trainingData: TrainingData;
  clearFilters?: boolean;
}

@Component({
  selector: 'app-training-data-drills-editor',
  imports: [DrillAssignmentList, MarkdownDescriptionEditor, TranslatePipe],
  templateUrl: './training-data-drills-editor.html',
  styleUrl: './training-data-drills-editor.css',
})
export class TrainingDataDrillsEditor implements OnChanges {
  private readonly translate = inject(TranslateService);

  @Input({ required: true }) trainingData!: TrainingData;
  @Input({ required: true }) filterState!: DrillEditorFilterState;
  @Input() isLoading = false;
  @Output() readonly trainingDataChangeRequested = new EventEmitter<DrillDataChangeRequest>();
  @Output() readonly filterStateChange = new EventEmitter<DrillEditorFilterState>();
  @Output() readonly validationError = new EventEmitter<TranslationMessage | null>();
  @Output() readonly returnToHome = new EventEmitter<void>();

  protected readonly selectedDrillId = signal<string | null>(null);
  protected readonly assignmentPicker = signal<'labels' | 'modifications' | null>(null);
  protected readonly assignmentSearchQuery = signal('');
  protected readonly isAddingImages = signal(false);
  protected readonly imageOutputLimitMb = signal(DEFAULT_IMAGE_OUTPUT_LIMIT_MB);
  protected readonly maxImagesPerDrill = MAX_IMAGES_PER_DRILL;
  protected readonly maxImageSizeMegabytes = MAX_IMAGE_SIZE_BYTES / 1_000_000;
  protected readonly maxTotalImageSizeMegabytes = MAX_TOTAL_IMAGE_SIZE_PER_DRILL_BYTES / 1_000_000;
  protected readonly minImageOutputLimitMb = MIN_IMAGE_OUTPUT_LIMIT_MB;
  private readonly pendingNewDrillId = signal<string | null>(null);

  ngOnChanges(changes: SimpleChanges): void {
    if (!changes['trainingData']) {
      return;
    }

    const pendingNewDrillId = this.pendingNewDrillId();
    if (pendingNewDrillId) {
      this.pendingNewDrillId.set(null);
      if (this.trainingData.drills.some((drill) => drill.id === pendingNewDrillId)) {
        this.selectedDrillId.set(pendingNewDrillId);
      }
    }

    const selectedDrillId = this.selectedDrillId();
    if (
      selectedDrillId &&
      !this.trainingData.drills.some((drill) => drill.id === selectedDrillId)
    ) {
      this.selectedDrillId.set(null);
      this.closeAssignmentPicker();
    }
  }

  protected editorDrill(): Drill | undefined {
    const selectedId = this.selectedDrillId();
    return this.trainingData.drills.find((drill) => drill.id === selectedId);
  }

  protected stages(): StageDefinition[] {
    return [...this.trainingData.catalog.stages].sort((a, b) => a.order - b.order);
  }

  protected filteredEditorDrills(): Drill[] {
    const query = this.filterState.query.trim().toLowerCase();
    const labelsById = new Map(
      this.trainingData.catalog.labels.map((label) => [label.id, label.label]),
    );
    return this.trainingData.drills.filter(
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
        (!this.filterState.stageId || drill.availableStageIds.includes(this.filterState.stageId)) &&
        (!this.filterState.labelId || drill.labelIds.includes(this.filterState.labelId)),
    );
  }

  protected onEditorSearchChanged(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.filterStateChange.emit({ ...this.filterState, query: input.value });
    }
  }

  protected onEditorStageFilterChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const stageId = select.value;
    if (!stageId || this.trainingData.catalog.stages.some((stage) => stage.id === stageId)) {
      this.filterStateChange.emit({ ...this.filterState, stageId });
    } else {
      select.value = this.filterState.stageId;
    }
  }

  protected onEditorLabelFilterChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const labelId = select.value;
    if (!labelId || this.trainingData.catalog.labels.some((label) => label.id === labelId)) {
      this.filterStateChange.emit({ ...this.filterState, labelId });
    } else {
      select.value = this.filterState.labelId;
    }
  }

  protected clearEditorFilters(): void {
    this.filterStateChange.emit({ query: '', stageId: '', labelId: '' });
  }

  protected selectEditorDrill(drillId: string): void {
    if (this.trainingData.drills.some((drill) => drill.id === drillId)) {
      this.closeAssignmentPicker();
      this.selectedDrillId.set(drillId);
    }
  }

  protected returnToDrillSearch(): void {
    this.closeAssignmentPicker();
    this.selectedDrillId.set(null);
  }

  protected returnToEditorHome(): void {
    this.closeAssignmentPicker();
    this.selectedDrillId.set(null);
    this.returnToHome.emit();
  }

  protected addDrill(): void {
    if (this.isLoading) {
      return;
    }

    const title = this.translate.instant('editor.newDrillTitle');
    if (typeof title !== 'string') {
      throw new Error('The new drill title must be a string.');
    }

    const existingIds = new Set(this.trainingData.drills.map((drill) => drill.id));
    let id = 'new-drill';
    let suffix = 2;
    while (existingIds.has(id)) {
      id = `new-drill-${suffix}`;
      suffix += 1;
    }

    const firstStage = this.stages()[0];
    const drill: Drill = {
      id,
      title,
      availableStageIds: firstStage ? [firstStage.id] : [],
      labelIds: [],
      descriptionMarkdown: '',
      modificationIds: [],
      images: [],
    };
    this.pendingNewDrillId.set(drill.id);
    this.requestChange(
      {
        ...this.trainingData,
        drills: [...this.trainingData.drills, drill],
      },
      true,
    );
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

    this.requestChange({
      ...this.trainingData,
      drills: this.trainingData.drills.filter((candidate) => candidate.id !== drill.id),
    });
  }

  protected onDrillTitleChanged(drillId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    const currentDrill = this.trainingData.drills.find((drill) => drill.id === drillId);
    if (!currentDrill) {
      input.value = '';
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = currentDrill.title;
      this.validationError.emit({ key: 'editor.titleRequired' });
      return;
    }

    this.updateDrill(drillId, (drill) => ({ ...drill, title: input.value }));
    input.value = currentDrill.title;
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

  protected async onDrillImagesSelected(drill: Drill, event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const files = Array.from(input.files ?? []);
    input.value = '';
    if (files.length === 0 || this.isLoading || this.isAddingImages()) {
      return;
    }

    const currentDrill = this.trainingData.drills.find((candidate) => candidate.id === drill.id);
    if (!currentDrill) {
      return;
    }

    const currentImages = currentDrill.images ?? [];
    if (currentImages.length + files.length > MAX_IMAGES_PER_DRILL) {
      this.validationError.emit({
        key: 'editor.imageCountLimit',
        params: { max: MAX_IMAGES_PER_DRILL },
      });
      return;
    }
    if (files.some((file) => !isSupportedImageType(file.type))) {
      this.validationError.emit({ key: 'editor.imageTypeUnsupported' });
      return;
    }
    if (files.some((file) => file.size > MAX_IMAGE_SIZE_BYTES)) {
      this.validationError.emit({
        key: 'editor.imageSizeLimit',
        params: { max: MAX_IMAGE_SIZE_BYTES / 1_000_000 },
      });
      return;
    }

    const maxOutputBytes = Math.round(this.imageOutputLimitMb() * 1_000_000);
    this.isAddingImages.set(true);
    let images: DrillImage[];
    try {
      const imageIds = currentImages.map((image) => image.id);
      images = [];
      for (const file of files) {
        if (!isSupportedImageType(file.type)) {
          this.validationError.emit({ key: 'editor.imageTypeUnsupported' });
          return;
        }
        const id = nextAvailableId(`${drill.id}-image`, imageIds);
        imageIds.push(id);
        const processedImage = await downsampleImage(file, maxOutputBytes);
        images.push({ id, ...processedImage });
      }
    } catch {
      this.validationError.emit({ key: 'editor.imageProcessingFailed' });
      return;
    } finally {
      this.isAddingImages.set(false);
    }

    const currentSize = currentImages.reduce(
      (total, image) => total + base64ByteLength(image.base64),
      0,
    );
    const processedSize = images.reduce(
      (total, image) => total + base64ByteLength(image.base64),
      0,
    );
    if (currentSize + processedSize > MAX_TOTAL_IMAGE_SIZE_PER_DRILL_BYTES) {
      this.validationError.emit({
        key: 'editor.imageTotalSizeLimit',
        params: { max: MAX_TOTAL_IMAGE_SIZE_PER_DRILL_BYTES / 1_000_000 },
      });
      return;
    }

    this.updateDrill(drill.id, (current) => ({
      ...current,
      images: [...(current.images ?? []), ...images],
    }));
  }

  protected onImageOutputLimitChanged(event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const value = Number(input.value);
    if (
      !Number.isFinite(value) ||
      value < MIN_IMAGE_OUTPUT_LIMIT_MB ||
      value > this.maxImageSizeMegabytes
    ) {
      input.value = String(this.imageOutputLimitMb());
      this.validationError.emit({
        key: 'editor.imageOutputLimitRange',
        params: { min: MIN_IMAGE_OUTPUT_LIMIT_MB, max: this.maxImageSizeMegabytes },
      });
      return;
    }

    this.imageOutputLimitMb.set(value);
    this.validationError.emit(null);
  }

  protected deleteDrillImage(drill: Drill, imageId: string): void {
    if (this.isLoading || this.isAddingImages()) {
      return;
    }

    this.updateDrill(drill.id, (current) => ({
      ...current,
      images: (current.images ?? []).filter((image) => image.id !== imageId),
    }));
  }

  protected imageSource(image: DrillImage): string {
    return `data:${image.mimeType};base64,${image.base64}`;
  }

  protected onCoachingPointChanged(drill: Drill, index: number, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLTextAreaElement)) {
      return;
    }

    const currentPoint = this.trainingData.drills.find((candidate) => candidate.id === drill.id)
      ?.coachingPoints?.[index];
    if (currentPoint === undefined) {
      input.value = '';
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = currentPoint;
      this.validationError.emit({ key: 'editor.coachingPointRequired' });
      return;
    }

    this.updateDrill(drill.id, (current) => ({
      ...current,
      coachingPoints: (current.coachingPoints ?? []).map((point, pointIndex) =>
        pointIndex === index ? input.value : point,
      ),
    }));
    input.value = currentPoint;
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
    this.validationError.emit({ key: 'editor.formattingFailed' });
  }

  protected onDrillStageToggled(drill: Drill, stageId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const availableStageIds = input.checked
      ? [...drill.availableStageIds, stageId]
      : drill.availableStageIds.filter((id) => id !== stageId);
    input.checked = drill.availableStageIds.includes(stageId);
    this.updateDrill(drill.id, (current) => ({ ...current, availableStageIds }));
  }

  protected onAssignmentSearchChanged(query: string): void {
    this.assignmentSearchQuery.set(query);
  }

  protected assignedLabels(drill: Drill): LabelDefinition[] {
    return this.trainingData.catalog.labels.filter((label) => drill.labelIds.includes(label.id));
  }

  protected assignedModifications(drill: Drill): ModificationDefinition[] {
    return this.trainingData.catalog.modifications.filter((modification) =>
      drill.modificationIds.includes(modification.id),
    );
  }

  protected availableLabelsForDrill(drill: Drill): LabelDefinition[] {
    const unassignedLabels = this.trainingData.catalog.labels.filter(
      (label) => !drill.labelIds.includes(label.id),
    );
    return filterByQuery(unassignedLabels, this.assignmentSearchQuery());
  }

  protected availableModificationsForDrill(drill: Drill): ModificationDefinition[] {
    const unassignedModifications = this.trainingData.catalog.modifications.filter(
      (modification) => !drill.modificationIds.includes(modification.id),
    );
    return filterByQuery(unassignedModifications, this.assignmentSearchQuery());
  }

  protected hasUnassignedLabels(drill: Drill): boolean {
    return this.trainingData.catalog.labels.some((label) => !drill.labelIds.includes(label.id));
  }

  protected hasUnassignedModifications(drill: Drill): boolean {
    return this.trainingData.catalog.modifications.some(
      (modification) => !drill.modificationIds.includes(modification.id),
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

  private updateDrill(drillId: string, update: (drill: Drill) => Drill): void {
    if (this.isLoading) {
      return;
    }
    this.requestChange({
      ...this.trainingData,
      drills: this.trainingData.drills.map((drill) =>
        drill.id === drillId ? update(drill) : drill,
      ),
    });
  }

  private requestChange(trainingData: TrainingData, clearFilters = false): void {
    this.validationError.emit(null);
    this.trainingDataChangeRequested.emit(
      clearFilters ? { trainingData, clearFilters } : { trainingData },
    );
  }
}

function isSupportedImageType(value: string): value is DrillImage['mimeType'] {
  return value === 'image/jpeg' || value === 'image/png';
}
