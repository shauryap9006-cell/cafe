import { getMenuPayload } from "../lib/catalog.js";
import { isValidDateKey } from "../lib/time.js";
import { HttpError } from "../lib/validate.js";

export async function handleGetMenu(db, url) {
  const requestedDate = url.searchParams.get("date");
  if (requestedDate && !isValidDateKey(requestedDate)) {
    throw new HttpError(400, "Invalid date parameter.");
  }
  return { status: 200, body: await getMenuPayload(db, requestedDate) };
}
