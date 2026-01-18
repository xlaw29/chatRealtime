// public/client.js
const socket = io(); // Kết nối tới server

// Các phần tử DOM
const loginScreen = document.getElementById("login-screen");
const chatContainer = document.getElementById("chat-container");
const usernameInput = document.getElementById("username-input");
const joinBtn = document.getElementById("join-btn");
const chatForm = document.getElementById("chat-form");
const msgInput = document.getElementById("msg");
const messagesDiv = document.getElementById("messages");
const typingDiv = document.getElementById("typing-indicator");

let myUsername = "";

// 1. Xử lý Đăng nhập
joinBtn.addEventListener("click", () => {
    const username = usernameInput.value.trim();
    if (username) {
        myUsername = username;
        socket.emit("join-chat", username); // Gửi tên lên server
        loginScreen.classList.add("hidden"); // Ẩn màn hình login
        chatContainer.classList.remove("hidden"); // Hiện box chat
    }
});

// 2. Xử lý Gửi tin nhắn
chatForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = msgInput.value.trim();
    if (msg) {
        // Gửi tin nhắn lên server
        socket.emit("chat-message", msg);
        socket.emit("stop-typing"); // Xóa trạng thái đang nhập
        msgInput.value = "";
        msgInput.focus();
    }
});

// 3. Nhận tin nhắn từ Server
socket.on("chat-message", (data) => {
    outputMessage(data);
    // Cuộn xuống dưới cùng
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
    // Xóa dòng "ai đó đang nhập..." khi có tin nhắn mới
    typingDiv.innerHTML = "";
});

// 4. Nhận thông báo hệ thống
socket.on("system-msg", (msg) => {
    const div = document.createElement("div");
    div.classList.add("system-msg");
    div.innerText = msg;
    messagesDiv.appendChild(div);
    messagesDiv.scrollTop = messagesDiv.scrollHeight;
});

// 5. Xử lý sự kiện "Đang nhập..."
msgInput.addEventListener("input", () => {
    socket.emit("typing");
});

// Debounce để stop typing sau 1s không gõ
let typingTimer;
msgInput.addEventListener("keyup", () => {
    clearTimeout(typingTimer);
    typingTimer = setTimeout(() => {
        socket.emit("stop-typing");
    }, 1000);
});

socket.on("typing", (username) => {
    typingDiv.innerText = `${username} đang soạn tin...`;
});

socket.on("stop-typing", () => {
    typingDiv.innerText = "";
});

// Hàm render tin nhắn ra HTML
function outputMessage(data) {
    const div = document.createElement("div");

    // Kiểm tra xem tin nhắn là của mình hay người khác
    const isMine = data.id === socket.id;

    div.classList.add("message");
    div.classList.add(isMine ? "mine" : "other");

    div.innerHTML = `
        <span class="meta">${isMine ? "Bạn" : data.user}</span>
        ${data.text}
    `;
    messagesDiv.appendChild(div);
}

// Xử lý nút rời phòng
document.getElementById("leave-btn").addEventListener("click", () => {
    location.reload(); // Tải lại trang
});
