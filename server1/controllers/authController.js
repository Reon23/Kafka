import bcrypt from "bcrypt";
import { prisma } from "../db.js";


// User Signup
export const signup = async (req, res) => {
    const { name, email, password } = req.body;
    console.log(name, email, password);

    try {
        const existingUser = await prisma.user.findUnique({ where: { email } });
        if (existingUser) {
            return res.status(400).json({ error: "Email already in use" });
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const user = await prisma.user.create({
            data: { name, email, password: hashedPassword },
        });

        // Automatically log in new user
        req.session.userId = user.id;

        res.status(201).json({
            message: "Signup successful",
            user: { id: user.id, email: user.email, name: user.name },
        });
    } catch (err) {
        console.error(err);
        res.status(400).json({ error: err.message });
    }
};

// User login
export const login = async (req, res) => {
    const { email, password } = req.body;
    console.log(email, password);

    try {
        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return res.status(401).json({ error: "Invalid credentials" });

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) return res.status(401).json({ error: "Invalid credentials" });

        req.session.userId = user.id;

        res.status(200).json({
            message: "Login successful",
            user: { id: user.id, email: user.email, name: user.name },
        });
    } catch (err) {
        console.error(err);
        res.status(400).json({ error: err.message });
    }
};

// Logout user
export const logout = (req, res) => {
    req.session.destroy((err) => {
        if (err) return res.status(500).json({ error: "Logout failed" });
        res.clearCookie("connect.sid");
        res.json({ message: "Logged out successfully" });
    });
};

// Check if session exists
export const checkSession = (req, res) => {
    if (!req.session.userId)
        return res.status(401).json({ error: "Not authenticated" });
    res.json({ message: "Authenticated", userId: req.session.userId });
};
