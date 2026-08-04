const express = require("express");
const session = require("express-session");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

const USERNAME = "An1qx";
const PASSWORD = "An1qx_67";

const visitors = [];
const geoCache = {};

async function getGeo(ip) {
  if (geoCache[ip]) return geoCache[ip];
  // skip private/local IPs
  if (!ip || ip === "unknown" || ip.startsWith("127.") || ip.startsWith("::") || ip === "localhost") {
    return { city: "localhost", country: "local", flag: "🖥️" };
  }
  try {
    const res = await fetch(`https://ipapi.co/${ip}/json/`);
    const data = await res.json();
    const geo = {
      city: data.city || "unknown",
      country: data.country_name || "unknown",
      flag: data.country_code ? `https://flagcdn.com/16x12/${data.country_code.toLowerCase()}.png` : null,
      countryCode: data.country_code || "",
    };
    geoCache[ip] = geo;
    return geo;
  } catch {
    return { city: "unknown", country: "unknown", flag: null, countryCode: "" };
  }
}

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(
  session({
    secret: "onyx_67_session_secret_x",
    resave: false,
    saveUninitialized: true,
    cookie: { maxAge: 1000 * 60 * 60 * 8 },
  })
);
app.use(express.static(path.join(__dirname, "public")));

app.use(async (req, res, next) => {
  const skip = ["/favicon.ico", "/visitor-log", "/login", "/logout", "/terms", "/accept-terms", "/decline-terms"];
  if (skip.some(s => req.path.startsWith(s))) return next();

  if (!req.session.logged) {
    req.session.logged = true;

    const ip =
      req.headers["x-forwarded-for"]?.split(",")[0].trim() ||
      req.socket.remoteAddress ||
      "unknown";

    const ua = req.headers["user-agent"] || "unknown";

    let device = "Desktop";
    if (/Mobile|Android|iPhone|iPad/i.test(ua)) device = "Mobile";
    else if (/Tablet/i.test(ua)) device = "Tablet";

    let browser = "Unknown";
    if (/Chrome/i.test(ua) && !/Edg/i.test(ua)) browser = "Chrome";
    else if (/Firefox/i.test(ua)) browser = "Firefox";
    else if (/Safari/i.test(ua) && !/Chrome/i.test(ua)) browser = "Safari";
    else if (/Edg/i.test(ua)) browser = "Edge";

    let os = "Unknown";
    if (/Windows/i.test(ua)) os = "Windows";
    else if (/Mac OS/i.test(ua)) os = "macOS";
    else if (/Linux/i.test(ua)) os = "Linux";
    else if (/Android/i.test(ua)) os = "Android";
    else if (/iPhone|iPad/i.test(ua)) os = "iOS";

    // geo lookup async — don't block the request
    const entry = {
      ip,
      device,
      browser,
      os,
      time: new Date().toISOString(),
      accepted: req.session.acceptedTerms || false,
      city: "resolving...",
      country: "resolving...",
      countryCode: "",
    };

    visitors.unshift(entry);
    if (visitors.length > 500) visitors.pop();

    // resolve geo in background
    getGeo(ip).then(geo => {
      entry.city = geo.city;
      entry.country = geo.country;
      entry.countryCode = geo.countryCode;
    });
  }
  next();
});

app.get("/", (req, res) => {
  if (req.session.authenticated) return res.redirect("/dashboard");
  if (!req.session.acceptedTerms) return res.sendFile(path.join(__dirname, "public", "terms-gate.html"));
  res.sendFile(path.join(__dirname, "public", "login.html"));
});

app.get("/terms", (req, res) => {
  res.sendFile(path.join(__dirname, "public", "terms.html"));
});

app.post("/accept-terms", (req, res) => {
  req.session.acceptedTerms = true;
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress;
  const entry = visitors.find(v => v.ip === ip);
  if (entry) entry.accepted = true;
  res.json({ success: true });
});

app.post("/decline-terms", (req, res) => {
  res.json({ success: true });
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (username === USERNAME && password === PASSWORD) {
    req.session.authenticated = true;
    return res.json({ success: true });
  }
  res.status(401).json({ success: false });
});

app.post("/logout", (req, res) => {
  req.session.destroy();
  res.redirect("/");
});

app.get("/dashboard", (req, res) => {
  if (!req.session.authenticated) return res.redirect("/");
  res.sendFile(path.join(__dirname, "public", "dashboard.html"));
});

app.get("/visitor-log", (req, res) => {
  if (!req.session.authenticated) return res.status(401).json({ error: "unauth" });
  res.json(visitors);
});

app.listen(PORT, '0.0.0.0', () => console.log(`running on http://localhost:${PORT}`));
