/**
 * Reusable HTML email templates for account approval, revocation, deactivation, and role updates.
 */

export const accountApprovedTemplate = ({ name, loginUrl, context = "account" }) => {
  const actionText =
    context === "invitation"
      ? "An administrator has approved and accepted your invitation."
      : "An administrator has approved and activated your account.";

  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
      <h2>Welcome to AgentraZira, ${name}!</h2>
      <p>${actionText}</p>
      <p>Your account status is now: <strong style="color: #16a34a;">ACTIVE (Approved)</strong>.</p>
      <p>You can now log in using your registered credentials or Google Sign-In:</p>
      <div style="margin: 24px 0;">
        <a href="${loginUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Log In to Your Account</a>
      </div>
      <p style="color: #64748b; font-size: 14px;">If you have any questions, please reach out to your team administrator.</p>
    </div>
  `;
};

export const accountRevokedTemplate = ({ name, clientBaseUrl, context = "invitation" }) => {
  const detailText =
    context === "user_deleted"
      ? "Your account and associated invitation on <strong>AgentraZira</strong> have been <strong>revoked</strong> and removed by an administrator."
      : "Your pending invitation to join <strong>AgentraZira</strong> has been <strong>revoked</strong> by an administrator.";

  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
      <h2>Hello ${name || "there"},</h2>
      <p>${detailText}</p>
      <p>If you have any questions or believe this was done in error, please contact your organization administrator.</p>
      <div style="margin: 24px 0;">
        <a href="${clientBaseUrl}" style="background-color: #64748b; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Visit Workspace</a>
      </div>
      <p style="color: #64748b; font-size: 14px;">Regards,<br>AgentraZira Administration</p>
    </div>
  `;
};

export const accountDeactivatedTemplate = ({ name, clientBaseUrl }) => `
  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
    <h2>Hello ${name},</h2>
    <p>Your account on AgentraZira has been updated to: <strong style="color: #dc2626;">DEACTIVATED</strong> by an administrator.</p>
    <p>Your workspace access has been temporarily suspended.</p>
    <div style="margin: 24px 0;">
      <a href="${clientBaseUrl}" style="background-color: #64748b; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Visit Workspace</a>
    </div>
    <p style="color: #64748b; font-size: 14px;">If you believe this was done in error or have any questions, please contact your organization administrator.</p>
  </div>
`;

export const roleUpdatedTemplate = ({ name, role, clientBaseUrl }) => `
  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
    <h2>Hello ${name},</h2>
    <p>Your account role on AgentraZira has been updated to <strong>${role.toUpperCase()}</strong> by an administrator.</p>
    <p>Your new permissions are now active across your workspace.</p>
    <div style="margin: 24px 0;">
      <a href="${clientBaseUrl}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Open Workspace</a>
    </div>
    <p style="color: #64748b; font-size: 14px;">If you have any questions, please contact your team administrator.</p>
  </div>
`;

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export const forgotPasswordTemplate = ({ name, resetUrl }) => `
  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 24px;">
    <h2>Password Reset Request</h2>
    <p>Hello ${escapeHtml(name || "User")},</p>
    <p>You requested a password reset for your AgentraZira account. Click the button below to reset your password. This link is valid for 15 minutes.</p>
    <div style="margin: 24px 0;">
      <a href="${escapeHtml(resetUrl)}" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; display: inline-block;">Reset Password</a>
    </div>
    <p style="color: #64748b; font-size: 14px;">If you did not request this, please ignore this email.</p>
  </div>
`;

export const accountDetailsUpdatedTemplate = ({
  name,
  changes = [],
  clientBaseUrl,
}) => {
  const changesRowsHtml = changes
    .map(
      (c) => `
      <tr style="border-bottom: 1px solid #e2e8f0;">
        <td style="padding: 10px 14px; font-weight: 600; color: #334155;">${escapeHtml(c.label)}</td>
        <td style="padding: 10px 14px; color: #64748b; text-decoration: line-through;">${escapeHtml(c.oldValue)}</td>
        <td style="padding: 10px 14px; font-weight: 600; color: #2563eb;">${escapeHtml(c.newValue)}</td>
      </tr>`
    )
    .join("");

  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; background-color: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px;">
      <div style="margin-bottom: 20px;">
        <h2 style="color: #0f172a; margin-top: 0; font-size: 20px;">Hello ${escapeHtml(name)},</h2>
        <p style="color: #475569; font-size: 14px; line-height: 1.5;">
          An administrator has updated your profile credentials, role permissions, or department responsibility on <strong>AgentraZira</strong>.
        </p>
      </div>

      <div style="margin-bottom: 24px; border: 1px solid #e2e8f0; border-radius: 8px; overflow: hidden;">
        <table style="width: 100%; border-collapse: collapse; font-size: 13px; text-align: left;">
          <thead>
            <tr style="background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <th style="padding: 10px 14px; color: #475569; font-weight: 700;">Attribute</th>
              <th style="padding: 10px 14px; color: #475569; font-weight: 700;">Previous</th>
              <th style="padding: 10px 14px; color: #475569; font-weight: 700;">Updated To</th>
            </tr>
          </thead>
          <tbody>
            ${changesRowsHtml}
          </tbody>
        </table>
      </div>

      <div style="margin: 24px 0;">
        <a href="${escapeHtml(clientBaseUrl)}" style="background-color: #2563eb; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: 600; font-size: 14px; display: inline-block;">
          Open Workspace
        </a>
      </div>

      <p style="color: #94a3b8; font-size: 12px; line-height: 1.4; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 16px;">
        If you did not authorize or expect these modifications, please contact your organization administrator immediately.
      </p>
    </div>
  `;
};
