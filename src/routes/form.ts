import express, { Request, Response } from "express";
import { graphqlRequest } from "../../lib/graphqlClient";
import { sendSms } from "../../lib/orderSms";
import { sendUserFormSms } from "./userFormSms";

const router = express.Router();

// ------------------- Utils -------------------
function formatPhoneNumber(phone: string): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("989") && digits.length === 12) return digits;
  if (digits.startsWith("09") && digits.length === 11)
    return "98" + digits.slice(1);
  if (digits.startsWith("9") && digits.length === 10) return "98" + digits;
  return null;
}

// ------------------- Types -------------------
interface SmsEventUser {
  id: string;
  name: string;
  phone: string;
}
interface SmsEventRole {
  id: string;
  name: string;
  users: SmsEventUser[];
}
interface SmsEvent {
  id: string;
  patternCode: string;
  roles: SmsEventRole[];
}

// ------------------- Admin SMS -------------------
async function sendFormSubmissionSmsToAdmins({
  submissionId,
  formItemId,
  userPhoneRaw,
}: {
  submissionId: string;
  formItemId?: string;
  userPhoneRaw?: string;
}) {
  console.log("[SMS] Starting sendFormSubmissionSmsToAdmins", {
    submissionId,
    formItemId,
  });

  try {
    // Fetch admin SMS event
    const smsEventQuery = `
      query {
        smsEvents(where: { 
          value: { equals: "new_form_submission" },
          isActive: { equals: true } 
        }) {
          id
          patternCode
          roles { id name users { id name phone } }
        }
      }
    `;
    console.log("[SMS] Fetching SMS event for admins...");
    const smsEventRes: { smsEvents: SmsEvent[] } = await graphqlRequest(
      smsEventQuery,
      {}
    );
    const smsEvent = smsEventRes.smsEvents?.[0];

    if (smsEvent) {
      const adminPhones: string[] = Array.from(
        new Set(
          smsEvent.roles.flatMap((role) =>
            role.users
              .map((u) => formatPhoneNumber(u.phone))
              .filter((p): p is string => !!p)
          )
        )
      );

      if (adminPhones.length > 0) {
        const smsResults = await sendSms({
          phones: adminPhones,
          patternCode: smsEvent.patternCode,
          variables: {},
        });

        if (smsResults) {
          for (const phone of adminPhones) {
            try {
              await graphqlRequest(
                `mutation ($data: SmsLogCreateInput!) { createSmsLog(data: $data) { id } }`,
                {
                  data: {
                    formItem: formItemId
                      ? { connect: { id: formItemId } }
                      : undefined,
                    user: null,
                    event: { connect: { id: smsEvent.id } },
                    eventType: "new_form_submission",
                    statusValue: smsResults[phone]?.includes("Sent")
                      ? "sent"
                      : "failed",
                    message: `Form submission SMS sent to ${phone}: ${
                      smsResults[phone] || ""
                    }`,
                  },
                }
              );
            } catch (err) {
              console.error(`[SMS] Error logging admin SMS for ${phone}:`, err);
            }
          }
        }
      }
    }

    // ------------------- USER SMS -------------------
    if (userPhoneRaw || formItemId) {
      // Use the separate helper
      await sendUserFormSms({ formItemId, userPhoneRaw });
    }
  } catch (err) {
    console.error("[SMS] Error in sendFormSubmissionSmsToAdmins:", err);
  }
}

// ------------------- POST Route -------------------
router.post("/", async (req: Request, res: Response) => {
  console.log("[POST] Incoming request body:", req.body);

  try {
    const { formId, title, fields } = req.body;
    if (!fields || !Array.isArray(fields) || fields.length === 0) {
      return res.status(400).json({
        success: false,
        error: "اطلاعات کافی برای ثبت فرم یا submission ارسال نشده است",
      });
    }

    // Normalize fields
    const normalized: Record<string, string> = {};
    for (const f of fields) normalized[f.label] = f.content;

    // Extract user phone
    const userPhoneRaw =
      normalized["phone"] ||
      normalized["شماره تلفن"] ||
      normalized["تلفن همراه"];

    if (formId) {
      // Create submission
      const mutation = `
        mutation CreateFormSubmission($data: FormSubmissionCreateInput!) {
          createFormSubmission(data: $data) {
            id
            data
            createdAt
            form { id title }
          }
        }
      `;
      const result = await graphqlRequest(mutation, {
        data: {
          data: JSON.stringify({ fields, data: normalized }),
          form: { connect: { id: formId } },
        },
      });

      await sendFormSubmissionSmsToAdmins({
        submissionId: result.createFormSubmission.id,
        userPhoneRaw,
      });

      return res
        .status(201)
        .json({ success: true, submission: result.createFormSubmission });
    }

    // No formId → create new form
    const createFormMutation = `
      mutation CreateForm($data: FormCreateInput!) {
        createForm(data: $data) { id title }
      }
    `;
    const formResult = await graphqlRequest(createFormMutation, {
      data: { title: title?.trim() || "فرم بدون عنوان" },
    });
    const newFormId = formResult.createForm.id;

    const items = [];
    for (const f of fields) {
      const createItemMutation = `
        mutation CreateFormItem($data: FormItemCreateInput!) {
          createFormItem(data: $data) { id title label type content }
        }
      `;
      const itemResult = await graphqlRequest(createItemMutation, {
        data: {
          form: { connect: { id: newFormId } },
          title: f.label || f.content || "بدون عنوان",
          type: f.type,
          label: f.label || "",
          content: f.content || "",
          ...(f.parentId ? { parent: { connect: { id: f.parentId } } } : {}),
        },
      });
      items.push(itemResult.createFormItem);
    }

    if (items.length > 0) {
      await sendFormSubmissionSmsToAdmins({
        submissionId: "none",
        formItemId: items[0].id,
        userPhoneRaw,
      });
    }

    return res.status(200).json({ success: true, formId: newFormId, items });
  } catch (err: any) {
    console.error("[POST] Failed to submit form:", err);
    return res
      .status(500)
      .json({ success: false, error: err.message || "Server error" });
  }
});

export default router;
