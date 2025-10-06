import fetch from "node-fetch";

interface SendSmsParams {
  phones: string[]; // accept multiple recipients
  patternCode: string;
  variables?: Record<string, any>;
}

export async function sendSms({
  phones,
  patternCode,
  variables,
}: SendSmsParams) {
  const username = process.env.FARAZSMS_USER || "";
  const password = process.env.FARAZSMS_PASS || "";
  const from = process.env.FARAZSMS_FROM || "";

  if (!username || !password || !from)
    throw new Error("FarazSMS credentials missing in env");

  if (!phones || phones.length === 0) {
    console.warn("[SMS] No recipients provided");
    return null;
  }

  const results: Record<string, string | null> = {};

  for (const phone of phones) {
    const payload = {
      op: "pattern",
      user: username,
      pass: password,
      fromNum: from,
      toNum: phone,
      patternCode,
      inputData: [variables ?? {}], // <-- ensure at least [{}]
    };

    try {
      const res = await fetch("http://ippanel.com/api/select", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const text = await res.text();
      console.log(`[SMS] Sent to ${phone}:`, text);
      results[phone] = text;
    } catch (err) {
      console.error(`[SMS] Error sending to ${phone}:`, err);
      results[phone] = null;
    }
  }

  return results;
}
