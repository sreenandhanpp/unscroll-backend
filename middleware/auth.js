const jwt = require("jsonwebtoken");

/**
 * Protect routes that require a valid JWT.
 * Token expected in Authorization: Bearer <token>
 */
const protect = (req, res, next) => {
    const header = req.headers.authorization;
    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({ error: "No token, authorisation denied" });
    }

    const token = header.split(" ")[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        req.child = decoded; // { childId, deviceId, iat, exp }
        next();
    } catch {
        return res.status(401).json({ error: "Token is not valid" });
    }
};

module.exports = { protect };
