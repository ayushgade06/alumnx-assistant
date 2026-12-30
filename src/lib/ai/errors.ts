import { APICallError, RetryError } from "ai";

const causeOf = (error: unknown) => (RetryError.isInstance(error) ? error.lastError : error);

/** A short reason for the server log, without the request or the reply. */
export function errorLabel(error: unknown): string {
  const cause = causeOf(error);
  if (APICallError.isInstance(cause)) return `model API ${cause.statusCode ?? "unreachable"}`;
  return cause instanceof Error ? cause.name : "unknown";
}

/** A message for the user. The technical details stay on the server. */
export function friendlyError(error: unknown): string {
  const cause = causeOf(error);
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    return /budget/i.test(`${cause.responseBody} ${cause.message}`)
      ? "The assistant has reached its monthly limit. Please contact the Alumnx team at support@alumnx.com."
      : "Many people are asking right now. Please try again in a minute.";
  }
  return "Something went wrong and I could not reply. Please try again.";
}
