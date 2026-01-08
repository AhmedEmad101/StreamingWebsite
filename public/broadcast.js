const socket = io();

const localVideo = document.getElementById('local-video');
const startBtn = document.getElementById('start-btn');
const stopBtn = document.getElementById('stop-btn');
const broadcasterNameInput = document.getElementById('broadcaster-name');
const liveBadge = document.getElementById('live-badge');
const viewerCountNumber = document.getElementById('viewer-count-number');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const statusContainer = document.getElementById('status-container');

let localStream = null;
let peerConnections = new Map();
let isBroadcasting = false;

// ICE servers configuration
const iceServers = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// Start broadcasting
startBtn.addEventListener('click', async () => {
    try {
        // Get user media
        localStream = await navigator.mediaDevices.getUserMedia({
            video: {
                width: { ideal: 1280 },
                height: { ideal: 720 }
            },
            audio: true
        });

        localVideo.srcObject = localStream;
        isBroadcasting = true;

        // Update UI
        startBtn.style.display = 'none';
        stopBtn.style.display = 'block';
        liveBadge.style.display = 'flex';
        broadcasterNameInput.disabled = true;
        chatInput.disabled = false;
        sendBtn.disabled = false;

        // Clear chat
        chatMessages.innerHTML = '';

        // Notify server
        const broadcasterName = broadcasterNameInput.value.trim() || 'مذيع مجهول';
        socket.emit('start-broadcast', { broadcasterName });

        showStatus('تم بدء البث المباشر بنجاح!', 'success');
    } catch (error) {
        console.error('Error accessing media devices:', error);
        showStatus('فشل الوصول إلى الكاميرا والميكروفون. تأكد من منح الأذونات.', 'error');
    }
});

// Stop broadcasting
stopBtn.addEventListener('click', () => {
    stopBroadcast();
});

function stopBroadcast() {
    // Stop all tracks
    if (localStream) {
        localStream.getTracks().forEach(track => track.stop());
        localStream = null;
    }

    // Close all peer connections
    peerConnections.forEach(pc => pc.close());
    peerConnections.clear();

    // Update UI
    localVideo.srcObject = null;
    startBtn.style.display = 'block';
    stopBtn.style.display = 'none';
    liveBadge.style.display = 'none';
    broadcasterNameInput.disabled = false;
    chatInput.disabled = true;
    sendBtn.disabled = true;
    viewerCountNumber.textContent = '0';
    isBroadcasting = false;

    // Notify server
    socket.emit('stop-broadcast');

    showStatus('تم إيقاف البث', 'info');
}

// Handle viewer joining
socket.on('viewer-joined', async (data) => {
    if (!isBroadcasting) return;

    console.log('Viewer joined:', data.viewerId);
    viewerCountNumber.textContent = data.viewerCount;

    // Create peer connection for this viewer
    const peerConnection = new RTCPeerConnection(iceServers);
    peerConnections.set(data.viewerId, peerConnection);

    // Add local stream tracks to peer connection
    localStream.getTracks().forEach(track => {
        peerConnection.addTrack(track, localStream);
    });

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', {
                target: data.viewerId,
                candidate: event.candidate
            });
        }
    };

    // Create and send offer
    try {
        const offer = await peerConnection.createOffer();
        await peerConnection.setLocalDescription(offer);

        socket.emit('offer', {
            target: data.viewerId,
            offer: offer
        });
    } catch (error) {
        console.error('Error creating offer:', error);
    }
});

// Handle answer from viewer
socket.on('answer', async (data) => {
    const peerConnection = peerConnections.get(data.viewer);
    if (peerConnection) {
        try {
            await peerConnection.setRemoteDescription(new RTCSessionDescription(data.answer));
        } catch (error) {
            console.error('Error setting remote description:', error);
        }
    }
});

// Handle ICE candidates from viewers
socket.on('ice-candidate', async (data) => {
    const peerConnection = peerConnections.get(data.sender);
    if (peerConnection && data.candidate) {
        try {
            await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
        } catch (error) {
            console.error('Error adding ICE candidate:', error);
        }
    }
});

// Handle viewer left
socket.on('viewer-left', (data) => {
    viewerCountNumber.textContent = data.viewerCount;

    // Close and remove peer connection
    const peerConnection = peerConnections.get(data.viewerId);
    if (peerConnection) {
        peerConnection.close();
        peerConnections.delete(data.viewerId);
    }
});

// Chat functionality
sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
    const message = chatInput.value.trim();
    if (!message || !isBroadcasting) return;

    const broadcasterName = broadcasterNameInput.value.trim() || 'مذيع مجهول';

    socket.emit('chat-message', {
        streamId: socket.id,
        sender: broadcasterName,
        message: message
    });

    chatInput.value = '';
}

socket.on('chat-message', (data) => {
    addChatMessage(data.sender, data.message);
});

function addChatMessage(sender, message) {
    const messageDiv = document.createElement('div');
    messageDiv.className = 'chat-message';
    messageDiv.innerHTML = `
    <div class="chat-message-sender">${sender}</div>
    <div class="chat-message-text">${message}</div>
  `;
    chatMessages.appendChild(messageDiv);
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

function showStatus(message, type) {
    const statusDiv = document.createElement('div');
    statusDiv.className = `status status-${type}`;
    statusDiv.textContent = message;
    statusContainer.innerHTML = '';
    statusContainer.appendChild(statusDiv);

    setTimeout(() => {
        statusDiv.remove();
    }, 5000);
}

// Cleanup on page unload
window.addEventListener('beforeunload', () => {
    if (isBroadcasting) {
        socket.emit('stop-broadcast');
    }
});
