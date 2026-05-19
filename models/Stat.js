const mongoose = require("mongoose");

const statSchema = new mongoose.Schema(
  {
    deviceId: { type: String, required: true, index: true },
    date: { type: String, required: true }, // "YYYY-MM-DD"
    reelsViewed: { type: Number, default: 0 },
    deepScrollCount: { type: Number, default: 0 },
    usageMinutes: { type: Number, default: 0 },
    sessions: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Composite unique index so upserts work correctly
statSchema.index({ deviceId: 1, date: 1 }, { unique: true });

module.exports = mongoose.model("Stat", statSchema);
