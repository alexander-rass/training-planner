export function markdownFromEditableContent(root: HTMLElement): string {
  return serializeChildren(root)
    .trim()
    .replace(/\n{3,}/g, '\n\n');
}

function serializeChildren(root: ParentNode): string {
  return Array.from(root.childNodes, serializeNode).join('');
}

function serializeNode(node: Node): string {
  if (node.nodeType === 3) {
    return escapeMarkdownText(node.nodeValue ?? '');
  }
  if (node.nodeType !== 1) {
    return '';
  }

  const element = node as Element;
  const children = serializeChildren(element);
  switch (element.tagName) {
    case 'B':
    case 'STRONG':
      return `**${children}**`;
    case 'I':
    case 'EM':
      return `*${children}*`;
    case 'BR':
      return '\n';
    case 'UL':
    case 'OL':
      return `${serializeList(element)}\n\n`;
    case 'LI':
      return children;
    case 'P':
    case 'DIV':
      return `${children}\n\n`;
    case 'H1':
    case 'H2':
    case 'H3':
    case 'H4':
    case 'H5':
    case 'H6':
      return `${'#'.repeat(Number(element.tagName[1]))} ${children}\n\n`;
    case 'BLOCKQUOTE':
      return `${children
        .trim()
        .split('\n')
        .map((line) => `> ${line}`)
        .join('\n')}\n\n`;
    case 'CODE':
      return `\`${(element.textContent ?? '').replaceAll('`', '\\`')}\``;
    case 'SPAN': {
      const style = (element as HTMLElement).style;
      const bold = style.fontWeight === 'bold' || Number(style.fontWeight) >= 600;
      const italic = ['italic', 'oblique'].includes(style.fontStyle);
      return `${bold ? '**' : ''}${italic ? '*' : ''}${children}${italic ? '*' : ''}${bold ? '**' : ''}`;
    }
    default:
      return children;
  }
}

function serializeList(list: Element, depth = 0): string {
  const ordered = list.tagName === 'OL';
  return Array.from(list.children)
    .filter((child) => child.tagName === 'LI')
    .map((item, index) => {
      let itemText = '';
      const nestedLists: Element[] = [];
      for (const child of Array.from(item.childNodes)) {
        if (
          child.nodeType === 1 &&
          ((child as Element).tagName === 'UL' || (child as Element).tagName === 'OL')
        ) {
          nestedLists.push(child as Element);
        } else {
          itemText += serializeNode(child);
        }
      }

      const marker = ordered ? `${index + 1}. ` : '- ';
      const indentation = '  '.repeat(depth);
      const nested = nestedLists
        .map((nestedList) => serializeList(nestedList, depth + 1))
        .join('\n');
      return `${indentation}${marker}${itemText.trim()}${nested ? `\n${nested}` : ''}`;
    })
    .join('\n');
}

function escapeMarkdownText(text: string): string {
  return text
    .replace(/[\\`*_{}\[\]()!<>]/g, '\\$&')
    .replace(/(^|\n)([ \t]*)(#{1,6}|>|[-+*])(?=\s)/g, '$1$2\\$3')
    .replace(/(^|\n)([ \t]*)(\d+)\.(?=\s)/g, '$1$2$3\\.');
}
