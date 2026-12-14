import type { ReactNode } from 'react';

function renderInline(text: string): ReactNode[] {
  const tokens: ReactNode[] = [];
  const pattern = /(\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }
    if (match[2] && match[3]) {
      tokens.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-blue-700 underline underline-offset-2 hover:text-blue-900 break-words"
        >
          {match[2]}
        </a>
      );
    } else if (match[4]) {
      tokens.push(
        <strong key={key++} className="font-semibold text-slate-900">
          {match[4]}
        </strong>
      );
    } else if (match[5]) {
      tokens.push(
        <code
          key={key++}
          className="font-mono text-xs bg-slate-100 text-slate-800 px-1.5 py-0.5 rounded"
        >
          {match[5]}
        </code>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

export function MarkdownView({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let orderedItems: string[] = [];
  let blockKey = 0;

  const flushLists = () => {
    if (listItems.length > 0) {
      blocks.push(
        <ul key={blockKey++} className="list-disc pl-5 space-y-2 text-slate-700 leading-relaxed">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>
      );
      listItems = [];
    }
    if (orderedItems.length > 0) {
      blocks.push(
        <ol key={blockKey++} className="list-decimal pl-5 space-y-2 text-slate-700 leading-relaxed">
          {orderedItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>
      );
      orderedItems = [];
    }
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushLists();
      continue;
    }

    if (line.startsWith('#### ')) {
      flushLists();
      blocks.push(
        <h4 key={blockKey++} className="text-base font-semibold text-slate-900 pt-2">
          {renderInline(line.slice(5))}
        </h4>
      );
    } else if (line.startsWith('### ')) {
      flushLists();
      blocks.push(
        <h3 key={blockKey++} className="text-lg font-semibold text-slate-900 pt-3">
          {renderInline(line.slice(4))}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      flushLists();
      blocks.push(
        <h2
          key={blockKey++}
          className="text-xl font-semibold text-slate-900 pt-4 pb-1 border-b border-slate-200"
        >
          {renderInline(line.slice(3))}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      flushLists();
      blocks.push(
        <h2 key={blockKey++} className="text-2xl font-bold text-slate-900 pt-2">
          {renderInline(line.slice(2))}
        </h2>
      );
    } else if (/^[-*]\s+/.test(line)) {
      if (orderedItems.length > 0) flushLists();
      listItems.push(line.replace(/^[-*]\s+/, ''));
    } else if (/^\d+\.\s+/.test(line)) {
      if (listItems.length > 0) flushLists();
      orderedItems.push(line.replace(/^\d+\.\s+/, ''));
    } else {
      flushLists();
      blocks.push(
        <p key={blockKey++} className="text-[15px] text-slate-700 leading-relaxed max-w-[75ch]">
          {renderInline(line)}
        </p>
      );
    }
  }

  flushLists();

  return <div className="space-y-3">{blocks}</div>;
}
