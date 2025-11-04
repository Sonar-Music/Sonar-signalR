import React, { useEffect, useRef, useState } from "react";
import { HubConnectionBuilder, HttpTransportType, LogLevel } from "@microsoft/signalr";

export default function App() {
    const [hubUrl, setHubUrl] = useState("https://localhost:7124/hubs/chat");
    const [restSendUrl, setRestSendUrl] = useState("https://localhost:7124/api/messages");
    const [jwt, setJwt] = useState("");
    const [chatId, setChatId] = useState(1);
    const [messageText, setMessageText] = useState("");
    const [connection, setConnection] = useState(null);
    const [isConnected, setIsConnected] = useState(false);
    const [joined, setJoined] = useState(false);
    const [logs, setLogs] = useState([]);

    const log = (level, text) => {
        setLogs((prev) => [{ts: new Date().toLocaleTimeString(), level, text}, ...prev].slice(0, 500));
    };

    const scrollRef = useRef(null);
    useEffect(() => {
        if (scrollRef.current) {
            // Prepending logs; keep as-is
        }
    }, [logs]);

    const buildConnection = async () => {
        if (connection) return connection;

        const builder = new HubConnectionBuilder()
            .withUrl(hubUrl, {
                skipNegotiation: false,
                transport: HttpTransportType.WebSockets,
                accessTokenFactory: () => jwt || "",
            })
            .configureLogging(LogLevel.Information);

        const conn = builder.build();

        conn.onclose((err) => {
            setIsConnected(false);
            setJoined(false);
            if (err) log("error", `Disconnected: ${err.message}`);
            else log("warn", "Disconnected");
        });

        // Notifier + hub handlers
        conn.on("message.created", (payload) => log("info", `message.created → ${JSON.stringify(payload)}`));
        conn.on("message.read", (payload) => log("info", `message.read → ${JSON.stringify(payload)}`));
        conn.on("chat.name.updated", (payload) => log("info", `chat.name.updated → ${JSON.stringify(payload)}`));
        conn.on("chat.cover.updated", (payload) => log("info", `chat.cover.updated → ${JSON.stringify(payload)}`));
        conn.on("chat.user.added", (payload) => log("info", `chat.user.added → ${JSON.stringify(payload)}`));
        conn.on("chat.user.removed", (payload) => log("info", `chat.user.removed → ${JSON.stringify(payload)}`));

        // Hub-specific broadcast in your code: "Typing"
        conn.on("Typing", (payload) => log("info", `Typing → ${JSON.stringify(payload)}`));

        setConnection(conn);
        return conn;
    };

    const connect = async () => {
        try {
            const conn = await buildConnection();
            await conn.start();
            setIsConnected(true);
            log("info", "Connected to hub");
        } catch (e) {
            log("error", `Connect failed: ${e?.message ?? e}`);
        }
    };

    const disconnect = async () => {
        try {
            if (connection) await connection.stop();
            setIsConnected(false);
            setJoined(false);
            log("warn", "Stopped connection");
        } catch (e) {
            log("error", `Disconnect failed: ${e?.message ?? e}`);
        }
    };

    const joinChat = async () => {
        if (!connection) return log("warn", "No connection");
        try {
            await connection.invoke("JoinChat", chatId);
            setJoined(true);
            log("info", `Joined chat:${chatId}`);
        } catch (e) {
            log("error", `Join failed: ${e?.message ?? e}`);
        }
    };

    const leaveChat = async () => {
        if (!connection) return log("warn", "No connection");
        try {
            await connection.invoke("LeaveChat", chatId);
            setJoined(false);
            log("info", `Left chat:${chatId}`);
        } catch (e) {
            log("error", `Leave failed: ${e?.message ?? e}`);
        }
    };

    const typing = async () => {
        if (!connection) return log("warn", "No connection");
        try {
            await connection.invoke("Typing", chatId);
            log("info", "Typing invoked");
        } catch (e) {
            log("error", `Typing failed: ${e?.message ?? e}`);
        }
    };

    const sendViaRest = async () => {
        try {
            // Adjust to your API contract. Example assumes POST { chatId, text } with Bearer token
            const res = await fetch(restSendUrl, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: jwt ? `Bearer ${jwt}` : "",
                },
                body: JSON.stringify({chatId, text: messageText}),
            });
            const data = await res.json().catch(() => ({}));
            log(res.ok ? "info" : "error", `REST send status ${res.status} → ${JSON.stringify(data)}`);
        } catch (e) {
            log("error", `REST send failed: ${e?.message ?? e}`);
        }
    };

    return (
        <div className="min-h-screen w-full bg-neutral-950 text-neutral-100 p-6">
            <div className="max-w-5xl mx-auto grid gap-6">
                <header className="flex items-center justify-between">
                    <h1 className="text-2xl font-bold">SignalR Chat Tester (JS)</h1>
                    <div className="text-sm opacity-80">Vite + React + @microsoft/signalr</div>
                </header>

                <section className="grid md:grid-cols-2 gap-6">
                    <div className="bg-neutral-900 rounded-2xl p-4 shadow">
                        <h2 className="text-lg font-semibold mb-3">Connection</h2>
                        <label className="block text-sm mb-1">Hub URL</label>
                        <input
                            className="w-full bg-neutral-800 rounded-xl px-3 py-2 mb-3 outline-none"
                            value={hubUrl}
                            onChange={(e) => setHubUrl(e.target.value)}
                            placeholder="https://localhost:5001/hubs/chat"
                        />
                        <label className="block text-sm mb-1">JWT (Bearer)</label>
                        <input
                            className="w-full bg-neutral-800 rounded-xl px-3 py-2 mb-3 outline-none"
                            value={jwt}
                            onChange={(e) => setJwt(e.target.value)}
                            placeholder="Paste your access token"
                        />
                        <label className="block text-sm mb-1">Chat ID</label>
                        <input
                            type="number"
                            className="w-full bg-neutral-800 rounded-xl px-3 py-2 mb-3 outline-none"
                            value={chatId}
                            onChange={(e) => setChatId(Number(e.target.value))}
                        />

                        <div className="flex flex-wrap gap-2">
                            {!isConnected ? (
                                <button onClick={connect}
                                        className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500">
                                    Connect
                                </button>
                            ) : (
                                <button onClick={disconnect}
                                        className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500">
                                    Disconnect
                                </button>
                            )}
                            <button
                                onClick={joinChat}
                                disabled={!isConnected || joined}
                                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40"
                            >
                                Join
                            </button>
                            <button
                                onClick={leaveChat}
                                disabled={!isConnected || !joined}
                                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40"
                            >
                                Leave
                            </button>
                            <button
                                onClick={typing}
                                disabled={!isConnected || !joined}
                                className="px-4 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 disabled:opacity-40"
                            >
                                Typing
                            </button>
                        </div>
                    </div>

                    <div className="bg-neutral-900 rounded-2xl p-4 shadow">
                        <h2 className="text-lg font-semibold mb-3">Send via REST (optional)</h2>
                        <label className="block text-sm mb-1">POST URL</label>
                        <input
                            className="w-full bg-neutral-800 rounded-xl px-3 py-2 mb-3 outline-none"
                            value={restSendUrl}
                            onChange={(e) => setRestSendUrl(e.target.value)}
                            placeholder="https://localhost:5001/api/messages"
                        />
                        <label className="block text-sm mb-1">Message text</label>
                        <textarea
                            className="w-full bg-neutral-800 rounded-xl px-3 py-2 mb-3 outline-none min-h-[84px]"
                            value={messageText}
                            onChange={(e) => setMessageText(e.target.value)}
                            placeholder="Hello from tester"
                        />
                        <button
                            onClick={sendViaRest}
                            disabled={!messageText}
                            className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-40"
                        >
                            POST message
                        </button>
                        <p className="text-xs opacity-70 mt-2">
                            Adjust endpoint & body to match your backend API for Message creation.
                        </p>
                    </div>
                </section>

                <section className="bg-neutral-900 rounded-2xl p-4 shadow">
                    <div className="flex items-center justify-between mb-3">
                        <h2 className="text-lg font-semibold">Event log</h2>
                        <div className="text-xs opacity-70">
                            Connected: {String(isConnected)} · Joined: {String(joined)}
                        </div>
                    </div>

                    <div ref={scrollRef}
                         className="rounded-xl bg-neutral-950/60 border border-neutral-800 p-3 max-h-[420px] overflow-auto">
                        {logs.length === 0 ? (
                            <div className="text-sm opacity-60">No events yet…</div>
                        ) : (
                            <ul className="space-y-2">
                                {logs.map((l, idx) => (
                                    <li key={idx} className="text-xs">
                    <span className={
                        l.level === "error"
                            ? "text-rose-400"
                            : l.level === "warn"
                                ? "text-amber-300"
                                : "text-emerald-300"
                    }>
                      [{l.ts}] {l.level.toUpperCase()}
                    </span>
                                        <span className="ml-2 text-neutral-200 break-all">{l.text}</span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </section>
            </div>
        </div>
    );
}



