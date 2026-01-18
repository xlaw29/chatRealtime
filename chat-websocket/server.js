// server.js
const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const path = require("path");

const app = express();
const server = http.createServer(app);
const io = socketIo(server);

// Cấu hình để server phục vụ các file trong thư mục 'public'
app.use(express.static(path.join(__dirname, "public")));

// Biến lưu trữ người dùng đang online
let users = {};

// Lắng nghe khi có người kết nối
io.on("connection", (socket) => {
    console.log("Một người dùng mới đã kết nối: " + socket.id);

    // 1. Xử lý khi người dùng tham gia (Join)
    socket.on("join-chat", (username) => {
        users[socket.id] = username;
        // Gửi thông báo cho tất cả mọi người trừ người mới vào
        socket.broadcast.emit(
            "system-msg",
            `${username} đã tham gia cuộc trò chuyện.`,
        );
        // Gửi lời chào riêng cho người mới
        socket.emit("system-msg", `Chào mừng ${username} đến với phòng chat!`);

        // Cập nhật danh sách user (Optional - để nâng cao điểm số)
        io.emit("update-user-list", Object.values(users));
    });

    // 2. Xử lý khi nhận tin nhắn chat
    socket.on("chat-message", (msg) => {
        const user = users[socket.id];
        // Gửi tin nhắn kèm thông tin người gửi cho TẤT CẢ clients
        io.emit("chat-message", {
            user: user,
            text: msg,
            id: socket.id, // Để client phân biệt đâu là tin nhắn của mình
        });
    });

    // 3. Xử lý trạng thái "Đang nhập..." (Typing)
    socket.on("typing", () => {
        const user = users[socket.id];
        socket.broadcast.emit("typing", user);
    });

    // 4. Xử lý khi ngưng nhập
    socket.on("stop-typing", () => {
        socket.broadcast.emit("stop-typing");
    });

    // 5. Xử lý ngắt kết nối
    socket.on("disconnect", () => {
        const user = users[socket.id];
        if (user) {
            io.emit("system-msg", `${user} đã rời cuộc trò chuyện.`);
            delete users[socket.id];
            io.emit("update-user-list", Object.values(users));
        }
    });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
    console.log(`Server đang chạy tại http://localhost:${PORT}`);
});
