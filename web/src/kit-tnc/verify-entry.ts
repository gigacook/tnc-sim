// verify-entry.ts - the verify page (docs/verify/ and docs/en/verify/): bundled to docs/kit/verify.js. No issuer key is
// published yet, so a signed record is refused; an unsigned one says "Completed, unsupervised" only if its replay matches. tnc
// has no scoring function yet (the exam jobs are step D7): until then every replay is refused, and the page says so above.
// The Swedish page gets tnc's own element (verify-sv.ts); the English page the kit's.
import { defineVerify } from '../kit/cert/verify-page.ts';
import type { VerifyElement } from '../kit/cert/verify-page.ts';
import { SCHEME } from './site.ts';
import { defineVerifySv } from './verify-sv.ts';
import { foldHelp, installHelp } from '../lib/help.ts';

const options = {
  scheme: SCHEME,
  scoring: () => ({ score: Number.NaN, goal: false }), // no tnc exam is scored yet: nothing can match
  date: (iso: string) => iso.slice(0, 10),
};

if (document.documentElement.lang === 'sv') defineVerifySv(options);
else {
  defineVerify();
  document.querySelector<VerifyElement>('gc-cert-verify')?.configure(options);
}
installHelp();
foldHelp(document.body, document.documentElement.lang === 'sv' ? 'sv' : 'en');
