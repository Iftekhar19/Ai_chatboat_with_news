import express from "express";
import dotenv from "dotenv";
import cors from "cors";
import http from "http";
import { Server } from "socket.io";
import { generateResponse, getContext, redisClient } from "./helper.js";
const app = express();
dotenv.config();
app.use(cors());
app.use(express.json());
app.set("trust proxy", true);
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["POST", "GET"],
  },
});
io.on("connection", (socket) => {
  console.log(socket.id);
  socket.on("ask_bot", async (data) => {
    console.log(data);

    const response = await generateResponse(data);
    const newUserMessage = {
      role: data.role,
      content: data.content,
      timestamp: data.timestamp,
    };
    const newBotResponse = { ...response };

    // Emitting the bot's response to the client
    socket.emit("bot_reply", response);

    if (redisClient.isReady) {
      const oldData = await redisClient.get(data.ip);

      // If no history exists, create a new array with the current two messages.
      if (!oldData) {
        const dataToSave = [newUserMessage, newBotResponse];
        await redisClient.set(data.ip, JSON.stringify(dataToSave), {
          EX: 30 * 60,
        });
      } else {
        // If history exists, parse it, add the new messages, and save it back.
        const parsedOldData = JSON.parse(oldData);
        parsedOldData.push(newUserMessage);
        parsedOldData.push(newBotResponse);

        await redisClient.set(data.ip, JSON.stringify(parsedOldData), {
          EX: 30 * 60,
        });
      }
    } else {
      console.log("Redis client is not ready");
    }
  });
});
app.post("/chat-history", async (req, res) => {
  const { ip } = req.body;
  console.log(ip);
  if (redisClient.isReady) {
    const messages = await redisClient.get(ip);
    // console.log(messages)
    if (messages) {
      return res.status(200).json({
        message: "Fteched from cached",
        success: true,
        messages: JSON.parse(messages),
      });
    }
  }
  return res.status(200).json({
    message: "No history exist",
    success: true,
    messages: [],
  });
});
const PORT = process.env.PORT;
server.listen(PORT, () => {
  redisClient
    .connect()
    .then(() => {
      console.log("Redis Connected");
    })
    .catch(() => {
      console.log("Failed to connect redis Client");
    });
  console.log(`Server is running on port: ${PORT}`);
});
