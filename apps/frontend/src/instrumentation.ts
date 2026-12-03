export const register = async () => {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { config } = await import("dotenv");
    config();
    // Both after dotenv, so settings in .env count. Unset = off.
    if (process.env.OTEL_EXPORTER_OTLP_ENDPOINT) {
      const { startTracing } = await import("./lib/tracing");
      startTracing();
    }
    if (process.env.DATA_PREPPER_URL) {
      const { startLogShipping } = await import("./lib/logShipper");
      startLogShipping(process.env.DATA_PREPPER_URL);
    }
  }
};
