// server.js
const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const path = require("path");
const mongoose = require("mongoose"); // Import MongoDB

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { maxHttpBufferSize: 1e8 });

// --- CẤU HÌNH MONGODB ---
// Kết nối tới database tên là "chat-app-db"
mongoose
    .connect("mongodb://127.0.0.1:27017/chat-app-db")
    .then(() => console.log("✅ Đã kết nối MongoDB thành công!"))
    .catch((err) => console.error("❌ Lỗi kết nối MongoDB:", err));

// Định nghĩa cấu trúc tin nhắn (Schema)
const msgSchema = new mongoose.Schema({
    username: String,
    room: String,
    text: String,
    type: { type: String, default: "text" }, // 'text' hoặc 'image'
    time: String,
    createdAt: { type: Date, default: Date.now },
});
const MessageModel = mongoose.model("Message", msgSchema);

app.use(express.static(path.join(__dirname, "public")));

let users = {};

io.on("connection", (socket) => {
    // 1. Tham gia phòng
    socket.on("join-room", async ({ username, room }) => {
        const user = { id: socket.id, username, room };
        users[socket.id] = user;
        socket.join(user.room);

        // Gửi lời chào
        socket.emit(
            "message",
            createBotMsg(`Chào mừng ${username} đến phòng ${room}!`),
        );

        // --- LOAD LỊCH SỬ CHAT TỪ DATABASE ---
        try {
            // Lấy 50 tin nhắn gần nhất của phòng này
            const history = await MessageModel.find({ room: room })
                .sort({ createdAt: 1 })
                .limit(50);
            socket.emit("load-history", history);
        } catch (err) {
            console.error(err);
        }

        socket.broadcast
            .to(user.room)
            .emit("message", createBotMsg(`${username} đã tham gia.`));
        sendRoomUsers(user.room);
    });

    // 2. Nhận tin nhắn
    socket.on("chatMessage", async (msgText) => {
        const user = users[socket.id];
        if (user) {
            // --- TÍNH NĂNG ADMIN: XÓA CHAT ---
            if (msgText === "/clear") {
                await MessageModel.deleteMany({ room: user.room }); // Xóa DB
                io.to(user.room).emit("clear-history"); // Báo client xóa màn hình
                io.to(user.room).emit(
                    "message",
                    createBotMsg(
                        `⚠️ ${user.username} đã xóa toàn bộ lịch sử chat.`,
                    ),
                );
                return;
            }

            // Tạo object tin nhắn
            const msgData = {
                username: user.username,
                room: user.room,
                text: msgText,
                type: "text",
                time: new Date().toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
            };

            // Lưu vào Database
            const newMsg = new MessageModel(msgData);
            await newMsg.save();

            // Gửi cho client (kèm id người gửi để client biết bên trái hay phải)
            io.to(user.room).emit("message", { ...msgData, id: user.id });
        }
    });

    // 3. Nhận hình ảnh
    socket.on("chatImage", async (base64) => {
        const user = users[socket.id];
        if (user) {
            const msgData = {
                username: user.username,
                room: user.room,
                text: base64, // Lưu chuỗi base64 vào field text
                type: "image",
                time: new Date().toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                }),
            };

            // Lưu ảnh vào DB
            const newMsg = new MessageModel(msgData);
            await newMsg.save();

            io.to(user.room).emit("message", { ...msgData, id: user.id });
        }
    });

    // 4. Typing & Disconnect (Giữ nguyên)
    socket.on("typing", () => {
        const user = users[socket.id];
        if (user) socket.broadcast.to(user.room).emit("typing", user.username);
    });
    socket.on("stopTyping", () => {
        const user = users[socket.id];
        if (user) socket.broadcast.to(user.room).emit("stopTyping");
    });
    socket.on("disconnect", () => {
        const user = users[socket.id];
        if (user) {
            io.to(user.room).emit(
                "message",
                createBotMsg(`${user.username} đã rời phòng.`),
            );
            delete users[socket.id];
            sendRoomUsers(user.room);
        }
    });

    function sendRoomUsers(room) {
        const roomUsers = Object.values(users).filter((u) => u.room === room);
        io.to(room).emit("roomUsers", { room, users: roomUsers });
    }
});

function createBotMsg(text) {
    return { id: "bot", username: "Hệ thống", text, time: "" };
}

const PORT = 3000;
server.listen(PORT, () =>
    console.log(`🚀 Server chạy tại http://localhost:${PORT}`),
);
