const express = require("express");
const Stat = require("../models/Stat");
const Child = require("../models/Child");
const { protect } = require("../middleware/auth");

const router = express.Router();

// All stats routes require a valid JWT (parent login)
router.use(protect);

/* ────────────────────────────────────────────────
   Helper: resolve deviceId from the JWT payload
   ──────────────────────────────────────────────── */
const getDeviceId = (req) => req.child.deviceId;

/* ────────────────────────────────────────────────
   GET /stats/overview
   Today's overview card data.
   ──────────────────────────────────────────────── */
router.get("/overview", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);
        const today = new Date().toISOString().split("T")[0];

        const stat = await Stat.findOne({ deviceId, date: today });

        res.json({
            reelsViewed: stat?.reelsViewed ?? 0,
            deepScrolls: stat?.deepScrollCount ?? 0,
            usageMinutes: stat?.usageMinutes ?? 0,
            sessions: stat?.sessions ?? 0,
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats/heatmap
   365 days of daily data for the heatmap.
   ──────────────────────────────────────────────── */
router.get("/heatmap", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);

        const since = new Date();
        since.setDate(since.getDate() - 364);
        const sinceStr = since.toISOString().split("T")[0];

        const rows = await Stat.find(
            { deviceId, date: { $gte: sinceStr } },
            { date: 1, reelsViewed: 1, deepScrollCount: 1, usageMinutes: 1, _id: 0 }
        ).sort({ date: 1 });

        // Build a map for quick lookup, then fill every calendar day
        const map = Object.fromEntries(rows.map((r) => [r.date, r]));
        const result = [];
        for (let i = 364; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split("T")[0];
            result.push({
                date: dateStr,
                reelsViewed: map[dateStr]?.reelsViewed ?? 0,
                deepScrolls: map[dateStr]?.deepScrollCount ?? 0,
                usageMinutes: map[dateStr]?.usageMinutes ?? 0,
            });
        }

        res.json(result);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats/weekly
   Current week vs previous week comparison.
   ──────────────────────────────────────────────── */
router.get("/weekly", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);
        const today = new Date();

        const weekStart = (offsetWeeks = 0) => {
            const d = new Date(today);
            d.setDate(d.getDate() - d.getDay() - offsetWeeks * 7);
            return d.toISOString().split("T")[0];
        };

        const thisWeekStart = weekStart(0);
        const lastWeekStart = weekStart(1);
        const todayStr = today.toISOString().split("T")[0];

        const [thisWeek, lastWeek] = await Promise.all([
            Stat.find({ deviceId, date: { $gte: thisWeekStart, $lte: todayStr } }),
            Stat.find({ deviceId, date: { $gte: lastWeekStart, $lt: thisWeekStart } }),
        ]);

        const sum = (rows, field) => rows.reduce((acc, r) => acc + (r[field] || 0), 0);
        const pctChange = (curr, prev) => {
            if (prev === 0) return 0;
            return Math.round(((curr - prev) / prev) * 100);
        };

        const currReels = sum(thisWeek, "reelsViewed");
        const prevReels = sum(lastWeek, "reelsViewed");
        const currDeep = sum(thisWeek, "deepScrollCount");
        const prevDeep = sum(lastWeek, "deepScrollCount");
        const currTime = sum(thisWeek, "usageMinutes");
        const prevTime = sum(lastWeek, "usageMinutes");

        res.json({
            reelsWatched: { current: currReels, previous: prevReels, change: pctChange(currReels, prevReels) },
            deepScrolls: { current: currDeep, previous: prevDeep, change: pctChange(currDeep, prevDeep) },
            usageTime: { current: currTime, previous: prevTime, change: pctChange(currTime, prevTime) },
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats/session
   Aggregated session insights (last 30 days).
   ──────────────────────────────────────────────── */
router.get("/session", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);

        const since = new Date();
        since.setDate(since.getDate() - 30);
        const sinceStr = since.toISOString().split("T")[0];

        const rows = await Stat.find({ deviceId, date: { $gte: sinceStr } });

        if (!rows.length) {
            return res.json({ averageSession: "0 min", longestSession: "0 min", peakScrollTime: "N/A" });
        }

        const totalMinutes = rows.reduce((a, r) => a + (r.usageMinutes || 0), 0);
        const totalSessions = rows.reduce((a, r) => a + (r.sessions || 0), 0);
        const avgMin = totalSessions > 0 ? Math.round(totalMinutes / totalSessions) : 0;
        const maxMin = Math.max(...rows.map((r) => r.usageMinutes || 0));

        res.json({
            averageSession: `${avgMin} min`,
            longestSession: `${maxMin} min`,
            // Peak time computation requires per-session timestamps; return placeholder until device sends it
            peakScrollTime: "10 PM",
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats/insights
   AI-generated insights based on recent data.
   ──────────────────────────────────────────────── */
router.get("/insights", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);

        const today = new Date();
        const thisWeekStart = new Date(today);
        thisWeekStart.setDate(today.getDate() - today.getDay());

        const thisWeekStats = await Stat.find({ deviceId, date: { $gte: thisWeekStart.toISOString().split("T")[0] } });

        if (!thisWeekStats.length) {
            return res.json(["Not enough data this week to generate AI insights."]);
        }

        const sum = (rows, field) => rows.reduce((a, r) => a + (r[field] || 0), 0);
        const totalReels = sum(thisWeekStats, "reelsViewed");
        const totalDeepScrolls = sum(thisWeekStats, "deepScrollCount");
        const totalMinutes = sum(thisWeekStats, "usageMinutes");

        const prompt = `As an AI child behavior analyst, provide 2 short, actionable and supportive insights (max 1 sentence each) for parents to help guide their child's digital wellbeing this week.
The child's usage data this week: ${totalReels} short-form videos (reels) watched, ${totalDeepScrolls} deep scroll sessions, and ${totalMinutes} minutes spent on the app.
Context: Watching 2000-4000 short-form videos per week is typical and moderate for kids nowadays. Only treat volumes significantly above that as high or concerning.
CRITICAL RULES:
1. Do NOT mention any specific numbers, counts, or minutes in your response.
2. Provide real, practical parenting advice based on the overall usage pattern (e.g., if usage is light, praise the balance; if scrolling is heavy, suggest offline activities).
Output a JSON object with a single key "insights" mapping to an array of strings.`;

        const Groq = require("groq-sdk");
        const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });
        const MODEL = "llama-3.3-70b-versatile";

        const completion = await groq.chat.completions.create({
            messages: [{ role: "user", content: prompt }],
            model: MODEL,
            response_format: { type: "json_object" }
        });

        const reply = completion.choices[0]?.message?.content || '{"insights": []}';
        let insights = [];
        try {
            insights = JSON.parse(reply).insights || [];
        } catch (e) {
            console.error("Failed to parse AI insight output", e);
        }

        res.json(insights);
    } catch (err) {
        console.error("AI Insight Error:", err);
        res.status(500).json({ error: "Failed to generate AI insights" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats/alerts
   Behavioral alerts derived from recent data.
   ──────────────────────────────────────────────── */
router.get("/alerts", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);

        const today = new Date();
        const thisWeekStart = new Date(today);
        thisWeekStart.setDate(today.getDate() - today.getDay());
        const lastWeekStart = new Date(thisWeekStart);
        lastWeekStart.setDate(thisWeekStart.getDate() - 7);

        const [thisWeek, lastWeek] = await Promise.all([
            Stat.find({ deviceId, date: { $gte: thisWeekStart.toISOString().split("T")[0] } }),
            Stat.find({ deviceId, date: { $gte: lastWeekStart.toISOString().split("T")[0], $lt: thisWeekStart.toISOString().split("T")[0] } }),
        ]);

        const sum = (rows, field) => rows.reduce((a, r) => a + (r[field] || 0), 0);
        const alerts = [];

        const deepThis = sum(thisWeek, "deepScrollCount");
        const deepLast = sum(lastWeek, "deepScrollCount");
        if (deepLast > 0 && deepThis > deepLast) {
            const pct = Math.round(((deepThis - deepLast) / deepLast) * 100);
            alerts.push(`Deep scrolling sessions increased by ${pct}% this week.`);
        }

        const timeThis = sum(thisWeek, "usageMinutes");
        const timeLast = sum(lastWeek, "usageMinutes");
        if (timeLast > 0 && timeThis > timeLast * 1.2) {
            alerts.push("Usage time is significantly higher than last week.");
        }

        if (!alerts.length) {
            alerts.push("No unusual behaviour detected this week. Keep it up!");
        }

        res.json(alerts);
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   POST /stats
   Post a single day's stat detail directly.
   Body: { date, reelsViewed, deepScrollCount, usageMinutes, sessions }
   ──────────────────────────────────────────────── */
router.post("/", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);
        const { date, reelsViewed, deepScrollCount, usageMinutes, sessions } = req.body;

        if (!date) {
            return res.status(400).json({ error: "date is required (YYYY-MM-DD)" });
        }

        const stat = await Stat.findOneAndUpdate(
            { deviceId, date },
            { $set: { reelsViewed: reelsViewed ?? 0, deepScrollCount: deepScrollCount ?? 0, usageMinutes: usageMinutes ?? 0, sessions: sessions ?? 0 } },
            { upsert: true, new: true }
        );

        res.status(201).json({ success: true, stat });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/* ────────────────────────────────────────────────
   GET /stats
   Paginated raw stat records for a device.
   Query: ?limit=30&page=1
   ──────────────────────────────────────────────── */
router.get("/", async (req, res) => {
    try {
        const deviceId = getDeviceId(req);
        const limit = Math.min(parseInt(req.query.limit) || 30, 365);
        const page = Math.max(parseInt(req.query.page) || 1, 1);

        const [total, stats] = await Promise.all([
            Stat.countDocuments({ deviceId }),
            Stat.find({ deviceId })
                .sort({ date: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .select("-__v"),
        ]);

        res.json({ total, page, limit, stats });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

module.exports = router;
