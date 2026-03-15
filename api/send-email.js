/**
 * Supabase Send Email Hook — отправка писем через Resend с кастомным именем отправителя.
 * Деплой: GitHub → Vercel → указать URL хука в Supabase Auth Hooks.
 */

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const SUPABASE_PROJECT_REF = process.env.SUPABASE_PROJECT_REF;
const SENDER_NAME = process.env.SENDER_NAME || 'Depop';
const SENDER_EMAIL = process.env.SENDER_EMAIL || 'onboarding@resend.dev';

function getVerifyUrl(emailData) {
  const type = emailData.email_action_type || 'signup';
  const tokenHash = emailData.token_hash != null ? encodeURIComponent(emailData.token_hash) : '';
  const redirectTo = (emailData.redirect_to || '').toString();
  const redirectEnc = redirectTo ? encodeURIComponent(redirectTo) : '';
  if (!tokenHash) return null;
  return `https://${SUPABASE_PROJECT_REF}.supabase.co/auth/v1/verify?token=${tokenHash}&type=${type}&redirect_to=${redirectEnc}`;
}

function getSubject(emailActionType) {
  const subjects = {
    signup: 'Подтвердите ваш email',
    recovery: 'Сброс пароля',
    magiclink: 'Ссылка для входа',
    invite: 'Приглашение',
  };
  return subjects[emailActionType] || 'Подтверждение';
}

function getBody(user, emailData) {
  const url = getVerifyUrl(emailData);
  const type = emailData.email_action_type || 'signup';
  const token = (emailData.token || '').toString();
  const linkBlock = url
    ? `<p><a href="${url}">Перейти по ссылке</a></p><p>Или откройте: ${url}</p>`
    : '';
  const codeBlock = token ? `<p>Код: ${token}</p>` : '';

  if (type === 'signup') {
    return `<h2>Подтвердите регистрацию</h2><p>Перейдите по ссылке для подтверждения email:</p>${linkBlock}${codeBlock}`;
  }
  if (type === 'recovery') {
    return `<h2>Сброс пароля</h2>${linkBlock}${codeBlock}`;
  }
  if (type === 'invite') {
    return `<h2>Вас пригласили</h2><p>Перейдите по ссылке, чтобы принять приглашение и создать аккаунт:</p>${linkBlock}${codeBlock}`;
  }
  return `<h2>Подтверждение</h2>${linkBlock}${codeBlock}`;
}

export default async function handler(req, res) {
  try {
    if (req.method !== 'POST') {
      return res.status(405).json({ error: 'Method not allowed' });
    }

    const payload = req.body;
    if (!payload) {
      return res.status(400).json({ error: 'Missing body' });
    }

    const { user, email_data } = payload;
    if (!user?.email || !email_data) {
      return res.status(400).json({ error: 'Missing user or email_data' });
    }

    if (!RESEND_API_KEY) {
      console.error('RESEND_API_KEY not set in env');
      return res.status(500).json({ error: 'RESEND_API_KEY not set' });
    }
    if (!SUPABASE_PROJECT_REF) {
      console.error('SUPABASE_PROJECT_REF not set in env');
      return res.status(500).json({ error: 'SUPABASE_PROJECT_REF not set' });
    }

    const from = SENDER_NAME ? `${SENDER_NAME} <${SENDER_EMAIL}>` : SENDER_EMAIL;
    const subject = getSubject(email_data.email_action_type);
    const html = getBody(user, email_data);

    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from: from.trim(),
        to: [user.email],
        subject,
        html,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Resend API error:', response.status, data);
      return res.status(500).json({
        error: data.message || data.errors?.[0]?.message || 'Resend failed',
        details: data,
      });
    }

    return res.status(200).json({});
  } catch (err) {
    console.error('Send email hook error:', err);
    return res.status(500).json({ error: err.message || 'Internal error' });
  }
}
