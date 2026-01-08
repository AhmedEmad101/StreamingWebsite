const socket = io();

const streamsGrid = document.getElementById('streams-grid');
const emptyState = document.getElementById('empty-state');

// Listen for active streams
socket.on('active-streams', (streams) => {
    updateStreamsList(streams);
});

// Listen for new stream
socket.on('stream-started', (stream) => {
    addStreamCard(stream);
    hideEmptyState();
});

// Listen for stream ended
socket.on('stream-ended', (streamId) => {
    removeStreamCard(streamId);
});

// Listen for viewer count updates
socket.on('viewer-joined', (data) => {
    updateViewerCount(data.streamId, data.viewerCount);
});

socket.on('viewer-left', (data) => {
    updateViewerCount(data.streamId, data.viewerCount);
});

function updateStreamsList(streams) {
    streamsGrid.innerHTML = '';

    if (streams.length === 0) {
        showEmptyState();
    } else {
        hideEmptyState();
        streams.forEach(stream => addStreamCard(stream));
    }
}

function addStreamCard(stream) {
    const card = document.createElement('div');
    card.className = 'stream-card';
    card.id = `stream-${stream.id}`;
    card.onclick = () => joinStream(stream.id);

    card.innerHTML = `
    <div class="stream-thumbnail">
      <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2">
        <circle cx="12" cy="12" r="10"></circle>
        <polygon points="10 8 16 12 10 16 10 8" fill="white"></polygon>
      </svg>
    </div>
    <div class="stream-info">
      <div class="stream-title">${stream.broadcasterName}</div>
      <div class="stream-meta">
        <span>👥 <span class="viewer-count-${stream.id}">${stream.viewerCount}</span> مشاهد</span>
        <span>🔴 مباشر</span>
      </div>
    </div>
  `;

    streamsGrid.appendChild(card);
}

function removeStreamCard(streamId) {
    const card = document.getElementById(`stream-${streamId}`);
    if (card) {
        card.remove();
    }

    // Check if grid is empty
    if (streamsGrid.children.length === 0) {
        showEmptyState();
    }
}

function updateViewerCount(streamId, count) {
    const countElement = document.querySelector(`.viewer-count-${streamId}`);
    if (countElement) {
        countElement.textContent = count;
    }
}

function joinStream(streamId) {
    window.location.href = `/viewer.html?stream=${streamId}`;
}

function showEmptyState() {
    emptyState.style.display = 'block';
    streamsGrid.style.display = 'none';
}

function hideEmptyState() {
    emptyState.style.display = 'none';
    streamsGrid.style.display = 'grid';
}
