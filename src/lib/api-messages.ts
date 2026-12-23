// restiq-web#502, #517: what people read when a request fails without a backend message.
/** The browser's request never got an answer. */
export const API_UNREACHABLE_MESSAGE = "Couldn't reach the server. Check your internet connection and try again.";
/** An answer came back as a failure with no usable message, or our server could not reach the backend. */
export const API_FAILED_MESSAGE = "Something went wrong on our side. Please try again.";
/** restiq-web#610: a change refused while the app shows what it loaded last. */
export const VIEW_ONLY_MESSAGE = "Can't reach the server, so nothing can be changed right now. Try again when it's back.";
/** restiq-web#610: the line above saved data. `savedAt` is epoch ms, shown on this device's clock. */
export function showingSavedMessage(savedAt: number): string {
  const time = new Date(savedAt).toLocaleTimeString("en-AU", { hour: "numeric", minute: "2-digit", hour12: true });
  return `Can't reach the server. Showing what was loaded at ${time}. View only until it's back.`;
}
/** The PIN pad has no restaurant to sign in against (restiq-web#608: shared by the hosted sign-in route and the app build's PIN pad). */
export const TILL_NOT_LINKED_MESSAGE = "This till isn't linked to a restaurant yet. Set it up with a code from the owner console's Devices page.";
