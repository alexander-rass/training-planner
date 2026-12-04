import {
  Component,
  computed,
  inject,
  Input,
  OnChanges,
  signal,
  SimpleChanges,
} from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { MarkdownPipe } from './markdown.pipe';
import {
  Drill,
  DrillImage,
  MAX_DRILL_COUNT_PER_STAGE,
  ModificationDefinition,
  StageDefinition,
} from './training-data';
import {
  formatWhatsAppPlan,
  ModificationSelectionMapping,
  PlanSlot,
  createPlanSlots,
  reconcileTrainingPlan,
  resizePlanSlots,
  StagePlan,
  whatsAppToMarkdown,
} from './training-plan';
import { TrainingDataStore } from './training-data-store';
import { TranslationMessage } from './translation-message';

interface PlannedImageShare {
  drill: Drill;
  image: DrillImage;
  drillOrder: number;
  order: number;
  total: number;
}

@Component({
  selector: 'app-training-plan-view',
  imports: [MarkdownPipe, TranslatePipe],
  templateUrl: './training-plan-view.html',
  styleUrl: './training-plan-view.css',
})
export class TrainingPlanView implements OnChanges {
  private readonly trainingDataStore = inject(TrainingDataStore);
  private readonly translate = inject(TranslateService);
  private readonly translatedCoachingPointsLabel =
    this.translate.translate('drills.coachingPoints');
  private stageDefaultDrillCounts = new Map<string, number>();

  @Input() isVisible = true;
  @Input() resetToken = 0;
  @Input() dataChangeToken = 0;
  @Input() modificationSelectionMapping: ModificationSelectionMapping | null = null;

  protected readonly trainingData = this.trainingDataStore.trainingData;
  protected readonly maxDrillCount = MAX_DRILL_COUNT_PER_STAGE;
  protected readonly selectedLabelIds = signal<ReadonlySet<string>>(new Set());
  protected readonly stagePlans = signal<StagePlan[]>([]);
  protected readonly plannedImages = computed(() => {
    const data = this.trainingData();
    if (!data) {
      return [];
    }

    const drillsById = new Map(data.drills.map((drill) => [drill.id, drill]));
    const seenDrillIds = new Set<string>();
    const selectedDrills: Drill[] = [];
    for (const stagePlan of this.stagePlans()) {
      for (const slot of stagePlan.slots) {
        if (!slot.drillId || seenDrillIds.has(slot.drillId)) {
          continue;
        }

        const drill = drillsById.get(slot.drillId);
        if (!drill?.images?.length) {
          continue;
        }

        seenDrillIds.add(drill.id);
        selectedDrills.push(drill);
      }
    }

    return selectedDrills.flatMap((drill, drillIndex) =>
      (drill.images ?? []).map((image, imageIndex) => ({
        drill,
        image,
        drillOrder: drillIndex + 1,
        order: imageIndex + 1,
        total: drill.images?.length ?? 0,
      })),
    );
  });
  protected readonly nativeFileSharingAvailable = this.detectNativeFileSharing();
  protected readonly planError = signal<TranslationMessage | null>(null);
  protected readonly copied = signal(false);
  protected readonly copyError = signal<TranslationMessage | null>(null);
  protected readonly imageShareError = signal<TranslationMessage | null>(null);
  protected readonly whatsappMessage = computed(() => {
    const data = this.trainingData();
    const translatedLabel = this.translatedCoachingPointsLabel();
    return data
      ? formatWhatsAppPlan(
          data,
          this.stagePlans(),
          typeof translatedLabel === 'string' ? translatedLabel : 'Coaching points',
        )
      : '';
  });
  protected readonly whatsappPreview = computed(() => whatsAppToMarkdown(this.whatsappMessage()));

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['resetToken']) {
      this.resetPlan();
    } else if (changes['dataChangeToken']) {
      this.reconcileStagePlans(this.modificationSelectionMapping);
      this.resetCopyStatus();
    }
  }

  protected stages(): StageDefinition[] {
    const data = this.trainingData();
    return data ? [...data.catalog.stages].sort((a, b) => a.order - b.order) : [];
  }

  protected mainFilterLabels() {
    const data = this.trainingData();
    if (!data) {
      return [];
    }

    const labelsById = new Map(data.catalog.labels.map((label) => [label.id, label]));
    return data.catalog.mainFilterLabelIds
      .map((labelId) => labelsById.get(labelId))
      .filter((label) => label !== undefined);
  }

  protected additionalFilterLabels() {
    const data = this.trainingData();
    if (!data) {
      return [];
    }

    const mainFilterIds = new Set(data.catalog.mainFilterLabelIds);
    return data.catalog.labels.filter((label) => !mainFilterIds.has(label.id));
  }

  protected isLabelSelected(labelId: string): boolean {
    return this.selectedLabelIds().has(labelId);
  }

  protected toggleLabel(labelId: string): void {
    this.selectedLabelIds.update((selected) => {
      const next = new Set(selected);
      if (next.has(labelId)) {
        next.delete(labelId);
      } else {
        next.add(labelId);
      }
      return next;
    });
  }

  protected clearLabelFilters(): void {
    this.selectedLabelIds.set(new Set());
  }

  protected slotsForStage(stageId: string): PlanSlot[] {
    return this.stagePlans().find((plan) => plan.stageId === stageId)?.slots ?? [];
  }

  protected selectableDrills(stageId: string, selectedDrillId: string | null): Drill[] {
    const data = this.trainingData();
    if (!data) {
      return [];
    }

    const selectedLabels = this.selectedLabelIds();
    return data.drills.filter(
      (drill) =>
        drill.availableStageIds.includes(stageId) &&
        (drill.id === selectedDrillId ||
          [...selectedLabels].every((labelId) => drill.labelIds.includes(labelId))),
    );
  }

  protected drillForSlot(slot: PlanSlot): Drill | undefined {
    return this.trainingData()?.drills.find((drill) => drill.id === slot.drillId);
  }

  protected modificationsForDrill(drill: Drill): ModificationDefinition[] {
    const modifications = this.trainingData()?.catalog.modifications ?? [];
    const modificationsById = new Map(
      modifications.map((modification) => [modification.id, modification]),
    );
    return drill.modificationIds
      .map((modificationId) => modificationsById.get(modificationId))
      .filter((modification): modification is ModificationDefinition => modification !== undefined);
  }

  protected onDrillCountChanged(stageId: string, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const count = Number(input.value);
    const currentSlots = this.slotsForStage(stageId);
    if (!Number.isSafeInteger(count) || count < 0 || count > MAX_DRILL_COUNT_PER_STAGE) {
      input.value = String(currentSlots.length);
      this.planError.set({
        key: 'errors.invalidDrillCount',
        params: { max: MAX_DRILL_COUNT_PER_STAGE },
      });
      return;
    }

    this.planError.set(null);
    const nextSlots = resizePlanSlots(currentSlots, count);
    this.stagePlans.update((plans) =>
      plans.map((plan) => (plan.stageId === stageId ? { ...plan, slots: nextSlots } : plan)),
    );
    this.resetCopyStatus();
  }

  protected onDrillSelected(stageId: string, slotIndex: number, event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const selectedId = select.value || null;
    if (selectedId !== null) {
      const drill = this.trainingData()?.drills.find(
        (candidate) => candidate.id === selectedId && candidate.availableStageIds.includes(stageId),
      );
      if (!drill) {
        return;
      }
    }

    this.updatePlanSlot(stageId, slotIndex, () => ({
      drillId: selectedId,
      modificationSelections: {},
    }));
  }

  protected onModificationSelected(
    stageId: string,
    slotIndex: number,
    modification: ModificationDefinition,
    event: Event,
  ): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const optionId = select.value;
    if (optionId && !modification.options.some((option) => option.id === optionId)) {
      return;
    }

    this.updatePlanSlot(stageId, slotIndex, (slot) => {
      const modificationSelections = { ...slot.modificationSelections };
      if (optionId) {
        modificationSelections[modification.id] = optionId;
      } else {
        delete modificationSelections[modification.id];
      }
      return { ...slot, modificationSelections };
    });
  }

  protected async copyWhatsAppMessage(): Promise<void> {
    const message = this.whatsappMessage();
    if (!message) {
      return;
    }

    this.resetCopyStatus();
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) {
      this.copyError.set({ key: 'errors.clipboardUnavailable' });
      return;
    }

    try {
      await navigator.clipboard.writeText(message);
      this.copied.set(true);
    } catch {
      this.copyError.set({ key: 'errors.clipboardFailed' });
    }
  }

  protected imageSource(image: DrillImage): string {
    return `data:${image.mimeType};base64,${image.base64}`;
  }

  protected imageFilename(item: PlannedImageShare): string {
    const title = item.drill.title
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    const extension = item.image.mimeType === 'image/jpeg' ? 'jpg' : 'png';
    return `drill-${item.drillOrder}-${title || 'image'}-image-${item.order}-of-${item.total}.${extension}`;
  }

  protected async shareAllPlannedImages(): Promise<void> {
    const images = this.plannedImages();
    if (images.length === 0) {
      return;
    }

    this.imageShareError.set(null);
    await this.shareFiles({
      files: images.map((image) => this.toFile(image)),
      text: images.map((image) => this.imageCaption(image)).join('\n'),
    });
  }

  protected async sharePlannedImage(image: PlannedImageShare): Promise<void> {
    this.imageShareError.set(null);
    await this.shareFiles({
      files: [this.toFile(image)],
      text: this.imageCaption(image),
      title: image.drill.title,
    });
  }

  private resetPlan(): void {
    const data = this.trainingData();
    this.selectedLabelIds.set(new Set());
    this.planError.set(null);
    this.stageDefaultDrillCounts = new Map(
      data?.catalog.stages.map((stage) => [stage.id, stage.defaultDrillCount]) ?? [],
    );
    this.stagePlans.set(
      data
        ? [...data.catalog.stages]
            .sort((a, b) => a.order - b.order)
            .map((stage) => ({
              stageId: stage.id,
              slots: createPlanSlots(stage.defaultDrillCount),
            }))
        : [],
    );
    this.resetCopyStatus();
  }

  private updatePlanSlot(
    stageId: string,
    slotIndex: number,
    update: (slot: PlanSlot) => PlanSlot,
  ): void {
    this.stagePlans.update((plans) =>
      plans.map((plan) =>
        plan.stageId === stageId
          ? {
              ...plan,
              slots: plan.slots.map((slot, index) => (index === slotIndex ? update(slot) : slot)),
            }
          : plan,
      ),
    );
    this.resetCopyStatus();
  }

  private reconcileStagePlans(mapping: ModificationSelectionMapping | null = null): void {
    const data = this.trainingData();
    if (!data) {
      return;
    }

    const reconciled = reconcileTrainingPlan(
      data,
      this.stagePlans(),
      this.stageDefaultDrillCounts,
      this.selectedLabelIds(),
      mapping,
    );
    this.stagePlans.set(reconciled.stagePlans);
    this.selectedLabelIds.set(reconciled.selectedLabelIds);
    this.stageDefaultDrillCounts = new Map(reconciled.defaultDrillCounts);
  }

  private resetCopyStatus(): void {
    this.copied.set(false);
    this.copyError.set(null);
    this.imageShareError.set(null);
  }

  private detectNativeFileSharing(): boolean {
    if (
      typeof navigator === 'undefined' ||
      typeof File === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function'
    ) {
      return false;
    }

    return navigator.canShare({
      files: [new File([], 'share-check.jpg', { type: 'image/jpeg' })],
    });
  }

  private async shareFiles(data: ShareData): Promise<void> {
    if (
      typeof navigator === 'undefined' ||
      typeof navigator.share !== 'function' ||
      typeof navigator.canShare !== 'function' ||
      !navigator.canShare(data)
    ) {
      this.imageShareError.set({ key: 'share.fileShareUnavailable' });
      return;
    }

    try {
      await navigator.share(data);
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }

      this.imageShareError.set({ key: 'share.fileShareFailed' });
    }
  }

  private toFile(item: PlannedImageShare): File {
    const binary = atob(item.image.base64);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }

    return new File([bytes], this.imageFilename(item), { type: item.image.mimeType });
  }

  private imageCaption(item: PlannedImageShare): string {
    const position = this.translate.instant('share.imageCaption', {
      order: item.order,
      total: item.total,
    });
    if (typeof position !== 'string' || position.trim().length === 0) {
      throw new Error('The image position translation must be a non-empty string.');
    }

    return `${item.drill.title} — ${position}`;
  }
}
