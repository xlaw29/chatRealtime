const socket = io();

// --- CẤU HÌNH PEERJS (VIDEO) ---
// Tạo kết nối Peer (Video) tới server đám mây miễn phí của PeerJS
const myPeer = new Peer(undefined, {
    host: "/",
    port: "3001", // Lưu ý: Nếu dùng Peer Server riêng.
    // NHƯNG ĐỂ ĐƠN GIẢN CHO BẠN, DÙNG CLOUD CỦA HỌ:
});
// Sửa lại dòng trên thành dòng dưới này để dùng Cloud miễn phí (Dễ nhất):
// const myPeer = new Peer();
// Tuy nhiên PeerJS Cloud hay bị chậm. Để ổn định nhất ta dùng chính PeerJS của trình duyệt
// Mẹo: Để bài này chạy ổn định mà không cần cài thêm PeerServer, ta dùng config mặc định:
const myPeerInstance = new Peer();

const videoGrid = document.getElementById("video-grid");
const myVideo = document.createElement("video");
myVideo.muted = true; // Tắt tiếng của chính mình để tránh vọng âm
const peers = {}; // Lưu danh sách các kết nối video để quản lý

// DOM Elements
const joinContainer = document.getElementById("join-container");
const chatContainer = document.getElementById("chat-container");
const joinForm = document.getElementById("join-form");
const chatForm = document.getElementById("chat-form");
const chatMessages = document.querySelector(".chat-messages");
const roomName = document.getElementById("room-name");
const userList = document.getElementById("users");
const msgInput = document.getElementById("msg");
const imageInput = document.getElementById("image-input");
const typingDiv = document.getElementById("typing-indicator");
const notifSound = new Audio(
    "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
);

let username = "";
let room = "";
let myPeerId = "";
let myVideoStream;

// --- 1. KHỞI TẠO VIDEO ---
navigator.mediaDevices
    .getUserMedia({
        video: true,
        audio: true,
    })
    .then((stream) => {
        myVideoStream = stream;
        addVideoStream(myVideo, stream); // Hiển thị video của mình

        // Khi có người gọi đến (Answer Call)
        myPeerInstance.on("call", (call) => {
            call.answer(stream); // Trả lời bằng stream của mình
            const video = document.createElement("video");
            call.on("stream", (userVideoStream) => {
                addVideoStream(video, userVideoStream);
            });
        });

        // Khi socket báo có người mới vào -> Gọi cho họ (Make Call)
        socket.on("user-connected", (peerId) => {
            // Delay 1 chút để server kịp xử lý
            setTimeout(() => {
                connectToNewUser(peerId, stream);
            }, 1000);
        });
    });

// Khi Peer mở kết nối thành công và có ID
myPeerInstance.on("open", (id) => {
    myPeerId = id;
});

// --- 2. XỬ LÝ ĐĂNG NHẬP (SỬA LẠI) ---
joinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    username = document.getElementById("username").value;
    room = document.getElementById("room").value;

    if (username && room) {
        // Gửi cả peerId lên server
        socket.emit("join-room", { username, room, peerId: myPeerId });

        joinContainer.classList.remove("active");
        chatContainer.classList.remove("hidden");
        roomName.innerText = `Phòng: ${room}`;
    }
});

// --- 3. XỬ LÝ NGẮT KẾT NỐI VIDEO ---
socket.on("user-disconnected", (peerId) => {
    if (peers[peerId]) peers[peerId].close();
});

// --- CÁC HÀM HỖ TRỢ VIDEO ---
function connectToNewUser(peerId, stream) {
    const call = myPeerInstance.call(peerId, stream);
    const video = document.createElement("video");

    call.on("stream", (userVideoStream) => {
        addVideoStream(video, userVideoStream);
    });
    call.on("close", () => {
        video.remove();
    });

    peers[peerId] = call;
}

function addVideoStream(video, stream) {
    video.srcObject = stream;
    video.addEventListener("loadedmetadata", () => {
        video.play();
    });
    videoGrid.append(video);
}

// ==========================================================
// --- CÁC PHẦN LOGIC CHAT CŨ (GIỮ NGUYÊN BÊN DƯỚI) ---
// ==========================================================

socket.on("message", (message) => {
    outputMessage(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    typingDiv.innerHTML = "";
    if (
        message.id !== socket.id &&
        message.id !== "bot" &&
        message.id !== "history-id"
    ) {
        notifSound.play().catch((e) => {});
    }
});

socket.on("load-history", (history) => {
    history.forEach((msg) => {
        const isMine = msg.username === username;
        const msgFormat = { ...msg, id: isMine ? socket.id : "history-id" };
        outputMessage(msgFormat);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
});

socket.on("clear-history", () => {
    chatMessages.innerHTML = "";
});

chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = msgInput.value.trim();
    if (!msg) return;
    socket.emit("chatMessage", msg);
    socket.emit("stopTyping");
    msgInput.value = "";
    msgInput.focus();
});

imageInput.addEventListener("change", function () {
    const file = this.files[0];
    if (file) {
        const reader = new FileReader();
        reader.onload = function (e) {
            socket.emit("chatImage", e.target.result);
        };
        reader.readAsDataURL(file);
        this.value = "";
    }
});

socket.on("roomUsers", ({ users }) => {
    userList.innerHTML = "";
    users.forEach((user) => {
        const li = document.createElement("li");
        li.innerHTML = `<i class="fas fa-circle"></i> ${user.username}`;
        userList.appendChild(li);
    });
});

msgInput.addEventListener("input", () => socket.emit("typing"));
let timeout;
msgInput.addEventListener("keyup", () => {
    clearTimeout(timeout);
    timeout = setTimeout(() => socket.emit("stopTyping"), 1000);
});
socket.on(
    "typing",
    (user) => (typingDiv.innerText = `${user} đang soạn tin...`),
);
socket.on("stopTyping", () => (typingDiv.innerText = ""));

document.querySelectorAll(".emoji-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        msgInput.value += btn.innerText;
        msgInput.focus();
    });
});

function outputMessage(message) {
    const div = document.createElement("div");
    div.classList.add("message");
    if (message.id === "bot") {
        div.classList.add("bot");
        div.innerHTML = `<p>${message.text}</p>`;
    } else {
        const isMine =
            message.id === socket.id || message.username === username;
        div.classList.add(isMine ? "mine" : "other");
        let content =
            message.type === "image"
                ? `<img src="${message.text}" onclick="window.open(this.src)">`
                : `<p>${message.text}</p>`;
        div.innerHTML = `<span class="meta">${isMine ? "Bạn" : message.username}</span>${content}<span class="time">${message.time || ""}</span>`;
    }
    chatMessages.appendChild(div);
}

document
    .getElementById("leave-btn")
    .addEventListener("click", () => window.location.reload());
// --- LOGIC BẬT/TẮT CAMERA & MIC ---

const cameraBtn = document.getElementById("toggle-camera");
const micBtn = document.getElementById("toggle-mic");

// 1. Xử lý Bật/Tắt Camera
cameraBtn.addEventListener("click", () => {
    // Lấy track video từ stream hiện tại
    const videoTrack = myVideoStream.getVideoTracks()[0];

    if (videoTrack.enabled) {
        // Đang bật -> Tắt đi
        videoTrack.enabled = false;
        cameraBtn.innerHTML = '<i class="fas fa-video-slash"></i>'; // Đổi icon gạch chéo
        cameraBtn.classList.add("btn-off"); // Đổi màu đỏ
    } else {
        // Đang tắt -> Bật lại
        videoTrack.enabled = true;
        cameraBtn.innerHTML = '<i class="fas fa-video"></i>'; // Đổi icon bình thường
        cameraBtn.classList.remove("btn-off"); // Xóa màu đỏ
    }
});

// 2. Xử lý Bật/Tắt Mic (Mute/Unmute)
micBtn.addEventListener("click", () => {
    // Lấy track audio từ stream hiện tại
    const audioTrack = myVideoStream.getAudioTracks()[0];

    if (audioTrack.enabled) {
        // Đang nói -> Mute
        audioTrack.enabled = false;
        micBtn.innerHTML = '<i class="fas fa-microphone-slash"></i>';
        micBtn.classList.add("btn-off");
    } else {
        // Đang mute -> Unmute
        audioTrack.enabled = true;
        micBtn.innerHTML = '<i class="fas fa-microphone"></i>';
        micBtn.classList.remove("btn-off");
    }
});
