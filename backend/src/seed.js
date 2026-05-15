import dotenv from "dotenv";
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { MongoMemoryServer } from "mongodb-memory-server";
import { User, Group, Question, Answer, Resource, Task } from "./models.js";

dotenv.config();

const run = async () => {
  const configuredUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/peerclassroom";
  try {
    await mongoose.connect(configuredUri);
  } catch (err) {
    if (process.env.NODE_ENV === "production") throw err;
    console.warn("MongoDB not reachable during seed. Using in-memory MongoDB.");
    const mem = await MongoMemoryServer.create();
    await mongoose.connect(mem.getUri("peerclassroom"));
  }
  await Promise.all([User.deleteMany({}), Group.deleteMany({}), Question.deleteMany({}), Answer.deleteMany({}), Resource.deleteMany({}), Task.deleteMany({})]);

  const [alice, bob, claire] = await Promise.all([
    User.create({
      name: "Alice",
      email: "alice@example.com",
      passwordHash: await bcrypt.hash("Password@123", 10),
      subjectsOfInterest: ["Math", "Physics"],
      academicLevel: "Undergraduate"
    }),
    User.create({
      name: "Bob",
      email: "bob@example.com",
      passwordHash: await bcrypt.hash("Password@123", 10),
      subjectsOfInterest: ["Computer Science"],
      academicLevel: "Undergraduate"
    }),
    User.create({
      name: "Claire",
      email: "claire@example.com",
      passwordHash: await bcrypt.hash("Password@123", 10),
      subjectsOfInterest: ["Chemistry"],
      academicLevel: "High School"
    })
  ]);

  const group = await Group.create({
    name: "Discrete Math Circle",
    description: "Peer discussion for graph theory and logic",
    inviteCode: "MATH42",
    members: [alice._id, bob._id, claire._id]
  });

  const q = await Question.create({
    groupId: group._id,
    authorId: alice._id,
    title: "How to prove bipartite graph property?",
    description: "Need an intuitive proof for no odd cycle => bipartite.",
    tags: ["math", "graph-theory"]
  });

  await Answer.create({
    questionId: q._id,
    authorId: bob._id,
    body: "Use BFS layering. Adjacent nodes always have opposite parity layers."
  });

  await Resource.create({
    groupId: group._id,
    authorId: claire._id,
    title: "Graph Theory Cheat Sheet",
    type: "link",
    url: "https://example.com/graph-cheatsheet",
    subject: "Math",
    rating: 5
  });

  await Task.create({
    groupId: group._id,
    title: "Prepare weekly problem set",
    assignedTo: bob._id,
    status: "in_progress"
  });

  console.log("Seed complete.");
  await mongoose.disconnect();
};

run().catch((e) => {
  console.error(e);
  process.exit(1);
});

