// server/services/mailService.js
// Pengiriman notifikasi email tanggapan Kritik & Saran melalui Brevo HTTP API v3.
import dotenv from 'dotenv';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SERVER_ENV_PATH = path.resolve(__dirname, '../.env');

const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getStatusDisplay(status) {
  if (status === 'Selesai') {
    return { label: 'Selesai', bg: '#064E3B', color: '#FFFFFF' };
  }
  if (status === 'Diproses') {
    return { label: 'Diproses', bg: '#FFF7ED', color: '#C2410C' };
  }
  return { label: 'Belum Ditindaklanjuti', bg: '#EFF6FF', color: '#1D4ED8' };
}

export function isValidRecipientEmail(email) {
  const cleaned = String(email || '').trim();
  return Boolean(cleaned && cleaned.toLowerCase() !== 'null' && EMAIL_REGEX.test(cleaned));
}

export function getMailConfigStatus() {
  if ((!process.env.BREVO_API_KEY || !process.env.MAIL_FROM_EMAIL) && fs.existsSync(SERVER_ENV_PATH)) {
    dotenv.config({ path: SERVER_ENV_PATH, override: false });
  }

  const apiKey = String(process.env.BREVO_API_KEY || '').trim();
  const fromEmail = String(process.env.MAIL_FROM_EMAIL || '').trim();
  const fromName = String(process.env.MAIL_FROM_NAME || 'Sistem Informasi Analitik Data').trim();

  const missing = [];
  if (!apiKey) missing.push('BREVO_API_KEY');
  if (!fromEmail || !EMAIL_REGEX.test(fromEmail)) missing.push('MAIL_FROM_EMAIL');

  return {
    configured: missing.length === 0,
    missing,
    apiKey,
    fromEmail,
    fromName
  };
}

/**
 * Mengirim email notifikasi tanggapan & pembaruan status Kritik & Saran ke pengirim via Brevo API.
 * Tidak melempar error ke pemanggil agar kegagalan pengiriman email tidak menggagalkan penyimpanan DB.
 */
export async function sendKritikSaranReplyEmail({
  toEmail,
  toName,
  kategori,
  jenisMasukan,
  isiMasukan,
  status,
  tanggapanAdmin
}) {
  const recipientEmail = String(toEmail || '').trim();
  if (!isValidRecipientEmail(recipientEmail)) {
    return {
      sent: false,
      skipped: true,
      reason: 'NO_VALID_EMAIL',
      message: 'Alamat email pengirim kosong atau tidak valid.'
    };
  }

  const config = getMailConfigStatus();
  if (!config.configured) {
    return {
      sent: false,
      skipped: true,
      reason: 'MAIL_NOT_CONFIGURED',
      missing: config.missing,
      message: `Konfigurasi email Brevo belum lengkap (${config.missing.join(', ')}).`
    };
  }

  const statusInfo = getStatusDisplay(status);
  const safeName = escapeHtml(toName || 'Pengguna');
  const safeKategori = escapeHtml(kategori || 'Umum');
  const safeJenis = escapeHtml(jenisMasukan || 'Masukan');
  const safeIsi = escapeHtml(isiMasukan || '-');
  const safeReply = escapeHtml(tanggapanAdmin || '').replace(/\r?\n/g, '<br />');

  const subject = `[Tindak Lanjut ${jenisMasukan || 'Masukan'}] Status: ${statusInfo.label} - ${config.fromName}`;

  const htmlContent = `
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
</head>
<body style="margin:0;padding:24px;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#1e293b;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border-radius:14px;border:1px solid #e2e8f0;overflow:hidden;">
    <div style="background:#064E3B;padding:20px 24px;color:#ffffff;">
      <div style="font-size:11px;letter-spacing:0.06em;text-transform:uppercase;color:#a7f3d0;font-weight:700;">
        ${escapeHtml(config.fromName)}
      </div>
      <div style="font-size:18px;font-weight:700;margin-top:4px;">
        Pembaruan Status &amp; Tanggapan Masukan Anda
      </div>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.7;">
      <p style="margin:0 0 12px;">Halo <strong>${safeName}</strong>, salam hangat dari kami.</p>
      <p style="margin:0 0 18px;color:#334155;">
        Terima kasih banyak telah meluangkan waktu untuk mengirimkan <strong>${safeJenis}</strong> pada kategori <strong>${safeKategori}</strong>.
        Setiap masukan dari Anda sangat berarti bagi kami untuk terus menghadirkan layanan dan penyajian data yang lebih baik.
      </p>
      <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:18px;">
        <div style="margin-bottom:12px;">
          <span style="color:#64748b;font-size:12px;font-weight:600;">Status Terbaru:</span><br />
          <span style="display:inline-block;margin-top:4px;padding:3px 10px;border-radius:999px;background:${statusInfo.bg};color:${statusInfo.color};font-size:12px;font-weight:700;">
            ${escapeHtml(statusInfo.label)}
          </span>
        </div>
        <div style="margin-bottom:12px;">
          <span style="color:#64748b;font-size:12px;font-weight:600;">Masukan Anda:</span>
          <div style="margin-top:4px;color:#475569;font-style:italic;">"${safeIsi}"</div>
        </div>
        <div>
          <span style="color:#64748b;font-size:12px;font-weight:600;">Tanggapan Resmi Admin:</span>
          <div style="margin-top:6px;padding:12px 14px;border-left:4px solid #064E3B;background:#ecfdf5;border-radius:0 8px 8px 0;color:#0f172a;font-weight:500;">
            ${safeReply || '<em>Status masukan Anda telah diperbarui oleh Admin.</em>'}
          </div>
        </div>
      </div>
      <p style="margin:0 0 10px;font-size:13px;color:#475569;">
        Sekali lagi terima kasih atas perhatian, kepercayaan, dan kontribusi Anda dalam membantu kami menjaga kualitas sistem ini.
      </p>
      <p style="margin:0;font-size:13px;color:#334155;">
        Salam hangat,<br />
        <strong>Tim Pengelola ${escapeHtml(config.fromName)}</strong>
      </p>
    </div>
  </div>
</body>
</html>`.trim();

  const textContent = [
    `Halo ${toName || 'Pengguna'}, salam hangat dari kami.`,
    '',
    `Terima kasih banyak telah meluangkan waktu untuk mengirimkan ${jenisMasukan || 'Masukan'} pada kategori ${kategori || 'Umum'}.`,
    `Status Terbaru: ${statusInfo.label}`,
    `Masukan Anda: "${isiMasukan || '-'}"`,
    `Tanggapan Resmi Admin: ${tanggapanAdmin || 'Status masukan Anda telah diperbarui oleh Admin.'}`,
    '',
    'Sekali lagi terima kasih atas perhatian, kepercayaan, dan kontribusi Anda.',
    `Salam hangat,\nTim Pengelola ${config.fromName}`
  ].join('\n');

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: 'POST',
      headers: {
        accept: 'application/json',
        'content-type': 'application/json',
        'api-key': config.apiKey
      },
      body: JSON.stringify({
        sender: {
          name: config.fromName,
          email: config.fromEmail
        },
        to: [
          {
            email: recipientEmail,
            name: String(toName || recipientEmail).trim()
          }
        ],
        subject,
        htmlContent,
        textContent
      }),
      signal: AbortSignal.timeout(10000)
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return {
        sent: false,
        skipped: false,
        reason: 'BREVO_API_ERROR',
        statusCode: response.status,
        message: data?.message || `Brevo API mengembalikan status ${response.status}.`
      };
    }

    return {
      sent: true,
      skipped: false,
      toEmail: recipientEmail,
      messageId: data?.messageId || null
    };
  } catch (err) {
    return {
      sent: false,
      skipped: false,
      reason: 'NETWORK_OR_TIMEOUT',
      message: err?.message || 'Gagal menghubungi server email Brevo.'
    };
  }
}
