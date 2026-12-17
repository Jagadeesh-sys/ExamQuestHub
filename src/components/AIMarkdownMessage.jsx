import React from 'react';

function cleanMathNotation(input) {
  return String(input || '')
    .replace(/\$\$([\s\S]*?)\$\$/g, '$1')
    .replace(/\$([^$\n]{1,120})\$/g, '$1')
    .replace(/\\text\{([^}]*)\}/g, '$1')
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, '($1 / $2)')
    .replace(/\\times/g, '×')
    .replace(/\\div/g, '÷')
    .replace(/\\sqrt\{([^}]*)\}/g, '√($1)')
    .replace(/\\approx/g, '≈')
    .replace(/\\neq/g, '≠')
    .replace(/\\leq/g, '≤')
    .replace(/\\geq/g, '≥');
}

const IMPORTANT_PREFIX_REGEX = /^(Important|Key\s*(?:Point|Fact|Note|Takeaway|Rule|Formula)s?|Exam\s*(?:Tip|Trap|Alert|Note)s?|Warning|Note|Remember|Final\s*Answer|Correct\s*Answer|Shortcut)\s*:/i;

function renderInline(text) {
  const src = cleanMathNotation(text);
  const tokens = [];
  const pattern = /(`[^`]+`|==[^=]+==|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match;
  let key = 0;

  while ((match = pattern.exec(src)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(src.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      tokens.push(
        <code
          key={`c-${key++}`}
          className="font-mono text-[12px] sm:text-[12.5px] bg-red-50/70 text-[#B91C1C] font-semibold px-1.5 py-0.5 rounded-md border border-red-200/70"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('==') && token.endsWith('==')) {
      tokens.push(
        <mark
          key={`h-${key++}`}
          className="bg-red-50 text-[#DC2626] font-bold px-1 py-0.5 rounded-xs"
        >
          {token.slice(2, -2)}
        </mark>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      tokens.push(
        <strong key={`b-${key++}`} className="font-bold text-[#DC2626]">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      tokens.push(
        <em key={`i-${key++}`} className="italic text-[#B91C1C] font-medium">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < src.length) {
    tokens.push(src.slice(lastIndex));
  }

  if (tokens.length > 0 && typeof tokens[0] === 'string') {
    const prefixMatch = tokens[0].match(IMPORTANT_PREFIX_REGEX);
    if (prefixMatch) {
      const prefixText = prefixMatch[0];
      const restText = tokens[0].slice(prefixText.length);
      tokens[0] = (
        <React.Fragment key="imp-prefix">
          <span className="font-bold text-[#DC2626]">{prefixText}</span>
          {restText}
        </React.Fragment>
      );
    }
  } else if (tokens.length === 0) {
    const prefixMatch = src.match(IMPORTANT_PREFIX_REGEX);
    if (prefixMatch) {
      const prefixText = prefixMatch[0];
      return (
        <>
          <span className="font-bold text-[#DC2626]">{prefixText}</span>
          {src.slice(prefixText.length)}
        </>
      );
    }
  }

  return tokens.length > 0 ? tokens : src;
}

function isTableDivider(line) {
  return /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(line.trim());
}

function splitTableRow(line) {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((cell) => cell.trim());
}

export default function AIMarkdownMessage({ text = '', isStreaming = false, className = '' }) {
  const rawLines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < rawLines.length) {
    const line = rawLines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code / formula block
    if (trimmed.startsWith('```')) {
      const codeLines = [];
      i += 1;
      while (i < rawLines.length && !rawLines[i].trim().startsWith('```')) {
        codeLines.push(rawLines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', content: codeLines.join('\n') });
      continue;
    }

    // Markdown table
    if (
      trimmed.includes('|') &&
      i + 1 < rawLines.length &&
      isTableDivider(rawLines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows = [];
      while (i < rawLines.length && rawLines[i].trim().includes('|') && rawLines[i].trim()) {
        rows.push(splitTableRow(rawLines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length,
        content: headingMatch[2].replace(/\*\*/g, ''),
      });
      i += 1;
      continue;
    }

    // Unordered list
    if (/^[-*•]\s+/.test(trimmed)) {
      const items = [];
      while (i < rawLines.length && /^[-*•]\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(trimmed)) {
      const items = [];
      while (i < rawLines.length && /^\d+\.\s+/.test(rawLines[i].trim())) {
        items.push(rawLines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines = [];
      while (i < rawLines.length && rawLines[i].trim().startsWith('>')) {
        quoteLines.push(rawLines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'quote', content: quoteLines.join(' ') });
      continue;
    }

    // Paragraph (join consecutive plain lines)
    const paraLines = [trimmed];
    i += 1;
    while (
      i < rawLines.length &&
      rawLines[i].trim() &&
      !rawLines[i].trim().startsWith('#') &&
      !rawLines[i].trim().startsWith('```') &&
      !rawLines[i].trim().startsWith('>') &&
      !/^[-*•]\s+/.test(rawLines[i].trim()) &&
      !/^\d+\.\s+/.test(rawLines[i].trim()) &&
      !(rawLines[i].trim().includes('|') && i + 1 < rawLines.length && isTableDivider(rawLines[i + 1]))
    ) {
      paraLines.push(rawLines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', content: paraLines.join(' ') });
  }

  return (
    <div className={`space-y-3 text-[13.5px] sm:text-[14.5px] text-slate-800 leading-[1.68] ${className}`}>
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          const isImportantHeading = /(important|key|trap|mistake|shortcut|warning|note|formula|answer|remember)/i.test(
            block.content
          );
          return (
            <h4
              key={idx}
              className={`font-heading font-bold tracking-tight ${
                isImportantHeading ? 'text-[#DC2626]' : 'text-[#12345A]'
              } ${
                block.level <= 2
                  ? 'text-[15px] sm:text-base pt-2 first:pt-0'
                  : 'text-[13.5px] sm:text-[14.5px] pt-1.5 first:pt-0'
              }`}
            >
              {block.content}
            </h4>
          );
        }

        if (block.type === 'hr') {
          return <hr key={idx} className="border-slate-200 my-2" />;
        }

        if (block.type === 'code') {
          return (
            <pre
              key={idx}
              className="rounded-xl bg-[#F8FAFC] border border-[#E3EAF2] px-4 py-3 overflow-x-auto font-mono text-[12.5px] text-[#12345A] leading-relaxed"
            >
              <code>{block.content}</code>
            </pre>
          );
        }

        if (block.type === 'quote') {
          return (
            <div
              key={idx}
              className="rounded-xl bg-red-50/70 border border-red-200 border-l-4 border-l-[#DC2626] px-4 py-2.5 text-[13px] text-[#991B1B] font-medium"
            >
              {renderInline(block.content)}
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded-xl border border-[#E3EAF2]">
              <table className="w-full text-left border-collapse text-xs sm:text-[13px]">
                <thead>
                  <tr className="bg-[#F8FAFC] border-b border-[#E3EAF2]">
                    {block.headers.map((h, hIdx) => (
                      <th key={hIdx} className="px-3.5 py-2 font-heading font-bold text-[#12345A]">
                        {renderInline(h)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx}>
                      {block.headers.map((_, cIdx) => (
                        <td key={cIdx} className="px-3.5 py-2 text-slate-700 tabular-nums align-top">
                          {renderInline(row[cIdx] || '')}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        if (block.type === 'ul') {
          return (
            <ul key={idx} className="space-y-1.5 pl-1">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5">
                  <span className="text-[#2468B4] font-bold mt-[2px] shrink-0">•</span>
                  <span className="flex-1">{renderInline(item)}</span>
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === 'ol') {
          return (
            <ol key={idx} className="space-y-2 pl-0.5">
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5">
                  <span className="font-mono tabular-nums text-[12px] font-bold text-[#12345A] bg-[#F1F5F9] rounded-md w-5 h-5 flex items-center justify-center shrink-0 mt-0.5">
                    {itemIdx + 1}
                  </span>
                  <span className="flex-1">{renderInline(item)}</span>
                </li>
              ))}
            </ol>
          );
        }

        return (
          <p key={idx} className="text-slate-700">
            {renderInline(block.content)}
          </p>
        );
      })}
      {isStreaming && (
        <span
          aria-hidden="true"
          className="inline-block w-1.5 h-4 bg-[#2468B4] align-middle ml-1 rounded-xs animate-pulse"
        />
      )}
    </div>
  );
}
