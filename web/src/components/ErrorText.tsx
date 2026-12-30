import type { ReactNode } from 'react';

/** What went wrong, in words: a screen reader says it when it appears. `lang` when the text is not in the page's language. */
export function ErrorText({ children, lang }: { children: ReactNode; lang?: string }) {
  return (
    <div className="error" role="alert" lang={lang}>
      {children}
    </div>
  );
}
