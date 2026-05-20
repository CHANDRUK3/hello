const User = require("../../Models/Auth/user.model");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const emailjs = require("@emailjs/nodejs");
const crypto = require("crypto");
const Customer = require("../../Models/Auth/Users/customer.model");
const { clearProfile } = require("../CustomerProfile/customer.profile.controller");
const redis = require("../../config/redis");

// ─────────────────────────────────────────────
// OTP Helpers (Redis-backed, replaces in-memory Map)
// ─────────────────────────────────────────────

const generateOTP = () => crypto.randomInt(100000, 999999).toString();

const storeOTP = async (email, otpData) => {
  // TTL = 600 seconds (10 minutes)
  await redis.set(`otp:${email}`, JSON.stringify(otpData), "EX", 600);
};

const getOTP = async (email) => {
  const data = await redis.get(`otp:${email}`);
  return data ? JSON.parse(data) : null;
};

const deleteOTP = async (email) => {
  await redis.del(`otp:${email}`);
};

// ─────────────────────────────────────────────
// Email Helper
// ─────────────────────────────────────────────

const sendOTPEmail = async (email, otp, maxRetries = 2) => {
  let attempts = 0;
  while (attempts <= maxRetries) {
    try {
      if (!process.env.EMAILJS_SERVICE_ID || !process.env.EMAILJS_TEMPLATE_ID) {
        throw new Error("EmailJS service not configured");
      }

      await emailjs.send(
        process.env.EMAILJS_SERVICE_ID,
        process.env.EMAILJS_TEMPLATE_ID,
        {
          to_email: email,
          otp: otp,
          app_name: process.env.APP_NAME || "HelloGTX",
          expiry_time: "10 minutes",
        },
        {
          publicKey: process.env.EMAILJS_PUBLIC_KEY,
          privateKey: process.env.EMAILJS_PRIVATE_KEY,
        }
      );

      console.log(`Email sent to ${email}`);
      return true;
    } catch (error) {
      attempts++;
      if (attempts > maxRetries) {
        console.error(`EmailJS Failed after ${maxRetries} attempts:`, error?.text || error?.message);
        throw new Error(error.text || "Failed to send OTP after multiple attempts");
      }
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempts));
    }
  }
};

// ─────────────────────────────────────────────
// Registration
// ─────────────────────────────────────────────

const registerUser = async (req, res) => {
  try {
    console.log("Register Data Function");
    const { email, password, firstName, lastName, phone } = req.body;

    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ success: false, message: "Missing required fields" });
    }

    if (await User.findOne({ email })) {
      return res.status(409).json({ success: false, message: "Email already registered" });
    }

    const otp = generateOTP();
    // Store OTP + user data in Redis (10 min TTL)
    await storeOTP(email, { otp, userData: req.body });
    await sendOTPEmail(email, otp);

    return res.status(200).json({
      success: true,
      message: "OTP sent to email",
      email: email,
      otpExpiresIn: "10 minutes",
    });
  } catch (error) {
    console.error("Registration Error:", error);
    return res.status(500).json({
      success: false,
      message: process.env.NODE_ENV === "development" ? error.message : "Registration service unavailable",
    });
  }
};

// ─────────────────────────────────────────────
// OTP Verification
// ─────────────────────────────────────────────

const verifyRegistrationOTP = async (req, res) => {
  try {
    console.log("OTP at back function");
    const { email, otp } = req.body;

    const storedData = await getOTP(email);
    if (!storedData) {
      return res.status(400).json({ success: false, message: "OTP expired or invalid" });
    }

    if (storedData.otp !== otp) {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    // Create user
    const hashedPassword = await bcrypt.hash(storedData.userData.password, 12);
    const newUser = new User({
      ...storedData.userData,
      password: hashedPassword,
      isVerified: true,
    });

    await newUser.save();
    await deleteOTP(email);

    return res.status(201).json({ success: true, message: "Registration complete" });
  } catch (error) {
    console.error("Verification Error:", error);
    return res.status(500).json({ success: false, message: "Verification failed" });
  }
};

// ─────────────────────────────────────────────
// Forgot Password
// ─────────────────────────────────────────────

const forgotPassword = async (req, res) => {
  try {
    const { email } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(200).json({ success: true, message: "If email exists, OTP will be sent" });
    }

    const otp = generateOTP();
    // Store OTP with purpose flag in Redis (10 min TTL)
    await storeOTP(email, { otp, purpose: "password_reset" });
    await sendOTPEmail(email, otp);

    return res.status(200).json({ success: true, message: "OTP sent if email exists" });
  } catch (error) {
    console.error("Forgot Password Error:", error);
    return res.status(500).json({ success: false, message: "Password reset service unavailable" });
  }
};

// ─────────────────────────────────────────────
// Reset Password
// ─────────────────────────────────────────────

const resetPassword = async (req, res) => {
  try {
    const { email, otp, newPassword } = req.body;

    const storedData = await getOTP(email);
    if (!storedData || storedData.purpose !== "password_reset") {
      return res.status(400).json({ success: false, message: "Invalid request" });
    }

    if (storedData.otp !== otp) {
      return res.status(400).json({ success: false, message: "Invalid OTP" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ success: false, message: "User not found" });
    }

    user.password = await bcrypt.hash(newPassword, 12);
    await user.save();
    await deleteOTP(email);

    return res.status(200).json({ success: true, message: "Password updated" });
  } catch (error) {
    console.error("Reset Password Error:", error);
    return res.status(500).json({ success: false, message: "Password reset failed" });
  }
};

// ─────────────────────────────────────────────
// Login – stores active session in Redis
// ─────────────────────────────────────────────

const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    console.log(email);

    const user = await User.findOne({ email }).select("+password");
    console.log(user);
    console.log(password);

    if (!user || !(await bcrypt.compare(password.toString(), user.password))) {
      return res.status(401).json({ success: false, message: "Invalid credentials" });
    }

    let token;
    if (user.role === "employee") {
      token = jwt.sign(
        { id: user._id, email: user.email, role: user.role, employeeId: user.employeeRef },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );
    } else {
      token = jwt.sign(
        { id: user._id, email: user.email, role: user.role },
        process.env.JWT_SECRET,
        { expiresIn: "7d" }
      );
    }

    // ✅ Store active session in Redis (7 days = 604800 seconds)
    await redis.set(`session:${user._id}`, token, "EX", 604800);
    console.log(`📝 Session stored in Redis for user: ${user._id}`);

    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 604800000, // 7 days in ms
      sameSite: "strict",
    });

    if (user.role === "employee") {
      return res.json({
        success: true,
        user: {
          id: user._id,
          email: user.email,
          name: `${user.firstName} ${user.lastName}`,
          role: user.role,
          employeeId: user.employeeRef,
        },
      });
    }

    return res.json({
      success: true,
      user: {
        id: user._id,
        email: user.email,
        name: `${user.firstName} ${user.lastName}`,
        role: user.role,
      },
    });
  } catch (error) {
    console.error("Login Error:", error);
    return res.status(500).json({ success: false, message: "Login service unavailable" });
  }
};

// ─────────────────────────────────────────────
// Logout – blacklists token in Redis
// ─────────────────────────────────────────────

const logoutUser = async (req, res) => {
  try {
    const token = req.cookies.token;

    if (token) {
      try {
        // Decode to get userId and expiry (don't throw on expired)
        const decoded = jwt.decode(token);

        if (decoded) {
          // Calculate remaining TTL for the token
          const now = Math.floor(Date.now() / 1000);
          const remainingTTL = decoded.exp - now;

          if (remainingTTL > 0) {
            // ✅ Add token to Redis blacklist for its remaining lifetime
            await redis.set(`blacklist:${token}`, "1", "EX", remainingTTL);
            console.log(`🔒 Token blacklisted for user: ${decoded.id} (TTL: ${remainingTTL}s)`);
          }

          // ✅ Remove the active session from Redis
          await redis.del(`session:${decoded.id}`);
          console.log(`🗑️  Session removed for user: ${decoded.id}`);
        }
      } catch (decodeErr) {
        console.error("Token decode error during logout:", decodeErr.message);
      }
    }

    res.clearCookie("token").json({ success: true, message: "Logged out successfully" });
  } catch (error) {
    console.error("Logout Error:", error);
    res.clearCookie("token").json({ success: true, message: "Logged out" });
  }
};

// ─────────────────────────────────────────────
// Auth Middleware (kept for backwards compatibility)
// Import the standalone middleware for new usage
// ─────────────────────────────────────────────

const authMiddleware = require("../../middlewares/auth.middleware");

// ─────────────────────────────────────────────
// Check Customer By Email
// ─────────────────────────────────────────────

const checkCustomerByEmail = async function (req, res) {
  try {
    const { email } = req.body;
    console.log("Checking email:", email);

    if (!email) {
      return res.status(400).json({ success: false, message: "Email is required" });
    }

    const user = await User.findOne({ email: email.email });
    if (!user) {
      return res.status(404).json({ success: false, message: "User not found" });
    }

    const customer = await Customer.findOne({ userId: user._id }).populate("userId");

    const response = { user, customer: customer || null };

    return res.status(200).json({
      success: true,
      exists: !!customer,
      customer: response,
    });
  } catch (error) {
    console.error("Check Customer Error:", error);
    return res.status(500).json({ success: false, message: "Error checking customer existence" });
  }
};

module.exports = {
  registerUser,
  verifyRegistrationOTP,
  loginUser,
  logoutUser,
  authMiddleware,
  forgotPassword,
  resetPassword,
  checkCustomerByEmail,
};