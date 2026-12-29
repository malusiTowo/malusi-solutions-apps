const KEY = "mso-site:draft-message";

/**
 * Carries text typed on another page to the contact form. It stays in the browser
 * and out of the address bar, because visitors may describe private things.
 */
export const keepDraftMessage = (message: string) => {
  try {
    sessionStorage.setItem(KEY, message);
  } catch {
    // Storage can be blocked. The form still opens, just without the text.
  }
};

export const takeDraftMessage = (): string => {
  try {
    const message = sessionStorage.getItem(KEY) ?? "";
    sessionStorage.removeItem(KEY);
    return message;
  } catch {
    return "";
  }
};
