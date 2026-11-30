import { Resend } from 'resend';

const resend = new Resend(process.env.RESEND_API_KEY);

export interface MailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  type?: string; // optional label for logging/tracking
}

export async function sendMail({ to, subject, html, text, replyTo }: MailOptions) {
  const { data, error } = await resend.emails.send({
    from: 'Skillinf Team <notifications@skillinf.in>',
    to: Array.isArray(to) ? to : [to],
    subject,
    html,
    ...(text ? { text } : {}),
    replyTo: replyTo ?? 'support@skillinf.in',
  });

  if (error) {
    console.error('[Mailer] Send FAILED — to:', to, '| error:', error.message);
    throw new Error(error.message);
  }

  console.log('[Mailer] Email sent:', data?.id, '→', to);
  return data;
}
