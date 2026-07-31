const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const http = require('http');
const socketIo = require('socket.io');
require('dotenv').config();

const authRoutes = require('./routes/auth');
const interviewRoutes = require('./routes/interviews');
const codeExecutionRoutes = require('./routes/codeExecution');
const userRoutes = require('./routes/users');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    methods: ["GET", "POST"]
  }
});

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CLIENT_URL || "http://localhost:3000",
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Database connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/interview-platform', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('MongoDB connected successfully'))
.catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/interviews', interviewRoutes);
app.use('/api/code-execution', codeExecutionRoutes);
app.use('/api/users', userRoutes);

// Socket.io connection handling
const connectedUsers = new Map();
const interviewRooms = new Map();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Join interview room
  socket.on('join-interview', ({ interviewId, userId, userType }) => {
    socket.join(interviewId);
    connectedUsers.set(socket.id, { userId, userType, interviewId });
    
    if (!interviewRooms.has(interviewId)) {
      interviewRooms.set(interviewId, new Set());
    }
    interviewRooms.get(interviewId).add(socket.id);
    
    // Notify others in the room
    socket.to(interviewId).emit('user-joined', { userId, userType });
    
    console.log(`User ${userId} joined interview ${interviewId}`);
  });

  // Handle video call signaling
  socket.on('offer', ({ to, offer }) => {
    socket.to(to).emit('offer', { from: socket.id, offer });
  });

  socket.on('answer', ({ to, answer }) => {
    socket.to(to).emit('answer', { from: socket.id, answer });
  });

  socket.on('ice-candidate', ({ to, candidate }) => {
    socket.to(to).emit('ice-candidate', { from: socket.id, candidate });
  });

  // Handle code editor collaboration
  socket.on('code-change', ({ interviewId, code, language }) => {
    socket.to(interviewId).emit('code-update', { code, language });
  });

  // Handle chat messages
  socket.on('chat-message', ({ interviewId, message, sender }) => {
    io.to(interviewId).emit('new-message', { message, sender, timestamp: new Date() });
  });

  // Handle screen sharing
  socket.on('screen-share-start', ({ interviewId }) => {
    socket.to(interviewId).emit('screen-share-started', { userId: connectedUsers.get(socket.id)?.userId });
  });

  socket.on('screen-share-stop', ({ interviewId }) => {
    socket.to(interviewId).emit('screen-share-stopped', { userId: connectedUsers.get(socket.id)?.userId });
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    const userInfo = connectedUsers.get(socket.id);
    if (userInfo) {
      const { interviewId, userId } = userInfo;
      socket.to(interviewId).emit('user-left', { userId });
      
      if (interviewRooms.has(interviewId)) {
        interviewRooms.get(interviewId).delete(socket.id);
        if (interviewRooms.get(interviewId).size === 0) {
          interviewRooms.delete(interviewId);
        }
      }
      
      connectedUsers.delete(socket.id);
      console.log(`User ${userId} disconnected from interview ${interviewId}`);
    }
  });
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
