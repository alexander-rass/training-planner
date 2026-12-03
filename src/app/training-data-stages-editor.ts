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
import { Drill, MAX_DRILL_COUNT_PER_STAGE, StageDefinition, TrainingData } from './training-data';
import { nextAvailableId } from './editor-utils';
import { TranslationMessage } from './translation-message';
import { AffectedDrillsSummary } from './affected-drills-summary';

@Component({
  selector: 'app-training-data-stages-editor',
  imports: [AffectedDrillsSummary, TranslatePipe],
  templateUrl: './training-data-stages-editor.html',
  styleUrl: './training-data-stages-editor.css',
})
export class TrainingDataStagesEditor implements OnChanges {
  private readonly translate = inject(TranslateService);

  @Input({ required: true }) trainingData!: TrainingData;
  @Input() isLoading = false;
  @Output() readonly trainingDataChangeRequested = new EventEmitter<TrainingData>();
  @Output() readonly validationError = new EventEmitter<TranslationMessage | null>();
  @Output() readonly returnToHome = new EventEmitter<void>();

  protected readonly maxDrillCount = MAX_DRILL_COUNT_PER_STAGE;
  protected readonly pendingStageDeletionId = signal<string | null>(null);
  protected readonly stageReassignmentId = signal('');

  ngOnChanges(changes: SimpleChanges): void {
    if (
      changes['trainingData'] &&
      this.pendingStageDeletionId() !== null &&
      !this.trainingData.catalog.stages.some((stage) => stage.id === this.pendingStageDeletionId())
    ) {
      this.cancelStageDeletion();
    }
  }

  protected stages(): StageDefinition[] {
    return [...this.trainingData.catalog.stages].sort((a, b) => a.order - b.order);
  }

  protected addStage(): void {
    if (this.isLoading) {
      return;
    }

    const label = this.translatedString('editor.newStageLabel');
    const stages = this.stages().map((stage, index) => ({ ...stage, order: index + 1 }));
    const id = nextAvailableId(
      'new-stage',
      stages.map((stage) => stage.id),
    );
    this.requestChange({
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        stages: [...stages, { id, label, order: stages.length + 1, defaultDrillCount: 1 }],
      },
    });
  }

  protected onStageLabelChanged(stage: StageDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }
    if (input.value.trim().length === 0) {
      input.value = stage.label;
      this.validationError.emit({ key: 'editor.stageLabelRequired' });
      return;
    }

    this.requestChange(
      this.updateStage(stage.id, (current) => ({ ...current, label: input.value })),
    );
    input.value = stage.label;
  }

  protected onStageDefaultDrillCountChanged(stage: StageDefinition, event: Event): void {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const count = Number(input.value);
    if (
      !input.value.trim() ||
      !Number.isSafeInteger(count) ||
      count < 0 ||
      count > MAX_DRILL_COUNT_PER_STAGE
    ) {
      input.value = String(stage.defaultDrillCount);
      this.validationError.emit({
        key: 'editor.invalidStageDrillCount',
        params: { max: MAX_DRILL_COUNT_PER_STAGE },
      });
      return;
    }

    this.requestChange(
      this.updateStage(stage.id, (current) => ({ ...current, defaultDrillCount: count })),
    );
    input.value = String(stage.defaultDrillCount);
  }

  protected moveStage(stageId: string, direction: -1 | 1): void {
    const stages = this.stages();
    const index = stages.findIndex((stage) => stage.id === stageId);
    const destination = index + direction;
    if (index < 0 || destination < 0 || destination >= stages.length || this.isLoading) {
      return;
    }

    [stages[index], stages[destination]] = [stages[destination], stages[index]];
    const reorderedStages = stages.map((stage, order) => ({ ...stage, order: order + 1 }));
    this.requestChange({
      ...this.trainingData,
      catalog: { ...this.trainingData.catalog, stages: reorderedStages },
    });
  }

  protected drillsUsingStage(stageId: string): Drill[] {
    return this.trainingData.drills.filter((drill) => drill.availableStageIds.includes(stageId));
  }

  protected requestDeleteStage(stage: StageDefinition): void {
    if (this.isLoading) {
      return;
    }
    this.validationError.emit(null);
    this.pendingStageDeletionId.set(stage.id);
    this.stageReassignmentId.set('');
  }

  protected onStageReassignmentChanged(event: Event): void {
    const select = event.target;
    if (!(select instanceof HTMLSelectElement)) {
      return;
    }

    const stageId = this.pendingStageDeletionId();
    const validTarget =
      !select.value ||
      this.trainingData.catalog.stages.some(
        (stage) => stage.id === select.value && stage.id !== stageId,
      );
    if (validTarget) {
      this.stageReassignmentId.set(select.value);
    } else {
      select.value = this.stageReassignmentId();
    }
  }

  protected cancelStageDeletion(): void {
    this.pendingStageDeletionId.set(null);
    this.stageReassignmentId.set('');
  }

  protected confirmDeleteStage(stage: StageDefinition): void {
    if (this.pendingStageDeletionId() !== stage.id || this.isLoading) {
      return;
    }

    const targetStageId = this.stageReassignmentId();
    const remainingStages = this.stages()
      .filter((candidate) => candidate.id !== stage.id)
      .map((candidate, index) => ({ ...candidate, order: index + 1 }));
    if (targetStageId && !remainingStages.some((candidate) => candidate.id === targetStageId)) {
      this.validationError.emit({ key: 'editor.stageReassignmentUnavailable' });
      return;
    }

    this.requestChange({
      ...this.trainingData,
      catalog: { ...this.trainingData.catalog, stages: remainingStages },
      drills: this.trainingData.drills.map((drill) => {
        if (!drill.availableStageIds.includes(stage.id)) {
          return drill;
        }

        const availableStageIds = drill.availableStageIds.filter((id) => id !== stage.id);
        if (targetStageId && !availableStageIds.includes(targetStageId)) {
          availableStageIds.push(targetStageId);
        }
        return { ...drill, availableStageIds };
      }),
    });
  }

  private requestChange(trainingData: TrainingData): void {
    this.validationError.emit(null);
    this.trainingDataChangeRequested.emit(trainingData);
  }

  private updateStage(
    stageId: string,
    update: (stage: StageDefinition) => StageDefinition,
  ): TrainingData {
    return {
      ...this.trainingData,
      catalog: {
        ...this.trainingData.catalog,
        stages: this.trainingData.catalog.stages.map((stage) =>
          stage.id === stageId ? update(stage) : stage,
        ),
      },
    };
  }

  private translatedString(key: string): string {
    const value = this.translate.instant(key);
    if (typeof value !== 'string') {
      throw new Error(`The translation "${key}" must be a string.`);
    }
    return value;
  }
}
