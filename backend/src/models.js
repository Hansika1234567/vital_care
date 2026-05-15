import mongoose from "mongoose";

const { Schema, model } = mongoose;

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, index: true },
    passwordHash: { type: String, required: true },
    subjectsOfInterest: [{ type: String, index: true }],
    academicLevel: { type: String, default: "Undergraduate" },
    reputation: { type: Number, default: 0 },
    badges: [{ type: String }],
    contributionStats: {
      questions: { type: Number, default: 0 },
      answers: { type: Number, default: 0 },
      resources: { type: Number, default: 0 },
      upvotesReceived: { type: Number, default: 0 }
    }
  },
  { timestamps: true }
);

const groupSchema = new Schema(
  {
    name: { type: String, required: true },
    description: { type: String, default: "" },
    inviteCode: { type: String, required: true, unique: true, index: true },
    members: [{ type: Schema.Types.ObjectId, ref: "User", index: true }]
  },
  { timestamps: true }
);

const questionSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "Group", index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    title: { type: String, required: true, index: true },
    description: { type: String, required: true },
    tags: [{ type: String, index: true }],
    isResolved: { type: Boolean, default: false },
    helpfulAnswerId: { type: Schema.Types.ObjectId, ref: "Answer", default: null },
    upvotes: { type: Number, default: 0 },
    downvotes: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const answerSchema = new Schema(
  {
    questionId: { type: Schema.Types.ObjectId, ref: "Question", index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    body: { type: String, required: true },
    upvotes: { type: Number, default: 0 },
    downvotes: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const replySchema = new Schema(
  {
    answerId: { type: Schema.Types.ObjectId, ref: "Answer", index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    body: { type: String, required: true }
  },
  { timestamps: true }
);

const resourceSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "Group", index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    title: { type: String, required: true },
    type: { type: String, enum: ["note", "pdf", "link"], default: "link" },
    url: { type: String, default: "" },
    subject: { type: String, index: true },
    rating: { type: Number, default: 0 }
  },
  { timestamps: true }
);

const taskSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "Group", index: true },
    title: { type: String, required: true },
    assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
    status: { type: String, enum: ["todo", "in_progress", "done"], default: "todo" }
  },
  { timestamps: true }
);

const messageSchema = new Schema(
  {
    groupId: { type: Schema.Types.ObjectId, ref: "Group", index: true },
    authorId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    body: { type: String, required: true },
    threadId: { type: Schema.Types.ObjectId, ref: "Message", default: null },
    mentions: [{ type: Schema.Types.ObjectId, ref: "User" }]
  },
  { timestamps: true }
);

const notificationSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", index: true },
    type: { type: String, required: true },
    text: { type: String, required: true },
    read: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const User = model("User", userSchema);
export const Group = model("Group", groupSchema);
export const Question = model("Question", questionSchema);
export const Answer = model("Answer", answerSchema);
export const Reply = model("Reply", replySchema);
export const Resource = model("Resource", resourceSchema);
export const Task = model("Task", taskSchema);
export const Message = model("Message", messageSchema);
export const Notification = model("Notification", notificationSchema);

