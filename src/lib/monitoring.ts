/**
 * monitoring.ts
 * Production observability & crash reporting for Dream-It using @sentry/react.
 * Lazy-loads @sentry/react only when VITE_SENTRY_DSN is configured so it adds
 * zero blocking JS to initial page startup.
 */

type SentryModule = typeof import("@sentry/react");

let isMonitoringInitialized = false;
let sentryPromise: Promise<SentryModule | null> | null = null;
let cachedSentry: SentryModule | null = null;

function loadSentry(): Promise<SentryModule | null> {
  if (cachedSentry) return Promise.resolve(cachedSentry);
  if (!sentryPromise) {
    sentryPromise = import("@sentry/react")
      .then((mod) => {
        cachedSentry = mod;
        return mod;
      })
      .catch(() => null);
  }
  return sentryPromise;
}

export function initMonitoring() {
  if (isMonitoringInitialized || typeof window === "undefined") return;

  const dsn = import.meta.env.VITE_SENTRY_DSN;
  const isProduction = import.meta.env.PROD;

  if (dsn && dsn !== "your_sentry_dsn_here") {
    isMonitoringInitialized = true;
    loadSentry().then((Sentry) => {
      if (!Sentry) return;
      try {
        Sentry.init({
          dsn,
          environment: isProduction ? "production" : "development",
          release: "dream-it@1.0.0",
          tracesSampleRate: isProduction ? 0.1 : 1.0,
          ignoreErrors: [
            "ResizeObserver loop limit exceeded",
            "ResizeObserver loop completed with undelivered notifications",
            "Non-Error promise rejection captured",
            "Network request failed",
          ],
          beforeSend(event) {
            if (event.request?.headers) {
              delete event.request.headers["Authorization"];
            }
            return event;
          },
        });
      } catch (e) {
        console.warn("[Observability] Could not initialize Sentry:", e);
      }
    });
  } else {
    isMonitoringInitialized = true;
  }
}

/**
 * Capture an error with additional diagnostics and metadata
 */
export function captureException(error: unknown, context?: Record<string, any>) {
  if (!error) return;

  if (import.meta.env.DEV) {
    console.error("[Observability] Exception captured:", error, context);
  }

  if (cachedSentry?.isInitialized()) {
    cachedSentry.captureException(error, { extra: context });
  }
}

/**
 * Record a breadcrumb trace for user actions, network calls, or AI requests
 */
export function addBreadcrumb(
  category: string,
  message: string,
  data?: Record<string, any>,
  level: "fatal" | "error" | "warning" | "log" | "info" | "debug" = "info"
) {
  if (cachedSentry?.isInitialized()) {
    cachedSentry.addBreadcrumb({ category, message, data, level });
  }
}

/**
 * Bind authenticated user context to error reports
 */
export function setUserContext(user: { id: string; username?: string; email?: string }) {
  if (cachedSentry?.isInitialized()) {
    cachedSentry.setUser({
      id: user.id,
      username: user.username,
      email: user.email,
    });
  }
}

/**
 * Clear user context on logout
 */
export function clearUserContext() {
  if (cachedSentry?.isInitialized()) {
    cachedSentry.setUser(null);
  }
}
