import { sendSms } from "../../lib/orderSms";
import { graphqlRequest } from "../../lib/graphqlClient";

function formatPhoneNumber(phone: string): string | null {
  if (!phone) {
    console.warn("[TICKET SMS] ⚠️ Phone is empty or null");
    return null;
  }
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("989") && digits.length === 12) return digits;
  if (digits.startsWith("09") && digits.length === 11)
    return "98" + digits.slice(1);
  if (digits.startsWith("9") && digits.length === 10) return "98" + digits;

  console.warn(`[TICKET SMS] ⚠️ Unrecognized phone format: ${phone} -> ${digits}`);
  return null;
}

// Send ticket-created SMS to the user
export async function sendTicketCreatedSmsToUser({
  ticketId,
  userId,
  userPhone,
}: {
  ticketId: string;
  userId: string;
  userPhone: string;
}) {
  console.log("[TICKET SMS] Starting sendTicketCreatedSmsToUser...");
  console.log("[TICKET SMS] Input:", { ticketId, userId, userPhone });

  try {
    const formattedPhone = formatPhoneNumber(userPhone);
    if (!formattedPhone) {
      console.error("[TICKET SMS] ❌ Failed to format phone number");
      return;
    }
    console.log("[TICKET SMS] Formatted phone:", formattedPhone);

    const smsEventQuery = `
      query {
        smsEvents(where: { value: { equals: "ticket_created_user" }, isActive: { equals: true } }) {
          id
          patternCode
          variables
        }
      }
    `;
    const smsEventRes = await graphqlRequest(smsEventQuery, {});
    console.log("[TICKET SMS] smsEventRes:", smsEventRes);

    const smsEvent = smsEventRes.smsEvents?.[0];
    if (!smsEvent) {
      console.warn("[TICKET SMS] ⚠️ No active 'ticket_created_user' event found");
      return;
    }
    console.log("[TICKET SMS] SMS event found:", smsEvent);

    const smsVars: Record<string, string> = {};
    for (const varName of smsEvent.variables || []) {
      switch (varName) {
        case "ticket_id":
          smsVars[varName] = ticketId;
          break;
        default:
          smsVars[varName] = "";
      }
    }
    console.log("[TICKET SMS] SMS variables:", smsVars);

    const smsResults = await sendSms({
      phones: [formattedPhone],
      patternCode: smsEvent.patternCode,
      variables: smsVars,
    });
    console.log("[TICKET SMS] sendSms results:", smsResults);

    // Log SMS
    const logData = {
      ticket: { connect: { id: ticketId } },
      user: { connect: { id: userId } },
      event: { connect: { id: smsEvent.id } },
      eventType: "ticket_created_user",
      statusValue: smsResults?.[formattedPhone]?.includes("Sent")
        ? "ارسال شد"
        : "ناموفق",
      message: `Ticket created SMS sent to user: ${smsResults?.[formattedPhone]}`,
    };
    console.log("[TICKET SMS] Logging SMS:", logData);

    const logRes = await graphqlRequest(
      `
      mutation ($data: SmsLogCreateInput!) {
        createSmsLog(data: $data) { id }
      }
    `,
      { data: logData }
    );
    console.log("[TICKET SMS] SMS log created:", logRes);

    console.log(`[TICKET SMS] ✅ SMS successfully sent to ${formattedPhone}`);
  } catch (err) {
    console.error("[TICKET SMS] ❌ Error sending SMS to user:", err);
  }
}
