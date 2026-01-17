let socket;
let username;

function joinChat() {
    username = document.getElementById("username").value;
    if (!username) return alert("Nhập username");

    socket = new WebSocket("ws://localhost:8080");

    socket.onopen = () => {
        socket.send(
            JSON.stringify({
                type: "join",
                username: username,
            }),
        );

        document.getElementById("login").style.display = "none";
        document.getElementById("chat").style.display = "block";
    };

    socket.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        const div = document.createElement("div");

        if (msg.type === "system") {
            div.textContent = msg.text;
            div.className = "system";
        }

        if (msg.type === "chat") {
            div.innerHTML = `<span class="user">${msg.username}:</span> ${msg.text}`;
        }

        document.getElementById("messages").appendChild(div);
    };
}

function sendMessage() {
    const input = document.getElementById("messageInput");
    if (!input.value) return;

    socket.send(
        JSON.stringify({
            type: "chat",
            text: input.value,
        }),
    );

    input.value = "";
}
