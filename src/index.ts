import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { fetchProducts, fetchProductById, UpstreamError } from "./lib/escuelajsClient.js";

dotenv.config();

const app = express();
const port = process.env.PORT || 3001;
const frontendUrl = process.env.FRONTEND_URL || "http://localhost:3000";

// CORS middleware configuration
app.use(
  cors({
    origin: frontendUrl,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(express.json());

// Health check endpoint
app.get("/health", (req, res) => {
  res.json({ status: "OK", timestamp: new Date().toISOString() });
});

// GET /api/products
app.get("/api/products", async (req, res, next) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string, 10) : undefined;
    const offset = req.query.offset ? parseInt(req.query.offset as string, 10) : undefined;

    const products = await fetchProducts(offset, limit);
    res.json(products);
  } catch (error) {
    next(error);
  }
});

// GET /api/products/:id
app.get("/api/products/:id", async (req, res, next) => {
  try {
    const { id } = req.params;
    
    // Quick validation to prevent requesting obviously invalid IDs
    if (!id || id.trim() === "") {
      res.status(400).json({ error: "Product ID is required" });
      return;
    }

    const product = await fetchProductById(id);
    res.json(product);
  } catch (error) {
    next(error);
  }
});

// Global Error Handler Middleware
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  // Log the error internally for server-side debugging
  console.error(`[${new Date().toISOString()}] Error encountered:`, err.message || err);

  if (err instanceof UpstreamError) {
    res.status(err.statusCode).json({ error: err.message });
    return;
  }

  const statusCode = err.status || err.statusCode || 500;
  res.status(statusCode).json({
    error: err.message || "An unexpected internal server error occurred",
  });
});

app.listen(port, () => {
  console.log(`[Server] Express backend is running at http://localhost:${port}`);
  console.log(`[Server] Upstream API target: ${process.env.ESCUELAJS_API_BASE_URL}`);
  console.log(`[Server] Allowed CORS origin: ${frontendUrl}`);
});
