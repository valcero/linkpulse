import { nanoid } from "nanoid";

const SHORT_CODE_LENGTH = 7;
const REQUEST_ID_LENGTH = 12;

export function generateShortCode(): string {
  return nanoid(SHORT_CODE_LENGTH);
}

export function generateRequestId(): string {
  return `req_${nanoid(REQUEST_ID_LENGTH)}`;
}
