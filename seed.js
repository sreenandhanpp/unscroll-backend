require("dotenv").config();
const mongoose = require("mongoose");
const Child = require("./models/Child");
const Stat = require("./models/Stat");

const childIdString = process.argv[2] || "U2A8D91";
const deviceId = "device_" + childIdString.toLowerCase();

async function seed() {
    try {
        await mongoose.connect(process.env.MONGO_URI || "mongodb://localhost:27017/unscroll");
        console.log("Connected to MongoDB");

        // Clear existing data for this device
        await Child.deleteOne({ childId: childIdString });
        await Stat.deleteMany({ deviceId });

        // 1. Create child
        await Child.create({
            childId: childIdString,
            deviceId,
            label: "Test Kid",
        });
        console.log(`Created child user: ${childIdString} -> ${deviceId}`);

        // 2. Generate data for current month only till this date
        const today = new Date();
        const currentDayOfMonth = today.getDate(); // e.g., 16
        const ops = [];

        console.log(`Generating data for May 1 to May ${currentDayOfMonth}...`);

        for (let i = currentDayOfMonth - 1; i >= 0; i--) {
            const d = new Date(today);
            d.setDate(d.getDate() - i);
            const dateStr = d.toISOString().split("T")[0];

            // Base metrics that vary by day of week (weekends higher)
            const isWeekend = d.getDay() === 0 || d.getDay() === 6;
            const weekendMult = isWeekend ? 1.5 : 1.0;

            // Trend multiplier (improving over time during this month)
            // Start of month (i = currentDayOfMonth-1) -> progressMult = 1.0
            // Today (i = 0) -> progressMult = 0.4
            const totalDaysToSeed = currentDayOfMonth > 1 ? currentDayOfMonth - 1 : 1;
            const daysIntoMonth = (currentDayOfMonth - 1) - i;
            const progressMult = Math.max(0.4, 1 - (daysIntoMonth / totalDaysToSeed) * 0.6);

            // Random noise
            const noise = () => 0.8 + Math.random() * 0.4;

            ops.push({
                updateOne: {
                    filter: { deviceId, date: dateStr },
                    update: {
                        $set: {
                            reelsViewed: Math.round(150 * weekendMult * progressMult * noise()),
                            deepScrollCount: Math.round(12 * weekendMult * progressMult * noise()),
                            usageMinutes: Math.round(180 * weekendMult * progressMult * noise()),
                            sessions: Math.round(8 * noise()),
                        },
                    },
                    upsert: true,
                },
            });
        }

        await Stat.bulkWrite(ops);
        console.log(`Successfully generated ${currentDayOfMonth} days of synthetic data for ${childIdString}`);

    } catch (err) {
        console.error(err);
    } finally {
        process.exit(0);
    }
}

seed();
