const WebSocket = require("ws");

const PORT = 8080;
const wss = new WebSocket.Server({ port: PORT });

let clients = [];

console.log(`WebSocket Server đang chạy tại ws://localhost:${PORT}`);

wss.on("connection", (ws) => {
    console.log("Client mới kết nối");

    ws.on("message", (data) => {
        const message = JSON.parse(data);

        if (message.type === "join") {
            ws.username = message.username;
            clients.push(ws);

            broadcast({
                type: "system",
                text: `${ws.username} đã tham gia phòng chat`,
            });
        }

        if (message.type === "chat") {
            broadcast({
                type: "chat",
                username: ws.username,
                text: message.text,
            });
        }
    });

    ws.on("close", () => {
        clients = clients.filter((client) => client !== ws);

        if (ws.username) {
            broadcast({
                type: "system",
                text: `${ws.username} đã rời phòng chat`,
            });
        }
    });
});

function broadcast(message) {
    clients.forEach((client) => {
        if (client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(message));
        }
    });
}
