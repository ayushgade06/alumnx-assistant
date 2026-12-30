import { APICallError, RetryError } from "ai";

/** A message for the user. The technical details stay on the server. */
export function friendlyError(error: unknown): string {
  const cause = RetryError.isInstance(error) ? error.lastError : error;
  if (APICallError.isInstance(cause) && cause.statusCode === 429) {
    return /budget/i.test(`${cause.responseBody} ${cause.message}`)
      ? "The assistant has reached its monthly limit. Please contact the Alumnx team at support@alumnx.com."
      : "Many people are asking right now. Please try again in a minute.";
  }
  return "Something went wrong and I could not reply. Please try again.";
}
