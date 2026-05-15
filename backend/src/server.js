import dotenv from "dotenv";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { createServer } from "http";
import { Server } from "socket.io";
import {
  User,
  Group,
  Question,
  Answer,
  Reply,
  Resource,
  Task,
  Message,
  Notification
} from "./models.js";

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: process.env.CLIENT_ORIGIN || "*" }
});

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "*" }));
app.use(express.json({ limit: "2mb" }));

const JWT_SECRET = process.env.JWT_SECRET || "dev_secret";
const REPUTATION = { answer: 10, upvoteReceived: 3, resource: 5 };

const tokenFor = (user) =>
  jwt.sign({ userId: user._id.toString(), email: user.email }, JWT_SECRET, { expiresIn: "7d" });

const auth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization || "";
    const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
    if (!token) return res.status(401).json({ error: "Unauthorized" });
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await User.findById(payload.userId);
    if (!user) return res.status(401).json({ error: "Invalid token" });
    req.user = user;
    next();
  } catch {
    res.status(401).json({ error: "Unauthorized" });
  }
};

const addReputation = async (userId, delta, reason) => {
  const user = await User.findByIdAndUpdate(userId, { $inc: { reputation: delta } }, { new: true });
  if (!user) return;
  if (user.reputation >= 200 && !user.badges.includes("Top Contributor")) user.badges.push("Top Contributor");
  if (reason === "fast" && !user.badges.includes("Fast Responder")) user.badges.push("Fast Responder");
  await user.save();
};

app.get("/api/health", (_, res) => res.json({ ok: true }));

app.post("/api/auth/signup", async (req, res) => {
  const { name, email, password, subjectsOfInterest = [], academicLevel = "Undergraduate" } = req.body;
  if (!name || !email || !password) return res.status(400).json({ error: "Missing required fields" });
  const exists = await User.findOne({ email });
  if (exists) return res.status(409).json({ error: "Email already in use" });
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, subjectsOfInterest, academicLevel });
  res.status(201).json({ token: tokenFor(user), user });
});

app.post("/api/auth/login", async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email });
  if (!user) return res.status(401).json({ error: "Invalid credentials" });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return res.status(401).json({ error: "Invalid credentials" });
  res.json({ token: tokenFor(user), user });
});

app.get("/api/auth/me", auth, async (req, res) => res.json(req.user));

app.post("/api/groups", auth, async (req, res) => {
  const inviteCode = Math.random().toString(36).slice(2, 8).toUpperCase();
  const group = await Group.create({
    name: req.body.name,
    description: req.body.description || "",
    inviteCode,
    members: [req.user._id]
  });
  res.status(201).json(group);
});

app.post("/api/groups/join", auth, async (req, res) => {
  const group = await Group.findOne({ inviteCode: req.body.inviteCode });
  if (!group) return res.status(404).json({ error: "Group not found" });
  if (!group.members.some((m) => m.toString() === req.user._id.toString())) {
    group.members.push(req.user._id);
    await group.save();
  }
  res.json(group);
});

app.get("/api/groups", auth, async (req, res) => {
  const groups = await Group.find({ members: req.user._id });
  res.json(groups);
});

app.get("/api/groups/:id", auth, async (req, res) => {
  const [group, activity] = await Promise.all([
    Group.findById(req.params.id).populate("members", "name subjectsOfInterest academicLevel reputation"),
    Question.find({ groupId: req.params.id }).sort({ createdAt: -1 }).limit(10)
  ]);
  if (!group) return res.status(404).json({ error: "Not found" });
  res.json({ group, activity });
});

app.post("/api/questions", auth, async (req, res) => {
  const { groupId, title, description, tags = [] } = req.body;
  const question = await Question.create({ groupId, title, description, tags, authorId: req.user._id });
  await User.findByIdAndUpdate(req.user._id, { $inc: { "contributionStats.questions": 1 } });
  res.status(201).json(question);
});

app.get("/api/questions", auth, async (req, res) => {
  const { groupId, filter } = req.query;
  const q = groupId ? { groupId } : {};
  let sort = { createdAt: -1 };
  if (filter === "unanswered") q.isResolved = false;
  if (filter === "trending") sort = { upvotes: -1, createdAt: -1 };
  const questions = await Question.find(q).sort(sort).limit(100);
  res.json(questions);
});

app.get("/api/questions/:id", auth, async (req, res) => {
  const question = await Question.findById(req.params.id).populate("authorId", "name");
  const answers = await Answer.find({ questionId: req.params.id }).populate("authorId", "name").sort({ upvotes: -1 });
  const ids = answers.map((a) => a._id);
  const replies = await Reply.find({ answerId: { $in: ids } }).populate("authorId", "name").sort({ createdAt: 1 });
  res.json({ question, answers, replies });
});

app.post("/api/questions/:id/answers", auth, async (req, res) => {
  const answer = await Answer.create({ questionId: req.params.id, authorId: req.user._id, body: req.body.body });
  await User.findByIdAndUpdate(req.user._id, { $inc: { "contributionStats.answers": 1 } });
  await addReputation(req.user._id, REPUTATION.answer, "answer");
  res.status(201).json(answer);
});

app.post("/api/answers/:id/vote", auth, async (req, res) => {
  const { vote } = req.body;
  const answer = await Answer.findById(req.params.id);
  if (!answer) return res.status(404).json({ error: "Answer not found" });
  if (vote === "up") {
    answer.upvotes += 1;
    await addReputation(answer.authorId, REPUTATION.upvoteReceived, "upvote");
    await User.findByIdAndUpdate(answer.authorId, { $inc: { "contributionStats.upvotesReceived": 1 } });
  } else if (vote === "down") {
    answer.downvotes += 1;
  }
  await answer.save();
  res.json(answer);
});

app.post("/api/questions/:id/helpful-answer", auth, async (req, res) => {
  const question = await Question.findById(req.params.id);
  if (!question) return res.status(404).json({ error: "Question not found" });
  if (question.authorId.toString() !== req.user._id.toString()) return res.status(403).json({ error: "Only asker can mark" });
  question.helpfulAnswerId = req.body.answerId;
  question.isResolved = true;
  await question.save();
  res.json(question);
});

app.post("/api/answers/:id/replies", auth, async (req, res) => {
  const reply = await Reply.create({ answerId: req.params.id, authorId: req.user._id, body: req.body.body });
  res.status(201).json(reply);
});

app.post("/api/resources", auth, async (req, res) => {
  const resource = await Resource.create({ ...req.body, authorId: req.user._id });
  await User.findByIdAndUpdate(req.user._id, { $inc: { "contributionStats.resources": 1 } });
  await addReputation(req.user._id, REPUTATION.resource, "resource");
  res.status(201).json(resource);
});

app.get("/api/resources", auth, async (req, res) => {
  const q = {};
  if (req.query.groupId) q.groupId = req.query.groupId;
  if (req.query.subject) q.subject = req.query.subject;
  const resources = await Resource.find(q).sort({ rating: -1, createdAt: -1 });
  res.json(resources);
});

app.post("/api/resources/:id/rate", auth, async (req, res) => {
  const resource = await Resource.findByIdAndUpdate(req.params.id, { $inc: { rating: Number(req.body.delta || 1) } }, { new: true });
  res.json(resource);
});

app.post("/api/tasks", auth, async (req, res) => {
  const task = await Task.create(req.body);
  res.status(201).json(task);
});

app.get("/api/tasks", auth, async (req, res) => {
  const q = req.query.groupId ? { groupId: req.query.groupId } : {};
  res.json(await Task.find(q).sort({ createdAt: -1 }));
});

app.patch("/api/tasks/:id", auth, async (req, res) => {
  const task = await Task.findByIdAndUpdate(req.params.id, req.body, { new: true });
  res.json(task);
});

app.get("/api/notifications", auth, async (req, res) => {
  const list = await Notification.find({ userId: req.user._id }).sort({ createdAt: -1 }).limit(100);
  res.json(list);
});

app.patch("/api/notifications/:id/read", auth, async (req, res) => {
  const n = await Notification.findOneAndUpdate({ _id: req.params.id, userId: req.user._id }, { read: true }, { new: true });
  res.json(n);
});

app.get("/api/search", auth, async (req, res) => {
  const q = req.query.q || "";
  const regex = new RegExp(q, "i");
  const [questions, resources, discussions] = await Promise.all([
    Question.find({ $or: [{ title: regex }, { description: regex }, { tags: regex }] }).limit(20),
    Resource.find({ $or: [{ title: regex }, { subject: regex }] }).limit(20),
    Message.find({ body: regex }).limit(20)
  ]);
  res.json({ questions, resources, discussions });
});

app.get("/api/leaderboard/:groupId", auth, async (req, res) => {
  const group = await Group.findById(req.params.groupId);
  if (!group) return res.status(404).json({ error: "Group not found" });
  const users = await User.find({ _id: { $in: group.members } })
    .select("name reputation badges contributionStats")
    .sort({ reputation: -1 });
  res.json(users);
});

app.get("/api/explore/trending", auth, async (_, res) => {
  const trending = await Question.find().sort({ upvotes: -1, createdAt: -1 }).limit(25);
  const unanswered = await Question.find({ isResolved: false }).sort({ createdAt: -1 }).limit(25);
  res.json({ trending, unanswered });
});

app.post("/api/questions/similar", auth, async (req, res) => {
  const text = req.body.text || "";
  const regex = new RegExp(text.split(" ").slice(0, 4).join("|"), "i");
  const similar = await Question.find({ $or: [{ title: regex }, { description: regex }] }).limit(5);
  res.json(similar);
});

io.use(async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    const payload = jwt.verify(token, JWT_SECRET);
    socket.user = await User.findById(payload.userId);
    if (!socket.user) return next(new Error("Unauthorized"));
    next();
  } catch {
    next(new Error("Unauthorized"));
  }
});

io.on("connection", (socket) => {
  socket.on("join_group", (groupId) => socket.join(`group:${groupId}`));

  socket.on("send_message", async (payload) => {
    const msg = await Message.create({
      groupId: payload.groupId,
      authorId: socket.user._id,
      body: payload.body,
      threadId: payload.threadId || null,
      mentions: payload.mentions || []
    });
    io.to(`group:${payload.groupId}`).emit("new_message", msg);
    if (payload.mentions?.length) {
      await Notification.insertMany(
        payload.mentions.map((u) => ({ userId: u, type: "mention", text: `${socket.user.name} mentioned you.` }))
      );
      payload.mentions.forEach((u) => io.to(`user:${u}`).emit("notification", { type: "mention" }));
    }
  });

  socket.on("join_personal", () => socket.join(`user:${socket.user._id}`));
});

const start = async () => {
  const configuredUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/peerclassroom";
  try {
    await mongoose.connect(configuredUri);
    console.log(`MongoDB connected: ${configuredUri}`);
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    console.warn("MongoDB not reachable. Falling back to in-memory MongoDB for development.");
    const mem = await MongoMemoryServer.create();
    const memUri = mem.getUri("peerclassroom");
    await mongoose.connect(memUri);
    console.log(`In-memory MongoDB connected: ${memUri}`);
  }
  const port = Number(process.env.PORT || 4000);
  httpServer.listen(port, () => {
    console.log(`Backend running on http://localhost:${port}`);
  });
};

start().catch((err) => {
  console.error("Failed to start server", err);
  process.exit(1);
});

