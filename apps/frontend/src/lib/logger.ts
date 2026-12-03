const isProd = process.env.NODE_ENV === "production";

// The prefix is joined onto the message, not passed on its own: console only fills
// in %s / %d placeholders found in its first argument.
export const logger = {
  debug: (..._args: unknown[]) => {
    if (!isProd) {
    }
  },
  info: (..._args: unknown[]) => {
    if (!isProd) {
    }
  },
  warn: (message: string, ...args: unknown[]) => console.warn(`[warn] ${message}`, ...args),
  error: (message: string, ...args: unknown[]) => console.error(`[error] ${message}`, ...args),
};
