const express = require("express");
const jwt = require("jsonwebtoken");
const Child = require("../models/Child");

const router = express.Router();

/**
 * POST /auth/login
 * Parent logs in with childId (e.g. "U2A8D91")
 * Returns a JWT that gates dashboard API access.
 *
 * Body: { childId: "U2A8D91" }
 */
router.post("/login", async (req, res) => {
    try {
        const { childId } = req.body;
        if (!childId) {
            return res.status(400).json({ error: "childId is required" });
        }

        const child = await Child.findOne({ childId: childId.trim().toUpperCase() });
        if (!child) {
            return res.status(404).json({ error: "Child ID not found" });
        }

        const token = jwt.sign(
            { childId: child.childId, deviceId: child.deviceId },
            process.env.JWT_SECRET,
            { expiresIn: "7d" }
        );

        res.json({ token, childId: child.childId, label: child.label });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

/**
 * POST /auth/register
 * Register a new child device pair.
 * (Called once when the child's app sets up for the first time.)
 *
 * Body: { childId: "U2A8D91", deviceId: "abc123", label: "My Kid" }
 */
router.post("/register", async (req, res) => {
    try {
        const { childId, deviceId, label } = req.body;
        if (!childId || !deviceId) {
            return res.status(400).json({ error: "childId and deviceId are required" });
        }

        const exists = await Child.findOne({ childId: childId.trim().toUpperCase() });
        if (exists) {
            return res.status(409).json({ error: "Child ID already registered" });
        }

        const child = await Child.create({
            childId: childId.trim().toUpperCase(),
            deviceId: deviceId.trim(),
            label: label || "",
        });

        res.status(201).json({ success: true, childId: child.childId });
    } catch (err) {
        console.error(err);
        res.status(500).json({ error: "Server error" });
    }
});

module.exports = router;
