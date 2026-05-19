require("dotenv").config();
const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");

const authRoutes = require("./routes/auth");
const syncRoutes = require("./routes/sync");
const statsRoutes = require("./routes/stats");

const app = express();

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ── Database ──────────────────────────────────────────────────────────────────
mongoose
    .connect(process.env.MONGO_URI || "mongodb://localhost:27017/unscroll")
    .then(() => console.log("MongoDB connected"))
    .catch((err) => {
        console.error("MongoDB connection error:", err.message);
        process.exit(1);
    });

// ── Routes ────────────────────────────────────────────────────────────────────
app.use("/auth", authRoutes);   // POST /auth/login  POST /auth/register
app.use("/sync", syncRoutes);   // POST /sync  (device → server, no auth)
app.use("/stats", statsRoutes); // GET & POST /stats/* (parent dashboard, JWT required)

// ── Health ────────────────────────────────────────────────────────────────────
app.get("/health", (_req, res) => res.json({ status: "ok" }));

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

// ── Start ─────────────────────────────────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
