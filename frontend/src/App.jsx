import axios from "axios";
import { useEffect, useState, useRef } from "react";
import { io } from "socket.io-client";

function App() {
  // Use useRef to persist the socket instance across renders
  const socket = useRef(null);
  const [ip, setIp] = useState(null);
  const [query, setQuery] = useState("");
  const [data, setData] = useState([]);

  // Establish a single socket connection when the component mounts
  useEffect(() => {
    socket.current = io("http://localhost:8000");

    // Add a listener for the bot's reply
    socket.current.on("bot_reply", (response) => {
      console.log("Received bot reply:", response);
      // Append the new message to the existing chat history
      setData(prevData => [...prevData, response]);
    });

    // Clean up the socket connection when the component unmounts
    return () => {
      if (socket.current) {
        socket.current.disconnect();
      }
    };
  }, []);

  // Fetch the user's IP and chat history
  useEffect(() => {
    const fetchIpAndHistory = async () => {
      try {
        const ipRes = await fetch("https://api64.ipify.org?format=json");
        const ipData = await ipRes.json();
        setIp(ipData.ip);

        if (ipData.ip) {
          const historyRes = await axios.post("http://localhost:8000/chat-history", {
            ip: ipData.ip,
          });
          setData(historyRes.data.messages || []);
        }
      } catch (error) {
        console.error("Error fetching IP or chat history:", error.message);
      }
    };
    fetchIpAndHistory();
  }, []); // Run only once on component mount

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!socket.current || !query.trim() || !ip) return;

    const userMessage = {
      role: "user",
      content: query,
      timestamp: new Date().toLocaleTimeString(),
      ip: ip,
    };

    // Add the user message to the chat history immediately
    setData(prevData => [...prevData, userMessage]);

    // Emit the message to the backend
    socket.current.emit("ask_bot", userMessage);

    // Clear the input field
    setQuery("");
  };

  return (
    <div className="h-screen w-full flex justify-center items-center bg-[whitesmoke]">
      <div className="h-[600px] w-[450px] bg-white flex flex-col">
        {/* header */}
        <header className="bg-purple-500 h-[40px] flex items-center px-3">
          <h1 className="text-xl font-bold text-white">Voosh Chatboat</h1>
        </header>
        {/* chat body */}
        <main className="flex-1 overflow-y-auto flex flex-col py-2 gap-2 px-2">
          {data?.map((d, i) => (
            <div
              key={'message' + i}
              className={`max-w-[80%] rounded-b-md ${
                d.role === "user" ? "rounded-tl-sm" : "rounded-tr-sm"
              } px-1 flex flex-col bg-blue-100 ${
                d.role === "user" ? "self-end" : "self-start"
              }`}
            >
              <p className="text-[14px] font-mono">{d.content}</p>
              <span className="self-end text-[8px]">{d.timestamp}</span>
            </div>
          ))}
        </main>
        {/* input form */}
        <div className="h-[60px] border-gray-400 border-t-1 pt-4 pb-1">
          <form onSubmit={handleSendMessage} className="flex gap-1 h-full">
            <input
              type="text"
              className="flex-1 h-full border border-gray-200 rounded-2xl inline-block outline-none px-2 py-1"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter Message...."
            />
            <button
              type="submit"
              className="px-4 py-1 text-white bg-purple-400 flex justify-center items-center cursor-pointer border border-white rounded-[15px]"
            >
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default App;