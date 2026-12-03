import { markdownFromEditableContent } from './markdown-serializer';

describe('markdownFromEditableContent', () => {
  it('escapes Markdown syntax typed as ordinary text', () => {
    const editable = document.createElement('div');
    editable.textContent =
      'Literal **stars** and _underscores_.\n1. not a list\n- not a bullet\n# not a heading\n![image](url)';

    expect(markdownFromEditableContent(editable)).toBe(
      'Literal \\*\\*stars\\*\\* and \\_underscores\\_.\n1\\. not a list\n\\- not a bullet\n\\# not a heading\n\\!\\[image\\]\\(url\\)',
    );
  });

  it('preserves emphasis when the browser uses styled spans', () => {
    const editable = document.createElement('div');
    editable.innerHTML =
      '<span style="font-weight: 700">Bold</span> <span style="font-style: italic">italic</span>';

    expect(markdownFromEditableContent(editable)).toBe('**Bold** *italic*');
  });

  it('serializes paragraphs and lists', () => {
    const editable = document.createElement('div');
    editable.innerHTML =
      '<p>Pass <strong>quickly</strong>.</p><ul><li>Move</li></ul><ol><li>Observe</li></ol>';

    expect(markdownFromEditableContent(editable)).toBe('Pass **quickly**.\n\n- Move\n\n1. Observe');
  });
});
