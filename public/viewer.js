const socket = io();

const remoteVideo = document.getElementById('remote-video');
const viewerCountNumber = document.getElementById('viewer-count-number');
const streamInfo = document.getElementById('stream-info');
const chatMessages = document.getElementById('chat-messages');
const chatInput = document.getElementById('chat-input');
const sendBtn = document.getElementById('send-btn');
const viewerNameInput = document.getElementById('viewer-name');
const statusContainer = document.getElementById('status-container');

let peerConnection = null;
let streamId = null;

// ICE servers configuration
const iceServers = {
    iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
    ]
};

// Get stream ID from URL
const urlParams = new URLSearchParams(window.location.search);
streamId = urlParams.get('stream');

if (!streamId) {
    showStatus('لم يتم تحديد البث. سيتم توجيهك للصفحة الرئيسية...', 'error');
    setTimeout(() => {
        window.location.href = '/';
    }, 3000);
} else {
    initializeViewer();
}

function initializeViewer() {
    // Create peer connection
    peerConnection = new RTCPeerConnection(iceServers);

    // Handle incoming stream
    peerConnection.ontrack = (event) => {
        console.log('Received remote stream');
        remoteVideo.srcObject = event.streams[0];
        streamInfo.textContent = 'متصل بالبث';
        streamInfo.className = 'status status-success';
    };

    // Handle ICE candidates
    peerConnection.onicecandidate = (event) => {
        if (event.candidate) {
            socket.emit('ice-candidate', {
                target: streamId,
                candidate: event.candidate
            });
        }
    };

    // Handle connection state changes
    peerConnection.onconnectionstatechange = () => {
        console.log('Connection state:', peerConnection.connectionState);

        switch (peerConnection.connectionState) {
            case 'connected':
                showStatus('تم الاتصال بالبث بنجاح!', 'success');
                break;
            case 'disconnected':
                showStatus('تم قطع الاتصال بالبث', 'error');
                break;
            case 'failed':
                showStatus('فشل الاتصال بالبث', 'error');
                break;
        }
    };

    // Join the stream
    socket.emit('join-stream', streamId);
}

// Handle offer from broadcaster
socket.on('offer', async (data) => {
    if (data.broadcaster !== streamId) return;

    try {
        await peerConnection.setRemoteDescription(new RTCSessionDescription(data.offer));

        // Create answer
        const answer = await peerConnection.createAnswer();
        await peerConnection.setLocalDescription(answer);

        // Send answer to broadcaster
        socket.emit('answer', {
            target: streamId,
            answer: answer
        });
    } catch (error) {
        console.error('Error handling offer:', error);
        showStatus('حدث خطأ في الاتصال بالبث', 'error');
    }
});

// Handle ICE candidates from broadcaster
socket.on('ice-candidate', async (data) => {
    if (data.sender !== streamId) return;

    if (peerConnection && data.candidate) {
        try {
            await peerConnection.addIceCandidate(new RTCIceCandidate(data.candidate));
        } catch (error) {
            console.error('Error adding ICE candidate:', error);
        }
    }
});

// Handle viewer count updates
socket.on('viewer-joined', (data) => {
    if (data.streamId === streamId) {
        viewerCountNumber.textContent = data.viewerCount;
    }
});

socket.on('viewer-left', (data) => {
    if (data.streamId === streamId) {
        viewerCountNumber.textContent = data.viewerCount;
    }
});

// Handle stream ended
socket.on('stream-ended', (endedStreamId) => {
    if (endedStreamId === streamId) {
        showStatus('انتهى البث المباشر', 'info');
        streamInfo.textContent = 'انتهى البث';
        streamInfo.className = 'status status-error';

        if (peerConnection) {
            peerConnection.close();
        }

        setTimeout(() => {
            window.location.href = '/';
        }, 3000);
    }
});

// Chat functionality
sendBtn.addEventListener('click', sendMessage);
chatInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') sendMessage();
});

function sendMessage() {
    const message = chatInput.value.trim();
    if (!message) return;

    const viewerName = viewerNameInput.value.trim() || 'مشاهد مجهول';

    socket.emit('chat-message', {
        streamId: streamId,
        sender: viewerName,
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
    socket.emit('leave-stream', streamId);
    if (peerConnection) {
        peerConnection.close();
    }
});
