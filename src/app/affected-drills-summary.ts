import { Component, Input } from '@angular/core';
import { Drill } from './training-data';

@Component({
  selector: 'app-affected-drills-summary',
  templateUrl: './affected-drills-summary.html',
  styleUrl: './affected-drills-summary.css',
})
export class AffectedDrillsSummary {
  @Input({ required: true }) drills!: readonly Drill[];
  @Input({ required: true }) usedMessage!: string;
  @Input({ required: true }) manyMessage!: string;
  @Input() unusedMessage: string | null = null;

  protected visibleDrills(): readonly Drill[] {
    return this.drills.length > 4 ? this.drills.slice(0, 2) : this.drills;
  }
}
