// require('dotenv').config();  // Load environment variables from .env file
const express = require("express");
const mongoose = require("mongoose");
const cookieParser = require("cookie-parser");
const cors = require("cors");

require('dotenv').config();

// ── Boot Redis connection ──────────────────────────────────────────────────────
const redis = require('./config/redis');

// ── Routers ───────────────────────────────────────────────────────────────────
const auth_router = require('./Routers/Auth/auth.router');
const CustomerProfileRouter = require("./Routers/Profile/customer.profile.router");
const package_router = require('./Routers/Package/package.router');
const admin_router = require("./Routers/Admin/admin.router copy");
const hotel_router = require('./Routers/Hotel/hotelPackage.router');
const flight_router = require('./Routers/Flight/flightPackage.router');
const followup_router = require('./Routers/Lead/followup.router');
const employee_router = require('./Routers/Lead/lead.router');
const service_router = require("./Routers/Service/service.router");

// ── Rate Limiters ─────────────────────────────────────────────────────────────
const { authLimiter, generalLimiter } = require('./middlewares/rateLimiter.middleware');

require("dotenv").config();

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("MongoDB connected"))
  .catch((error) => console.log(error));

const app = express();
const PORT = process.env.PORT || 5000;

app.use(
  cors({
    origin: "http://localhost:5173",
    methods: ["GET", "POST", "DELETE", "PUT", "PATCH"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "Cache-Control",
      "Expires",
      "Pragma",
    ],
    credentials: true,
  })
);

app.use(cookieParser());
app.use(express.json());

// ── Auth Routes (rate-limited) ────────────────────────────────────────────────
app.post('/api/auth/login', authLimiter);
app.post('/api/auth/register', authLimiter);
app.use('/api/auth', auth_router);

// ── Customer Profile (general rate limit) ─────────────────────────────────────
app.use("/api/customer/profile", generalLimiter, CustomerProfileRouter);

// ── Package Routes (cached) ───────────────────────────────────────────────────
app.use('/api/packages', package_router);

// ── Hotel Routes (cached) ─────────────────────────────────────────────────────
app.use('/api/hotel-packages', hotel_router);

// ── Flight Routes (cached) ────────────────────────────────────────────────────
app.use('/api/flight-packages', flight_router);

// ── Admin Routes ──────────────────────────────────────────────────────────────
app.use('/api/admin', admin_router);

app.use('/api/employee', employee_router);

app.use('/api/followup', followup_router);

// ── Service Routes (general rate limit) ──────────────────────────────────────
app.use('/api/service', generalLimiter, service_router);

app.listen(PORT, () => console.log(`Server is now running on port ${PORT}`));

