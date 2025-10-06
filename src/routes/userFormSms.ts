import { graphqlRequest } from '../../lib/graphqlClient';
import { sendSms } from '../../lib/orderSms';

function formatPhoneNumber(phone: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  if (digits.startsWith('989') && digits.length === 12) return digits;
  if (digits.startsWith('09') && digits.length === 11) return '98' + digits.slice(1);
  if (digits.startsWith('9') && digits.length === 10) return '98' + digits;
  return null;
}

export async function sendUserFormSms({
  formItemId,
  userPhoneRaw
}: {
  formItemId?: string;
  userPhoneRaw?: string;
}) {
  console.log('[USER SMS] Starting sendUserFormSms', { formItemId, userPhoneRaw });

  try {
    // Resolve the phone **directly from the submission**
    const userPhone = formatPhoneNumber(userPhoneRaw || '');
    if (!userPhone) return console.warn('[USER SMS] No valid phone found');

    // Fetch SMS event for users
    const userSmsEventQuery = `
      query {
        smsEvents(where: { value: { equals: "form_submitted" }, isActive: { equals: true } }) {
          id
          patternCode
        }
      }
    `;
    const userEventRes: { smsEvents: { id: string; patternCode: string }[] } = await graphqlRequest(userSmsEventQuery, {});
    const userEvent = userEventRes.smsEvents?.[0];
    if (!userEvent) return console.warn('[USER SMS] No active SMS event found');

    // Send the SMS
    const smsResult = await sendSms({ phones: [userPhone], patternCode: userEvent.patternCode });
    console.log('[USER SMS] SMS result:', smsResult);

    if (smsResult && formItemId) {
      await graphqlRequest(
        `mutation ($data: SmsLogCreateInput!) { createSmsLog(data: $data) { id } }`,
        {
          data: {
            formItem: { connect: { id: formItemId } },
            user: null,
            event: { connect: { id: userEvent.id } },
            eventType: 'form_submitted',
            statusValue: smsResult[userPhone]?.includes('Sent') ? 'sent' : 'failed',
            message: `Form submission SMS sent to user ${userPhone}: ${smsResult[userPhone] || ''}`,
          },
        }
      );
    }

  } catch (err) {
    console.error('[USER SMS] Error sending SMS:', err);
  }
}
