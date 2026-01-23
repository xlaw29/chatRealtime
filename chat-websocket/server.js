// server.js - PHIÊN BẢN ULTIMATE (Chat + DB + Video + Admin)

const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const path = require("path");
const mongoose = require("mongoose");

const app = express();
const server = http.createServer(app);

// Cấu hình Socket.io (maxHttpBufferSize tăng lên 100MB để gửi ảnh thoải mái)
const io = socketIo(server, {
    maxHttpBufferSize: 1e8,
});

// --- 1. KẾT NỐI MONGODB ---
// Đảm bảo bạn đã cài MongoDB và đang chạy nó
mongoose
    .connect("mongodb://127.0.0.1:27017/chat-app-db")
    .then(() => console.log("✅ Đã kết nối MongoDB thành công!"))
    .catch((err) => console.error("❌ Lỗi kết nối MongoDB:", err));

// Định nghĩa Schema (Cấu trúc dữ liệu tin nhắn)
const msgSchema = new mongoose.Schema({
    username: String,
    room: String,
    text: String,
    type: { type: String, default: "text" }, // 'text' hoặc 'image'
    time: String,
    createdAt: { type: Date, default: Date.now },
});
const MessageModel = mongoose.model("Message", msgSchema);

// --- 2. CẤU HÌNH SERVER ---
app.use(express.static(path.join(__dirname, "public")));

let users = {}; // Lưu danh sách user đang online

// --- 3. XỬ LÝ SOCKET ---
io.on("connection", (socket) => {
    // === SỰ KIỆN: NGƯỜI DÙNG VÀO PHÒNG ===
    socket.on("join-room", async ({ username, room, peerId }) => {
        // Lưu thông tin user (bao gồm cả peerId cho video call)
        const user = { id: socket.id, username, room, peerId };
        users[socket.id] = user;

        socket.join(user.room);

        // 1. Gửi lời chào từ Bot
        socket.emit(
            "message",
            createBotMsg(`Chào mừng ${username} đến phòng ${room}!`),
        );

        // 2. Load lịch sử chat cũ từ Database (50 tin gần nhất)
        try {
            const history = await MessageModel.find({ room: room })
                .sort({ createdAt: 1 })
                .limit(50);
            socket.emit("load-history", history);
        } catch (err) {
            console.error("Lỗi load DB:", err);
        }

        // 3. Thông báo cho người khác biết có người mới vào
        socket.broadcast
            .to(user.room)
            .emit("message", createBotMsg(`${username} đã tham gia.`));

        // 4. [QUAN TRỌNG CHO VIDEO] Báo cho client khác biết peerId để gọi video
        if (peerId) {
            socket.broadcast.to(user.room).emit("user-connected", peerId);
        }

        // 5. Cập nhật danh sách online bên Sidebar
        sendRoomUsers(user.room);
    });

    // === SỰ KIỆN: NHẬN TIN NHẮN TEXT ===
    socket.on("chatMessage", async (msgText) => {
        const user = users[socket.id];
        if (user) {
            // --- TÍNH NĂNG ADMIN: XÓA CHAT ---
            if (msgText === "/clear") {
                await MessageModel.deleteMany({ room: user.room }); // Xóa sạch DB phòng đó
                io.to(user.room).emit("clear-history"); // Báo client xóa màn hình
                io.to(user.room).emit(
                    "message",
                    createBotMsg(
                        `⚠️ QUẢN TRỊ VIÊN: ${user.username} đã xóa toàn bộ lịch sử chat.`,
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

            // Gửi cho tất cả client trong phòng
            io.to(user.room).emit("message", { ...msgData, id: user.id });
        }
    });

    // === SỰ KIỆN: NHẬN HÌNH ẢNH ===
    socket.on("chatImage", async (base64) => {
        const user = users[socket.id];
        if (user) {
            const msgData = {
                username: user.username,
                room: user.room,
                text: base64, // Ảnh lưu dưới dạng base64 string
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

    // === CÁC SỰ KIỆN KHÁC ===

    // Typing
    socket.on("typing", () => {
        const user = users[socket.id];
        if (user) socket.broadcast.to(user.room).emit("typing", user.username);
    });

    socket.on("stopTyping", () => {
        const user = users[socket.id];
        if (user) socket.broadcast.to(user.room).emit("stopTyping");
    });

    // Disconnect
    socket.on("disconnect", () => {
        const user = users[socket.id];
        if (user) {
            io.to(user.room).emit(
                "message",
                createBotMsg(`${user.username} đã rời phòng.`),
            );

            // [QUAN TRỌNG CHO VIDEO] Báo hủy kết nối video
            if (user.peerId) {
                socket.broadcast
                    .to(user.room)
                    .emit("user-disconnected", user.peerId);
            }

            delete users[socket.id];
            sendRoomUsers(user.room);
        }
    });

    // Hàm gửi danh sách User cập nhật
    function sendRoomUsers(room) {
        const roomUsers = Object.values(users).filter((u) => u.room === room);
        io.to(room).emit("roomUsers", {
            room: room,
            users: roomUsers,
        });
    }
});

// Hàm tạo tin nhắn Bot nhanh
function createBotMsg(text) {
    return {
        id: "bot",
        username: "Hệ thống",
        text,
        time: "",
    };
}

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`🚀 Server đang chạy tại http://localhost:${PORT}`);
});
