// restiq-web#502, #517: what people read when a request fails without a backend message.
/** The browser's request never got an answer. */
export const API_UNREACHABLE_MESSAGE = "Couldn't reach the server. Check your internet connection and try again.";
/** An answer came back as a failure with no usable message, or our server could not reach the backend. */
export const API_FAILED_MESSAGE = "Something went wrong on our side. Please try again.";
/** The PIN pad has no restaurant to sign in against (restiq-web#608: shared by the hosted sign-in route and the app build's PIN pad). */
export const TILL_NOT_LINKED_MESSAGE = "This till isn't linked to a restaurant yet. Set it up with a code from the owner console's Devices page.";
