// backend/controllers/callsController.js
const crypto = require('crypto');
const ActiveCall = require('../models/ActiveCall');
const { getRouter } = require('../services/mediasoup');

const createRoomId = () => {
  if (crypto.randomUUID) return crypto.randomUUID().replace(/-/g, '').slice(0, 16);
  return (
    (Math.random() * 1e9 | 0).toString(36) +
    Date.now().toString(36)
  );
};

// REST API: Room Management
exports.createRoom = async (req, res) => {
  try {
    const roomId = createRoomId();

    await ActiveCall.create({
      roomId,
      host: req.user._id,
      participants: [req.user._id],
    });

    res.json({ roomId });
  } catch (err) {
    console.error('Create Room Error:', err);
    res.status(500).json({ message: 'Error creating room' });
  }
};


// WebRTC ICE / TURN Servers for NAT Traversal
exports.getIceServers = async (req, res) => {
  try {
    const domain = process.env.METERED_DOMAIN || 'ultimatesocialapp.metered.live';
    const apiKey = process.env.METERED_API_KEY;

    if (domain && apiKey) {
      const response = await fetch(`https://${domain}/api/v1/turn/credentials?apiKey=${apiKey}`, {
        signal: AbortSignal.timeout(3000),
      });
      if (response.ok) {
        const iceServers = await response.json();
        return res.json({ iceServers });
      }
    }
  } catch (_) {}

  return res.json({
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
    ],
  });
};

exports.joinRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const call = await ActiveCall.findOne({ roomId });

    if (!call) {
      return res.status(404).json({ message: 'Room not found or expired' });
    }

    const userIdStr = String(req.user._id);
    const participantsStr = (call.participants || []).map((p) => String(p));

    if (!participantsStr.includes(userIdStr)) {
      call.participants.push(req.user._id);
      await call.save();
    }

    res.json({ joined: true, roomId });
  } catch (err) {
    console.error('Join Room Error:', err);
    res.status(500).json({ message: 'Error joining room' });
  }
};

exports.leaveRoom = async (req, res) => {
  try {
    const { roomId } = req.params;
    const call = await ActiveCall.findOneAndUpdate(
      { roomId },
      { $pull: { participants: req.user._id } },
      { new: true }
    );
    if (call && (!call.participants || call.participants.length === 0)) {
      await ActiveCall.deleteOne({ _id: call._id });
    }
    return res.json({ left: true, roomId });
  } catch (err) {
    console.error('Leave Room Error:', err);
    return res.status(500).json({ message: 'Error leaving room' });
  }
};

// Track active producer IDs per room so late joiners receive existing peers
const roomProducers = new Map();

// SOCKET.IO: Mediasoup WebRTC Signaling
exports.handleCallSockets = (io, socket) => {
  const router = getRouter();

  let producerTransport = null;
  let consumerTransport = null;
  let currentRoomId = null;
  const activeProducers = new Map();
  const activeConsumers = new Map();

  const removeRoomProducer = (producerId) => {
    if (!currentRoomId) return;
    const map = roomProducers.get(currentRoomId);
    if (map) {
      map.delete(producerId);
      if (map.size === 0) roomProducers.delete(currentRoomId);
    }
  };

  socket.on('join-socket-room', async ({ roomId }) => {
    if (!roomId) return;
    try {
      const uid = socket.user?._id || socket.userId;
      if (uid) {
        const isMember = await ActiveCall.exists({ roomId, participants: uid });
        if (!isMember) return;
      }
      currentRoomId = roomId;
      socket.join(roomId);
      const existing = Array.from(roomProducers.get(roomId)?.values() || []).filter(
        (p) => p.socketId !== socket.id
      );
      socket.emit('existing-producers', existing);
    } catch (_) {}
  });

  socket.on('getRouterRtpCapabilities', (callback = () => {}) => {
    try {
      if (!router) return callback({ error: 'WebRTC Router not initialized' });
      callback(router.rtpCapabilities);
    } catch (err) {
      callback({ error: err.message });
    }
  });

  socket.on('createWebRtcTransport', async ({ sender }, callback = () => {}) => {
    try {
      if (!router) return callback({ error: 'WebRTC Router not initialized' });
      const listenIp = process.env.MEDIASOUP_LISTEN_IP || '0.0.0.0';
      const announcedIp = process.env.MEDIASOUP_ANNOUNCED_IP || (process.env.NODE_ENV === 'production' ? undefined : '127.0.0.1');

      const transport = await router.createWebRtcTransport({
        listenIps: [
          {
            ip: listenIp,
            announcedIp: announcedIp,
          },
        ],
        enableUdp: true,
        enableTcp: true,
        preferUdp: true,
      });

      if (sender) {
        if (producerTransport) {
          try { producerTransport.close(); } catch (_) {}
        }
        producerTransport = transport;
      } else {
        if (consumerTransport) {
          try { consumerTransport.close(); } catch (_) {}
        }
        consumerTransport = transport;
      }

      callback({
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters,
      });
    } catch (error) {
      console.error('Transport creation error:', error);
      callback({ error: error.message });
    }
  });

  socket.on('transport-connect', async ({ dtlsParameters, sender } = {}, callback = () => {}) => {
    try {
      if (sender === true) {
        if (!producerTransport) throw new Error('Producer transport not initialized');
        await producerTransport.connect({ dtlsParameters });
      } else if (sender === false) {
        if (!consumerTransport) throw new Error('Consumer transport not initialized');
        await consumerTransport.connect({ dtlsParameters });
      } else {
        throw new Error('Explicit sender boolean is required for transport-connect');
      }
      callback({ connected: true });
    } catch (error) {
      console.error('transport-connect error:', error.message);
      callback({ error: error.message });
    }
  });

  socket.on('transport-produce', async ({ kind, rtpParameters }, callback = () => {}) => {
    try {
      if (!producerTransport) {
        return callback({ error: 'Producer transport not created' });
      }

      const producer = await producerTransport.produce({
        kind,
        rtpParameters,
      });

      activeProducers.set(producer.id, producer);

      if (currentRoomId) {
        if (!roomProducers.has(currentRoomId)) roomProducers.set(currentRoomId, new Map());
        roomProducers.get(currentRoomId).set(producer.id, { producerId: producer.id, socketId: socket.id });
        socket.to(currentRoomId).emit('new-producer', {
          producerId: producer.id,
          socketId: socket.id,
        });
      }

      producer.on('transportclose', () => {
        try {
          producer.close();
          activeProducers.delete(producer.id);
          removeRoomProducer(producer.id);
        } catch (_) {}
      });

      callback({ id: producer.id });
    } catch (error) {
      console.error('Error producing media:', error);
      callback({ error: error.message });
    }
  });

  socket.on('transport-consume', async ({ rtpCapabilities, producerId }, callback = () => {}) => {
    try {
      if (!router) return callback({ error: 'WebRTC Router not initialized' });
      if (!consumerTransport) return callback({ error: 'Consumer transport not created' });
      if (!router.canConsume({ producerId, rtpCapabilities })) {
        return callback({ error: 'Cannot consume producer' });
      }

      const consumer = await consumerTransport.consume({
        producerId,
        rtpCapabilities,
        paused: false,
      });

      activeConsumers.set(consumer.id, consumer);

      consumer.on('transportclose', () => {
        try {
          consumer.close();
          activeConsumers.delete(consumer.id);
        } catch (_) {}
      });

      consumer.on('producerclose', () => {
        try {
          socket.emit('producer-closed', { producerId });
          consumer.close();
          activeConsumers.delete(consumer.id);
        } catch (_) {}
      });

      callback({
        id: consumer.id,
        producerId,
        kind: consumer.kind,
        rtpParameters: consumer.rtpParameters,
      });
    } catch (error) {
      console.error('Error consuming media:', error);
      callback({ error: error.message });
    }
  });

  socket.on('disconnect', () => {
    for (const consumer of activeConsumers.values()) {
      try { consumer.close(); } catch (_) {}
    }
    activeConsumers.clear();

    for (const producer of activeProducers.values()) {
      try {
        producer.close();
        removeRoomProducer(producer.id);
      } catch (_) {}
    }
    activeProducers.clear();

    try {
      if (producerTransport) producerTransport.close();
    } catch (_) {}
    try {
      if (consumerTransport) consumerTransport.close();
    } catch (_) {}
  });
};