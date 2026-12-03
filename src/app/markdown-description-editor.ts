import {
  Component,
  ElementRef,
  EventEmitter,
  HostListener,
  Input,
  OnChanges,
  Output,
  SimpleChanges,
  ViewChild,
  signal,
} from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { renderMarkdown } from './markdown.pipe';
import { markdownFromEditableContent } from './markdown-serializer';

type FormattingCommand = 'bold' | 'italic' | 'insertUnorderedList' | 'insertOrderedList';

@Component({
  selector: 'app-markdown-description-editor',
  imports: [TranslatePipe],
  templateUrl: './markdown-description-editor.html',
  styleUrl: './markdown-description-editor.css',
})
export class MarkdownDescriptionEditor implements OnChanges {
  @Input() markdown = '';
  @Input() disabled = false;
  @Output() readonly markdownChange = new EventEmitter<string>();
  @Output() readonly formattingFailed = new EventEmitter<void>();
  @ViewChild('surface') private surface?: ElementRef<HTMLDivElement>;

  protected readonly renderedHtml = signal('');
  protected readonly boldActive = signal(false);
  protected readonly italicActive = signal(false);
  private lastEmittedMarkdown = '';
  private savedSelection: Range | null = null;

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['markdown']) {
      this.lastEmittedMarkdown = this.markdown;
      if (!this.isFocusedWithinEditor()) {
        this.renderedHtml.set(renderMarkdown(this.markdown));
        this.savedSelection = null;
      }
    }
  }

  protected applyFormatting(command: FormattingCommand): void {
    const surface = this.surface?.nativeElement;
    if (!surface || this.disabled) {
      return;
    }

    surface.focus();
    this.restoreSelection(surface);
    if (!document.execCommand(command)) {
      this.formattingFailed.emit();
      return;
    }
    this.onInput();
    this.updateInlineFormattingState();
  }

  @HostListener('document:selectionchange')
  protected onSelectionChanged(): void {
    const surface = this.surface?.nativeElement;
    const selection = document.getSelection();
    if (surface && selection?.anchorNode && surface.contains(selection.anchorNode)) {
      this.saveSelection(surface);
      this.updateInlineFormattingState();
    }
  }

  protected onInput(): void {
    const surface = this.surface?.nativeElement;
    if (!surface || this.disabled) {
      return;
    }

    this.emitMarkdown(markdownFromEditableContent(surface));
    this.saveSelection(surface);
    this.updateInlineFormattingState();
  }

  protected onBlur(): void {
    const surface = this.surface?.nativeElement;
    if (surface) {
      this.saveSelection(surface);
    }
  }

  protected onPaste(event: ClipboardEvent): void {
    event.preventDefault();
    const text = event.clipboardData?.getData('text/plain');
    if (text !== undefined) {
      if (!text) {
        return;
      }
      if (document.execCommand('insertText', false, text)) {
        this.onInput();
      } else {
        this.formattingFailed.emit();
      }
    } else {
      this.formattingFailed.emit();
    }
  }

  protected preserveSelection(event: PointerEvent): void {
    event.preventDefault();
  }

  private isFocusedWithinEditor(): boolean {
    const editor = this.surface?.nativeElement.parentElement;
    return (
      typeof document !== 'undefined' &&
      editor !== null &&
      editor !== undefined &&
      editor.contains(document.activeElement)
    );
  }

  private emitMarkdown(markdown: string): void {
    if (markdown !== this.lastEmittedMarkdown) {
      this.lastEmittedMarkdown = markdown;
      this.markdownChange.emit(markdown);
    }
  }

  private saveSelection(surface: HTMLDivElement): void {
    const selection = document.getSelection();
    if (selection?.rangeCount && surface.contains(selection.anchorNode)) {
      this.savedSelection = selection.getRangeAt(0).cloneRange();
    }
  }

  private restoreSelection(surface: HTMLDivElement): void {
    if (!this.savedSelection || !surface.contains(this.savedSelection.startContainer)) {
      return;
    }

    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(this.savedSelection);
    this.savedSelection = null;
  }

  private updateInlineFormattingState(): void {
    const queryCommandState = document.queryCommandState;
    if (typeof queryCommandState !== 'function') {
      return;
    }
    this.boldActive.set(queryCommandState.call(document, 'bold'));
    this.italicActive.set(queryCommandState.call(document, 'italic'));
  }
}
