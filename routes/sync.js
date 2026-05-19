const express = require("express");
const Stat = require("../models/Stat");
const Child = require("../models/Child");

const router = express.Router();

/**
 * POST /sync
 * Called by the child's device app to bulk-upsert daily stats.
 * No auth required here — the device uses its own deviceId.
 *
 * Body:
 * {
 *   deviceId: "abc123",
 *   stats: [
 *     { date: "2026-03-17", reelsViewed: 42, deepScrollCount: 3, usageMinutes: 20, sessions: 2 },
 *     ...
 *   ]
 * }
 */
router.post("/", async (req, res) => {
    try {
        const { deviceId, stats } = req.body;

        if (!deviceId || !Array.isArray(stats) || stats.length === 0) {
            return res.status(400).json({ error: "deviceId and stats[] are required" });
        }

        const ops = stats.map((s) => ({
            updateOne: {
                filter: { deviceId, date: s.date },
                update: {
                    $set: {
                        reelsViewed: s.reelsViewed ?? 0,
                        deepScrollCount: s.deepScrollCount ?? 0,
                        usageMinutes: s.usageMinutes ?? 0,
                        sessions: s.sessions ?? 0,
                    },
                },
                upsert: true,
            },
        }));

        await Stat.bulkWrite(ops);
        res.json({ success: true, synced: stats.length });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

module.exports = router;
