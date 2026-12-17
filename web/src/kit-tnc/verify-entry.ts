// verify-entry.ts - the verify page (docs/verify/): bundled to docs/kit/verify.js. No issuer key is published yet, so
// a signed record is refused; an unsigned one says "Completed, unsupervised" only if its replay matches. tnc has no
// scoring function yet (the exam jobs are step D7): until then every replay is refused, and the page says so above.
import { defineVerify } from '../kit/cert/verify-page.ts';
import type { VerifyElement } from '../kit/cert/verify-page.ts';
import { SCHEME } from './site.ts';

defineVerify();
const el = document.querySelector<VerifyElement>('gc-cert-verify');
el?.configure({
  scheme: SCHEME,
  scoring: () => ({ score: Number.NaN, goal: false }), // no tnc exam is scored yet: nothing can match
  date: (iso) => iso.slice(0, 10),
});
