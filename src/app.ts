import express from "express";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import cors from "cors";
import passport from "passport";

import { ALLOWED_CORS_ORIGINS, env } from "./config/env";
import { configurePassport } from "./modules/auth/auth.utils";
import routes from "./routes/index";

import httpLogger from "./shared/middlewares/http-logger.middleware";
import { requestIdMiddleware } from "./shared/middlewares/request-id.middleware";
import { adminSystemService } from "./modules/admin/services/admin-system.service";
import { apiLimiter } from "./shared/middlewares/rate-limit.middleware";
import { botInterceptor } from "./shared/middlewares/bot-interceptor.middleware";
import { errorHandler } from "./shared/middlewares/error.middleware";

const app = express();

app.set("trust proxy", env.TRUST_PROXY_HOPS);

// Security and request parsing
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  }),
);
app.use(
  cors({
    origin: [...ALLOWED_CORS_ORIGINS],
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    exposedHeaders: ["Content-Disposition", "X-Export-Row-Count"],
  }),
);
app.use(cookieParser());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Correlation ID & structured HTTP request logging
app.use(requestIdMiddleware);
// HTTP request logging
app.use(httpLogger);

// Static file serving
app.use("/uploads", express.static("uploads"));

// Authentication
configurePassport();
app.use(passport.initialize());

// Request interception
app.use(botInterceptor);

// API routes
app.use("/api/v1", apiLimiter, routes);

// Liveness & Readiness Probes
app.get("/health", (_req, res) => {
  res.status(200).json({
    status: "OK",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.get("/health/live", (_req, res) => {
  res.status(200).json({
    status: "alive",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

app.get("/health/ready", async (_req, res) => {
  const readiness = await adminSystemService.getReadinessStatus();
  res.status(readiness.healthy ? 200 : 503).json(readiness);
});

// Error handler must be registered last
app.use(errorHandler);

export default app;
