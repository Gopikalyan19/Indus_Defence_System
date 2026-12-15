import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders model output as Markdown. Raw HTML is skipped, so markup in a model
 * answer is never executed.
 */
export function Markdown({ text, lang }: { text: string; lang?: string }) {
  return (
    <div className="markdown" lang={lang}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
