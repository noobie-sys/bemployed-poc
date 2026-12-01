import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import makeWASocket, { useMultiFileAuthState, DisconnectReason } from '@whiskeysockets/baileys';
import pino from 'pino';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const AUTH_DIR = path.join(__dirname, 'whatsapp_auth');

/**
 * Formats a raw phone string into a WhatsApp JID.
 * E.g., "+92-3142309654" -> "923142309654@s.whatsapp.net"
 */
export function formatToWhatsAppJid(phoneStr) {
  if (!phoneStr) return null;
  const digits = phoneStr.replace(/\D/g, '');
  if (!digits) return null;
  return `${digits}@s.whatsapp.net`;
}

/**
 * Optional Voice Call alert via Twilio Voice REST API
 */
export async function placeVoiceCallAlert({ candidateName, jobTitle, company, recipientPhone }) {
  const accountSid = process.env.TWILIO_ACCOUNT_SID;
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const fromNumber = process.env.TWILIO_PHONE_NUMBER;

  if (!accountSid || !authToken || !fromNumber || !recipientPhone) {
    return { enabled: false, reason: 'Twilio credentials or phone numbers not configured' };
  }

  const digits = recipientPhone.startsWith('+') ? recipientPhone : `+${recipientPhone.replace(/\D/g, '')}`;
  const twiml = `<Response><Say voice="alice">Hello ${candidateName || 'there'}. Greenhouse job application for ${jobTitle || 'your role'} at ${company || 'the company'} requires verification. A security code was sent to your email. Please check your email and reply to your WhatsApp message.</Say></Response>`;

  try {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Calls.json`;
    const body = new URLSearchParams({
      To: digits,
      From: fromNumber,
      Twiml: twiml,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': 'Basic ' + Buffer.from(`${accountSid}:${authToken}`).toString('base64'),
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: body.toString(),
    });

    const data = await response.json();
    return { enabled: true, success: response.ok, callSid: data.sid };
  } catch (err) {
    return { enabled: true, success: false, error: err.message };
  }
}

/**
 * WhatsApp OTP Manager using Baileys
 */
export class WhatsAppOtpManager {
  constructor(options = {}) {
    this.authDir = options.authDir || AUTH_DIR;
    this.targetJid = options.targetJid || null;
    this.sock = null;
    this.isConnected = false;
    this.logger = pino({ level: 'silent' });
  }

  hasStoredSession() {
    const credsPath = path.join(this.authDir, 'creds.json');
    return fs.existsSync(credsPath);
  }

  async connect(timeoutMs = 15000) {
    if (!this.hasStoredSession()) {
      return false;
    }

    try {
      const { state, saveCreds } = await useMultiFileAuthState(this.authDir);

      return await new Promise((resolve) => {
        let timer = null;

        const sock = makeWASocket({
          auth: state,
          logger: this.logger,
          printQRInTerminal: false,
          browser: ['Greenhouse Copilot', 'Chrome', '1.0.0'],
        });

        sock.ev.on('creds.update', saveCreds);

        sock.ev.on('connection.update', (update) => {
          const { connection, lastDisconnect } = update;

          if (connection === 'open') {
            this.sock = sock;
            this.isConnected = true;
            if (timer) clearTimeout(timer);
            resolve(true);
          } else if (connection === 'close') {
            const statusCode = lastDisconnect?.error?.output?.statusCode;
            const shouldReconnect = statusCode !== DisconnectReason.loggedOut;
            this.isConnected = false;
            if (!shouldReconnect) {
              if (timer) clearTimeout(timer);
              resolve(false);
            }
          }
        });

        timer = setTimeout(() => {
          if (!this.isConnected) {
            resolve(false);
          }
        }, timeoutMs);
      });
    } catch (err) {
      return false;
    }
  }

  /**
   * Dispatches WhatsApp message asking for the OTP, then awaits reply.
   */
  async requestOtp({ candidateName, jobTitle, company, email, recipientPhone, timeoutMs = 600000 }) {
    if (!this.isConnected || !this.sock) {
      return null;
    }

    const jid = this.targetJid || formatToWhatsAppJid(recipientPhone);
    if (!jid) {
      return null;
    }

    const messageText =
      `🚨 *Greenhouse Verification Code Required!* 🚨\n\n` +
      `🏢 *Company:* ${company || 'Pushpay'}\n` +
      `💼 *Role:* ${jobTitle || 'Software Development Engineer 3'}\n` +
      `📧 *Verification Code Sent To:* ${email}\n\n` +
      `Greenhouse is asking for an 8-character code to confirm you're a human.\n\n` +
      `👉 *Reply directly to this chat with the 8-character code* (e.g. *A1B2C3D4*) to submit your application.`;

    try {
      await this.sock.sendMessage(jid, { text: messageText });
    } catch (sendErr) {
      return null;
    }

    return new Promise((resolve) => {
      let timeoutId = null;

      const messageListener = async ({ messages }) => {
        for (const m of messages) {
          const senderJid = m.key.remoteJid;
          // Accept replies from the target JID, or from self (linked device notes / reply)
          const isSenderMatch = senderJid === jid || m.key.fromMe;
          if (!isSenderMatch) continue;

          const text = m.message?.conversation ||
                       m.message?.extendedTextMessage?.text ||
                       '';

          const cleaned = text.trim().replace(/[\s\-_]/g, '');

          // Look for 8 alphanumeric characters
          const match = cleaned.match(/^[a-zA-Z0-9]{8}$/);
          if (match) {
            const code = match[0].toUpperCase();

            // Acknowledge receipt
            try {
              await this.sock.sendMessage(jid, {
                text: `⏳ Received code *${code}*. Entering into Greenhouse and finalizing your application...`
              });
            } catch (e) {}

            if (timeoutId) clearTimeout(timeoutId);
            this.sock.ev.off('messages.upsert', messageListener);
            resolve(code);
            return;
          }
        }
      };

      this.sock.ev.on('messages.upsert', messageListener);

      timeoutId = setTimeout(() => {
        this.sock.ev.off('messages.upsert', messageListener);
        resolve(null);
      }, timeoutMs);
    });
  }

  async notifyOutcome({ recipientPhone, success, jobTitle, company, message }) {
    if (!this.isConnected || !this.sock) return;
    const jid = this.targetJid || formatToWhatsAppJid(recipientPhone);
    if (!jid) return;

    const text = success
      ? `🎉 *Application Submitted Successfully!*\n\nYour application for *${jobTitle}* at *${company}* has been submitted and verified on Greenhouse ATS.`
      : `⚠️ *Greenhouse Application Update:*\n\n${message || 'Submission was not finalized.'}`;

    try {
      await this.sock.sendMessage(jid, { text });
    } catch (e) {}
  }

  async disconnect() {
    if (this.sock) {
      try {
        await this.sock.end();
      } catch (e) {}
      this.isConnected = false;
      this.sock = null;
    }
  }
}
