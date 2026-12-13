import React from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

interface AIMarkdownProps {
  content: string;
}

/**
 * Renders assistant replies with GitHub-flavoured Markdown: tables, bold
 * labels, bullet lists, blockquotes and inline code. Tables are wrapped in a
 * horizontally scrollable card so wide ERP comparisons stay usable on mobile.
 */
export const AIMarkdown: React.FC<AIMarkdownProps> = ({ content }) => {
  return (
    <div className="ai-markdown">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          table: ({ children }) => (
            <div className="ai-table-wrap">
              <table>{children}</table>
            </div>
          ),
          a: ({ href, children }) => (
            <a href={href} target="_blank" rel="noopener noreferrer">
              {children}
            </a>
          ),
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
};
