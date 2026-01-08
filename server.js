const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// Store active streams
const activeStreams = new Map();

io.on('connection', (socket) => {
  console.log('User connected:', socket.id);

  // Send current active streams to newly connected user
  socket.emit('active-streams', Array.from(activeStreams.values()));

  // Handle broadcaster starting stream
  socket.on('start-broadcast', (data) => {
    const streamInfo = {
      id: socket.id,
      broadcasterName: data.broadcasterName || 'Anonymous',
      viewerCount: 0,
      startedAt: new Date().toISOString()
    };
    
    activeStreams.set(socket.id, streamInfo);
    
    // Notify all clients about new stream
    io.emit('stream-started', streamInfo);
    console.log('Stream started:', streamInfo);
  });

  // Handle viewer joining a stream
  socket.on('join-stream', (streamId) => {
    const stream = activeStreams.get(streamId);
    if (stream) {
      stream.viewerCount++;
      socket.join(streamId);
      
      // Notify broadcaster about new viewer
      io.to(streamId).emit('viewer-joined', {
        streamId,
        viewerCount: stream.viewerCount,
        viewerId: socket.id
      });
      
      console.log(`Viewer ${socket.id} joined stream ${streamId}`);
    }
  });

  // Handle WebRTC offer from broadcaster
  socket.on('offer', (data) => {
    // Send offer to specific viewer
    io.to(data.target).emit('offer', {
      offer: data.offer,
      broadcaster: socket.id
    });
  });

  // Handle WebRTC answer from viewer
  socket.on('answer', (data) => {
    // Send answer back to broadcaster
    io.to(data.target).emit('answer', {
      answer: data.answer,
      viewer: socket.id
    });
  });

  // Handle ICE candidates
  socket.on('ice-candidate', (data) => {
    io.to(data.target).emit('ice-candidate', {
      candidate: data.candidate,
      sender: socket.id
    });
  });

  // Handle chat messages
  socket.on('chat-message', (data) => {
    io.to(data.streamId).emit('chat-message', {
      sender: data.sender,
      message: data.message,
      timestamp: new Date().toISOString(),
      senderId: socket.id
    });
  });

  // Handle viewer leaving stream
  socket.on('leave-stream', (streamId) => {
    const stream = activeStreams.get(streamId);
    if (stream && stream.viewerCount > 0) {
      stream.viewerCount--;
      socket.leave(streamId);
      
      io.to(streamId).emit('viewer-left', {
        streamId,
        viewerCount: stream.viewerCount
      });
    }
  });

  // Handle broadcaster stopping stream
  socket.on('stop-broadcast', () => {
    if (activeStreams.has(socket.id)) {
      activeStreams.delete(socket.id);
      io.emit('stream-ended', socket.id);
      console.log('Stream ended:', socket.id);
    }
  });

  // Handle disconnection
  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    
    // If broadcaster disconnects, remove stream
    if (activeStreams.has(socket.id)) {
      activeStreams.delete(socket.id);
      io.emit('stream-ended', socket.id);
    }
  });
});

const PORT = process.env.PORT || 3000;
http.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
