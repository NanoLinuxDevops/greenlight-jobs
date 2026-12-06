import type { Job } from '../db/schema.js';
import type { EmailMessage } from './email-sender.js';

const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

export function applicationEmail(
  to: string,
  job: Job,
  matchScore: number,
): EmailMessage {
  const title = escapeHtml(job.title);
  const company = escapeHtml(job.company);
  const url = escapeHtml(job.applyUrl);
  return {
    to,
    subject: `Apply now: ${job.title} at ${job.company}`,
    text: `It's a match! ${job.title} at ${job.company} (${matchScore}% resume match).\n\nApply here: ${job.applyUrl}\n\n— Greenlight`,
    html: `<!doctype html><html><body style="margin:0;background:#F8FAFC;font-family:'Plus Jakarta Sans',Inter,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#fff;border-radius:20px;padding:28px">
<tr><td style="color:#059669;font-weight:800;font-size:14px;letter-spacing:.04em">IT'S A MATCH · ${matchScore}% RESUME MATCH</td></tr>
<tr><td style="padding-top:8px;color:#0F172A;font-weight:800;font-size:24px">${title}</td></tr>
<tr><td style="padding-top:4px;color:#64748B;font-size:15px">${company} · ${escapeHtml(job.location)} · ${escapeHtml(job.salary)}</td></tr>
<tr><td style="padding-top:24px"><a href="${url}" style="display:inline-block;background:#10B981;background-image:linear-gradient(135deg,#10B981,#34D399);color:#fff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:14px">Apply ↗</a></td></tr>
<tr><td style="padding-top:24px;color:#94A3B8;font-size:12px">You received this because you swiped right on this role in Greenlight.</td></tr>
</table></td></tr></table></body></html>`,
  };
}
