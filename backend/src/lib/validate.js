import { isValidDateKey } from "./time.js";

export class HttpError extends Error {
  constructor(status, message, fieldErrors = null, code = null) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.code = code;
  }
}

export async function readJsonBody(req, maxBytes = 64 * 1024) {
  let preParsed;
  try {
    preParsed = req.body;
  } catch {
    throw new HttpError(400, "Invalid JSON payload.");
  }
  if (preParsed !== undefined) {
    if (Buffer.isBuffer(preParsed)) {
      if (preParsed.length > maxBytes) throw new HttpError(413, "Request body too large.");
      if (!preParsed.length) return {};
      try {
        return JSON.parse(preParsed.toString("utf8"));
      } catch {
        throw new HttpError(400, "Invalid JSON payload.");
      }
    }
    if (typeof preParsed === "string") {
      if (Buffer.byteLength(preParsed, "utf8") > maxBytes) {
        throw new HttpError(413, "Request body too large.");
      }
      if (!preParsed) return {};
      try {
        return JSON.parse(preParsed);
      } catch {
        throw new HttpError(400, "Invalid JSON payload.");
      }
    }
    if (typeof preParsed === "object" && preParsed !== null) {
      return preParsed;
    }
    return {};
  }
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new HttpError(413, "Request body too large.");
    }
    chunks.push(chunk);
  }
  if (!total) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "Invalid JSON payload.");
  }
}

export function normalizePhone(phone) {
  return String(phone ?? "").replace(/\D/g, "");
}

export function validateOrderInput(body, settings, { requireAll = true } = {}) {
  const errors = {};
  const pickupDate = body.pickupDate;
  if (requireAll || pickupDate !== undefined) {
    if (!isValidDateKey(pickupDate)) {
      errors.day = "Choose a valid date.";
    }
  }

  let slotMinute = body.slotMinute;
  if (requireAll || slotMinute !== undefined) {
    if (typeof slotMinute !== "number" || !Number.isInteger(slotMinute)) {
      errors.slot = "Pick a time.";
    }
  }

  let fulfillmentType = "takeaway";
  if (body.fulfillmentType !== undefined && body.fulfillmentType !== null && body.fulfillmentType !== "") {
    if (body.fulfillmentType === "takeaway" || body.fulfillmentType === "dine_in") {
      fulfillmentType = body.fulfillmentType;
    } else {
      errors.fulfillmentType = "Choose take away or eat in.";
    }
  }
  let tableId = null;
  let partySize = null;
  if (fulfillmentType === "dine_in") {
    const rawTable = String(body.tableId ?? "").trim();
    if (!rawTable) {
      errors.table = "Pick a seat or table on the café floor plan.";
    } else {
      tableId = rawTable;
    }
    const rawGuests = Number(body.partySize ?? 1);
    if (!Number.isInteger(rawGuests) || rawGuests < 1 || rawGuests > 8) {
      errors.partySize = "Choose between 1 and 8 guests.";
    } else {
      partySize = rawGuests;
    }
  }

  const customerName = String(body.name ?? "").trim();
  if (requireAll || body.name !== undefined) {
    if (!customerName) errors.name = "Add your name. We call it at the counter.";
    else if (customerName.length > 80) errors.name = "Name must be 80 characters or fewer.";
  }

  const rawPhone = String(body.phone ?? "").trim();
  const digits = normalizePhone(rawPhone);
  if (requireAll || body.phone !== undefined) {
    if (!digits) errors.phone = "Add a number. We ring only if something goes wrong.";
    else if (digits.length < 7 || digits.length > 15) errors.phone = "Enter a valid phone number.";
  }

  const customerEmail = String(body.email ?? "").trim();
  if (customerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail)) {
    errors.email = "Enter a valid email address or leave it blank.";
  }

  const notes = String(body.notes ?? "").trim().slice(0, 300);

  let basket = {};
  if (requireAll || body.basket !== undefined) {
    if (!body.basket || typeof body.basket !== "object" || Array.isArray(body.basket)) {
      errors.basket = "Nothing picked yet.";
    } else {
      for (const [id, qty] of Object.entries(body.basket)) {
        if (!Number.isInteger(qty) || qty < 0) {
          errors.basket = "Item quantities must be whole numbers.";
          break;
        }
        if (qty === 0) continue;
        if (qty > settings.max_per_item) {
          errors.basket = `Maximum ${settings.max_per_item} of any one item per order.`;
          break;
        }
        basket[id] = qty;
      }
      if (!errors.basket && Object.keys(basket).length === 0) {
        errors.basket = "Nothing picked yet.";
      }
    }
  }

  return {
    errors,
    data: {
      fulfillmentType,
      tableId,
      partySize,
      pickupDate,
      slotMinute,
      customerName,
      customerPhone: rawPhone,
      phoneDigits: digits,
      customerEmail,
      notes,
      basket,
      idempotencyKey:
        typeof body.idempotencyKey === "string" && body.idempotencyKey.trim()
          ? body.idempotencyKey.trim().slice(0, 128)
          : null,
    },
  };
}
