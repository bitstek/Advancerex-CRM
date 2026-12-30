import nodemailer, { type Transporter } from "nodemailer";

import { env } from "../../config/env.js";

let transporter: Transporter | null = null;

export function isSmtpConfigured(): boolean {
  return Boolean(env.smtpHost && env.smtpUser && env.smtpPass);
}

function getTransporter(): Transporter | null {
  if (!isSmtpConfigured()) {
    return null;
  }
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: env.smtpHost,
      port: env.smtpPort,
      secure: env.smtpSecure,
      auth: {
        user: env.smtpUser,
        pass: env.smtpPass,
      },
    });
  }
  return transporter;
}

export async function sendMfaCodeEmail(params: {
  to: string;
  code: string;
  brokerName: string;
  expiresInSeconds: number;
}): Promise<{ delivered: "smtp" | "console" }> {
  const mailer = getTransporter();
  const minutes = Math.max(1, Math.round(params.expiresInSeconds / 60));

  if (!mailer) {
    if (env.nodeEnv !== "production") {
      console.log(
        `[advancerex-mail] SMTP not configured — DEV MFA code for ${params.to}: ${params.code}`
      );
    }
    return { delivered: "console" };
  }

  await mailer.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `${params.code} is your ${params.brokerName} verification code`,
    text: `Your Advancerex verification code for ${params.brokerName} is ${params.code}. It expires in ${minutes} minutes.`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a">
        <p style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#1e4d8c;margin:0 0 8px">
          ${params.brokerName}
        </p>
        <h2 style="margin:0 0 12px;font-size:20px">Two-step verification code</h2>
        <p style="font-size:14px;color:#475569;margin:0 0 20px">
          Enter the code below to finish signing in to your workspace:
        </p>
        <div style="background:#eff5ff;border:1px solid #bae6fd;border-radius:10px;padding:16px;text-align:center;font-size:28px;font-weight:700;letter-spacing:0.25em;color:#1e4d8c;margin-bottom:20px">
          ${params.code}
        </div>
        <p style="font-size:12px;color:#64748b;margin:0">
          This code expires in ${minutes} minutes. If you did not request this login, you can safely ignore this email.
        </p>
      </div>
    `,
  });

  return { delivered: "smtp" };
}

export async function sendInviteEmail(params: {
  to: string;
  brokerName: string;
  activateUrl: string;
  roleLabel: string;
}): Promise<{ delivered: "smtp" | "console" }> {
  const mailer = getTransporter();

  if (!mailer) {
    if (env.nodeEnv !== "production") {
      console.log(
        `[advancerex-mail] SMTP not configured — DEV invite for ${params.to}: ${params.activateUrl}`
      );
    }
    return { delivered: "console" };
  }

  await mailer.sendMail({
    from: env.smtpFrom,
    to: params.to,
    subject: `You're invited to ${params.brokerName} on Advancerex`,
    text: `You have been invited as ${params.roleLabel} for ${params.brokerName}. Activate your account here: ${params.activateUrl}`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;color:#0f172a">
        <p style="font-size:12px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#1e4d8c;margin:0 0 8px">
          ${params.brokerName}
        </p>
        <h2 style="margin:0 0 12px;font-size:20px">Activate your workspace account</h2>
        <p style="font-size:14px;color:#475569;margin:0 0 20px">
          You have been invited as <strong>${params.roleLabel}</strong>. Click below to set your password and activate your access:
        </p>
        <p style="margin:0 0 20px">
          <a href="${params.activateUrl}" style="display:inline-block;background:#1e4d8c;color:#ffffff;text-decoration:none;font-weight:600;font-size:14px;padding:12px 20px;border-radius:10px">
            Activate Account
          </a>
        </p>
        <p style="font-size:12px;color:#64748b;margin:0;word-break:break-all">
          Or copy this link: ${params.activateUrl}
        </p>
      </div>
    `,
  });

  return { delivered: "smtp" };
}
