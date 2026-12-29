/** Limits the form shows or waits for. Kept free of `effect`, so a page can import them cheaply. */

export const MESSAGE_MAX_LENGTH = 5000;

/** Nobody reads the page and fills in the form faster than this. The form waits it out. */
export const MIN_FILL_MS = 3000;
