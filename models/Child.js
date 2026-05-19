const mongoose = require("mongoose");

// A "Child" maps a human-readable childId (e.g. "U2A8D91") to a deviceId.
// The parent dashboard logs in with the childId; the app syncs with the deviceId.
const childSchema = new mongoose.Schema(
    {
        childId: { type: String, required: true, unique: true, uppercase: true, trim: true },
        deviceId: { type: String, required: true, unique: true },
        label: { type: String, default: "" }, // e.g. "My Kid"
    },
    { timestamps: true }
);

module.exports = mongoose.model("Child", childSchema);
