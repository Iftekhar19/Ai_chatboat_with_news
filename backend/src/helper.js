import dotenv from "dotenv";
import { DataAPIClient } from "@datastax/astra-db-ts";
dotenv.config();
import { createClient } from "redis";
import { getEmbeddings } from "../seed/main.js";
import { GoogleGenerativeAI } from "@google/generative-ai";

const {
  ASTRA_DB_API_ENDPOINT,
  ASTRA_DB_APPLICATION_TOKEN,
  ASTRA_DB_NAMESPACE,
  ASTRA_DB_COLLECTION_NAME,
  GEMINI_API_KEY,
} = process.env;
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");
const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
export function splitTextIntoChunks(text, chunkSize = 500, overlap = 50) {
  /**
   * Splits a long text into smaller, overlapping chunks.
   * @param {string} text - The text to chunk.
   * @param {number} chunkSize - The size of each chunk.
   * @param {number} overlap - The number of characters to overlap between chunks.
   * @returns {string[]} An array of text chunks.
   */
  if (!text) {
    return [];
  }

  const chunks = [];
  let start = 0;
  while (start < text.length) {
    const end = start + chunkSize;
    const chunk = text.substring(start, end);
    chunks.push(chunk);
    start += chunkSize - overlap;
  }
  return chunks;
}

const client = new DataAPIClient(ASTRA_DB_APPLICATION_TOKEN);

const db = client.db(ASTRA_DB_API_ENDPOINT, {
  keyspace: ASTRA_DB_NAMESPACE,
  token: ASTRA_DB_APPLICATION_TOKEN,
});

export const collection = db.collection(ASTRA_DB_COLLECTION_NAME);

export const getContext = async (query, k = 5) => {
  try {
    // First, get the embedding for the query text
    const queryEmbedding = (await getEmbeddings([query]))[0];

    if (!queryEmbedding) {
      console.error("Failed to get query embedding.");
      return;
    }

    const results = await collection
      .find(null, {
        sort: {
          $vector: queryEmbedding,
        },
        limit: k,
      })
      .toArray();

    // console.log("\nFound the following similar documents:");
    // for (const result of results) {
    //     console.log(`Source: ${result.source}`);
    //     console.log(`Content: ${result.content.substring(0, 150)}...`);
    //     console.log("-".repeat(20));
    // }

    const context = results.map((result) => result.content);
    return context;
  } catch (e) {
    console.error(`Error querying Astra DB: ${e.message}`);
    return [];
  }
};

export const redisClient = createClient({
  username: "default",
  password: process.env.REDIS_PASSWORD,
  socket: {
    host: "redis-16727.c305.ap-south-1-1.ec2.redns.redis-cloud.com",
    port: 16727,
    family: 6,
  },
});

// redisClient.on('error', err => console.log('Redis Client Error', err));

// await redisClient.connect();

// await redisClient.set('foo', 'bar');
// const result = await redisClient.get('foo');
// console.log(result)  // >>> bar

export const generateResponse = async (data) => {
    const message=data.content
  if (!message)
    return {
      role: "bot",
      content: "Say something 🙂",
      timestamp: new Date().toLocaleTimeString(),
    };

  const text = message.toLowerCase();

  if (text == "hi" || text == "hello") {
    return {
      role: "bot",
      content: "Hello! How can I help you today?",
      timestamp: new Date().toLocaleTimeString(),
    };
  }
  if (text == "time") {
    return {
      role: "bot",
      content: `The current server time is ${new Date().toLocaleTimeString()}`,
      timestamp: new Date().toLocaleTimeString(),
    };
  }
  if (text == "name") {
    return {
      role: "bot",
      content: "I’m your assistant chatbot 🤖",
      timestamp: new Date().toLocaleTimeString(),
    };
  }
  try {
    
      const content = await getContext(message, 5);
      const prompt = `think you are an AI assistant and your given an array of context and a query your task is to give answers according to the context
      the query is ${message} and the context is as follow
      START CCONTEXT
      --------------
      ${content}
      --------------
      END CONTEXT
       please answers in text and in human friendly or tone please doo not amser in image
      `;
      const con=await model.generateContent(prompt)
      return {
           role:"bot",
           content:con.response.text(),
           timestamp:new Date().toLocaleTimeString()
      };
  } catch (error) {

    console.log(error)
       return {
           role:"bot",
           content:error.message||"Something went wrong",
           timestamp:new Date().toLocaleTimeString()
      };
  }

};
