import type { ReactNode } from 'react';
import { ApiError } from '../lib/api';
import { words } from '../lib/page';

/** What went wrong, in words: a screen reader says it when it appears. `lang` when the text is not in the page's language. */
export function ErrorText({ children, lang }: { children: ReactNode; lang?: string }) {
  return (
    <div className="error" role="alert" lang={lang}>
      {children}
    </div>
  );
}

/** What the server answered. It writes English; a wrong password is said in the person's own language. */
export function ServerError({ error }: { error: Error | null | undefined }) {
  if (!error) return null;
  if (error instanceof ApiError && error.code === 'wrong_login') return <ErrorText>{words().t.wrongLogin}</ErrorText>;
  return <ErrorText lang="en">{error.message}</ErrorText>;
}
