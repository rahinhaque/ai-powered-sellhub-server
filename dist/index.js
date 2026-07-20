import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { fetchProducts, fetchProductById, UpstreamError, } from "./lib/escuelajsClient.js";
dotenv.config();
const app = express();
const port = process.env.PORT || 3001;
// Build allowed origins list from FRONTEND_URL (comma-separated) + localhost fallback
const allowedOrigins = [
    "http://localhost:3000",
    "http://localhost:3001",
];
const envOrigins = process.env.FRONTEND_URL;
if (envOrigins) {
    envOrigins.split(",").forEach((o) => {
        const trimmed = o.trim();
        if (trimmed && !allowedOrigins.includes(trimmed)) {
            allowedOrigins.push(trimmed);
        }
    });
}
// CORS middleware configuration
app.use(cors({
    origin(origin, callback) {
        // Allow requests with no origin (curl, server-to-server, same-origin)
        if (!origin)
            return callback(null, true);
        if (allowedOrigins.includes(origin) ||
            /\.vercel\.app$/.test(origin)) {
            return callback(null, true);
        }
        callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
}));
app.use(express.json());
// Health check endpoint
app.get("/health", (req, res) => {
    res.json({ status: "OK", timestamp: new Date().toISOString() });
});
// GET /api/products
app.get("/api/products", async (req, res, next) => {
    try {
        const limit = req.query.limit
            ? parseInt(req.query.limit, 10)
            : undefined;
        const offset = req.query.offset
            ? parseInt(req.query.offset, 10)
            : undefined;
        const products = await fetchProducts(offset, limit);
        res.json(products);
    }
    catch (error) {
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
    }
    catch (error) {
        next(error);
    }
});
// ── AI Service Proxy Routes ──
const aiServiceUrl = process.env.AI_SERVICE_URL || "http://localhost:8000";
// POST /api/ai/chat → streams SSE from Python AI service
app.post("/api/ai/chat", async (req, res, next) => {
    try {
        const upstream = await fetch(`${aiServiceUrl}/chat`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req.body),
        });
        if (!upstream.ok) {
            const text = await upstream.text();
            res.status(upstream.status).json({ error: text });
            return;
        }
        res.setHeader("Content-Type", "text/event-stream");
        res.setHeader("Cache-Control", "no-cache");
        res.setHeader("Connection", "keep-alive");
        if (upstream.body) {
            const reader = upstream.body.getReader();
            const decoder = new TextDecoder();
            const pump = async () => {
                const { done, value } = await reader.read();
                if (done) {
                    res.end();
                    return;
                }
                res.write(decoder.decode(value, { stream: true }));
                return pump();
            };
            await pump();
        }
        else {
            res.end();
        }
    }
    catch (error) {
        next(error);
    }
});
// POST /api/ai/recommendations → JSON proxy to Python AI service
app.post("/api/ai/recommendations", async (req, res, next) => {
    try {
        const upstream = await fetch(`${aiServiceUrl}/recommendations`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(req.body),
        });
        const data = await upstream.json();
        res.status(upstream.status).json(data);
    }
    catch (error) {
        next(error);
    }
});
// Global Error Handler Middleware
app.use((err, req, res, next) => {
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
    console.log(`[Server] Allowed CORS origins: ${allowedOrigins.join(", ")}`);
});
