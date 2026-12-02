import { Component, EventEmitter, Input, Output } from '@angular/core';

@Component({
  selector: 'app-search-field',
  templateUrl: './search-field.html',
})
export class SearchField {
  @Input({ required: true }) label!: string;
  @Input() query = '';
  @Input() disabled = false;
  @Output() readonly queryChange = new EventEmitter<string>();

  protected onInput(event: Event): void {
    const input = event.target;
    if (input instanceof HTMLInputElement) {
      this.queryChange.emit(input.value);
    }
  }
}
