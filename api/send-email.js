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
  const tokenHash = encodeURIComponent(emailData.token_hash);
  const redirectTo = encodeURIComponent(emailData.redirect_to || '');
  return `https://${SUPABASE_PROJECT_REF}.supabase.co/auth/v1/verify?token=${tokenHash}&type=${type}&redirect_to=${redirectTo}`;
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
  if (type === 'signup') {
    return `
      <h2>Подтвердите регистрацию</h2>
      <p>Перейдите по ссылке для подтверждения email:</p>
      <p><a href="${url}">Подтвердить</a></p>
      <p>Или скопируйте ссылку: ${url}</p>
      <p>Код: ${emailData.token}</p>
    `;
  }
  if (type === 'recovery') {
    return `
      <h2>Сброс пароля</h2>
      <p><a href="${url}">Сбросить пароль</a></p>
      <p>Код: ${emailData.token}</p>
    `;
  }
  return `<p><a href="${url}">Перейти</a></p><p>Код: ${emailData.token}</p>`;
}

export default async function handler(req, res) {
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
    return res.status(500).json({ error: 'RESEND_API_KEY not set' });
  }
  if (!SUPABASE_PROJECT_REF) {
    return res.status(500).json({ error: 'SUPABASE_PROJECT_REF not set' });
  }

  const from = SENDER_NAME ? `${SENDER_NAME} <${SENDER_EMAIL}>` : SENDER_EMAIL;
  const subject = getSubject(email_data.email_action_type);
  const html = getBody(user, email_data);

  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${RESEND_API_KEY}`,
      },
      body: JSON.stringify({
        from,
        to: [user.email],
        subject,
        html,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      console.error('Resend error:', data);
      return res.status(500).json({ error: data.message || 'Failed to send email' });
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message });
  }

  return res.status(200).json({});
}
