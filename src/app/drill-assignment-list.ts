import { Component, EventEmitter, Input, Output } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { SearchField } from './search-field';

export interface DrillAssignmentItem {
  id: string;
  label: string;
}

@Component({
  selector: 'app-drill-assignment-list',
  imports: [SearchField, TranslatePipe],
  templateUrl: './drill-assignment-list.html',
  styleUrl: './drill-assignment-list.css',
})
export class DrillAssignmentList {
  @Input({ required: true }) legend!: string;
  @Input({ required: true }) assignedItems!: readonly DrillAssignmentItem[];
  @Input({ required: true }) availableItems!: readonly DrillAssignmentItem[];
  @Input({ required: true }) searchLabel!: string;
  @Input({ required: true }) noAssignedMessage!: string;
  @Input({ required: true }) noCatalogItemsMessage!: string;
  @Input({ required: true }) noSearchMatchesMessage!: string;
  @Input({ required: true }) addMessage!: string;
  @Input({ required: true }) closeMessage!: string;
  @Input({ required: true }) addAriaMessage!: string;
  @Input({ required: true }) removeAriaMessage!: string;
  @Input({ required: true }) pickerId!: string;
  @Input() pickerOpen = false;
  @Input() searchQuery = '';
  @Input() disabled = false;
  @Input() catalogItemCount = 0;
  @Input() hasUnassignedItems = false;

  @Output() readonly pickerToggle = new EventEmitter<void>();
  @Output() readonly searchQueryChange = new EventEmitter<string>();
  @Output() readonly itemAdd = new EventEmitter<string>();
  @Output() readonly itemRemove = new EventEmitter<string>();
}
