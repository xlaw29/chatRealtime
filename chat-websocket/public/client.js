const socket = io();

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

// Âm thanh thông báo (Link file mp3 ngắn)
const notifSound = new Audio(
    "https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3",
);

let username = "";
let room = "";

// 1. Đăng nhập
joinForm.addEventListener("submit", (e) => {
    e.preventDefault();
    username = document.getElementById("username").value;
    room = document.getElementById("room").value;
    if (username && room) {
        socket.emit("join-room", { username, room });
        joinContainer.classList.remove("active");
        chatContainer.classList.remove("hidden");
        roomName.innerText = `Phòng: ${room}`;
    }
});

// 2. Nhận tin nhắn mới
socket.on("message", (message) => {
    outputMessage(message);
    chatMessages.scrollTop = chatMessages.scrollHeight;
    typingDiv.innerHTML = "";

    // Phát âm thanh nếu tin nhắn KHÔNG phải của mình và KHÔNG phải bot
    if (message.id !== socket.id && message.id !== "bot") {
        notifSound
            .play()
            .catch((e) =>
                console.log("Chưa tương tác user nên không phát được nhạc"),
            );
    }
});

// 3. Load lịch sử chat từ Database
socket.on("load-history", (history) => {
    history.forEach((msg) => {
        // Giả lập lại format message để hiển thị
        const isMine = msg.username === username; // So sánh tên
        const msgFormat = {
            ...msg,
            id: isMine ? socket.id : "history-id", // Hack nhẹ để nhận diện màu sắc
        };
        outputMessage(msgFormat);
    });
    chatMessages.scrollTop = chatMessages.scrollHeight;
});

// 4. Sự kiện Admin xóa chat
socket.on("clear-history", () => {
    chatMessages.innerHTML = "";
});

// 5. Gửi tin nhắn
chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = msgInput.value.trim();
    if (!msg) return;
    socket.emit("chatMessage", msg);
    socket.emit("stopTyping");
    msgInput.value = "";
    msgInput.focus();
});

// 6. Gửi ảnh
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

// 7. Sidebar Users
socket.on("roomUsers", ({ users }) => {
    userList.innerHTML = "";
    users.forEach((user) => {
        const li = document.createElement("li");
        li.innerHTML = `<i class="fas fa-circle"></i> ${user.username}`;
        userList.appendChild(li);
    });
});

// 8. Typing Effect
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

// 9. Emoji
document.querySelectorAll(".emoji-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
        msgInput.value += btn.innerText;
        msgInput.focus();
    });
});

// Hàm render
function outputMessage(message) {
    const div = document.createElement("div");
    div.classList.add("message");

    if (message.id === "bot") {
        div.classList.add("bot");
        div.innerHTML = `<p>${message.text}</p>`;
    } else {
        // Logic kiểm tra tin nhắn của mình:
        // 1. Dựa vào socket.id (cho tin nhắn mới realtime)
        // 2. Dựa vào username (cho tin nhắn load từ lịch sử DB)
        const isMine =
            message.id === socket.id || message.username === username;

        div.classList.add(isMine ? "mine" : "other");

        let content =
            message.type === "image"
                ? `<img src="${message.text}" onclick="window.open(this.src)">`
                : `<p>${message.text}</p>`;

        div.innerHTML = `
            <span class="meta">${isMine ? "Bạn" : message.username}</span>
            ${content}
            <span class="time">${message.time || ""}</span>
        `;
    }
    chatMessages.appendChild(div);
}

document
    .getElementById("leave-btn")
    .addEventListener("click", () => window.location.reload());
