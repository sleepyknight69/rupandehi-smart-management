import nodemailer from 'nodemailer';
import { dbHelper } from '../db/connection';

export interface SendEmailInput {
  userId?: number;
  recipient: string;
  subject: string;
  textBody: string;
  htmlBody?: string;
  documentType?: string;
  documentId?: number;
  attachmentName?: string;
  attachmentContent?: Buffer | string;
}

export class EmailService {
  /**
   * Check duplicate send within last 60 seconds
   */
  static async isDuplicateSend(recipient: string, docType?: string, docId?: number): Promise<boolean> {
    if (!docType || !docId) return false;
    const sixtySecsAgo = new Date(Date.now() - 60000).toISOString();
    const recent = await dbHelper.get(
      `SELECT id FROM email_logs 
       WHERE recipient = ? AND document_type = ? AND document_id = ? 
         AND sent_at >= ?`,
      [recipient, docType, docId, sixtySecsAgo]
    );
    return Boolean(recent);
  }

  /**
   * Send email or record preview queue if credentials not configured
   */
  static async sendEmail(input: SendEmailInput): Promise<{
    success: boolean;
    status: 'SENT' | 'FAILED' | 'QUEUED_PREVIEW';
    message: string;
  }> {
    if (await this.isDuplicateSend(input.recipient, input.documentType, input.documentId)) {
      throw new Error('Duplicate email send prevented: A message was already sent for this document within the last 60 seconds.');
    }

    const host = process.env.SMTP_HOST;
    const port = parseInt(process.env.SMTP_PORT || '587', 10);
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const from = process.env.SMTP_FROM || 'New Rupandehi Books <noreply@rupandehibooks.com>';

    const now = new Date().toISOString();

    // If SMTP credentials are not provided
    if (!host || !user || !pass) {
      await dbHelper.run(
        `INSERT INTO email_logs 
         (user_id, recipient, subject, document_type, document_id, status, error_message, sent_at)
         VALUES (?, ?, ?, ?, ?, 'QUEUED_PREVIEW', 'SMTP provider not configured. Stored in preview queue.', ?)`,
        [input.userId || null, input.recipient, input.subject, input.documentType || null, input.documentId || null, now]
      );

      return {
        success: true,
        status: 'QUEUED_PREVIEW',
        message: 'Email drafted and queued in outbound audit log. Live SMTP provider credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not yet configured.'
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass }
      });

      const mailOptions: nodemailer.SendMailOptions = {
        from,
        to: input.recipient,
        subject: input.subject,
        text: input.textBody,
        html: input.htmlBody
      };

      if (input.attachmentName && input.attachmentContent) {
        mailOptions.attachments = [
          {
            filename: input.attachmentName,
            content: input.attachmentContent
          }
        ];
      }

      await transporter.sendMail(mailOptions);

      await dbHelper.run(
        `INSERT INTO email_logs 
         (user_id, recipient, subject, document_type, document_id, status, sent_at)
         VALUES (?, ?, ?, ?, ?, 'SENT', ?)`,
        [input.userId || null, input.recipient, input.subject, input.documentType || null, input.documentId || null, now]
      );

      return {
        success: true,
        status: 'SENT',
        message: `Email successfully dispatched to ${input.recipient}.`
      };
    } catch (err: any) {
      const errMsg = err?.message || 'Failed to dispatch email';
      await dbHelper.run(
        `INSERT INTO email_logs 
         (user_id, recipient, subject, document_type, document_id, status, error_message, sent_at)
         VALUES (?, ?, ?, ?, ?, 'FAILED', ?, ?)`,
        [input.userId || null, input.recipient, input.subject, input.documentType || null, input.documentId || null, errMsg, now]
      );

      return {
        success: false,
        status: 'FAILED',
        message: `Email delivery failed: ${errMsg}`
      };
    }
  }
}
