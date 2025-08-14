const express = require("express");
const http = require("http");
const cors = require("cors");
const { Server } = require("socket.io");
require("dotenv").config();

const app = express();
app.use(
  cors({
    origin: [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5174",
    ],
    credentials: true,
  })
);
app.use(express.json());

const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: [
      "http://localhost:5173",
      "http://localhost:5174",
      "http://127.0.0.1:5173",
      "http://127.0.0.1:5174",
    ],
    methods: ["GET", "POST"],
  },
});

const PORT = process.env.PORT || 4000;

// Runtime in-memory state for a single room/session
const state = {
  teacherSocketId: null,
  students: new Map(), // socketId -> { name }
  currentQuestion: null, // set by teacher
  history: [],
  chat: [],
};

function getTallyPercentages(votes) {
  const total = Object.values(votes).reduce((a, b) => a + b, 0) || 0;
  const percentages = {};
  Object.keys(votes).forEach((key) => {
    percentages[key] = total === 0 ? 0 : Math.round((votes[key] / total) * 100);
  });
  return { total, percentages };
}

function broadcastParticipants() {
  const participants = Array.from(state.students.values()).map((s) => s.name);
  io.emit("participants:update", participants);
}

function endQuestion(reason = "timeout") {
  if (!state.currentQuestion) return;
  state.currentQuestion.active = false;
  const { votes } = state.currentQuestion;
  const stats = getTallyPercentages(votes);
  io.emit("poll:results", { question: state.currentQuestion, stats, reason });
  state.history.unshift({
    ...state.currentQuestion,
    stats,
    endedAt: Date.now(),
    reason,
  });
  // Proactively send updated history to the teacher
  if (state.teacherSocketId) {
    io.to(state.teacherSocketId).emit("history:list", state.history);
  }
  state.currentQuestion = null;
}

io.on("connection", (socket) => {
  socket.on("role:join", ({ role, name }) => {
    if (role === "teacher") {
      state.teacherSocketId = socket.id;
      socket.emit("system:joined", { role: "teacher" });
      socket.emit("history:list", state.history);
      // Send current participants to the teacher immediately
      const participants = Array.from(state.students.values()).map(
        (s) => s.name
      );
      socket.emit("participants:update", participants);
    } else {
      const requestedName =
        name && String(name).trim() ? String(name).trim() : null;

      // Enforce unique names if provided
      if (requestedName) {
        const exists = Array.from(state.students.values()).some(
          (s) => s.name.toLowerCase() === requestedName.toLowerCase()
        );
        if (exists) {
          socket.emit("error:join", {
            code: "name_taken",
            message: "This name is already in use. Please choose another name.",
          });
          return;
        }
      }

      const displayName = requestedName || `User-${socket.id.slice(-4)}`;
      state.students.set(socket.id, { name: displayName });
      socket.emit("system:joined", { role: "student", name: displayName });
      broadcastParticipants();
      if (state.currentQuestion && state.currentQuestion.active) {
        socket.emit("poll:question", state.currentQuestion);
      }
    }
  });

  socket.on("teacher:ask", ({ id, question, options, durationSec = 60 }) => {
    // Guard: only teacher and only if allowed
    if (socket.id !== state.teacherSocketId) return;
    const allAnswered =
      state.currentQuestion &&
      state.currentQuestion.active === true &&
      state.currentQuestion.answered.size === state.students.size;
    if (state.currentQuestion && state.currentQuestion.active && !allAnswered) {
      socket.emit(
        "error:teacher",
        "Cannot ask a new question until all students have answered or time is over."
      );
      return;
    }

    const opts = options.map((text, idx) => ({ id: String(idx), text }));
    const votes = {};
    opts.forEach((o) => (votes[o.id] = 0));

    const endAt = Date.now() + durationSec * 1000;
    state.currentQuestion = {
      id: id || `q_${Date.now()}`,
      question,
      options: opts,
      votes,
      answered: new Set(),
      endAt,
      durationSec,
      active: true,
    };

    io.emit("poll:question", state.currentQuestion);

    // Send initial tally to teacher so the teacher UI shows the live poll immediately
    if (state.teacherSocketId) {
      const initialStats = getTallyPercentages(votes);
      io.to(state.teacherSocketId).emit("poll:tally", {
        question: state.currentQuestion,
        stats: initialStats,
      });
    }

    // Auto end when time runs out
    setTimeout(() => {
      if (
        state.currentQuestion &&
        state.currentQuestion.endAt === endAt &&
        state.currentQuestion.active
      ) {
        endQuestion("timeout");
      }
    }, durationSec * 1000 + 100);
  });

  socket.on("student:answer", ({ optionId }) => {
    if (!state.currentQuestion || !state.currentQuestion.active) return;
    const student = state.students.get(socket.id);
    if (!student) return;
    if (state.currentQuestion.answered.has(socket.id)) return;

    if (state.currentQuestion.votes[optionId] == null) return;
    state.currentQuestion.votes[optionId] += 1;
    state.currentQuestion.answered.add(socket.id);

    const { votes } = state.currentQuestion;
    const stats = getTallyPercentages(votes);
    // Send immediate results to the student who just submitted
    socket.emit("poll:partialResults", {
      question: state.currentQuestion,
      stats,
    });

    // If all students answered, end the question
    if (state.currentQuestion.answered.size === state.students.size) {
      endQuestion("all_answered");
    } else {
      // Update live tally to teacher
      if (state.teacherSocketId)
        io.to(state.teacherSocketId).emit("poll:tally", {
          question: state.currentQuestion,
          stats,
        });
    }
  });

  socket.on("teacher:kick", (name) => {
    if (socket.id !== state.teacherSocketId) return;
    const entry = Array.from(state.students.entries()).find(
      ([_, v]) => v.name === name
    );
    if (!entry) return;
    const [kickSocketId] = entry;
    const target = io.sockets.sockets.get(kickSocketId);
    if (target) {
      target.emit("system:kicked");
      target.disconnect(true);
    }
  });

  socket.on("chat:message", ({ name, text }) => {
    if (!text) return;
    const message = {
      id: `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      text,
      at: Date.now(),
    };
    state.chat.push(message);
    io.emit("chat:message", message);
  });

  socket.on("history:get", () => {
    socket.emit("history:list", state.history);
  });

  socket.on("disconnect", () => {
    if (socket.id === state.teacherSocketId) {
      state.teacherSocketId = null;
    }
    const removed = state.students.delete(socket.id);
    if (removed) broadcastParticipants();
  });
});

app.get("/health", (req, res) => {
  res.json({ ok: true });
});

server.listen(PORT, () => {
  console.log(`Live Polling server running on http://localhost:${PORT}`);
});
